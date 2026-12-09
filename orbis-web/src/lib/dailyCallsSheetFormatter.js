import { dateSortKey, resolveCallTimeForDateSort } from './callRollover.js';
import { formatDateOnly, formatTimestamp } from './time.js';

export const DATE_BANNER_PREFIX = '📅 DATE: ';

export const DAILY_CALL_SHEET_HEADERS = Object.freeze([
  'Call ID',
  'Ticket No',
  'Call Date',
  'Call Time',
  'Customer Name',
  'Phone',
  'Site Address',
  'Device Category',
  'Brand & Model',
  'Visit Type',
  'Issue Description',
  'Assigned Engineer',
  'Status',
  'Pending Reason',
  'Resolution Notes',
  'Completed Date',
  'Completed Time',
  'Parts Replaced',
  'Updated At',
]);

function weekdayLabel(ddMmYyyy) {
  const match = String(ddMmYyyy || '').trim().match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (!match) return '';
  const d = new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return days[d.getDay()] || '';
}

function visitTypeLabel(callType) {
  if (callType === 'onsite' || callType === 'Onsite Visit') return 'Onsite Visit';
  if (callType === 'amc' || callType === 'AMC Contract') return 'AMC Contract';
  return 'In-Store';
}

function resolveSheetPendingReason(item = {}) {
  const reason = String(item.pending_reason || '');
  if (
    item.carried_from_date &&
    (!reason || reason.startsWith('Carried forward from '))
  ) {
    const orig = item.original_call_time ? ` (${item.original_call_time})` : '';
    return `Moved from ${item.carried_from_date}${orig}`;
  }
  return reason;
}

export function formatPartsSummary(call = {}) {
  const parts = Array.isArray(call.parts_replaced) && call.parts_replaced.length > 0
    ? call.parts_replaced
    : Array.isArray(call.parts_used)
      ? call.parts_used
      : [];

  if (parts.length === 0) {
    return String(call.parts_replaced_summary || '');
  }

  return parts
    .map((p) => {
      const serial = p.replaced_part_serial || p.serial_number || '';
      return `${p.part_name || 'Part'} x${p.quantity || 1}${serial ? ` (S/N: ${serial})` : ''}`;
    })
    .join('; ');
}

/**
 * Stack (LIFO) ordering strictly by Call Date (desc) then Call Time (desc):
 * newest date & newest call time are always placed at the TOP.
 */
export function sortCallsStackOrderForSheet(calls = []) {
  return calls
    .map((call, idx) => ({ call, idx }))
    .sort((a, b) => {
      const dateA = a.call.call_date || formatDateOnly(a.call.created_at || a.call.updated_at);
      const dateB = b.call.call_date || formatDateOnly(b.call.created_at || b.call.updated_at);
      const timeA = resolveCallTimeForDateSort(a.call);
      const timeB = resolveCallTimeForDateSort(b.call);
      const keyA = `${dateSortKey(dateA)} ${timeA}`;
      const keyB = `${dateSortKey(dateB)} ${timeB}`;
      const cmp = keyB.localeCompare(keyA);
      if (cmp !== 0) return cmp;
      return a.idx - b.idx;
    })
    .map((entry) => entry.call);
}

export const sortCallsChronologicallyForSheet = sortCallsStackOrderForSheet;

/**
 * Formats calls in Stack (LIFO) date-wise order:
 *  - Newest date & newest call sit at the top
 *  - Each day starts with a readable Date Category summary row
 *  - Exactly 1 blank row separates each day from the next day
 */
export function buildDateWiseDailyCallsRows(calls = []) {
  const sorted = sortCallsStackOrderForSheet(calls);
  const groups = new Map();

  for (const call of sorted) {
    const callDate = call.call_date || formatDateOnly(call.created_at || call.updated_at) || 'Undated';
    if (!groups.has(callDate)) groups.set(callDate, []);
    groups.get(callDate).push(call);
  }

  const rows = [];
  let groupIndex = 0;

  for (const [dateStr, items] of groups.entries()) {
    if (groupIndex > 0) {
      rows.push(new Array(DAILY_CALL_SHEET_HEADERS.length).fill(''));
    }

    let pending = 0;
    let inProgress = 0;
    let completed = 0;
    const catCounts = new Map();

    for (const item of items) {
      if (item.status === 'Completed') completed += 1;
      else if (item.status === 'In Progress') inProgress += 1;
      else pending += 1;

      const cats = Array.isArray(item.device_categories) && item.device_categories.length > 0
        ? item.device_categories
        : String(item.device_category || 'Service').split(',');
      for (const rawCat of cats) {
        const cat = String(rawCat || '').trim();
        if (!cat) continue;
        catCounts.set(cat, (catCounts.get(cat) || 0) + 1);
      }
    }

    const catSummary = Array.from(catCounts.entries())
      .map(([name, count]) => `${name} (${count})`)
      .join(', ');
    const weekday = weekdayLabel(dateStr);
    const bannerRow = new Array(DAILY_CALL_SHEET_HEADERS.length).fill('');
    bannerRow[0] = `${DATE_BANNER_PREFIX}${dateStr}${weekday ? ` (${weekday})` : ''}`;
    bannerRow[1] = `${items.length} ${items.length === 1 ? 'Call' : 'Calls'}`;
    bannerRow[2] = dateStr;
    bannerRow[4] = `Pending: ${pending} | In Progress: ${inProgress} | Completed: ${completed}`;
    bannerRow[7] = catSummary ? `Categories: ${catSummary}` : 'Categories: General';
    rows.push(bannerRow);

    for (const item of items) {
      const categories = Array.isArray(item.device_categories) && item.device_categories.length > 0
        ? item.device_categories.join(', ')
        : String(item.device_category || 'Computer');
      rows.push([
        item.call_id || item.ticket_no || '',
        item.ticket_no || item.call_id || '',
        item.call_date || dateStr,
        resolveCallTimeForDateSort(item),
        item.customer_name || '',
        item.customer_phone || '',
        item.customer_address || '',
        categories,
        item.device_brand_model || '',
        visitTypeLabel(item.call_type),
        item.issue_description || '',
        item.assigned_engineer_name || '',
        item.status || 'Pending',
        resolveSheetPendingReason(item),
        item.resolution_notes || item.action_taken || '',
        item.completed_date || '',
        item.completed_time || '',
        formatPartsSummary(item),
        item.updated_at ? formatTimestamp(item.updated_at) : '',
      ]);
    }

    groupIndex += 1;
  }

  return rows;
}
