const { setGlobalOptions } = require("firebase-functions/v2");
const { onDocumentDeleted, onDocumentUpdated } = require("firebase-functions/v2/firestore");
const logger = require("firebase-functions/logger");
const { initializeApp, getApps } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");

if (getApps().length === 0) {
  initializeApp();
}

const SUPER_ADMIN_UID = "XRGxwJqUfGWzL8Ypy8T0OCFFSo33";

setGlobalOptions({ maxInstances: 10 });

/**
 * Automatically deletes the Firebase Authentication account in real time
 * whenever a user document is deleted from Firestore `users/{uid}`.
 * Falls back to deleting by email if the document UID differs from the Auth UID.
 */
exports.onUserDeletedAutoDeleteAuth = onDocumentDeleted(
  "users/{uid}",
  async (event) => {
    const uid = event.params.uid;
    const deletedData = event.data ? event.data.data() || {} : {};
    const email = String(deletedData.email || "").trim().toLowerCase();

    if (!uid || uid === SUPER_ADMIN_UID) {
      logger.info("Skipped Auth deletion for protected or empty uid", { uid });
      return;
    }

    const auth = getAuth();
    try {
      await auth.deleteUser(uid);
      logger.info("Auto-deleted Firebase Auth user after Firestore removal", { uid, email });
      return;
    } catch (err) {
      if (!err || err.code !== "auth/user-not-found") {
        logger.error("Failed to delete Firebase Auth user by uid", {
          uid,
          error: err && err.message ? err.message : String(err),
        });
        throw err;
      }
    }

    if (!email) {
      logger.info("Auth user already absent and no email present on deleted doc", { uid });
      return;
    }

    try {
      const existingByEmail = await auth.getUserByEmail(email);
      if (existingByEmail && existingByEmail.uid !== SUPER_ADMIN_UID) {
        await auth.deleteUser(existingByEmail.uid);
        logger.info("Auto-deleted Firebase Auth user by email fallback", {
          uid: existingByEmail.uid,
          email,
        });
      }
    } catch (emailErr) {
      if (emailErr && emailErr.code === "auth/user-not-found") {
        logger.info("Auth user already absent for email", { uid, email });
        return;
      }
      logger.error("Failed to delete Firebase Auth user by email", {
        uid,
        email,
        error: emailErr && emailErr.message ? emailErr.message : String(emailErr),
      });
      throw emailErr;
    }
  }
);

/**
 * Syncs `status` ('active' | 'disabled') changes on `users/{uid}` directly
 * to Firebase Authentication (`disabled: true/false`) and revokes tokens when disabled.
 */
exports.onUserStatusChangedSyncAuth = onDocumentUpdated(
  "users/{uid}",
  async (event) => {
    const uid = event.params.uid;
    if (!uid || uid === SUPER_ADMIN_UID) return;

    const beforeStatus = event.data?.before?.data()?.status;
    const afterStatus = event.data?.after?.data()?.status;
    if (!afterStatus || beforeStatus === afterStatus) return;

    const shouldDisable = afterStatus !== "active";
    const auth = getAuth();

    try {
      await auth.updateUser(uid, { disabled: shouldDisable });
      if (shouldDisable) {
        await auth.revokeRefreshTokens(uid);
      }
      logger.info("Synced user disabled state to Firebase Auth", { uid, disabled: shouldDisable });
    } catch (err) {
      if (err && err.code === "auth/user-not-found") {
        return;
      }
      logger.error("Failed to sync user status to Firebase Auth", {
        uid,
        error: err && err.message ? err.message : String(err),
      });
      throw err;
    }
  }
);
