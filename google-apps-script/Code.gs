/**
 * Orbis Infosys — Google Apps Script Web App (Code.gs)
 *
 * Real-time Database -> WebApp -> Google Sheet sync using Stack (LIFO) order:
 *  - Newest entries are ALWAYS placed at the TOP (Row 2 / top of date group),
 *    pushing older entries down.
 *  - 4_Daily_Calls: grouped by Call Date (DD-MM-YYYY), newest date & newest call on top,
 *    with 1 blank separator row and a styled Date Category Header row per day.
 *  - 5_Service_Tech_Log: newest completed job logs inserted at Row 2 (top).
 *  - 1_Users_Access: new staff inserted at Row 2 (top), existing staff updated in-place.
 *  - 2_Attendance_Log: newest check-in inserted at Row 2 (top), check-out updated in-place,
 *    and 3_Monthly_Attendance recalculated automatically in real time.
 *  - Automatically removes legacy 6_Store_Inventory tab if present.
 */

var USERS_SHEET = '1_Users_Access';
var ATTENDANCE_SHEET = '2_Attendance_Log';
var MONTHLY_ATTENDANCE_SHEET = '3_Monthly_Attendance';
var DAILY_CALLS_SHEET = '4_Daily_Calls';
var TECH_LOG_SHEET = '5_Service_Tech_Log';
var TEMPLATES_SHEET = '7_Notification_Templates';
var LEGACY_STORE_SHEET = '6_Store_Inventory';

var DAILY_CALL_HEADERS = [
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
];

var DATE_BANNER_PREFIX = '📅 DATE: ';
var IST_TIMEZONE = 'Asia/Kolkata';

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Orbis Infosys')
    .addItem('Organize 4_Daily_Calls Date-Wise', 'organizeDailyCallsSheet')
    .addItem('Clear All Operational Data (Keep Headers)', 'clearOperationalSheetsMenu')
    .addItem('Remove Legacy Store Tab (if present)', 'cleanupLegacyStoreSheet')
    .addToUi();
}

function clearOperationalSheetsMenu() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  clearAllOperationalSheets_(ss);
}

function clearSheetRowsKeepHeader_(ss, sheetName, headerCount) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) return;
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, headerCount).clear();
  }
}

function clearAllOperationalSheets_(ss) {
  removeLegacyStoreSheet_(ss);
  clearSheetRowsKeepHeader_(ss, DAILY_CALLS_SHEET, DAILY_CALL_HEADERS.length);
  clearSheetRowsKeepHeader_(ss, TECH_LOG_SHEET, TECH_LOG_HEADERS.length);
  clearSheetRowsKeepHeader_(ss, ATTENDANCE_SHEET, ATTENDANCE_HEADERS.length);
  clearSheetRowsKeepHeader_(ss, MONTHLY_ATTENDANCE_SHEET, 7);
  return { cleared: true };
}

function organizeDailyCallsSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  removeLegacyStoreSheet_(ss);
  var sheet = ensureDailyCallsSheet_(ss);
  syncDailyCallsDateWise_(sheet, []);
}

function cleanupLegacyStoreSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  removeLegacyStoreSheet_(ss);
}

function removeLegacyStoreSheet_(ss) {
  var legacy = ss.getSheetByName(LEGACY_STORE_SHEET);
  if (legacy && ss.getSheets && ss.getSheets().length > 1) {
    ss.deleteSheet(legacy);
  }
}

function doGet() {
  return jsonResponse_({
    ok: true,
    service: 'Orbis Infosys Google Sheets Real-Time Sync',
    version: '3.0-stack-realtime',
  });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var body = parseRequestBody_(e);
    var action = String(body.action || '').trim();
    var payload = body.payload || {};
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    removeLegacyStoreSheet_(ss);
    var result = {};

    if (action === 'PING') {
      result = { pong: true, timestamp: Utilities.formatDate(new Date(), IST_TIMEZONE, 'dd-MM-yyyy HH:mm:ss') };
    } else if (action === 'NEW_CALL' || action === 'UPDATE_CALL_STATUS') {
      var callsSheet = ensureDailyCallsSheet_(ss);
      result = syncDailyCallsDateWise_(callsSheet, [payload]);
    } else if (action === 'CLEAR_ALL_DATA') {
      result = clearAllOperationalSheets_(ss);
    } else if (action === 'SYNC_DAILY_CALLS_BATCH') {
      var batchSheet = ensureDailyCallsSheet_(ss);
      var list = Array.isArray(payload.calls) ? payload.calls : [];
      if (payload.replace_all === true && list.length === 0) {
        clearSheetRowsKeepHeader_(ss, DAILY_CALLS_SHEET, DAILY_CALL_HEADERS.length);
        result = { synced_count: 0, cleared: true };
      } else {
        result = syncDailyCallsDateWise_(batchSheet, list, payload.replace_all === true);
      }
    } else if (action === 'COMPLETE_CALL') {
      var dailySheet = ensureDailyCallsSheet_(ss);
      result = syncDailyCallsDateWise_(dailySheet, [payload]);
      appendTechLogs_(ss, payload);
    } else if (action === 'SYNC_TECH_LOGS_BATCH') {
      var logs = Array.isArray(payload.tech_logs) ? payload.tech_logs : [];
      result = syncTechLogsBatch_(ss, logs);
    } else if (action === 'SYNC_USER' || action === 'DELETE_USER') {
      syncUserRow_(ss, action, payload);
      result = { synced_user: payload.uid || payload.email || '' };
    } else if (action === 'SYNC_USERS_BATCH') {
      var userList = Array.isArray(payload.users) ? payload.users : [];
      result = syncUsersBatch_(ss, userList);
    } else if (action === 'LOG_ATTENDANCE') {
      syncAttendanceRow_(ss, payload);
      rebuildMonthlyAttendance_(ss, payload.month_key || '');
      result = { logged_attendance: payload.log_id || '' };
    } else if (action === 'SYNC_ATTENDANCE_BATCH') {
      var attLogs = Array.isArray(payload.attendance_logs) ? payload.attendance_logs : [];
      result = syncAttendanceBatch_(ss, attLogs);
      rebuildMonthlyAttendance_(ss, '');
    } else if (action === 'RECALCULATE_MONTHLY_ATTENDANCE') {
      result = rebuildMonthlyAttendance_(ss, payload.month_key || '');
    } else if (action === 'SYNC_TEMPLATES') {
      syncTemplates_(ss, payload.templates || {});
      result = { synced_templates: true };
    } else if (action === 'SYNC_ALL_BATCH') {
      var allCalls = Array.isArray(payload.calls) ? payload.calls : [];
      var allTechLogs = Array.isArray(payload.tech_logs) ? payload.tech_logs : [];
      var allUsers = Array.isArray(payload.users) ? payload.users : [];
      var allAttendance = Array.isArray(payload.attendance_logs) ? payload.attendance_logs : [];
      var callsRes = syncDailyCallsDateWise_(ensureDailyCallsSheet_(ss), allCalls);
      var techRes = syncTechLogsBatch_(ss, allTechLogs);
      var usersRes = syncUsersBatch_(ss, allUsers);
      var attRes = syncAttendanceBatch_(ss, allAttendance);
      var monthlyRes = rebuildMonthlyAttendance_(ss, '');
      if (payload.templates) {
        syncTemplates_(ss, payload.templates);
      }
      result = {
        calls: callsRes,
        tech_logs: techRes,
        users: usersRes,
        attendance: attRes,
        monthly: monthlyRes,
      };
    } else {
      return jsonResponse_({ ok: false, message: 'Unknown action: ' + action });
    }

    return jsonResponse_({ ok: true, action: action, result: result });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      message: err && err.message ? err.message : String(err),
    });
  } finally {
    lock.releaseLock();
  }
}

function parseRequestBody_(e) {
  var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
  return JSON.parse(raw);
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function ensureDailyCallsSheet_(ss) {
  return ensureSheetWithHeaders_(ss, DAILY_CALLS_SHEET, DAILY_CALL_HEADERS);
}

function ensureSheetWithHeaders_(ss, name, headers) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  } else {
    var existingFirstRow = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
    if (String(existingFirstRow[0] || '').trim() !== headers[0]) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    }
  }
  var headerRange = sheet.getRange(1, 1, 1, headers.length);
  headerRange
    .setBackground('#0b2340')
    .setFontColor('#f5d782')
    .setFontWeight('bold')
    .setVerticalAlignment('middle');
  sheet.setFrozenRows(1);
  return sheet;
}

function formatCellAsDdMmYyyy_(value) {
  if (value === null || value === undefined || value === '') return '';
  if (Object.prototype.toString.call(value) === '[object Date]' && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, IST_TIMEZONE, 'dd-MM-yyyy');
  }
  var s = String(value).trim();
  if (/^\d{2}-\d{2}-\d{4}$/.test(s)) return s;
  var iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return iso[3] + '-' + iso[2] + '-' + iso[1];
  return s;
}

function formatCellAsTime_(value) {
  if (value === null || value === undefined || value === '') return '';
  if (Object.prototype.toString.call(value) === '[object Date]' && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, IST_TIMEZONE, 'HH:mm:ss');
  }
  var s = String(value).trim();
  if (/^\d{2}:\d{2}:\d{2}$/.test(s)) return s;
  if (/^\d{2}:\d{2}$/.test(s)) return s + ':00';
  var tMatch = s.match(/(\d{2}:\d{2}:\d{2})/);
  if (tMatch) return tMatch[1];
  return s;
}

function dateSortKey_(ddMmYyyy) {
  var normalized = formatCellAsDdMmYyyy_(ddMmYyyy);
  var m = normalized.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  return m ? m[3] + '-' + m[2] + '-' + m[1] : '0000-00-00';
}

function weekdayLabel_(ddMmYyyy) {
  var m = String(ddMmYyyy || '').trim().match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (!m) return '';
  var d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  var days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return days[d.getDay()] || '';
}

function visitTypeLabel_(callType) {
  var t = String(callType || 'in_store').trim();
  if (t === 'onsite' || t === 'Onsite Visit') return 'Onsite Visit';
  if (t === 'amc' || t === 'AMC Contract') return 'AMC Contract';
  return 'In-Store';
}

function formatPartsSummary_(payload) {
  var parts = Array.isArray(payload.parts_replaced) && payload.parts_replaced.length > 0
    ? payload.parts_replaced
    : Array.isArray(payload.parts_used)
      ? payload.parts_used
      : [];
  if (parts.length === 0) return String(payload.parts_replaced_summary || '');
  var out = [];
  for (var i = 0; i < parts.length; i++) {
    var p = parts[i];
    var serial = p.replaced_part_serial || p.serial_number || '';
    out.push(
      (p.part_name || 'Part') +
        ' x' +
        (p.quantity || 1) +
        (serial ? ' (S/N: ' + serial + ')' : '')
    );
  }
  return out.join('; ');
}

function resolveSheetPendingReason_(payload) {
  var reason = String(payload.pending_reason || '');
  if (
    payload.carried_from_date &&
    (!reason || reason.indexOf('Carried forward from ') === 0)
  ) {
    var orig = payload.original_call_time ? ' (' + payload.original_call_time + ')' : '';
    return 'Moved from ' + payload.carried_from_date + orig;
  }
  return reason;
}

function normalizeCallPayload_(payload) {
  var now = new Date();
  var callDate =
    formatCellAsDdMmYyyy_(payload.call_date) ||
    formatCellAsDdMmYyyy_(payload.created_at) ||
    Utilities.formatDate(now, IST_TIMEZONE, 'dd-MM-yyyy');
  var callTime =
    formatCellAsTime_(payload.call_time) ||
    formatCellAsTime_(payload.created_at) ||
    Utilities.formatDate(now, IST_TIMEZONE, 'HH:mm:ss');
  var carriedFromDate = formatCellAsDdMmYyyy_(payload.carried_from_date);
  var originalCallTime = formatCellAsTime_(payload.original_call_time);
  if (carriedFromDate && !originalCallTime && callTime && callTime !== '00:00:00') {
    callTime = '00:00:00';
  }
  var categories = Array.isArray(payload.device_categories) && payload.device_categories.length > 0
    ? payload.device_categories.join(', ')
    : String(payload.device_category || 'Computer');

  return {
    call_id: String(payload.call_id || payload.ticket_no || '').trim(),
    ticket_no: String(payload.ticket_no || payload.call_id || '').trim(),
    call_date: callDate,
    call_time: callTime,
    carried_from_date: carriedFromDate,
    original_call_time: originalCallTime,
    customer_name: String(payload.customer_name || ''),
    customer_phone: String(payload.customer_phone || ''),
    customer_address: String(payload.customer_address || ''),
    device_category: categories,
    device_brand_model: String(payload.device_brand_model || ''),
    visit_type: visitTypeLabel_(payload.call_type || payload.visit_type),
    issue_description: String(payload.issue_description || ''),
    assigned_engineer_name: String(payload.assigned_engineer_name || ''),
    status: String(payload.status || 'Pending'),
    pending_reason: resolveSheetPendingReason_(payload),
    resolution_notes: String(payload.resolution_notes || payload.action_taken || ''),
    completed_date: formatCellAsDdMmYyyy_(payload.completed_date),
    completed_time: formatCellAsTime_(payload.completed_time),
    parts_replaced_summary: formatPartsSummary_(payload),
    updated_at: String(
      payload.updated_at || Utilities.formatDate(now, IST_TIMEZONE, 'dd-MM-yyyy HH:mm:ss')
    ),
  };
}

function readExistingCallsFromSheet_(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  var values = sheet.getRange(2, 1, lastRow - 1, DAILY_CALL_HEADERS.length).getDisplayValues();
  var list = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var col0 = String(row[0] || '').trim();
    if (!col0 || col0.indexOf(DATE_BANNER_PREFIX) === 0 || col0.indexOf('DATE:') === 0) {
      continue;
    }
    var hasAny = false;
    for (var c = 0; c < row.length; c++) {
      if (String(row[c] || '').trim() !== '') {
        hasAny = true;
        break;
      }
    }
    if (!hasAny) continue;
    list.push({
      call_id: col0,
      ticket_no: String(row[1] || col0),
      call_date: formatCellAsDdMmYyyy_(row[2]),
      call_time: formatCellAsTime_(row[3]) || '00:00:00',
      customer_name: String(row[4] || ''),
      customer_phone: String(row[5] || ''),
      customer_address: String(row[6] || ''),
      device_category: String(row[7] || 'Computer'),
      device_brand_model: String(row[8] || ''),
      visit_type: String(row[9] || 'In-Store'),
      issue_description: String(row[10] || ''),
      assigned_engineer_name: String(row[11] || ''),
      status: String(row[12] || 'Pending'),
      pending_reason: String(row[13] || ''),
      resolution_notes: String(row[14] || ''),
      completed_date: formatCellAsDdMmYyyy_(row[15]),
      completed_time: formatCellAsTime_(row[16]),
      parts_replaced_summary: String(row[17] || ''),
      updated_at: String(row[18] || ''),
      _sheetOrder: i,
    });
  }
  return list;
}

function mergeCallRecord_(prev, norm) {
  if (!prev) return norm;
  return {
    call_id: norm.call_id || prev.call_id,
    ticket_no: norm.ticket_no || prev.ticket_no,
    call_date: norm.call_date || prev.call_date,
    call_time: norm.call_time || prev.call_time,
    carried_from_date: norm.carried_from_date || prev.carried_from_date || '',
    original_call_time: norm.original_call_time || prev.original_call_time || '',
    customer_name: norm.customer_name || prev.customer_name,
    customer_phone: norm.customer_phone || prev.customer_phone,
    customer_address: norm.customer_address || prev.customer_address,
    device_category: norm.device_category || prev.device_category,
    device_brand_model: norm.device_brand_model || prev.device_brand_model,
    visit_type: norm.visit_type || prev.visit_type,
    issue_description: norm.issue_description || prev.issue_description,
    assigned_engineer_name:
      norm.assigned_engineer_name !== '' ? norm.assigned_engineer_name : prev.assigned_engineer_name,
    status: norm.status || prev.status,
    pending_reason:
      norm.status === 'Pending' || norm.pending_reason === ''
        ? norm.pending_reason
        : prev.pending_reason,
    resolution_notes: norm.resolution_notes || prev.resolution_notes,
    completed_date: norm.completed_date || prev.completed_date,
    completed_time: norm.completed_time || prev.completed_time,
    parts_replaced_summary: norm.parts_replaced_summary || prev.parts_replaced_summary,
    updated_at: norm.updated_at || prev.updated_at,
    _stackRank: norm._stackRank !== undefined ? norm._stackRank : prev._stackRank,
    _sheetOrder: prev._sheetOrder,
  };
}

function syncDailyCallsDateWise_(sheet, incomingList, replaceAll) {
  var map = {};
  var order = [];
  var existing = replaceAll ? [] : readExistingCallsFromSheet_(sheet);

  for (var i = 0; i < existing.length; i++) {
    var ex = existing[i];
    if (!ex.call_id) continue;
    ex._stackRank = -i;
    map[ex.call_id] = ex;
    order.push(ex.call_id);
  }

  for (var j = 0; j < incomingList.length; j++) {
    var norm = normalizeCallPayload_(incomingList[j]);
    if (!norm.call_id) continue;
    if (!map[norm.call_id]) {
      order.push(norm.call_id);
      norm._stackRank = j + 1;
    } else {
      norm._stackRank = map[norm.call_id]._stackRank;
    }
    map[norm.call_id] = mergeCallRecord_(map[norm.call_id], norm);
  }

  var allCalls = [];
  for (var k = 0; k < order.length; k++) {
    allCalls.push(map[order[k]]);
  }

  // Stack (LIFO) sort: newest Date first, newest Time first, newest arrival on top
  allCalls.sort(function (a, b) {
    var keyA = dateSortKey_(a.call_date) + ' ' + (a.call_time || '00:00:00');
    var keyB = dateSortKey_(b.call_date) + ' ' + (b.call_time || '00:00:00');
    if (keyA < keyB) return 1;
    if (keyA > keyB) return -1;
    var rankA = a._stackRank !== undefined ? a._stackRank : 0;
    var rankB = b._stackRank !== undefined ? b._stackRank : 0;
    if (rankA !== rankB) return rankB - rankA;
    return String(b.call_id).localeCompare(String(a.call_id));
  });

  var groupsMap = {};
  var groupDates = [];
  for (var m = 0; m < allCalls.length; m++) {
    var item = allCalls[m];
    var dKey = item.call_date || 'Undated';
    if (!groupsMap[dKey]) {
      groupsMap[dKey] = [];
      groupDates.push(dKey);
    }
    groupsMap[dKey].push(item);
  }

  var rows = [];
  var rowMeta = [];

  for (var g = 0; g < groupDates.length; g++) {
    var dateStr = groupDates[g];
    var items = groupsMap[dateStr];

    if (g > 0) {
      var blank = [];
      for (var bIdx = 0; bIdx < DAILY_CALL_HEADERS.length; bIdx++) blank.push('');
      rows.push(blank);
      rowMeta.push({ type: 'blank', rowIndex: rows.length + 1 });
    }

    var pending = 0;
    var inProgress = 0;
    var completed = 0;
    var catCounts = {};
    for (var x = 0; x < items.length; x++) {
      var it = items[x];
      if (it.status === 'Completed') completed++;
      else if (it.status === 'In Progress') inProgress++;
      else pending++;

      var cats = String(it.device_category || 'Service').split(',');
      for (var cIdx = 0; cIdx < cats.length; cIdx++) {
        var cat = cats[cIdx].trim();
        if (!cat) continue;
        catCounts[cat] = (catCounts[cat] || 0) + 1;
      }
    }

    var catParts = [];
    for (var catName in catCounts) {
      if (Object.prototype.hasOwnProperty.call(catCounts, catName)) {
        catParts.push(catName + ' (' + catCounts[catName] + ')');
      }
    }

    var weekday = weekdayLabel_(dateStr);
    var banner = [];
    for (var h = 0; h < DAILY_CALL_HEADERS.length; h++) banner.push('');
    banner[0] = DATE_BANNER_PREFIX + dateStr + (weekday ? ' (' + weekday + ')' : '');
    banner[1] = items.length + (items.length === 1 ? ' Call' : ' Calls');
    banner[2] = dateStr;
    banner[4] = 'Pending: ' + pending + ' | In Progress: ' + inProgress + ' | Completed: ' + completed;
    banner[7] = 'Categories: ' + (catParts.length > 0 ? catParts.join(', ') : 'General');
    rows.push(banner);
    rowMeta.push({ type: 'banner', rowIndex: rows.length + 1 });

    for (var r = 0; r < items.length; r++) {
      var call = items[r];
      rows.push([
        call.call_id,
        call.ticket_no,
        call.call_date,
        call.call_time,
        call.customer_name,
        call.customer_phone,
        call.customer_address,
        call.device_category,
        call.device_brand_model,
        call.visit_type,
        call.issue_description,
        call.assigned_engineer_name,
        call.status,
        call.pending_reason,
        call.resolution_notes,
        call.completed_date,
        call.completed_time,
        call.parts_replaced_summary,
        call.updated_at,
      ]);
      rowMeta.push({ type: 'call', rowIndex: rows.length + 1, status: call.status });
    }
  }

  var currentLastRow = sheet.getLastRow();
  if (currentLastRow > 1) {
    sheet.getRange(2, 1, currentLastRow - 1, DAILY_CALL_HEADERS.length).clear();
  }

  if (rows.length > 0) {
    var range = sheet.getRange(2, 1, rows.length, DAILY_CALL_HEADERS.length);
    range.setNumberFormat('@');
    range.setValues(rows);
    range.setVerticalAlignment('middle');
  }

  for (var rm = 0; rm < rowMeta.length; rm++) {
    var meta = rowMeta[rm];
    if (meta.type === 'banner') {
      sheet
        .getRange(meta.rowIndex, 1, 1, DAILY_CALL_HEADERS.length)
        .setBackground('#e6f0fa')
        .setFontColor('#0b2340')
        .setFontWeight('bold')
        .setBorder(true, true, true, true, false, false, '#4686bd', SpreadsheetApp.BorderStyle.SOLID);
    } else if (meta.type === 'blank') {
      sheet
        .getRange(meta.rowIndex, 1, 1, DAILY_CALL_HEADERS.length)
        .setBackground('#ffffff')
        .setFontWeight('normal');
    } else if (meta.type === 'call') {
      var rowBg = '#ffffff';
      var statusBg = '#fef3c7';
      var statusFg = '#92400e';
      if (meta.status === 'Completed') {
        statusBg = '#d1fae5';
        statusFg = '#065f46';
      } else if (meta.status === 'In Progress') {
        statusBg = '#e0f2fe';
        statusFg = '#075985';
      }
      var rowRange = sheet.getRange(meta.rowIndex, 1, 1, DAILY_CALL_HEADERS.length);
      rowRange.setBackground(rowBg).setFontColor('#1e293b').setFontWeight('normal');
      var statusCell = sheet.getRange(meta.rowIndex, 13);
      statusCell.setBackground(statusBg).setFontColor(statusFg).setFontWeight('bold');
    }
  }

  return { synced_count: allCalls.length, date_groups: groupDates.length };
}

var TECH_LOG_HEADERS = [
  'Tech Log ID',
  'Call ID',
  'Ticket No',
  'Completed Date',
  'Completed Time',
  'Engineer Name',
  'Customer Name',
  'Device Serial No',
  'Diagnosis',
  'Action Taken',
  'Part Name',
  'Material No',
  'New Part Serial',
  'Old Part Serial',
  'Qty',
  'Warranty Covered',
  'Logged At',
];

function buildTechLogRows_(payload) {
  var parts = Array.isArray(payload.parts_replaced) ? payload.parts_replaced : [];
  var rowsToAdd = [];
  if (parts.length === 0) {
    rowsToAdd.push([
      payload.tech_log_id || 'tl_' + Date.now(),
      payload.call_id || '',
      payload.ticket_no || payload.call_id || '',
      formatCellAsDdMmYyyy_(payload.completed_date),
      formatCellAsTime_(payload.completed_time),
      payload.engineer_name || '',
      payload.customer_name || '',
      payload.device_serial_no || '',
      payload.diagnosis || '',
      payload.action_taken || payload.resolution_notes || '',
      'No Part Changed',
      '',
      '',
      '',
      0,
      payload.warranty_covered ? 'YES' : 'NO',
      String(payload.logged_at || ''),
    ]);
  } else {
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      rowsToAdd.push([
        (payload.tech_log_id || 'tl_' + Date.now()) + '_' + (i + 1),
        payload.call_id || '',
        payload.ticket_no || payload.call_id || '',
        formatCellAsDdMmYyyy_(payload.completed_date),
        formatCellAsTime_(payload.completed_time),
        payload.engineer_name || '',
        payload.customer_name || '',
        payload.device_serial_no || '',
        payload.diagnosis || '',
        payload.action_taken || payload.resolution_notes || '',
        p.part_name || '',
        p.material_number || '',
        p.replaced_part_serial || p.serial_number || '',
        p.old_part_serial || 'N/A',
        Number(p.quantity || 1),
        payload.warranty_covered ? 'YES' : 'NO',
        String(payload.logged_at || ''),
      ]);
    }
  }
  return rowsToAdd;
}

function appendTechLogs_(ss, payload) {
  var sheet = ensureSheetWithHeaders_(ss, TECH_LOG_SHEET, TECH_LOG_HEADERS);
  var rowsToAdd = buildTechLogRows_(payload);
  var callId = String(payload.call_id || '').trim();
  if (callId && sheet.getLastRow() > 1) {
    var existingIds = sheet.getRange(2, 2, sheet.getLastRow() - 1, 1).getDisplayValues();
    for (var r = existingIds.length - 1; r >= 0; r--) {
      if (String(existingIds[r][0] || '').trim() === callId) {
        sheet.deleteRow(r + 2);
      }
    }
  }
  // Stack (LIFO): insert newest tech log at Row 2 (top), moving old rows down
  sheet.insertRowsBefore(2, rowsToAdd.length);
  var range = sheet.getRange(2, 1, rowsToAdd.length, TECH_LOG_HEADERS.length);
  range.setNumberFormat('@');
  range.setValues(rowsToAdd);
  range.setVerticalAlignment('middle');
}

function syncTechLogsBatch_(ss, logsList) {
  var sheet = ensureSheetWithHeaders_(ss, TECH_LOG_SHEET, TECH_LOG_HEADERS);
  var sorted = (logsList || []).slice().sort(function (a, b) {
    var ka = dateSortKey_(a.completed_date || a.logged_at) + ' ' + (formatCellAsTime_(a.completed_time || a.logged_at) || '00:00:00');
    var kb = dateSortKey_(b.completed_date || b.logged_at) + ' ' + (formatCellAsTime_(b.completed_time || b.logged_at) || '00:00:00');
    if (ka < kb) return 1;
    if (ka > kb) return -1;
    return String(b.tech_log_id || '').localeCompare(String(a.tech_log_id || ''));
  });

  var rows = [];
  for (var i = 0; i < sorted.length; i++) {
    var built = buildTechLogRows_(sorted[i]);
    for (var j = 0; j < built.length; j++) {
      rows.push(built[j]);
    }
  }

  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, TECH_LOG_HEADERS.length).clear();
  }
  if (rows.length > 0) {
    var range = sheet.getRange(2, 1, rows.length, TECH_LOG_HEADERS.length);
    range.setNumberFormat('@');
    range.setValues(rows);
    range.setVerticalAlignment('middle');
  }
  return { synced_tech_logs: rows.length };
}

var USER_ACCESS_HEADERS = [
  'UID',
  'Employee Code',
  'Name',
  'Email',
  'Phone',
  'Role',
  'Status',
  'Department',
  'Branch',
  'Updated At',
];

function userRowValues_(payload) {
  return [
    String(payload.uid || '').trim(),
    String(payload.employee_code || ''),
    String(payload.name || ''),
    String(payload.email || '').trim(),
    String(payload.phone || ''),
    String(payload.role || 'engineer'),
    String(payload.status || 'active'),
    String(payload.department || ''),
    String(payload.branch || ''),
    String(
      payload.updated_at || Utilities.formatDate(new Date(), IST_TIMEZONE, 'dd-MM-yyyy HH:mm:ss')
    ),
  ];
}

function syncUserRow_(ss, action, payload) {
  var sheet = ensureSheetWithHeaders_(ss, USERS_SHEET, USER_ACCESS_HEADERS);
  var lastRow = sheet.getLastRow();
  var targetRow = -1;
  var targetUid = String(payload.uid || '').trim();
  var targetEmail = String(payload.email || '').trim().toLowerCase();

  if (lastRow > 1) {
    var existingRows = sheet.getRange(2, 1, lastRow - 1, 4).getValues();
    for (var i = 0; i < existingRows.length; i++) {
      var rowUid = String(existingRows[i][0] || '').trim();
      var rowEmail = String(existingRows[i][3] || '').trim().toLowerCase();
      if ((targetUid && rowUid === targetUid) || (targetEmail && rowEmail === targetEmail)) {
        targetRow = i + 2;
        break;
      }
    }
  }

  if (action === 'DELETE_USER') {
    if (targetRow > 1) sheet.deleteRow(targetRow);
    return;
  }

  var row = userRowValues_(payload);
  // Stack (LIFO): remove older row if updating, then place latest at Row 2 (top)
  if (targetRow > 1) {
    sheet.deleteRow(targetRow);
  }
  sheet.insertRowsBefore(2, 1);
  var r = sheet.getRange(2, 1, 1, USER_ACCESS_HEADERS.length);
  r.setNumberFormat('@');
  r.setValues([row]);
  r.setVerticalAlignment('middle');
}

function syncUsersBatch_(ss, usersList) {
  var sheet = ensureSheetWithHeaders_(ss, USERS_SHEET, USER_ACCESS_HEADERS);
  var roleOrder = {
    super_admin: 0,
    admin: 1,
    sub_admin: 2,
    engineer: 3,
  };

  var sorted = (usersList || []).slice().sort(function (a, b) {
    var ra = roleOrder[a.role] !== undefined ? roleOrder[a.role] : 9;
    var rb = roleOrder[b.role] !== undefined ? roleOrder[b.role] : 9;
    if (ra !== rb) return ra - rb;
    return String(a.name || a.email || '').localeCompare(String(b.name || b.email || ''));
  });

  var rows = sorted.map(userRowValues_);
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, USER_ACCESS_HEADERS.length).clear();
  }
  if (rows.length > 0) {
    var range = sheet.getRange(2, 1, rows.length, USER_ACCESS_HEADERS.length);
    range.setNumberFormat('@');
    range.setValues(rows);
    range.setVerticalAlignment('middle');
  }
  return { synced_users: rows.length };
}

var ATTENDANCE_HEADERS = [
  'Log ID',
  'Engineer ID',
  'Engineer Name',
  'Employee Code',
  'Date',
  'Month',
  'Check In',
  'Check Out',
  'Working Hours',
  'Status',
  'Late Mins',
  'Wi-Fi Verified',
  'Wi-Fi SSID',
];

function attendanceRowValues_(payload) {
  return [
    String(payload.log_id || ''),
    String(payload.engineer_id || ''),
    String(payload.engineer_name || ''),
    String(payload.employee_code || ''),
    formatCellAsDdMmYyyy_(payload.date),
    String(payload.month_key || ''),
    String(payload.check_in_at || ''),
    String(payload.check_out_at || ''),
    Number(payload.working_hours || 0),
    String(payload.status || 'present'),
    Number(payload.late_minutes || 0),
    payload.wifi_verified ? 'YES' : 'NO',
    String(payload.wifi_ssid || ''),
  ];
}

function syncAttendanceRow_(ss, payload) {
  var sheet = ensureSheetWithHeaders_(ss, ATTENDANCE_SHEET, ATTENDANCE_HEADERS);
  var lastRow = sheet.getLastRow();
  var targetRow = -1;

  if (lastRow > 1) {
    var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0] || '').trim() === String(payload.log_id || '').trim()) {
        targetRow = i + 2;
        break;
      }
    }
  }

  var row = attendanceRowValues_(payload);
  // Stack (LIFO): remove existing row if updating, then insert latest entry at Row 2 (top)
  if (targetRow > 1) {
    sheet.deleteRow(targetRow);
  }
  sheet.insertRowsBefore(2, 1);
  var r = sheet.getRange(2, 1, 1, ATTENDANCE_HEADERS.length);
  r.setNumberFormat('@');
  r.setValues([row]);
  r.setVerticalAlignment('middle');
}

function syncAttendanceBatch_(ss, logsList) {
  var sheet = ensureSheetWithHeaders_(ss, ATTENDANCE_SHEET, ATTENDANCE_HEADERS);
  var sorted = (logsList || []).slice().sort(function (a, b) {
    var da = dateSortKey_(a.date || a.check_in_at) + ' ' + (formatCellAsTime_(a.check_in_at) || '00:00:00');
    var db = dateSortKey_(b.date || b.check_in_at) + ' ' + (formatCellAsTime_(b.check_in_at) || '00:00:00');
    if (da < db) return 1;
    if (da > db) return -1;
    return String(b.log_id || '').localeCompare(String(a.log_id || ''));
  });
  var rows = sorted.map(attendanceRowValues_);
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, ATTENDANCE_HEADERS.length).clear();
  }
  if (rows.length > 0) {
    var range = sheet.getRange(2, 1, rows.length, ATTENDANCE_HEADERS.length);
    range.setNumberFormat('@');
    range.setValues(rows);
    range.setVerticalAlignment('middle');
  }
  return { synced_attendance: rows.length };
}

function rebuildMonthlyAttendance_(ss, monthKey) {
  var headers = ['Month', 'Engineer ID', 'Engineer Name', 'Employee Code', 'Present Days', 'Late Marks', 'Total Hours'];
  var outSheet = ensureSheetWithHeaders_(ss, MONTHLY_ATTENDANCE_SHEET, headers);
  var inSheet = ss.getSheetByName(ATTENDANCE_SHEET);
  if (!inSheet || inSheet.getLastRow() <= 1) return { rows: 0 };

  var values = inSheet.getRange(2, 1, inSheet.getLastRow() - 1, ATTENDANCE_HEADERS.length).getValues();
  var map = {};
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var m = String(row[5] || '').trim();
    var empId = String(row[1] || '').trim();
    if (!empId && !m) continue;
    if (monthKey && m !== monthKey) continue;
    var key = m + '__' + empId;
    if (!map[key]) {
      map[key] = {
        month: m,
        id: empId,
        name: String(row[2] || ''),
        code: String(row[3] || ''),
        days: 0,
        late: 0,
        hours: 0,
      };
    }
    var st = String(row[9] || '').toLowerCase();
    if (st === 'present' || st === 'late') map[key].days += 1;
    if (st === 'half_day') map[key].days += 0.5;
    if (st === 'late' || Number(row[10] || 0) > 0) map[key].late += 1;
    map[key].hours += Number(row[8] || 0);
  }

  var keys = Object.keys(map).sort(function (a, b) {
    return b.localeCompare(a);
  });
  var outRows = keys.map(function (k) {
    var r = map[k];
    return [r.month, r.id, r.name, r.code, r.days, r.late, Math.round(r.hours * 100) / 100];
  });

  if (outSheet.getLastRow() > 1) {
    outSheet.getRange(2, 1, outSheet.getLastRow() - 1, headers.length).clear();
  }
  if (outRows.length > 0) {
    var rRange = outSheet.getRange(2, 1, outRows.length, headers.length);
    rRange.setValues(outRows);
    rRange.setVerticalAlignment('middle');
  }
  return { rows: outRows.length };
}

function syncTemplates_(ss, templatesMap) {
  var headers = ['Template ID', 'Title', 'Body Template'];
  var sheet = ensureSheetWithHeaders_(ss, TEMPLATES_SHEET, headers);
  var rows = Object.keys(templatesMap).map(function (id) {
    var t = templatesMap[id] || {};
    return [id, t.title || '', t.body_template || ''];
  });
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).clear();
  }
  if (rows.length > 0) {
    sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
  }
}
