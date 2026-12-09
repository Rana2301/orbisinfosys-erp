export function toDate(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value?.toDate === 'function') return value.toDate();
  if (typeof value === 'object' && typeof value._seconds === 'number') {
    return new Date(value._seconds * 1000);
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function getIstParts(date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  if (map.hour === '24') map.hour = '00';
  return map;
}

export function formatTimestamp(value) {
  const date = toDate(value);
  if (!date) return '—';
  const p = getIstParts(date);
  return `${p.day}-${p.month}-${p.year} ${p.hour}:${p.minute}:${p.second}`;
}

export function formatDateOnly(value) {
  if (typeof value === 'string' && /^\d{2}-\d{2}-\d{4}$/.test(value.trim())) {
    return value.trim();
  }
  const date = toDate(value);
  if (!date) return '';
  const p = getIstParts(date);
  return `${p.day}-${p.month}-${p.year}`;
}

export function formatTimeOnly(value) {
  if (typeof value === 'string' && /^\d{2}:\d{2}:\d{2}$/.test(value.trim())) {
    return value.trim();
  }
  const date = toDate(value);
  if (!date) return '';
  const p = getIstParts(date);
  return `${p.hour}:${p.minute}:${p.second}`;
}

export function getTodayHtmlInputDate() {
  const p = getIstParts(new Date());
  return `${p.year}-${p.month}-${p.day}`;
}

export function getNowHtmlInputTime() {
  const p = getIstParts(new Date());
  return `${p.hour}:${p.minute}`;
}

export function htmlDateToDdMmYyyy(htmlDate) {
  if (!htmlDate || !/^\d{4}-\d{2}-\d{2}$/.test(htmlDate)) return '';
  const [yyyy, mm, dd] = htmlDate.split('-');
  return `${dd}-${mm}-${yyyy}`;
}

export function getCurrentMonthKey() {
  const p = getIstParts(new Date());
  return `${p.month}-${p.year}`;
}
