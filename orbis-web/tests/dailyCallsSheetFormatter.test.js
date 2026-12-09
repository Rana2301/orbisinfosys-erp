import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import {
  buildDateWiseDailyCallsRows,
  DATE_BANNER_PREFIX,
  sortCallsStackOrderForSheet,
} from '../src/lib/dailyCallsSheetFormatter.js';
import { buildTenDaysAnalysisDataset } from '../src/lib/sampleTenDaysData.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');

function makeMultiSheetEnv() {
  const sheets = new Map();

  function createSheet(name) {
    let grid = [];
    function ensureGridSize(rows, cols) {
      while (grid.length < rows) grid.push(new Array(cols).fill(''));
      for (let r = 0; r < grid.length; r += 1) {
        while (grid[r].length < cols) grid[r].push('');
      }
    }
    function makeRange(row, col, numRows, numCols) {
      const noop = () => rangeObj;
      const rangeObj = {
        setValues(values) {
          ensureGridSize(row - 1 + numRows, col - 1 + numCols);
          for (let r = 0; r < values.length; r += 1) {
            for (let c = 0; c < values[r].length; c += 1) {
              grid[row - 1 + r][col - 1 + c] = values[r][c];
            }
          }
          return rangeObj;
        },
        getValues() {
          ensureGridSize(row - 1 + numRows, col - 1 + numCols);
          return grid
            .slice(row - 1, row - 1 + numRows)
            .map((r) => r.slice(col - 1, col - 1 + numCols));
        },
        getDisplayValues() {
          ensureGridSize(row - 1 + numRows, col - 1 + numCols);
          return grid
            .slice(row - 1, row - 1 + numRows)
            .map((r) => r.slice(col - 1, col - 1 + numCols).map((v) => String(v ?? '')));
        },
        clear() {
          grid = grid.slice(0, row - 1);
          return rangeObj;
        },
        setBackground: noop,
        setFontColor: noop,
        setFontWeight: noop,
        setVerticalAlignment: noop,
        setBorder: noop,
        setNumberFormat: noop,
      };
      return rangeObj;
    }
    const sheetObj = {
      name,
      getGrid: () => grid,
      getLastRow: () => grid.length,
      getRange: (r, c, nr = 1, nc = 1) => makeRange(r, c, nr, nc),
      setFrozenRows() {},
      insertRowsBefore(rowIndex, count) {
        const cols = grid[0]?.length || 20;
        const blanks = Array.from({ length: count }, () => new Array(cols).fill(''));
        grid.splice(rowIndex - 1, 0, ...blanks);
      },
      deleteRow(rowIndex) {
        grid.splice(rowIndex - 1, 1);
      },
    };
    return sheetObj;
  }

  const fakeSpreadsheet = {
    getSheetByName: (name) => sheets.get(name) || null,
    insertSheet: (name) => {
      const s = createSheet(name);
      sheets.set(name, s);
      return s;
    },
    getSheets: () => Array.from(sheets.values()),
    deleteSheet: (sheetObj) => {
      sheets.delete(sheetObj.name);
    },
  };

  const sandbox = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => fakeSpreadsheet,
      BorderStyle: { SOLID: 'SOLID' },
    },
    Utilities: {
      formatDate() {
        return '08-12-2026 16:15:00';
      },
    },
    LockService: {
      getScriptLock: () => ({ waitLock() {}, releaseLock() {} }),
    },
    ContentService: {
      MimeType: { JSON: 'JSON' },
      createTextOutput: (txt) => ({ setMimeType: () => txt }),
    },
  };

  const codeSource = fs.readFileSync(
    path.join(repoRoot, 'google-apps-script', 'Code.gs'),
    'utf8'
  );
  vm.runInNewContext(codeSource, sandbox);

  return { sandbox, fakeSpreadsheet, sheets };
}

test('buildDateWiseDailyCallsRows puts newest date & newest call at the top (stack LIFO) with 1 blank row between days', () => {
  const sampleCalls = [
    {
      call_id: 'ORB-08-2',
      ticket_no: 'ORB-08-2',
      call_date: '08-12-2026',
      call_time: '14:20:00',
      customer_name: 'Beta Corp',
      device_category: 'CCTV',
      status: 'Completed',
    },
    {
      call_id: 'ORB-07-1',
      ticket_no: 'ORB-07-1',
      call_date: '07-12-2026',
      call_time: '10:00:00',
      customer_name: 'Alpha Tech',
      device_category: 'Laptop',
      status: 'Pending',
    },
    {
      call_id: 'ORB-08-1',
      ticket_no: 'ORB-08-1',
      call_date: '08-12-2026',
      call_time: '09:30:00',
      customer_name: 'Gamma Store',
      device_category: 'Laptop, Networking',
      status: 'In Progress',
    },
  ];

  const sorted = sortCallsStackOrderForSheet(sampleCalls);
  assert.deepEqual(
    sorted.map((c) => c.call_id),
    ['ORB-08-2', 'ORB-08-1', 'ORB-07-1']
  );

  const rows = buildDateWiseDailyCallsRows(sampleCalls);
  assert.equal(rows.length, 6);
  assert.ok(rows[0][0].startsWith(`${DATE_BANNER_PREFIX}08-12-2026`));
  assert.equal(rows[1][0], 'ORB-08-2');
  assert.equal(rows[2][0], 'ORB-08-1');
  assert.equal(rows[3].every((cell) => cell === ''), true);
  assert.ok(rows[4][0].startsWith(`${DATE_BANNER_PREFIX}07-12-2026`));
  assert.equal(rows[5][0], 'ORB-07-1');
});

test('Code.gs syncDailyCallsDateWise_ pushes new calls to top of stack even within same second', () => {
  const { sandbox, fakeSpreadsheet } = makeMultiSheetEnv();
  const callsSheet = sandbox.ensureDailyCallsSheet_(fakeSpreadsheet);

  sandbox.syncDailyCallsDateWise_(callsSheet, [
    {
      call_id: 'CALL-1',
      call_date: '08-12-2026',
      call_time: '15:53:08',
      customer_name: 'First Call',
      status: 'Pending',
    },
  ]);
  sandbox.syncDailyCallsDateWise_(callsSheet, [
    {
      call_id: 'CALL-2',
      call_date: '08-12-2026',
      call_time: '15:53:08',
      customer_name: 'Second Call',
      status: 'Pending',
    },
  ]);

  const grid = callsSheet.getGrid();
  assert.equal(grid[2][0], 'CALL-2');
  assert.equal(grid[3][0], 'CALL-1');
});

test('Code.gs uses Stack (LIFO) for 1_Users_Access, 2_Attendance_Log, 5_Service_Tech_Log and removes legacy 6_Store_Inventory', () => {
  const { sandbox, fakeSpreadsheet, sheets } = makeMultiSheetEnv();

  // Seed legacy 6_Store_Inventory + 4_Daily_Calls with a row, then run doPost PING
  fakeSpreadsheet.insertSheet('6_Store_Inventory');
  const callsSheet = sandbox.ensureDailyCallsSheet_(fakeSpreadsheet);
  sandbox.syncDailyCallsDateWise_(callsSheet, [
    { call_id: 'CALL-1', call_date: '08-12-2026', call_time: '10:00:00', customer_name: 'Demo', status: 'Pending' },
  ]);
  assert.equal(sheets.has('6_Store_Inventory'), true);

  sandbox.doPost({ postData: { contents: JSON.stringify({ action: 'PING', payload: {} }) } });
  assert.equal(sheets.has('6_Store_Inventory'), false, 'Legacy 6_Store_Inventory tab should be deleted');

  // 1_Users_Access stack: new user goes to Row 2 (top)
  sandbox.syncUserRow_(fakeSpreadsheet, 'SYNC_USER', {
    uid: 'u1',
    name: 'First Engineer',
    email: 'first@orbis.com',
    role: 'engineer',
    status: 'active',
  });
  sandbox.syncUserRow_(fakeSpreadsheet, 'SYNC_USER', {
    uid: 'u2',
    name: 'Second Engineer',
    email: 'second@orbis.com',
    role: 'engineer',
    status: 'active',
  });
  const usersGrid = sheets.get('1_Users_Access').getGrid();
  assert.equal(usersGrid[1][0], 'u2');
  assert.equal(usersGrid[2][0], 'u1');

  sandbox.syncUserRow_(fakeSpreadsheet, 'DELETE_USER', { uid: 'u1', email: 'first@orbis.com' });
  assert.equal(usersGrid.length, 2);

  // 2_Attendance_Log stack + 3_Monthly_Attendance rebuild
  sandbox.doPost({
    postData: {
      contents: JSON.stringify({
        action: 'LOG_ATTENDANCE',
        payload: {
          log_id: 'att-1',
          engineer_id: 'u2',
          engineer_name: 'Second Engineer',
          date: '07-12-2026',
          month_key: '2026-12',
          check_in_at: '07-12-2026 10:00:00',
          working_hours: 8,
          status: 'present',
        },
      }),
    },
  });
  sandbox.doPost({
    postData: {
      contents: JSON.stringify({
        action: 'LOG_ATTENDANCE',
        payload: {
          log_id: 'att-2',
          engineer_id: 'u2',
          engineer_name: 'Second Engineer',
          date: '08-12-2026',
          month_key: '2026-12',
          check_in_at: '08-12-2026 09:55:00',
          working_hours: 4,
          status: 'present',
        },
      }),
    },
  });
  const attGrid = sheets.get('2_Attendance_Log').getGrid();
  assert.equal(attGrid[1][0], 'att-2');
  assert.equal(attGrid[2][0], 'att-1');
  const monthlyGrid = sheets.get('3_Monthly_Attendance').getGrid();
  assert.equal(monthlyGrid[1][0], '2026-12');
  assert.equal(monthlyGrid[1][4], 2);
  assert.equal(monthlyGrid[1][6], 12);

  // 5_Service_Tech_Log stack: newest completed call log goes to Row 2 (top)
  sandbox.appendTechLogs_(fakeSpreadsheet, {
    tech_log_id: 'tl-1',
    call_id: 'CALL-1',
    engineer_name: 'Second Engineer',
    completed_date: '08-12-2026',
    completed_time: '11:00:00',
    parts_replaced: [],
  });
  sandbox.appendTechLogs_(fakeSpreadsheet, {
    tech_log_id: 'tl-2',
    call_id: 'CALL-2',
    engineer_name: 'Second Engineer',
    completed_date: '08-12-2026',
    completed_time: '12:00:00',
    parts_replaced: [],
  });
  const techGrid = sheets.get('5_Service_Tech_Log').getGrid();
  assert.equal(techGrid[1][1], 'CALL-2');
  assert.equal(techGrid[2][1], 'CALL-1');

  // CLEAR_ALL_DATA clears operational rows while keeping headers
  sandbox.doPost({ postData: { contents: JSON.stringify({ action: 'CLEAR_ALL_DATA', payload: {} }) } });
  assert.equal(sheets.get('4_Daily_Calls').getGrid().length, 1);
  assert.equal(sheets.get('5_Service_Tech_Log').getGrid().length, 1);
  assert.equal(sheets.get('2_Attendance_Log').getGrid().length, 1);
  assert.equal(sheets.get('3_Monthly_Attendance').getGrid().length, 1);
});

test('buildTenDaysAnalysisDataset generates 10 distinct days of calls, tech logs, and attendance under Spark limits', () => {
  const users = [
    { uid: 'e1', name: 'Rahul', role: 'engineer', status: 'active', employee_code: 'ORB-ENG-01' },
    { uid: 'e2', name: 'Priya', role: 'engineer', status: 'active', employee_code: 'ORB-ENG-02' },
  ];
  const anchor = new Date('2026-12-08T12:00:00+05:30');
  const dataset = buildTenDaysAnalysisDataset(users, anchor);

  const uniqueDates = new Set(dataset.daily_calls.map((c) => c.call_date));
  assert.equal(uniqueDates.size, 10);
  assert.ok(dataset.daily_calls.length > 15 && dataset.daily_calls.length <= 50);
  assert.ok(dataset.service_tech_logs.length > 10 && dataset.service_tech_logs.length <= 50);
  assert.equal(dataset.attendance_logs.length, 20);
  assert.ok(dataset.daily_calls.some((c) => c.status === 'Pending'));
  assert.ok(dataset.daily_calls.some((c) => c.status === 'In Progress'));
  assert.ok(dataset.daily_calls.some((c) => c.status === 'Completed'));
});
