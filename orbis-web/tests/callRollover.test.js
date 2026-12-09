import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDailyCallDocId,
  findPendingRollovers,
  planStatusUpdateForDate,
  resolveCallTimeForDateSort,
} from '../src/lib/callRollover.js';

test('Pending call auto-moves to next day and next-day completion leaves previous day Pending untouched', () => {
  const day1Call = {
    call_id: 'ORB-2026-107-006',
    ticket_no: 'ORB-2026-107-006',
    call_date: '07-12-2026',
    call_time: '18:30:00',
    customer_name: 'Pratham Rana',
    customer_phone: '9426312041',
    device_category: 'Laptop, CCTV',
    device_categories: ['Laptop', 'CCTV'],
    issue_description: 'Display hinge repair',
    status: 'Pending',
  };

  // Next morning (08-12-2026): Pending call automatically rolls over to Today
  const rollovers = findPendingRollovers([day1Call], '08-12-2026');
  assert.equal(rollovers.length, 1);
  const day2Call = rollovers[0].rolledOverCall;

  assert.equal(day2Call.call_id, buildDailyCallDocId('ORB-2026-107-006', '08-12-2026'));
  assert.equal(day2Call.ticket_no, 'ORB-2026-107-006');
  assert.equal(day2Call.call_date, '08-12-2026');
  assert.equal(day2Call.carried_from_date, '07-12-2026');
  assert.equal(day2Call.original_call_time, '18:30:00');
  assert.equal(day2Call.call_time, '00:00:00');
  assert.equal(day2Call.status, 'Pending');

  // Once Today's entry exists, no duplicate rollover occurs
  const secondCheck = findPendingRollovers([day1Call, day2Call], '08-12-2026');
  assert.equal(secondCheck.length, 0);

  // Next day (08-12-2026): job is marked Completed on Day 2 entry
  const completionPlan = planStatusUpdateForDate(
    [day1Call, day2Call],
    day2Call,
    { status: 'Completed' },
    '08-12-2026'
  );
  assert.equal(completionPlan.targetCallId, day2Call.call_id);
  assert.equal(completionPlan.targetPayload.status, 'Completed');
  // Day 1 stays Pending!
  assert.equal(day1Call.status, 'Pending');

  // Even if someone clicks Complete directly on Day 1 card during Day 2, Day 1 stays Pending
  const directClickPlan = planStatusUpdateForDate(
    [day1Call],
    day1Call,
    { status: 'Completed' },
    '08-12-2026'
  );
  assert.equal(directClickPlan.targetCallId, 'ORB-2026-107-006__08-12-2026');
  assert.equal(directClickPlan.isNewDayEntry, true);
  assert.equal(directClickPlan.targetPayload.call_date, '08-12-2026');
  assert.equal(directClickPlan.targetPayload.status, 'Completed');
  assert.equal(day1Call.status, 'Pending');

  // Once Completed on Day 2, Day 3 does not roll it forward again
  const day3Check = findPendingRollovers(
    [day1Call, completionPlan.targetPayload],
    '09-12-2026'
  );
  assert.equal(day3Check.length, 0);
});

test('Newly added call today sits at #1 above yesterday rolled-over calls (including legacy 22:15:45 rollovers)', () => {
  const legacyRolledOverCall = {
    call_id: 'ORB-2026-107-006__08-12-2026',
    call_date: '08-12-2026',
    call_time: '22:15:45',
    carried_from_date: '07-12-2026',
    customer_name: 'hemant',
  };
  const newCallToday = {
    call_id: 'ORB-2026-108-001',
    call_date: '08-12-2026',
    call_time: '15:41:23',
    customer_name: 'Vyash hospital Ankleshwar',
  };

  assert.equal(resolveCallTimeForDateSort(legacyRolledOverCall), '00:00:00');
  assert.equal(resolveCallTimeForDateSort(newCallToday), '15:41:23');
});
