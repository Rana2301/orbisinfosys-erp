import { GAS_WEBHOOK_URL } from './firebase.js';

export function isValidAppsScriptUrl(url) {
  return /^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec/i.test(
    String(url || '').trim()
  );
}

export function isSpreadsheetEditUrl(url) {
  return /docs\.google\.com\/spreadsheets\//i.test(String(url || '').trim());
}

const preferNoCorsUrls = new Set();

/**
 * Posts an action payload to the Google Apps Script Web App (/exec) URL,
 * with automatic `no-cors` fallback and per-session fast-path caching for 302 redirects.
 */
export async function postToAppsScript(action, payload, webhookUrlOverride = '') {
  const rawUrl = String(webhookUrlOverride || GAS_WEBHOOK_URL || '').trim();

  if (isValidAppsScriptUrl(rawUrl)) {
    const bodyStr = JSON.stringify({ action, payload });
    const canKeepalive = typeof window !== 'undefined' && bodyStr.length < 60000;

    async function sendNoCors() {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 8000) : null;
      try {
        await fetch(rawUrl, {
          method: 'POST',
          mode: 'no-cors',
          keepalive: canKeepalive,
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: bodyStr,
          ...(controller ? { signal: controller.signal } : {}),
        });
        return { ok: true, opaque: true };
      } catch (noCorsErr) {
        return { ok: false, error: noCorsErr.message, message: noCorsErr.message };
      } finally {
        if (timer) clearTimeout(timer);
      }
    }

    if (typeof window !== 'undefined' && preferNoCorsUrls.has(rawUrl)) {
      return sendNoCors();
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 8000) : null;
    try {
      const response = await fetch(rawUrl, {
        method: 'POST',
        keepalive: canKeepalive,
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: bodyStr,
        ...(controller ? { signal: controller.signal } : {}),
      });
      if (!response.ok) {
        return {
          ok: false,
          status: response.status,
          message: `Google Apps Script returned HTTP ${response.status}.`,
        };
      }
      const parsed = await response.json().catch(() => ({ ok: true }));
      return parsed?.ok === false
        ? parsed
        : { ok: true, ...parsed };
    } catch {
      // Apps Script 302 redirects trigger opaque CORS read blocks even when doPost succeeds;
      // remember for this session so subsequent calls run in a single fast no-cors POST.
      if (typeof window !== 'undefined') {
        preferNoCorsUrls.add(rawUrl);
      }
      return sendNoCors();
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  if (isSpreadsheetEditUrl(rawUrl)) {
    return {
      ok: false,
      skipped: true,
      reason: 'INVALID_SPREADSHEET_URL',
      message:
        'A Google Sheet link (docs.google.com) was entered instead of a deployed Google Apps Script Web App URL (https://script.google.com/macros/s/.../exec).',
    };
  }

  return {
    ok: false,
    skipped: true,
    reason: 'GAS_WEBHOOK_URL_NOT_SET',
    message:
      'Google Apps Script Web App URL (/exec) is not configured yet in Automation Hub or .env.',
  };
}

/**
 * Verifies live connectivity to the deployed Google Apps Script Web App (/exec).
 */
export async function testAppsScriptConnection(webhookUrlOverride = '') {
  return postToAppsScript('PING', {}, webhookUrlOverride);
}
