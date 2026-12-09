import { useEffect, useRef, useState } from 'react';
import { deleteApp, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  isValidAppsScriptUrl,
  postToAppsScript,
  testAppsScriptConnection,
} from '../lib/appsScriptClient';
import {
  auth,
  db,
  firebaseConfig,
  GAS_WEBHOOK_URL,
  isFirebaseConfigured,
  SUPER_ADMIN_UID,
  SYNC_API_URL,
} from '../lib/firebase';
import { UNIFIED_NOTIFICATION_TEMPLATES } from '../lib/notificationTemplates';
import {
  deduplicateCallsByRoot,
  findPendingRollovers,
  planStatusUpdateForDate,
  resolveCallTimeForDateSort,
} from '../lib/callRollover';
import {
  formatPartsSummary,
  sortCallsStackOrderForSheet,
} from '../lib/dailyCallsSheetFormatter';
import {
  formatDateOnly,
  formatTimeOnly,
  formatTimestamp,
  getCurrentMonthKey,
  toDate,
} from '../lib/time';
import { OrbisDataContext } from './useOrbisData';

function sanitizeOfficeName(name) {
  const cleaned = String(name || '')
    .replace(/\bHQ\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned || 'Orbis Infosys';
}

function serializeCallForSheet(call) {
  return {
    ...call,
    call_date: call.call_date || formatDateOnly(call.created_at || call.updated_at || new Date()),
    call_time: resolveCallTimeForDateSort(call),
    parts_replaced_summary: formatPartsSummary(call),
    created_at: call.created_at ? formatTimestamp(call.created_at) : formatTimestamp(new Date()),
    updated_at: call.updated_at ? formatTimestamp(call.updated_at) : formatTimestamp(new Date()),
  };
}

function serializeAttendanceForSheet(log) {
  return {
    ...log,
    date: log.date || formatDateOnly(log.check_in_at || log.created_at || new Date()),
    check_in_at: log.check_in_at ? formatTimestamp(log.check_in_at) : '',
    check_out_at: log.check_out_at ? formatTimestamp(log.check_out_at) : '',
    created_at: log.created_at ? formatTimestamp(log.created_at) : '',
    updated_at: log.updated_at ? formatTimestamp(log.updated_at) : '',
  };
}

function serializeTechLogForSheet(log) {
  return {
    ...log,
    completed_date: log.completed_date || formatDateOnly(log.completed_at || log.logged_at || new Date()),
    completed_time: log.completed_time || formatTimeOnly(log.completed_at || log.logged_at || new Date()),
    logged_at: log.logged_at ? formatTimestamp(log.logged_at) : formatTimestamp(new Date()),
  };
}

function evaluateLateArrivalIst(now = new Date(), shiftStart = '10:00', graceMinutes = 15) {
  const timeStr = formatTimeOnly(now) || '00:00:00';
  const [hh, mm] = timeStr.split(':').map((n) => Number(n) || 0);
  const [sh, sm] = String(shiftStart || '10:00')
    .split(':')
    .map((n) => Number(n) || 0);
  const actualMins = hh * 60 + mm;
  const limitMins = sh * 60 + sm + Number(graceMinutes ?? 15);
  const lateMinutes = Math.max(0, actualMins - limitMins);
  return { isLate: lateMinutes > 0, lateMinutes };
}

const INITIAL_DEMO_USERS = [
    {
      uid: SUPER_ADMIN_UID,
      employee_code: 'ORB-SUP-01',
      name: 'Super Admin (Owner)',
      email: 'superadmin@orbisinfosys.com',
      phone: '+91 98200 00001',
      role: 'super_admin',
      status: 'active',
      department: 'Executive',
      branch: 'Main Branch',
      specialization: ['Super ID Authority'],
    },
    {
      uid: 'demo-admin-1',
      employee_code: 'ORB-ADM-01',
      name: 'Vikram Mehta',
      email: 'admin@orbisinfosys.com',
      phone: '+91 98200 11001',
      role: 'admin',
      status: 'active',
      department: 'Management',
      branch: 'Main Branch',
      specialization: ['Operations'],
    },
    {
      uid: 'demo-subadmin-1',
      employee_code: 'ORB-SUB-01',
      name: 'Sneha Joshi',
      email: 'subadmin@orbisinfosys.com',
      phone: '+91 98200 11002',
      role: 'sub_admin',
      status: 'active',
      department: 'Dispatch & HR',
      branch: 'Main Branch',
      specialization: ['Call Dispatch', 'Attendance'],
    },
    {
      uid: 'demo-eng-1',
      employee_code: 'ORB-ENG-01',
      name: 'Rahul Sharma',
      email: 'rahul@orbisinfosys.com',
      phone: '+91 98200 22001',
      role: 'engineer',
      status: 'active',
      department: 'Laptop & Chip-Level',
      branch: 'Main Branch',
      specialization: ['Laptop Motherboard', 'SSD/RAM Upgrades'],
    },
    {
      uid: 'demo-eng-2',
      employee_code: 'ORB-ENG-02',
      name: 'Priya Nair',
      email: 'priya@orbisinfosys.com',
      phone: '+91 98200 22002',
      role: 'engineer',
      status: 'active',
      department: 'CCTV & Networking',
      branch: 'Main Branch',
      specialization: ['IP CCTV', 'DVR/NVR', 'Structured Cabling'],
    },
];

const INITIAL_DEMO_DATA = {
  users: INITIAL_DEMO_USERS,
  daily_calls: [],
  service_tech_logs: [],
  attendance_logs: [],
  alert_events: [],
};

const SPARK_QUERY_LIMIT = 50;

export function OrbisDataProvider({ children }) {
  const [authUser, setAuthUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [authLoading, setAuthLoading] = useState(isFirebaseConfigured);
  const [authError, setAuthError] = useState('');

  const [demoSignedIn, setDemoSignedIn] = useState(false);
  const [demoStore, setDemoStore] = useState(INITIAL_DEMO_DATA);

  const [users, setUsers] = useState([]);
  const [calls, setCalls] = useState([]);
  const [techLogs, setTechLogs] = useState([]);
  const [attendanceLogs, setAttendanceLogs] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [templates, setTemplates] = useState(UNIFIED_NOTIFICATION_TEMPLATES);
  const [officeSettings, setOfficeSettings] = useState({
    office_name: 'Orbis Infosys',
    shift_start: '10:00',
    late_grace_minutes: 15,
    wifi_ssid: 'Orbis_Office_5G',
    wifi_bssid: 'a4:2b:b0:11:22:33',
    office_public_ip: '',
    office_lat: null,
    office_lng: null,
    geofence_radius_meters: 50,
    gas_webhook_url: GAS_WEBHOOK_URL,
    auto_whatsapp_dispatch: true,
  });

  // 1. Live public_sync webhook URL listener so all clients stay connected in real time
  useEffect(() => {
    if (!isFirebaseConfigured || !db) return undefined;
    const unsubSync = onSnapshot(
      doc(db, 'office_settings', 'public_sync'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() || {};
          setOfficeSettings((prev) => ({
            ...prev,
            ...(data.gas_webhook_url !== undefined
              ? { gas_webhook_url: data.gas_webhook_url || GAS_WEBHOOK_URL }
              : {}),
            ...(data.office_name ? { office_name: sanitizeOfficeName(data.office_name) } : {}),
          }));
        }
      },
      () => {}
    );
    return () => {
      unsubSync();
    };
  }, []);

  // 2. Firebase Auth + Instant Disabled User Kill-Switch listener on users/{uid}
  useEffect(() => {
    if (!isFirebaseConfigured || !auth || !db) {
      return undefined;
    }

    let unsubProfile = null;
    const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }

      if (!fbUser) {
        setAuthUser(null);
        setUserProfile(null);
        setAuthLoading(false);
        return;
      }

      setAuthUser(fbUser);
      unsubProfile = onSnapshot(
        doc(db, 'users', fbUser.uid),
        async (snap) => {
          // Super ID auto-bootstrap: XRGxwJqUfGWzL8Ypy8T0OCFFSo33 is always super_admin & active
          if (fbUser.uid === SUPER_ADMIN_UID) {
            const baseData = snap.exists() ? snap.data() : {};
            const superProfile = {
              employee_code: baseData.employee_code || 'ORB-SUP-01',
              name: baseData.name || fbUser.displayName || 'Super Admin',
              email: baseData.email || fbUser.email || '',
              phone: baseData.phone || '',
              department: baseData.department || 'Executive',
              branch: baseData.branch || 'Main Branch',
              specialization: baseData.specialization || ['Super ID Authority'],
              ...baseData,
              uid: SUPER_ADMIN_UID,
              role: 'super_admin',
              status: 'active',
            };
            if (!snap.exists() || baseData.role !== 'super_admin' || baseData.status !== 'active') {
              setDoc(
                doc(db, 'users', SUPER_ADMIN_UID),
                {
                  ...superProfile,
                  created_at: baseData.created_at || serverTimestamp(),
                  updated_at: serverTimestamp(),
                },
                { merge: true }
              ).catch(() => {});
            }
            setAuthError('');
            setUserProfile(superProfile);
            setAuthLoading(false);
            return;
          }

          if (!snap.exists()) {
            setAuthError('User profile not found in Firestore.');
            await signOut(auth);
            setAuthLoading(false);
            return;
          }
          const profile = { uid: snap.id, ...snap.data() };
          if (profile.status !== 'active') {
            setAuthError('Access revoked: your account has been disabled by an Administrator.');
            await signOut(auth);
            setUserProfile(null);
            setAuthLoading(false);
            return;
          }
          setAuthError('');
          setUserProfile(profile);
          setAuthLoading(false);
        },
        async (err) => {
          // Strict Firestore rules block reads when status == 'disabled', emitting permission-denied
          const msg =
            err?.code === 'permission-denied'
              ? 'Access revoked: your account has been disabled by an Administrator.'
              : err.message;
          setAuthError(msg);
          await signOut(auth).catch(() => {});
          setUserProfile(null);
          setAuthLoading(false);
        }
      );
    });

    return () => {
      if (unsubProfile) unsubProfile();
      unsubAuth();
    };
  }, []);

  // 3. Protected real-time Firestore onSnapshot listeners (.limit(50))
  useEffect(() => {
    if (!isFirebaseConfigured || !db || !userProfile || userProfile.status !== 'active') {
      return undefined;
    }

    // Super Admin ONLY manages Admins (no company calls or notifications)
    if (userProfile.role === 'super_admin' || userProfile.uid === SUPER_ADMIN_UID) {
      const unsubUsers = onSnapshot(
        query(collection(db, 'users'), limit(SPARK_QUERY_LIMIT)),
        (snap) => {
          setUsers(snap.docs.map((d) => ({ uid: d.id, ...d.data() })));
        }
      );
      return () => unsubUsers();
    }

    const unsubs = [];
    let fallbackCallsUnsub = null;

    // Company users (admin, sub_admin, engineer) see Recent Daily Call List
    const primaryCallsUnsub = onSnapshot(
      query(
        collection(db, 'daily_calls'),
        orderBy('updated_at', 'desc'),
        limit(SPARK_QUERY_LIMIT)
      ),
      (snap) => {
        setCalls(snap.docs.map((d) => ({ call_id: d.id, ...d.data() })));
      },
      () => {
        if (!fallbackCallsUnsub) {
          fallbackCallsUnsub = onSnapshot(
            query(collection(db, 'daily_calls'), limit(SPARK_QUERY_LIMIT)),
            (snap) => {
              setCalls(snap.docs.map((d) => ({ call_id: d.id, ...d.data() })));
            }
          );
        }
      }
    );
    unsubs.push(primaryCallsUnsub);

    if (userProfile.role === 'engineer') {
      unsubs.push(
        onSnapshot(query(collection(db, 'users'), limit(SPARK_QUERY_LIMIT)), (snap) => {
          setUsers(snap.docs.map((d) => ({ uid: d.id, ...d.data() })));
        }),
        onSnapshot(
          query(
            collection(db, 'attendance_logs'),
            where('engineer_id', '==', userProfile.uid),
            limit(SPARK_QUERY_LIMIT)
          ),
          (snap) => {
            setAttendanceLogs(snap.docs.map((d) => ({ log_id: d.id, ...d.data() })));
          }
        ),
        onSnapshot(
          query(
            collection(db, 'alert_events'),
            where('target_uid', '==', userProfile.uid),
            limit(SPARK_QUERY_LIMIT)
          ),
          (snap) => {
            setAlerts(snap.docs.map((d) => ({ alert_id: d.id, ...d.data() })));
          }
        ),
        onSnapshot(doc(db, 'office_settings', 'config'), (snap) => {
          if (snap.exists()) {
            const data = snap.data() || {};
            setOfficeSettings((prev) => ({
              ...prev,
              ...data,
              ...(data.office_name ? { office_name: sanitizeOfficeName(data.office_name) } : {}),
            }));
          }
        })
      );
      return () => {
        unsubs.forEach((u) => u());
        if (fallbackCallsUnsub) fallbackCallsUnsub();
      };
    }

    if (!['admin', 'sub_admin'].includes(userProfile.role)) {
      return () => {
        unsubs.forEach((u) => u());
        if (fallbackCallsUnsub) fallbackCallsUnsub();
      };
    }

    unsubs.push(
      onSnapshot(query(collection(db, 'users'), limit(SPARK_QUERY_LIMIT)), (snap) => {
        setUsers(snap.docs.map((d) => ({ uid: d.id, ...d.data() })));
      }),
      onSnapshot(
        query(collection(db, 'service_tech_logs'), limit(SPARK_QUERY_LIMIT)),
        (snap) => {
          setTechLogs(snap.docs.map((d) => ({ tech_log_id: d.id, ...d.data() })));
        }
      ),
      onSnapshot(
        query(collection(db, 'attendance_logs'), limit(SPARK_QUERY_LIMIT)),
        (snap) => {
          setAttendanceLogs(snap.docs.map((d) => ({ log_id: d.id, ...d.data() })));
        }
      ),
      onSnapshot(query(collection(db, 'alert_events'), limit(SPARK_QUERY_LIMIT)), (snap) => {
        setAlerts(snap.docs.map((d) => ({ alert_id: d.id, ...d.data() })));
      }),
      onSnapshot(
        query(collection(db, 'notification_templates'), limit(SPARK_QUERY_LIMIT)),
        (snap) => {
          if (snap.empty) return;
          const next = { ...UNIFIED_NOTIFICATION_TEMPLATES };
          snap.docs.forEach((d) => {
            next[d.id] = { template_id: d.id, ...d.data() };
          });
          setTemplates(next);
        }
      ),
      onSnapshot(doc(db, 'office_settings', 'config'), (snap) => {
        if (snap.exists()) {
          const data = snap.data() || {};
          setOfficeSettings((prev) => ({
            ...prev,
            ...data,
            ...(data.office_name ? { office_name: sanitizeOfficeName(data.office_name) } : {}),
          }));
        }
      })
    );

    return () => {
      unsubs.forEach((u) => u());
      if (fallbackCallsUnsub) fallbackCallsUnsub();
    };
  }, [userProfile]);

  const resolvedUsers = isFirebaseConfigured ? users : demoStore.users;
  const resolvedCalls = isFirebaseConfigured ? calls : demoStore.daily_calls;
  const resolvedTechLogs = isFirebaseConfigured ? techLogs : demoStore.service_tech_logs;
  const resolvedAttendanceLogs = isFirebaseConfigured
    ? attendanceLogs
    : demoStore.attendance_logs;
  const resolvedAlerts = isFirebaseConfigured ? alerts : demoStore.alert_events;

  async function login(email, password) {
    setAuthError('');
    if (!isFirebaseConfigured) {
      setDemoSignedIn(true);
      setUserProfile(INITIAL_DEMO_DATA.users[0]);
      return;
    }
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      const code = err?.code || '';
      if (
        [
          'auth/invalid-credential',
          'auth/wrong-password',
          'auth/user-not-found',
          'auth/invalid-email',
        ].includes(code) ||
        String(err?.message || '').includes('auth/invalid-credential')
      ) {
        throw new Error(
          'Email or password is incorrect. Please enter correct email or password.'
        );
      }
      if (code === 'auth/too-many-requests') {
        throw new Error(
          'Too many failed login attempts. Please wait a moment and try again.'
        );
      }
      if (code === 'auth/user-disabled') {
        throw new Error('This account has been disabled. Contact an Admin.');
      }
      throw err;
    }
  }

  async function logout() {
    if (!isFirebaseConfigured) {
      setDemoSignedIn(false);
      setUserProfile(null);
      return;
    }
    await signOut(auth);
  }

  function generateCallTicketNo() {
    const year = new Date().getFullYear();
    const seq = String(deduplicateCallsByRoot(resolvedCalls).length + 101).padStart(3, '0');
    const suffix = Date.now().toString().slice(-3);
    return `ORB-${year}-${seq}-${suffix}`;
  }

  const activeGasUrl = (officeSettings.gas_webhook_url || GAS_WEBHOOK_URL || '').trim();
  const rolloverAttemptedRef = useRef(new Set());
  const rolloverTimeNormalizedRef = useRef(new Set());
  const autoSyncedIdsRef = useRef(new Set());
  const autoSyncedAttKeysRef = useRef(new Set());
  const lastGasUrlRef = useRef(activeGasUrl);
  const [rolloverDateStr, setRolloverDateStr] = useState(() => formatDateOnly(new Date()));

  useEffect(() => {
    if (lastGasUrlRef.current !== activeGasUrl) {
      lastGasUrlRef.current = activeGasUrl;
      autoSyncedIdsRef.current.clear();
      autoSyncedAttKeysRef.current.clear();
    }
  }, [activeGasUrl]);

  // Detect midnight date change automatically while the tab remains open
  useEffect(() => {
    const timer = setInterval(() => {
      const next = formatDateOnly(new Date());
      setRolloverDateStr((prev) => (prev === next ? prev : next));
    }, 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  // Auto-move Pending, Assigned, Pending Parts & In Progress calls to Today without modifying previous day records
  useEffect(() => {
    if (!userProfile || userProfile.status !== 'active') return;
    const role = userProfile.role;
    const canRollAll = ['admin', 'sub_admin'].includes(role);
    if (!canRollAll && role !== 'engineer') return;

    const todayStr = rolloverDateStr;
    const pendingRollovers = findPendingRollovers(
      isFirebaseConfigured ? calls : demoStore.daily_calls,
      todayStr,
      (c) => formatDateOnly(c.created_at || c.updated_at)
    ).filter(({ sourceCall }) =>
      canRollAll ? true : sourceCall.assigned_engineer_id === userProfile.uid
    );

    const toCreate = pendingRollovers.filter(
      ({ rolledOverCall }) => !rolloverAttemptedRef.current.has(rolledOverCall.call_id)
    );
    if (toCreate.length === 0) return;

    for (const { rolledOverCall } of toCreate) {
      rolloverAttemptedRef.current.add(rolledOverCall.call_id);
      if (!isFirebaseConfigured) {
        setDemoStore((prev) => {
          if (prev.daily_calls.some((c) => c.call_id === rolledOverCall.call_id)) {
            return prev;
          }
          return {
            ...prev,
            daily_calls: [
              { ...rolledOverCall, created_at: new Date(), updated_at: new Date() },
              ...prev.daily_calls,
            ],
          };
        });
        postToAppsScript('NEW_CALL', rolledOverCall, activeGasUrl);
      } else if (db) {
        setDoc(
          doc(db, 'daily_calls', rolledOverCall.call_id),
          {
            ...rolledOverCall,
            created_at: serverTimestamp(),
            updated_at: serverTimestamp(),
          },
          { merge: true }
        )
          .then(() => postToAppsScript('NEW_CALL', rolledOverCall, activeGasUrl))
          .then((res) => {
            if (res?.ok) {
              updateDoc(doc(db, 'daily_calls', rolledOverCall.call_id), {
                sheets_synced: true,
                sheets_synced_at: formatTimestamp(new Date()),
              }).catch(() => {});
            }
          })
          .catch(() => {});
      }
    }
  }, [userProfile, calls, demoStore.daily_calls, activeGasUrl, rolloverDateStr]);

  // Normalize legacy rolled-over calls that kept yesterday's timestamp so newly added calls today sit on top
  useEffect(() => {
    if (!userProfile || userProfile.status !== 'active' || !isFirebaseConfigured || !db) return;
    if (!['admin', 'sub_admin'].includes(userProfile.role)) return;

    const legacyRollovers = calls.filter(
      (c) =>
        c.call_id &&
        c.carried_from_date &&
        !c.original_call_time &&
        c.call_time &&
        c.call_time !== '00:00:00' &&
        !rolloverTimeNormalizedRef.current.has(c.call_id)
    );
    if (legacyRollovers.length === 0) return;

    for (const c of legacyRollovers) {
      rolloverTimeNormalizedRef.current.add(c.call_id);
      updateDoc(doc(db, 'daily_calls', c.call_id), {
        original_call_time: c.call_time,
        call_time: '00:00:00',
        sheets_synced: false,
      }).catch(() => {});
    }
  }, [userProfile, calls]);

  // Real-time auto-sync: any Firestore daily_calls not yet marked sheets_synced push to 4_Daily_Calls in Stack LIFO
  useEffect(() => {
    if (!userProfile || userProfile.status !== 'active' || !isValidAppsScriptUrl(activeGasUrl)) return;
    const sourceCalls = isFirebaseConfigured ? calls : demoStore.daily_calls;
    const unsynced = sourceCalls.filter(
      (c) => c.call_id && c.sheets_synced !== true && !autoSyncedIdsRef.current.has(c.call_id)
    );
    if (unsynced.length === 0) return;

    for (const c of unsynced) {
      autoSyncedIdsRef.current.add(c.call_id);
    }

    const serialized = sortCallsStackOrderForSheet(unsynced).map(serializeCallForSheet);

    postToAppsScript(
      'SYNC_DAILY_CALLS_BATCH',
      {
        calls: serialized,
        group_by_date: true,
        stack_order: true,
        blank_row_between_dates: true,
        include_date_category_header: true,
      },
      activeGasUrl
    )
      .then((res) => {
        if (!res?.ok) return;
        const syncedAt = formatTimestamp(new Date());
        const ids = new Set(unsynced.map((t) => t.call_id));
        if (!isFirebaseConfigured) {
          setDemoStore((prev) => ({
            ...prev,
            daily_calls: prev.daily_calls.map((c) =>
              ids.has(c.call_id) ? { ...c, sheets_synced: true, sheets_synced_at: syncedAt } : c
            ),
          }));
        } else if (db) {
          const updatable = unsynced.filter(
            (t) =>
              ['admin', 'sub_admin'].includes(userProfile.role) ||
              t.assigned_engineer_id === userProfile.uid
          );
          if (updatable.length > 0) {
            Promise.allSettled(
              updatable.map((t) =>
                updateDoc(doc(db, 'daily_calls', t.call_id), {
                  sheets_synced: true,
                  sheets_synced_at: syncedAt,
                })
              )
            ).catch(() => {});
          }
        }
      })
      .catch(() => {});
  }, [userProfile, calls, demoStore.daily_calls, activeGasUrl]);

  // Real-time auto-sync: any attendance_logs punch-in / punch-out not yet synced push to 2_Attendance_Log + 3_Monthly_Attendance
  useEffect(() => {
    if (!userProfile || userProfile.status !== 'active' || !isValidAppsScriptUrl(activeGasUrl)) return;
    const sourceAtt = isFirebaseConfigured ? attendanceLogs : demoStore.attendance_logs;
    const pendingAtt = sourceAtt.filter((l) => {
      if (!l?.log_id) return false;
      const needsIn = l.sheets_synced !== true;
      const needsOut = Boolean(l.check_out_at) && l.sheets_synced_out !== true;
      if (!needsIn && !needsOut) return false;
      const syncKey = `${l.log_id}::${Boolean(l.check_out_at)}`;
      return !autoSyncedAttKeysRef.current.has(syncKey);
    });
    if (pendingAtt.length === 0) return;

    for (const log of pendingAtt) {
      const syncKey = `${log.log_id}::${Boolean(log.check_out_at)}`;
      autoSyncedAttKeysRef.current.add(syncKey);
      const serialized = serializeAttendanceForSheet(log);
      postToAppsScript('LOG_ATTENDANCE', serialized, activeGasUrl)
        .then((res) => {
          if (!res?.ok) return;
          if (!isFirebaseConfigured) {
            setDemoStore((prev) => ({
              ...prev,
              attendance_logs: prev.attendance_logs.map((item) =>
                item.log_id === log.log_id
                  ? {
                      ...item,
                      sheets_synced: true,
                      ...(log.check_out_at ? { sheets_synced_out: true } : {}),
                    }
                  : item
              ),
            }));
          } else if (
            db &&
            (['admin', 'sub_admin'].includes(userProfile.role) ||
              log.engineer_id === userProfile.uid)
          ) {
            updateDoc(doc(db, 'attendance_logs', log.log_id), {
              sheets_synced: true,
              ...(log.check_out_at ? { sheets_synced_out: true } : {}),
            }).catch(() => {});
          }
        })
        .catch(() => {});
    }
  }, [userProfile, attendanceLogs, demoStore.attendance_logs, activeGasUrl]);

  async function syncCallAndMark(action, callPayload) {
    const normalizedPayload = serializeCallForSheet(callPayload);
    if (normalizedPayload.call_id) {
      autoSyncedIdsRef.current.add(normalizedPayload.call_id);
    }
    const res = await postToAppsScript(action, normalizedPayload, activeGasUrl);
    if (res?.ok) {
      const syncedAt = formatTimestamp(new Date());
      if (!isFirebaseConfigured) {
        setDemoStore((prev) => ({
          ...prev,
          daily_calls: prev.daily_calls.map((c) =>
            c.call_id === normalizedPayload.call_id
              ? { ...c, sheets_synced: true, sheets_synced_at: syncedAt }
              : c
          ),
        }));
      } else if (db && normalizedPayload.call_id) {
        updateDoc(doc(db, 'daily_calls', normalizedPayload.call_id), {
          sheets_synced: true,
          sheets_synced_at: syncedAt,
        }).catch(() => {});
      }
    }
    return res;
  }

  async function syncAllCallsToSheet(onlyUnsynced = false) {
    const targets = onlyUnsynced
      ? resolvedCalls.filter((c) => c.sheets_synced !== true)
      : resolvedCalls;

    if (targets.length === 0) {
      return { ok: true, synced_count: 0 };
    }

    const serialized = sortCallsStackOrderForSheet(targets).map(serializeCallForSheet);

    const res = await postToAppsScript(
      'SYNC_DAILY_CALLS_BATCH',
      {
        calls: serialized,
        group_by_date: true,
        stack_order: true,
        blank_row_between_dates: true,
        include_date_category_header: true,
      },
      activeGasUrl
    );

    if (res?.ok) {
      const syncedAt = formatTimestamp(new Date());
      const ids = new Set(targets.map((t) => t.call_id));
      if (!isFirebaseConfigured) {
        setDemoStore((prev) => ({
          ...prev,
          daily_calls: prev.daily_calls.map((c) =>
            ids.has(c.call_id) ? { ...c, sheets_synced: true, sheets_synced_at: syncedAt } : c
          ),
        }));
      } else if (db) {
        await Promise.allSettled(
          targets.map((t) =>
            updateDoc(doc(db, 'daily_calls', t.call_id), {
              sheets_synced: true,
              sheets_synced_at: syncedAt,
            })
          )
        );
      }
    }
    return res;
  }

  async function syncAllDataToSheet(webhookUrlOverride = '') {
    const targetUrl = String(webhookUrlOverride || activeGasUrl || '').trim();
    const serializedCalls = sortCallsStackOrderForSheet(resolvedCalls).map(serializeCallForSheet);
    const serializedTechLogs = resolvedTechLogs.map(serializeTechLogForSheet);
    const serializedUsers = resolvedUsers.map((u) => ({
      ...u,
      updated_at: u.updated_at ? formatTimestamp(u.updated_at) : formatTimestamp(new Date()),
    }));
    const serializedAttendance = resolvedAttendanceLogs.map(serializeAttendanceForSheet);

    const res = await postToAppsScript(
      'SYNC_ALL_BATCH',
      {
        calls: serializedCalls,
        tech_logs: serializedTechLogs,
        users: serializedUsers,
        attendance_logs: serializedAttendance,
        templates,
      },
      targetUrl
    );

    if (res?.ok && isFirebaseConfigured && db && ['admin', 'sub_admin'].includes(userProfile?.role)) {
      const syncedAt = formatTimestamp(new Date());
      Promise.allSettled(
        resolvedCalls.map((t) =>
          updateDoc(doc(db, 'daily_calls', t.call_id), {
            sheets_synced: true,
            sheets_synced_at: syncedAt,
          })
        )
      ).catch(() => {});
    }
    return res;
  }

  function normalizeCategories(input) {
    const categories =
      Array.isArray(input.device_categories) && input.device_categories.length > 0
        ? input.device_categories
        : input.device_category
          ? [input.device_category]
          : ['Computer'];
    return {
      device_categories: categories,
      device_category: input.device_category || categories.join(', '),
    };
  }

  async function sendAssignedCallNotification(callObj, assignee) {
    if (!assignee?.uid) return;
    const assignerName = userProfile?.name || userProfile?.email || 'Team Member';
    const ticketNo = callObj.ticket_no || callObj.call_id;
    const customerName = callObj.customer_name || 'Customer';
    const alertId = `assign_${callObj.call_id}_${assignee.uid}_${Date.now()}`;
    const alertDoc = {
      alert_id: alertId,
      event_type: 'CALL_ASSIGNED',
      target_uid: assignee.uid,
      target_name: assignee.name || assignee.email || 'Team Member',
      call_id: callObj.call_id,
      ticket_no: ticketNo,
      customer_name: customerName,
      issue_description: callObj.issue_description || '',
      assigned_by_uid: userProfile?.uid || '',
      assigned_by_name: assignerName,
      title: `Call Assigned: ${ticketNo}`,
      message: `${assignerName} assigned ${ticketNo} (${customerName}) to you.`,
      acknowledged: false,
      created_at: new Date(),
    };

    if (!isFirebaseConfigured) {
      setDemoStore((prev) => ({
        ...prev,
        alert_events: [alertDoc, ...prev.alert_events],
      }));
      return;
    }

    await setDoc(doc(db, 'alert_events', alertId), {
      ...alertDoc,
      created_at: serverTimestamp(),
    }).catch(() => {});

    if (SYNC_API_URL && auth?.currentUser) {
      try {
        const idToken = await auth.currentUser.getIdToken();
        const base = SYNC_API_URL.replace(/\/+$/, '');
        fetch(`${base}/api/v1/calls/${encodeURIComponent(callObj.call_id)}/assign-notify`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            target_uid: assignee.uid,
            ticket_no: ticketNo,
            customer_name: customerName,
            issue_description: callObj.issue_description || '',
          }),
        }).catch(() => {});
      } catch {
        // Optional FCM push dispatch
      }
    }
  }

  async function bookPublicCall(formData) {
    const ticketNo = generateCallTicketNo();
    const now = new Date();
    const callDate = formatDateOnly(now);
    const callTime = formatTimeOnly(now);
    const { device_categories, device_category } = normalizeCategories(formData);
    const assignee = formData.assigned_engineer_id
      ? resolvedUsers.find((u) => u.uid === formData.assigned_engineer_id)
      : null;
    const assignerName = userProfile?.name || userProfile?.email || '';
    const payload = {
      call_id: ticketNo,
      ticket_no: ticketNo,
      call_date: callDate,
      call_time: callTime,
      customer_name: formData.customer_name,
      customer_phone: formData.customer_phone,
      customer_address: formData.customer_address || '',
      device_category,
      device_categories,
      device_brand_model: formData.device_brand_model || '',
      issue_description: formData.issue_description,
      priority: 'medium',
      call_type: formData.call_type || 'in_store',
      status: assignee ? 'Assigned' : 'Pending',
      pending_reason: assignee
        ? ''
        : 'Booked via Public Website — awaiting dispatch',
      source: 'public_web',
      assigned_engineer_id: assignee ? assignee.uid : '',
      assigned_engineer_name: assignee ? assignee.name || assignee.email : '',
      ...(assignee
        ? {
            assigned_by_uid: userProfile?.uid || '',
            assigned_by_name: assignerName,
            assigned_at: now,
          }
        : {}),
      parts_used: [],
      sheets_synced: false,
      service_charge: 0,
      created_at: now,
      updated_at: now,
    };

    if (!isFirebaseConfigured) {
      setDemoStore((prev) => ({
        ...prev,
        daily_calls: [payload, ...prev.daily_calls],
      }));
      if (assignee) {
        void sendAssignedCallNotification(payload, assignee).catch(() => {});
      }
      void syncCallAndMark('NEW_CALL', payload).catch(() => {});
      return { ...payload, _syncResult: { ok: true, queued: true } };
    }

    await setDoc(doc(db, 'daily_calls', ticketNo), {
      ...payload,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });

    if (assignee) {
      void sendAssignedCallNotification(payload, assignee).catch(() => {});
    }

    void syncCallAndMark('NEW_CALL', {
      ...payload,
      created_at: formatTimestamp(now),
      updated_at: formatTimestamp(now),
    }).catch(() => {});

    return { ...payload, _syncResult: { ok: true, queued: true } };
  }

  async function assignCall(call, targetUid) {
    const assignee = targetUid
      ? resolvedUsers.find((u) => u.uid === targetUid) || null
      : null;
    const assignerName = userProfile?.name || userProfile?.email || 'Team Member';
    const nextStatus =
      assignee && (call.status === 'Pending' || call.status === 'Open')
        ? 'Assigned'
        : !assignee && call.status === 'Assigned'
          ? 'Pending'
          : call.status || 'Pending';

    const updates = {
      assigned_engineer_id: assignee ? assignee.uid : '',
      assigned_engineer_name: assignee ? assignee.name || assignee.email : '',
      assigned_by_uid: userProfile?.uid || '',
      assigned_by_name: assignerName,
      assigned_at: new Date(),
      status: nextStatus,
      ...(nextStatus === 'In Progress' || (assignee && call.pending_reason === 'Booked via Public Website — awaiting dispatch')
        ? { pending_reason: '' }
        : {}),
      updated_at: new Date(),
    };

    const todayStr = formatDateOnly(new Date());
    const plan = planStatusUpdateForDate(resolvedCalls, call, updates, todayStr);
    const targetCallId = plan.targetCallId;
    const syncAction = plan.isNewDayEntry ? 'NEW_CALL' : 'UPDATE_CALL_STATUS';

    if (!isFirebaseConfigured) {
      setDemoStore((prev) => ({
        ...prev,
        daily_calls: plan.isNewDayEntry
          ? [plan.targetPayload, ...prev.daily_calls]
          : prev.daily_calls.map((c) =>
              c.call_id === targetCallId ? { ...c, ...updates } : c
            ),
      }));
      if (assignee) {
        void sendAssignedCallNotification({ ...plan.targetPayload, call_id: targetCallId }, assignee).catch(() => {});
      }
      void syncCallAndMark(syncAction, { ...plan.targetPayload, call_id: targetCallId }).catch(() => {});
      return;
    }

    if (plan.isNewDayEntry) {
      await setDoc(
        doc(db, 'daily_calls', targetCallId),
        {
          ...plan.targetPayload,
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
        },
        { merge: true }
      );
    } else {
      await updateDoc(doc(db, 'daily_calls', targetCallId), {
        ...updates,
        assigned_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    }

    if (assignee) {
      void sendAssignedCallNotification({ ...plan.targetPayload, call_id: targetCallId }, assignee).catch(() => {});
    }

    void syncCallAndMark(syncAction, {
      ...plan.targetPayload,
      call_id: targetCallId,
      updated_at: formatTimestamp(new Date()),
    }).catch(() => {});
  }

  async function acknowledgeAlert(alertId) {
    if (!alertId) return;
    if (!isFirebaseConfigured) {
      setDemoStore((prev) => ({
        ...prev,
        alert_events: prev.alert_events.map((a) =>
          a.alert_id === alertId ? { ...a, acknowledged: true } : a
        ),
      }));
      return;
    }
    await updateDoc(doc(db, 'alert_events', alertId), {
      acknowledged: true,
      acknowledged_at: serverTimestamp(),
      acknowledged_by: userProfile?.uid || '',
    }).catch(() => {});
  }

  async function acknowledgeAllAssignedAlerts() {
    const unread = resolvedAlerts.filter(
      (a) =>
        a.event_type === 'CALL_ASSIGNED' &&
        a.target_uid === userProfile?.uid &&
        a.acknowledged !== true
    );
    await Promise.all(unread.map((a) => acknowledgeAlert(a.alert_id)));
  }

  function canManageUserRole(targetRole, targetUid = '') {
    const actorRole = userProfile?.role;
    if (targetUid === SUPER_ADMIN_UID) return false;
    if (targetUid && targetUid === userProfile?.uid) return false;
    if (actorRole === 'super_admin' || userProfile?.uid === SUPER_ADMIN_UID) {
      return targetRole === 'admin';
    }
    if (actorRole === 'admin' || actorRole === 'sub_admin') {
      return ['sub_admin', 'engineer'].includes(targetRole);
    }
    return false;
  }

  async function createOrUpdateUser(userInput) {
    const now = new Date();
    let uid = (userInput.uid || '').trim();
    const targetRole = userInput.role || 'engineer';
    const existingUser = uid ? resolvedUsers.find((u) => u.uid === uid) : null;

    if (!canManageUserRole(targetRole, uid)) {
      throw new Error(
        `Your role (${userProfile?.role}) is not authorized to assign or edit '${targetRole}'.`
      );
    }
    if (existingUser && !canManageUserRole(existingUser.role, uid)) {
      throw new Error(
        `Only Super Admin can modify an existing '${existingUser.role}' account.`
      );
    }

    const normalizedSpecs = Array.isArray(userInput.specialization)
      ? userInput.specialization
      : String(userInput.specialization || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

    // Prefer sync engine Admin SDK provisioning so orphaned Firebase Auth emails from prior deletes
    // are automatically cleaned up & re-synced instead of failing with auth/email-already-in-use.
    if (!uid && userInput.password && isFirebaseConfigured && SYNC_API_URL && auth?.currentUser) {
      try {
        const idToken = await auth.currentUser.getIdToken(true);
        const base = SYNC_API_URL.replace(/\/+$/, '');
        const res = await fetch(`${base}/api/v1/users`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            employee_code: userInput.employee_code || '',
            name: userInput.name,
            email: userInput.email.trim(),
            password: userInput.password,
            phone: userInput.phone || '',
            role: targetRole,
            status: userInput.status || 'active',
            department: userInput.department || 'Service',
            branch: userInput.branch || 'Main Branch',
            specialization: normalizedSpecs,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          let syncRes = null;
          if (isValidAppsScriptUrl(activeGasUrl) && data?.user) {
            syncRes = await postToAppsScript('SYNC_USER', {
              ...data.user,
              updated_at: formatTimestamp(now),
            }, activeGasUrl);
          }
          return { ...data.user, _syncResult: syncRes };
        }
        if ([400, 409].includes(res.status)) {
          const errBody = await res.json().catch(() => ({}));
          const apiErr = new Error(errBody.message || 'Unable to provision user account.');
          apiErr.isBackendClientError = true;
          throw apiErr;
        }
      } catch (err) {
        if (err?.isBackendClientError) {
          throw err;
        }
        // Sync engine unreachable or stale token/key; fall back to client Firebase SDK + Firestore rules
      }
    }

    // Create real Firebase Auth Email/Password user via a secondary app so current Super Admin / Admin stays logged in
    if (!uid && userInput.password && isFirebaseConfigured) {
      const secondaryApp = initializeApp(
        firebaseConfig,
        `orbis-creator-${Date.now()}`
      );
      const trimmedEmail = userInput.email.trim();
      try {
        const secondaryAuth = getAuth(secondaryApp);
        try {
          const cred = await createUserWithEmailAndPassword(
            secondaryAuth,
            trimmedEmail,
            userInput.password
          );
          uid = cred.user.uid;
        } catch (createErr) {
          if (createErr?.code === 'auth/email-already-in-use') {
            // Attempt automatic re-link if the employee's previous password was entered
            try {
              const existingCred = await signInWithEmailAndPassword(
                secondaryAuth,
                trimmedEmail,
                userInput.password
              );
              uid = existingCred.user.uid;
            } catch {
              const linkErr = new Error(
                'This email already exists in Firebase Authentication (from an earlier delete) with a different password. Enter their previous password to re-link automatically, send a Password Reset Email below, or delete the user in Firebase Console → Authentication → Users.'
              );
              linkErr.code = 'auth/email-already-in-use';
              throw linkErr;
            }
          } else {
            throw createErr;
          }
        }
        await signOut(secondaryAuth);
      } finally {
        await deleteApp(secondaryApp).catch(() => {});
      }
    }

    if (!uid) {
      uid = `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    }

    const payload = {
      uid,
      employee_code: userInput.employee_code || `ORB-${uid.slice(-4).toUpperCase()}`,
      name: userInput.name,
      email: userInput.email,
      phone: userInput.phone || '',
      role: targetRole,
      status: userInput.status || 'active',
      department: userInput.department || 'Service',
      branch: userInput.branch || 'Main Branch',
      specialization: normalizedSpecs,
      updated_at: now,
    };

    if (!isFirebaseConfigured) {
      setDemoStore((prev) => ({
        ...prev,
        users: prev.users.some((u) => u.uid === uid)
          ? prev.users.map((u) => (u.uid === uid ? { ...u, ...payload } : u))
          : [{ ...payload, created_at: now }, ...prev.users],
      }));
      void postToAppsScript(
        'SYNC_USER',
        { ...payload, updated_at: formatTimestamp(now) },
        activeGasUrl
      ).catch(() => {});
      return { ...payload, _syncResult: { ok: true, queued: true } };
    }

    await setDoc(
      doc(db, 'users', uid),
      {
        ...payload,
        created_at: userInput.created_at || serverTimestamp(),
        updated_at: serverTimestamp(),
      },
      { merge: true }
    );
    void postToAppsScript(
      'SYNC_USER',
      { ...payload, updated_at: formatTimestamp(now) },
      activeGasUrl
    ).catch(() => {});
    return { ...payload, _syncResult: { ok: true, queued: true } };
  }

  async function toggleUserStatus(user) {
    if (!canManageUserRole(user.role, user.uid)) {
      throw new Error(`Not authorized to revoke/grant access for '${user.role}'.`);
    }
    const nextStatus = user.status === 'active' ? 'disabled' : 'active';
    const now = new Date();
    if (!isFirebaseConfigured) {
      setDemoStore((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.uid === user.uid ? { ...u, status: nextStatus, updated_at: now } : u
        ),
      }));
      void postToAppsScript(
        'SYNC_USER',
        { ...user, status: nextStatus, updated_at: formatTimestamp(now) },
        activeGasUrl
      ).catch(() => {});
      return { ok: true, queued: true };
    }
    await updateDoc(doc(db, 'users', user.uid), {
      status: nextStatus,
      updated_at: serverTimestamp(),
    });
    void postToAppsScript(
      'SYNC_USER',
      { ...user, status: nextStatus, updated_at: formatTimestamp(now) },
      activeGasUrl
    ).catch(() => {});
    return { ok: true, queued: true };
  }

  async function removeUser(user) {
    if (!canManageUserRole(user.role, user.uid)) {
      throw new Error(`Not authorized to remove '${user.role}' account.`);
    }
    if (!isFirebaseConfigured) {
      setDemoStore((prev) => ({
        ...prev,
        users: prev.users.filter((u) => u.uid !== user.uid),
      }));
      void postToAppsScript(
        'DELETE_USER',
        { uid: user.uid, email: user.email },
        activeGasUrl
      ).catch(() => {});
      return { ok: true, queued: true };
    }

    let syncEngineDeleted = false;
    if (SYNC_API_URL && auth?.currentUser) {
      try {
        const idToken = await auth.currentUser.getIdToken(true);
        const base = SYNC_API_URL.replace(/\/+$/, '');
        const res = await fetch(`${base}/api/v1/users/${encodeURIComponent(user.uid)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (res.ok) {
          syncEngineDeleted = true;
        }
      } catch {
        // Sync engine unreachable or stale token/key; fall back to direct Firestore delete
      }
    }

    if (!syncEngineDeleted) {
      await deleteDoc(doc(db, 'users', user.uid));
    }

    void postToAppsScript(
      'DELETE_USER',
      { uid: user.uid, email: user.email },
      activeGasUrl
    ).catch(() => {});
    return { ok: true, queued: true };
  }

  async function syncAllUsersToSheet() {
    const serialized = resolvedUsers.map((u) => ({
      ...u,
      updated_at: u.updated_at ? formatTimestamp(u.updated_at) : formatTimestamp(new Date()),
    }));
    return postToAppsScript('SYNC_USERS_BATCH', { users: serialized }, activeGasUrl);
  }

  async function sendUserPasswordReset(email) {
    const trimmed = String(email || '').trim();
    if (!trimmed) {
      throw new Error('Enter the email address first.');
    }
    if (!isFirebaseConfigured || !auth) {
      return { ok: true, preview: true };
    }
    await sendPasswordResetEmail(auth, trimmed);
    return { ok: true };
  }

  async function createAdminCall(callInput) {
    const ticketNo = generateCallTicketNo();
    const now = new Date();
    const callDate = callInput.call_date || formatDateOnly(now);
    const callTime = callInput.call_time
      ? callInput.call_time.length === 5
        ? `${callInput.call_time}:00`
        : callInput.call_time
      : formatTimeOnly(now);
    const assignedUser = resolvedUsers.find((u) => u.uid === callInput.assigned_engineer_id);
    const { device_categories, device_category } = normalizeCategories(callInput);
    const payload = {
      call_id: ticketNo,
      ticket_no: ticketNo,
      call_date: callDate,
      call_time: callTime,
      customer_name: callInput.customer_name,
      customer_phone: callInput.customer_phone || '',
      customer_address: callInput.customer_address || '',
      device_category,
      device_categories,
      device_brand_model: callInput.device_brand_model || '',
      issue_description: callInput.issue_description,
      priority: callInput.priority || 'medium',
      call_type: callInput.call_type || 'onsite',
      status: callInput.status || 'Pending',
      pending_reason: callInput.pending_reason || '',
      source: 'admin_portal',
      assigned_engineer_id: callInput.assigned_engineer_id || '',
      assigned_engineer_name: assignedUser?.name || callInput.assigned_engineer_name || '',
      parts_used: [],
      sheets_synced: false,
      created_at: now,
      updated_at: now,
    };

    if (!isFirebaseConfigured) {
      setDemoStore((prev) => ({
        ...prev,
        daily_calls: [payload, ...prev.daily_calls],
      }));
      void syncCallAndMark('NEW_CALL', payload).catch(() => {});
      return { ...payload, _syncResult: { ok: true, queued: true } };
    }

    await setDoc(doc(db, 'daily_calls', ticketNo), {
      ...payload,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
    void syncCallAndMark('NEW_CALL', {
      ...payload,
      created_at: `${callDate} ${callTime}`,
      updated_at: formatTimestamp(now),
    }).catch(() => {});
    return { ...payload, _syncResult: { ok: true, queued: true } };
  }

  async function updateCallAssignmentAndStatus(callId, updates) {
    const existing = resolvedCalls.find((c) => c.call_id === callId) || { call_id: callId };
    const assignedUser = resolvedUsers.find((u) => u.uid === updates.assigned_engineer_id);
    const mergedUpdates = {
      ...updates,
      ...(updates.assigned_engineer_id !== undefined
        ? { assigned_engineer_name: assignedUser?.name || updates.assigned_engineer_name || '' }
        : {}),
      updated_at: new Date(),
    };

    const todayStr = formatDateOnly(new Date());
    const plan = planStatusUpdateForDate(resolvedCalls, existing, mergedUpdates, todayStr);
    const targetCallId = plan.targetCallId;
    const syncAction =
      plan.targetPayload.status === 'Completed'
        ? 'COMPLETE_CALL'
        : plan.isNewDayEntry
          ? 'NEW_CALL'
          : 'UPDATE_CALL_STATUS';

    if (!isFirebaseConfigured) {
      setDemoStore((prev) => ({
        ...prev,
        daily_calls: plan.isNewDayEntry
          ? [plan.targetPayload, ...prev.daily_calls]
          : prev.daily_calls.map((c) =>
              c.call_id === targetCallId ? { ...c, ...mergedUpdates } : c
            ),
      }));
      syncCallAndMark(syncAction, { ...plan.targetPayload, call_id: targetCallId });
      return;
    }

    if (plan.isNewDayEntry) {
      await setDoc(
        doc(db, 'daily_calls', targetCallId),
        {
          ...plan.targetPayload,
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
        },
        { merge: true }
      );
    } else {
      await updateDoc(doc(db, 'daily_calls', targetCallId), {
        ...mergedUpdates,
        updated_at: serverTimestamp(),
      });
    }
    void syncCallAndMark(syncAction, { ...plan.targetPayload, call_id: targetCallId }).catch(() => {});
    if (
      assignedUser &&
      assignedUser.uid !== existing.assigned_engineer_id
    ) {
      void sendAssignedCallNotification(
        { ...existing, ...plan.targetPayload, call_id: targetCallId },
        assignedUser
      ).catch(() => {});
    }
  }

  async function updateOwnAssignedJobStatus(call, { status, pending_reason = '', resolution_notes = '' }) {
    if (!userProfile?.uid || call.assigned_engineer_id !== userProfile.uid) {
      throw new Error('Only the assigned engineer can update this job status.');
    }
    if (status === 'Pending' && !String(pending_reason || '').trim()) {
      throw new Error('Please enter a pending reason before marking as Pending.');
    }
    await updateCallAssignmentAndStatus(call.call_id, {
      status,
      pending_reason: status === 'Pending' ? String(pending_reason).trim() : '',
      ...(resolution_notes ? { resolution_notes: String(resolution_notes).trim() } : {}),
    });
  }

  function parseIstCompletionTimestamp(dateStr, timeStr, fallbackDate) {
    const dMatch = String(dateStr || '').trim().match(/^(\d{2})-(\d{2})-(\d{4})$/);
    if (!dMatch) return fallbackDate;
    const tMatch = String(timeStr || '').trim().match(/^(\d{2}):(\d{2})(?::(\d{2}))?$/);
    const hh = tMatch ? tMatch[1] : '12';
    const mm = tMatch ? tMatch[2] : '00';
    const ss = tMatch?.[3] || '00';
    const parsed = new Date(`${dMatch[3]}-${dMatch[2]}-${dMatch[1]}T${hh}:${mm}:${ss}+05:30`);
    return Number.isNaN(parsed.getTime()) ? fallbackDate : parsed;
  }

  async function completeCallWithDetails(callOrId, details = {}) {
    const callIdInput = typeof callOrId === 'string' ? callOrId : callOrId?.call_id;
    const existing =
      resolvedCalls.find((c) => c.call_id === callIdInput) ||
      (typeof callOrId === 'object' ? callOrId : null);
    if (!existing) {
      throw new Error('Service call record not found.');
    }

    const canAdminComplete = ['admin', 'sub_admin'].includes(userProfile?.role);
    const isAssignedEngineer =
      userProfile?.uid && existing.assigned_engineer_id === userProfile.uid;
    if (!canAdminComplete && !isAssignedEngineer) {
      throw new Error('Only the assigned engineer or admin staff can complete this job.');
    }

    const now = new Date();
    const todayStr = formatDateOnly(now);
    const completedDate =
      formatDateOnly(details.completed_date) || formatDateOnly(now);
    const completedTime =
      formatTimeOnly(details.completed_time) || formatTimeOnly(now);
    const completedAt = parseIstCompletionTimestamp(completedDate, completedTime, now);

    const rawParts = Array.isArray(details.parts_replaced) ? details.parts_replaced : [];
    const normalizedParts = rawParts
      .filter((p) => p && String(p.part_name || '').trim())
      .map((p) => ({
        part_name: String(p.part_name || '').trim(),
        material_number: String(p.material_number || '').trim(),
        replaced_part_serial: String(
          p.replaced_part_serial || p.serial_number || ''
        ).trim(),
        old_part_serial: String(p.old_part_serial || 'N/A').trim() || 'N/A',
        quantity: Math.max(1, Number(p.quantity || 1)),
      }));

    const partsUsedForCall = normalizedParts.map((p) => ({
      part_name: p.part_name,
      material_number: p.material_number,
      serial_number: p.replaced_part_serial,
      old_part_serial: p.old_part_serial,
      quantity: p.quantity,
    }));

    const engineerId =
      existing.assigned_engineer_id || userProfile?.uid || '';
    const engineerName =
      existing.assigned_engineer_name ||
      userProfile?.name ||
      userProfile?.email ||
      'Engineer';
    const resolutionNotes = String(details.resolution_notes || '').trim();
    const diagnosis = String(details.diagnosis || '').trim();
    const deviceSerialNo = String(
      details.device_serial_no ?? existing.device_serial_no ?? ''
    ).trim();
    const warrantyCovered = Boolean(details.warranty_covered);

    const callUpdates = {
      status: 'Completed',
      pending_reason: '',
      diagnosis,
      device_serial_no: deviceSerialNo,
      resolution_notes: resolutionNotes,
      warranty_covered: warrantyCovered,
      parts_used: partsUsedForCall,
      parts_replaced: normalizedParts,
      completed_date: completedDate,
      completed_time: completedTime,
      completed_at: completedAt,
      updated_at: now,
    };

    const plan = planStatusUpdateForDate(resolvedCalls, existing, callUpdates, todayStr);
    const targetCallId = plan.targetCallId;
    const techLogId = `tech_${targetCallId}_${now.getTime()}`;

    const techLogPayload = {
      tech_log_id: techLogId,
      call_id: targetCallId,
      ticket_no: plan.targetPayload.ticket_no || targetCallId,
      engineer_id: engineerId,
      engineer_name: engineerName,
      device_category: plan.targetPayload.device_category || '',
      device_serial_no: deviceSerialNo,
      diagnosis,
      action_taken: resolutionNotes,
      parts_replaced: normalizedParts,
      warranty_covered: warrantyCovered,
      completed_date: completedDate,
      completed_time: completedTime,
      completed_at: completedAt,
      logged_at: completedAt,
      created_at: now,
      updated_at: now,
    };

    if (!isFirebaseConfigured) {
      setDemoStore((prev) => ({
        ...prev,
        service_tech_logs: [techLogPayload, ...prev.service_tech_logs],
        daily_calls: plan.isNewDayEntry
          ? [plan.targetPayload, ...prev.daily_calls]
          : prev.daily_calls.map((c) =>
              c.call_id === targetCallId ? { ...c, ...callUpdates } : c
            ),
      }));
    } else {
      const callRef = doc(db, 'daily_calls', targetCallId);
      const batch = writeBatch(db);
      batch.set(doc(db, 'service_tech_logs', techLogId), {
        ...techLogPayload,
        completed_at: completedAt,
        logged_at: completedAt,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
      if (plan.isNewDayEntry) {
        batch.set(callRef, {
          ...plan.targetPayload,
          completed_at: completedAt,
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
        });
      } else {
        batch.set(
          callRef,
          {
            ...callUpdates,
            completed_at: completedAt,
            updated_at: serverTimestamp(),
          },
          { merge: true }
        );
      }
      await batch.commit();
    }

    void syncCallAndMark('COMPLETE_CALL', {
      ...plan.targetPayload,
      call_id: targetCallId,
      tech_log_id: techLogId,
      engineer_id: engineerId,
      engineer_name: engineerName,
      device_serial_no: deviceSerialNo,
      diagnosis,
      action_taken: resolutionNotes,
      resolution_notes: resolutionNotes,
      parts_replaced: normalizedParts,
      parts_used: partsUsedForCall,
      warranty_covered: warrantyCovered,
      completed_date: completedDate,
      completed_time: completedTime,
      completed_at: formatTimestamp(completedAt),
      logged_at: formatTimestamp(completedAt),
    }).catch(() => {});

    return {
      call_id: targetCallId,
      tech_log_id: techLogId,
      completed_date: completedDate,
      completed_time: completedTime,
      parts_replaced: normalizedParts,
      syncRes: { ok: true, queued: true },
    };
  }

  async function saveOfficeSettings(nextSettings) {
    const merged = {
      ...officeSettings,
      ...nextSettings,
      office_name: sanitizeOfficeName(nextSettings?.office_name ?? officeSettings.office_name),
      updated_at: new Date(),
    };
    setOfficeSettings(merged);
    if (isFirebaseConfigured && db) {
      await Promise.all([
        setDoc(
          doc(db, 'office_settings', 'config'),
          { ...merged, updated_at: serverTimestamp() },
          { merge: true }
        ),
        setDoc(
          doc(db, 'office_settings', 'public_sync'),
          {
            gas_webhook_url: merged.gas_webhook_url || '',
            office_name: merged.office_name || 'Orbis Infosys',
            updated_at: serverTimestamp(),
          },
          { merge: true }
        ),
      ]);
    }
    return merged;
  }

  async function saveNotificationTemplate(templateId, bodyTemplate, title) {
    const current = templates[templateId] || { template_id: templateId };
    const updated = {
      ...current,
      template_id: templateId,
      title: title ?? current.title ?? templateId,
      body_template: bodyTemplate,
      updated_at: new Date(),
    };
    const nextMap = { ...templates, [templateId]: updated };
    setTemplates(nextMap);

    if (isFirebaseConfigured && db) {
      await setDoc(
        doc(db, 'notification_templates', templateId),
        { ...updated, updated_at: serverTimestamp() },
        { merge: true }
      );
    }
    void postToAppsScript('SYNC_TEMPLATES', { templates: nextMap }, activeGasUrl).catch(() => {});
    return updated;
  }

  async function triggerMonthlyAttendanceRollup(monthKey) {
    return postToAppsScript(
      'RECALCULATE_MONTHLY_ATTENDANCE',
      { month_key: monthKey || getCurrentMonthKey() },
      activeGasUrl
    );
  }

  async function testGoogleSheetConnection(webhookUrlOverride = '') {
    return testAppsScriptConnection(webhookUrlOverride || activeGasUrl);
  }

  async function punchInOfficeWifi({
    wifi_verified = false,
    wifi_ssid = '',
    wifi_bssid = '',
    office_public_ip = '',
    geofence_verified = false,
    distance_meters = null,
    location = {},
  } = {}) {
    if (!userProfile?.uid || userProfile.status !== 'active') {
      throw new Error('Active user login required to punch attendance.');
    }
    if (!wifi_verified && !geofence_verified) {
      throw new Error(
        'Office Wi-Fi verification is required to Punch In. Connect to the Office Wi-Fi and retry.'
      );
    }

    const now = new Date();
    const dateStr = formatDateOnly(now);
    const monthKey = getCurrentMonthKey();
    const logId = `${userProfile.uid}_${dateStr}`;
    const existing = resolvedAttendanceLogs.find(
      (l) =>
        l.log_id === logId ||
        (l.engineer_id === userProfile.uid &&
          (l.date || formatDateOnly(l.check_in_at)) === dateStr)
    );
    if (existing?.check_in_at) {
      throw new Error('You have already punched in today.');
    }

    const { isLate, lateMinutes } = evaluateLateArrivalIst(
      now,
      officeSettings.shift_start,
      officeSettings.late_grace_minutes
    );

    const payload = {
      log_id: logId,
      engineer_id: userProfile.uid,
      engineer_name: userProfile.name || userProfile.email || 'Staff',
      employee_code: userProfile.employee_code || '',
      role: userProfile.role || 'engineer',
      date: dateStr,
      month_key: monthKey,
      check_in_at: now,
      check_out_at: null,
      working_hours: 0,
      is_late: isLate,
      late_minutes: lateMinutes,
      status: isLate ? 'late' : 'present',
      wifi_verified: Boolean(wifi_verified),
      wifi_ssid: wifi_ssid || officeSettings.wifi_ssid || '',
      wifi_bssid: wifi_bssid || '',
      office_public_ip: office_public_ip || '',
      geofence_verified: Boolean(geofence_verified),
      distance_meters: distance_meters ?? null,
      check_in_location: location || {},
      source: 'web_wifi_punch',
      created_at: now,
      updated_at: now,
    };

    if (!isFirebaseConfigured) {
      setDemoStore((prev) => ({
        ...prev,
        attendance_logs: [payload, ...prev.attendance_logs],
      }));
      postToAppsScript('LOG_ATTENDANCE', {
        ...payload,
        check_in_at: formatTimestamp(now),
      }, activeGasUrl).then((res) => {
        if (res?.ok) {
          setDemoStore((prev) => ({
            ...prev,
            attendance_logs: prev.attendance_logs.map((l) =>
              l.log_id === logId ? { ...l, sheets_synced: true } : l
            ),
          }));
        }
      });
      return payload;
    }

    await setDoc(
      doc(db, 'attendance_logs', logId),
      {
        ...payload,
        check_in_at: serverTimestamp(),
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      },
      { merge: true }
    );

    autoSyncedAttKeysRef.current.add(`${logId}::false`);
    void postToAppsScript(
      'LOG_ATTENDANCE',
      {
        ...payload,
        check_in_at: formatTimestamp(now),
        created_at: formatTimestamp(now),
        updated_at: formatTimestamp(now),
      },
      activeGasUrl
    )
      .then((attSync) => {
        if (attSync?.ok) {
          updateDoc(doc(db, 'attendance_logs', logId), { sheets_synced: true }).catch(() => {});
        }
      })
      .catch(() => {});

    return payload;
  }

  async function punchOutOfficeWifi({
    wifi_verified = false,
    wifi_ssid = '',
    office_public_ip = '',
    geofence_verified = false,
  } = {}) {
    if (!userProfile?.uid || userProfile.status !== 'active') {
      throw new Error('Active user login required to punch out.');
    }
    if (!wifi_verified && !geofence_verified) {
      throw new Error(
        'Office Wi-Fi verification is required to Punch Out. Connect to the Office Wi-Fi and retry.'
      );
    }

    const now = new Date();
    const dateStr = formatDateOnly(now);
    const logId = `${userProfile.uid}_${dateStr}`;
    const existing = resolvedAttendanceLogs.find(
      (l) =>
        l.log_id === logId ||
        (l.engineer_id === userProfile.uid &&
          (l.date || formatDateOnly(l.check_in_at)) === dateStr)
    );
    if (!existing) {
      throw new Error('Please Punch In first before Punching Out.');
    }
    if (existing.check_out_at) {
      throw new Error('You have already punched out today.');
    }

    const checkInDate = toDate(existing.check_in_at) || now;
    const workingHours = Math.max(
      0,
      Math.round(((now.getTime() - checkInDate.getTime()) / 3600000) * 100) / 100
    );

    if (!isFirebaseConfigured) {
      setDemoStore((prev) => ({
        ...prev,
        attendance_logs: prev.attendance_logs.map((l) =>
          l.log_id === existing.log_id
            ? {
                ...l,
                check_out_at: now,
                working_hours: workingHours,
                out_wifi_verified: Boolean(wifi_verified),
                updated_at: now,
              }
            : l
        ),
      }));
      postToAppsScript(
        'LOG_ATTENDANCE',
        {
          ...existing,
          check_in_at: formatTimestamp(checkInDate),
          check_out_at: formatTimestamp(now),
          working_hours: workingHours,
        },
        activeGasUrl
      );
      return { ...existing, check_out_at: now, working_hours: workingHours };
    }

    await updateDoc(doc(db, 'attendance_logs', existing.log_id), {
      check_out_at: serverTimestamp(),
      working_hours: workingHours,
      out_wifi_verified: Boolean(wifi_verified),
      out_wifi_ssid: wifi_ssid || officeSettings.wifi_ssid || '',
      out_office_public_ip: office_public_ip || '',
      updated_at: serverTimestamp(),
    });

    autoSyncedAttKeysRef.current.add(`${existing.log_id}::true`);
    void postToAppsScript(
      'LOG_ATTENDANCE',
      {
        ...existing,
        check_in_at: formatTimestamp(checkInDate),
        check_out_at: formatTimestamp(now),
        working_hours: workingHours,
        updated_at: formatTimestamp(now),
      },
      activeGasUrl
    )
      .then((outSync) => {
        if (outSync?.ok) {
          updateDoc(doc(db, 'attendance_logs', existing.log_id), {
            sheets_synced: true,
            sheets_synced_out: true,
          }).catch(() => {});
        }
      })
      .catch(() => {});

    return { ...existing, check_out_at: now, working_hours: workingHours };
  }

  const assignedNotifications = resolvedAlerts
    .filter(
      (a) =>
        a.event_type === 'CALL_ASSIGNED' &&
        a.target_uid === userProfile?.uid &&
        a.acknowledged !== true
    )
    .sort((a, b) => {
      const ta = toDate(a.created_at)?.getTime() || 0;
      const tb = toDate(b.created_at)?.getTime() || 0;
      return tb - ta;
    });

  const value = {
    isFirebaseConfigured,
    gasConfigured: isValidAppsScriptUrl(activeGasUrl),
    authUser,
    userProfile,
    isAuthenticated: isFirebaseConfigured ? Boolean(authUser && userProfile) : demoSignedIn,
    authLoading,
    authError,
    users: resolvedUsers,
    calls: resolvedCalls,
    techLogs: resolvedTechLogs,
    attendanceLogs: resolvedAttendanceLogs,
    alerts: resolvedAlerts,
    assignedNotifications,
    templates,
    officeSettings,
    login,
    logout,
    bookPublicCall,
    assignCall,
    acknowledgeAlert,
    acknowledgeAllAssignedAlerts,
    canManageUserRole,
    createOrUpdateUser,
    toggleUserStatus,
    removeUser,
    syncAllUsersToSheet,
    sendUserPasswordReset,
    createAdminCall,
    updateCallAssignmentAndStatus,
    updateOwnAssignedJobStatus,
    completeCallWithDetails,
    syncAllCallsToSheet,
    syncAllDataToSheet,
    saveOfficeSettings,
    saveNotificationTemplate,
    triggerMonthlyAttendanceRollup,
    testGoogleSheetConnection,
    punchInOfficeWifi,
    punchOutOfficeWifi,
  };

  return <OrbisDataContext.Provider value={value}>{children}</OrbisDataContext.Provider>;
}
