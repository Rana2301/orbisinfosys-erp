import { formatDateOnly, formatTimeOnly } from './time.js';

const ROLLOVER_ACTIVE_STATUSES = new Set([
  'Pending',
  'Open',
  'Assigned',
  'Pending Parts',
  'In Progress',
]);

function resolveCarriedForwardStatus(status) {
  if (status === 'In Progress') return 'In Progress';
  if (status === 'Assigned') return 'Assigned';
  if (status === 'Pending Parts') return 'Pending Parts';
  return 'Pending';
}

/**
 * Converts DD-MM-YYYY into lexicographically sortable YYYY-MM-DD.
 */
export function dateSortKey(ddMmYyyy) {
  const match = String(ddMmYyyy || '').trim().match(/^(\d{2})-(\d{2})-(\d{4})$/);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : '0000-00-00';
}

export function getCallRootId(call = {}) {
  return String(call.root_call_id || call.ticket_no || call.call_id || '').trim();
}

export function buildDailyCallDocId(rootId, dateStr) {
  return `${rootId}__${dateStr}`;
}

/**
 * Resolves the effective HH:mm:ss time used for strict Date -> Time stack sorting.
 * Rolled-over calls from earlier days start the new day at 00:00:00 so any call
 * newly added today always sits above carried-forward calls on top of the stack.
 */
export function resolveCallTimeForDateSort(call = {}) {
  const rawTime =
    call.call_time || formatTimeOnly(call.created_at || call.updated_at) || '00:00:00';
  const trimmed = String(rawTime).trim();
  const normalizedTime = /^\d{2}:\d{2}$/.test(trimmed)
    ? `${trimmed}:00`
    : trimmed || '00:00:00';

  if (call.carried_from_date && !call.original_call_time && normalizedTime !== '00:00:00') {
    return '00:00:00';
  }
  return normalizedTime;
}

export function buildCarriedForwardCallDoc(sourceCall, targetDateStr, resolvedSourceDate = '') {
  const rootId = getCallRootId(sourceCall);
  const sourceDate = sourceCall.call_date || resolvedSourceDate || '';
  const targetCallId = buildDailyCallDocId(rootId, targetDateStr);
  const carriedStatus = resolveCarriedForwardStatus(sourceCall.status);
  const originalCallTime =
    sourceCall.original_call_time ||
    sourceCall.call_time ||
    formatTimeOnly(sourceCall.created_at || sourceCall.updated_at) ||
    '';

  return {
    call_id: targetCallId,
    ticket_no: sourceCall.ticket_no || rootId,
    root_call_id: rootId,
    carried_from_date: sourceDate,
    original_call_time: originalCallTime,
    call_date: targetDateStr,
    call_time: '00:00:00',
    customer_name: sourceCall.customer_name || '',
    customer_phone: sourceCall.customer_phone || '',
    customer_address: sourceCall.customer_address || '',
    device_category: sourceCall.device_category || 'Computer',
    device_categories: Array.isArray(sourceCall.device_categories)
      ? sourceCall.device_categories
      : String(sourceCall.device_category || 'Computer')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
    device_brand_model: sourceCall.device_brand_model || '',
    issue_description: sourceCall.issue_description || '',
    priority: sourceCall.priority || 'medium',
    call_type: sourceCall.call_type || 'in_store',
    status: carriedStatus,
    pending_reason:
      carriedStatus === 'In Progress'
        ? ''
        : sourceCall.pending_reason || (sourceDate ? `Carried forward from ${sourceDate}` : ''),
    source: sourceCall.source || 'public_web',
    assigned_engineer_id: sourceCall.assigned_engineer_id || '',
    assigned_engineer_name: sourceCall.assigned_engineer_name || '',
    ...(sourceCall.assigned_by_uid ? { assigned_by_uid: sourceCall.assigned_by_uid } : {}),
    ...(sourceCall.assigned_by_name ? { assigned_by_name: sourceCall.assigned_by_name } : {}),
    parts_used: [],
    sheets_synced: false,
    service_charge: 0,
  };
}

/**
 * Finds pending/assigned/in-progress calls from earlier days that do not yet have an entry for todayStr.
 */
export function findPendingRollovers(calls = [], todayStr, fallbackDateFn = null) {
  const todayKey = dateSortKey(todayStr);
  if (todayKey === '0000-00-00') return [];

  const groups = new Map();
  for (const call of calls) {
    const rootId = getCallRootId(call);
    if (!rootId) continue;
    if (!groups.has(rootId)) groups.set(rootId, []);
    groups.get(rootId).push(call);
  }

  const resolveDate = (c) =>
    c.call_date || (typeof fallbackDateFn === 'function' ? fallbackDateFn(c) : '') || '';

  const rollovers = [];
  for (const items of groups.values()) {
    const hasTodayOrFuture = items.some(
      (c) => dateSortKey(resolveDate(c)) >= todayKey
    );
    if (hasTodayOrFuture) continue;

    const sorted = [...items].sort((a, b) => {
      const ka = `${dateSortKey(resolveDate(a))} ${a.call_time || '00:00:00'}`;
      const kb = `${dateSortKey(resolveDate(b))} ${b.call_time || '00:00:00'}`;
      return kb.localeCompare(ka);
    });
    const latest = sorted[0];
    if (!latest) continue;

    const latestDate = resolveDate(latest);
    const latestKey = dateSortKey(latestDate);
    if (latestKey === '0000-00-00' || latestKey >= todayKey) continue;
    if (!ROLLOVER_ACTIVE_STATUSES.has(latest.status || 'Pending')) continue;

    rollovers.push({
      sourceCall: latest,
      rolledOverCall: buildCarriedForwardCallDoc(latest, todayStr, latestDate),
    });
  }

  return rollovers;
}

/**
 * Plans a status update so completing or updating a call on todayStr never mutates
 * a previous calendar day's Pending record.
 */
export function planStatusUpdateForDate(calls = [], existingCall, updates = {}, todayStr) {
  const todayKey = dateSortKey(todayStr);
  const existingKey = dateSortKey(existingCall?.call_date);

  if (existingCall && existingKey !== '0000-00-00' && todayKey !== '0000-00-00' && existingKey < todayKey) {
    const rootId = getCallRootId(existingCall);
    const existingToday = calls.find(
      (c) => getCallRootId(c) === rootId && c.call_date === todayStr
    );

    if (existingToday) {
      return {
        targetCallId: existingToday.call_id,
        isNewDayEntry: false,
        targetPayload: { ...existingToday, ...updates },
      };
    }

    const carriedDoc = buildCarriedForwardCallDoc(existingCall, todayStr);
    return {
      targetCallId: carriedDoc.call_id,
      isNewDayEntry: true,
      targetPayload: { ...carriedDoc, ...updates },
    };
  }

  return {
    targetCallId: existingCall.call_id,
    isNewDayEntry: false,
    targetPayload: { ...existingCall, ...updates },
  };
}

/**
 * Deduplicates carried-forward call chains by root call ID, retaining the latest
 * date/time record so UI counters and active lists count each job once across days.
 */
export function deduplicateCallsByRoot(calls = []) {
  const byRoot = new Map();
  for (const call of calls) {
    const rootId = getCallRootId(call);
    if (!rootId) continue;
    const callDate =
      call._callDate ||
      call.call_date ||
      formatDateOnly(call.created_at || call.updated_at);
    const callTime =
      call._callTime ||
      call.call_time ||
      formatTimeOnly(call.created_at || call.updated_at) ||
      '00:00:00';
    const sortKey = `${dateSortKey(callDate)} ${callTime}`;
    const existing = byRoot.get(rootId);
    if (!existing || sortKey > existing._sortKey) {
      byRoot.set(rootId, { call, _sortKey: sortKey });
    }
  }
  return Array.from(byRoot.values()).map((entry) => entry.call);
}
