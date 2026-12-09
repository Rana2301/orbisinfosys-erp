import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  Lock,
  Plus,
  X,
} from 'lucide-react';
import { useOrbisData } from '../../context/useOrbisData';
import { deduplicateCallsByRoot, resolveCallTimeForDateSort } from '../../lib/callRollover';
import {
  formatDateOnly,
  formatTimeOnly,
  formatTimestamp,
  getNowHtmlInputTime,
  getTodayHtmlInputDate,
  htmlDateToDdMmYyyy,
} from '../../lib/time';
import { MultiCategoryDropdown } from '../MultiCategoryDropdown';
import { CompleteJobModal } from '../CompleteJobModal';

const STATUS_BADGES = {
  Pending: 'bg-amber-100 text-amber-800',
  Open: 'bg-amber-100 text-amber-800',
  Assigned: 'bg-sky-100 text-sky-800',
  'In Progress': 'bg-orbis-blue-50 text-orbis-blue-700 ring-1 ring-orbis-blue-200',
  Completed: 'bg-emerald-100 text-emerald-800',
};

export function LiveCallBoard() {
  const {
    calls,
    users,
    techLogs,
    createAdminCall,
    updateCallAssignmentAndStatus,
  } = useOrbisData();

  const engineers = useMemo(
    () => users.filter((u) => u.role === 'engineer' && u.status === 'active'),
    [users]
  );

  const [statusFilter, setStatusFilter] = useState('All');
  const [dateFilter, setDateFilter] = useState(''); // html YYYY-MM-DD, empty = All dates
  const [selectedCall, setSelectedCall] = useState(null);
  const [completingCall, setCompletingCall] = useState(null);
  const [pendingModalCall, setPendingModalCall] = useState(null);
  const [pendingReasonInput, setPendingReasonInput] = useState('');
  const [syncNotice, setSyncNotice] = useState('');

  const [newCall, setNewCall] = useState({
    customer_name: '',
    customer_phone: '',
    device_category: 'Computer',
    device_categories: ['Computer'],
    issue_description: '',
    priority: 'medium',
    assigned_engineer_id: '',
    html_date: getTodayHtmlInputDate(),
    html_time: getNowHtmlInputTime(),
  });
  const [creating, setCreating] = useState(false);

  const ADMIN_CATEGORIES = [
    'Computer',
    'Laptop',
    'CCTV',
    'Networking',
    'IT Accessories',
    'Printer',
  ];

  const enrichedCalls = useMemo(() => {
    return calls
      .map((c) => {
        const callDate = c.call_date || formatDateOnly(c.created_at || c.updated_at);
        const callTime = resolveCallTimeForDateSort(c);
        return { ...c, _callDate: callDate, _callTime: callTime };
      })
      .sort((a, b) => {
        // Sort date-wise & time-wise (newest first in UI; Code.gs maintains Stack LIFO sheet order)
        const keyA = `${a._callDate.split('-').reverse().join('-')} ${a._callTime}`;
        const keyB = `${b._callDate.split('-').reverse().join('-')} ${b._callTime}`;
        return keyB.localeCompare(keyA);
      });
  }, [calls]);

  const filteredCalls = useMemo(() => {
    const targetDdMmYyyy = htmlDateToDdMmYyyy(dateFilter);
    return enrichedCalls.filter((c) => {
      const statusOk = statusFilter === 'All' || c.status === statusFilter;
      const dateOk = !targetDdMmYyyy || c._callDate === targetDdMmYyyy;
      return statusOk && dateOk;
    });
  }, [enrichedCalls, statusFilter, dateFilter]);

  const uniqueFilteredCallCount = useMemo(
    () => deduplicateCallsByRoot(filteredCalls).length,
    [filteredCalls]
  );

  const selectedTechLogs = useMemo(() => {
    if (!selectedCall) return [];
    return techLogs.filter((t) => t.call_id === selectedCall.call_id);
  }, [selectedCall, techLogs]);

  async function handleCreateCall(e) {
    e.preventDefault();
    if (newCall.device_categories.length === 0) {
      setSyncNotice('Please select at least one Service Category.');
      return;
    }
    setCreating(true);
    try {
      const callDate = htmlDateToDdMmYyyy(newCall.html_date) || formatDateOnly(new Date());
      const callTime = newCall.html_time ? `${newCall.html_time}:00` : formatTimeOnly(new Date());
      const created = await createAdminCall({
        ...newCall,
        device_category: newCall.device_categories.join(', '),
        call_date: callDate,
        call_time: callTime,
        status: 'Pending',
        pending_reason: newCall.assigned_engineer_id
          ? 'Dispatched — awaiting engineer start'
          : 'Awaiting engineer assignment',
      });
      setSyncNotice(
        `Call ${created.ticket_no} logged (${callDate} ${callTime}) and auto-synced.`
      );
      setNewCall({
        customer_name: '',
        customer_phone: '',
        device_category: 'Computer',
        device_categories: ['Computer'],
        issue_description: '',
        priority: 'medium',
        assigned_engineer_id: '',
        html_date: getTodayHtmlInputDate(),
        html_time: getNowHtmlInputTime(),
      });
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="min-w-0 space-y-4">
      {/* Write Daily Call Form with Date & Time */}
      <div className="orbis-card-light rounded-2xl border border-orbis-blue-200/80 p-3.5 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Plus className="h-5 w-5 text-orbis-blue-600" />
            <h3 className="text-base font-bold text-ink-800">
              Write Daily Call
            </h3>
          </div>
        </div>

        {syncNotice && (
          <div className="mt-3 rounded-xl border border-orbis-blue-200 bg-orbis-blue-50 px-4 py-2 text-xs font-semibold text-orbis-blue-800">
            {syncNotice}
          </div>
        )}

        <form onSubmit={handleCreateCall} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-8">
          <div className="min-w-0 lg:col-span-1">
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">
              Call Date
            </label>
            <input
              type="date"
              required
              value={newCall.html_date}
              onChange={(e) => setNewCall({ ...newCall, html_date: e.target.value })}
              className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium"
            />
          </div>
          <div className="min-w-0 lg:col-span-1">
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">
              Call Time
            </label>
            <input
              type="time"
              required
              value={newCall.html_time}
              onChange={(e) => setNewCall({ ...newCall, html_time: e.target.value })}
              className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium"
            />
          </div>
          <div className="min-w-0 lg:col-span-1">
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">
              Customer *
            </label>
            <input
              required
              type="text"
              placeholder="Customer Name"
              value={newCall.customer_name}
              onChange={(e) => setNewCall({ ...newCall, customer_name: e.target.value })}
              className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-orbis-blue-500 focus:outline-none"
            />
          </div>
          <div className="min-w-0 lg:col-span-1">
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">
              Phone
            </label>
            <input
              type="tel"
              placeholder="+91 98..."
              value={newCall.customer_phone}
              onChange={(e) => setNewCall({ ...newCall, customer_phone: e.target.value })}
              className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-orbis-blue-500 focus:outline-none"
            />
          </div>
          <div className="min-w-0 lg:col-span-1">
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">
              Category *
            </label>
            <MultiCategoryDropdown
              options={ADMIN_CATEGORIES}
              selected={newCall.device_categories}
              onChange={(next) =>
                setNewCall((prev) => ({
                  ...prev,
                  device_categories: next,
                  device_category: next.join(', '),
                }))
              }
              placeholder="Category..."
              buttonClassName="bg-white"
            />
          </div>
          <div className="min-w-0 lg:col-span-2">
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">
              Issue / Work Description *
            </label>
            <input
              required
              type="text"
              placeholder="Describe issue..."
              value={newCall.issue_description}
              onChange={(e) => setNewCall({ ...newCall, issue_description: e.target.value })}
              className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-orbis-blue-500 focus:outline-none"
            />
          </div>
          <div className="flex min-w-0 items-end gap-2 lg:col-span-1">
            <div className="w-full min-w-0 flex-1">
              <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                Engineer
              </label>
              <select
                value={newCall.assigned_engineer_id}
                onChange={(e) => setNewCall({ ...newCall, assigned_engineer_id: e.target.value })}
                className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold focus:border-orbis-blue-500 focus:outline-none"
              >
                <option value="">Unassigned</option>
                {engineers.map((eng) => (
                  <option key={eng.uid} value={eng.uid}>
                    {eng.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={creating}
              className="orbis-btn-primary shrink-0 rounded-xl px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
            >
              {creating ? '...' : 'Save'}
            </button>
          </div>
        </form>
      </div>

      {/* Live Call Dispatch Board (Date-Wise & Status Filtered) */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-200 px-3.5 py-3 sm:px-6 sm:py-4 lg:flex-row lg:items-center">
          <div className="flex min-w-0 items-center gap-2">
            <ClipboardList className="h-5 w-5 shrink-0 text-orbis-blue-600" />
            <h3 className="text-sm font-bold text-ink-800 sm:text-base">
              Daily Calls Register ({uniqueFilteredCallCount})
            </h3>
          </div>

          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            <div className="flex w-full min-w-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-pearl-50 px-2.5 py-1.5 sm:w-auto sm:py-1">
              <CalendarDays className="h-3.5 w-3.5 shrink-0 text-orbis-blue-600" />
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="w-full min-w-0 flex-1 bg-transparent text-xs font-semibold text-slate-700 focus:outline-none sm:w-auto"
              />
              {dateFilter && (
                <button
                  type="button"
                  onClick={() => setDateFilter('')}
                  className="orbis-btn-glass-light shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-bold text-orbis-blue-600"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="orbis-tab-track grid w-full grid-cols-2 gap-1 rounded-xl p-1 sm:inline-flex sm:w-auto">
              {['All', 'Pending', 'In Progress', 'Completed'].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`min-w-0 truncate rounded-lg px-2.5 py-1.5 text-center text-xs font-semibold transition sm:px-3 sm:py-1 ${
                    statusFilter === tab
                      ? 'orbis-tab-active'
                      : 'text-slate-600 hover:bg-orbis-gold-50/70'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {filteredCalls.map((call) => (
            <div
              key={call.call_id}
              className="flex flex-col justify-between gap-3 px-3.5 py-3.5 sm:gap-4 sm:px-6 sm:py-4 lg:flex-row lg:items-center"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <span className="wrap-anywhere font-mono text-xs font-bold text-orbis-blue-700 sm:text-sm">
                    {call.ticket_no || call.call_id}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-orbis-blue-700 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-orbis-gold-200 sm:text-[11px]">
                    <CalendarDays className="h-3 w-3 shrink-0" />
                    {call._callDate}
                    <Clock className="ml-1 h-3 w-3 shrink-0 text-orbis-blue-300" />
                    {call._callTime}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold sm:text-xs ${
                      STATUS_BADGES[call.status] || 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {call.status}
                  </span>
                  <span className="wrap-anywhere rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 sm:text-xs">
                    {call.device_category}
                  </span>
                  {call.sheets_synced && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                      <CheckCircle2 className="h-3 w-3 shrink-0" />
                      Synced to Sheet
                    </span>
                  )}
                </div>

                <div className="wrap-anywhere text-sm font-semibold text-ink-800">
                  {call.customer_name}{' '}
                  <span className="font-normal text-slate-500">
                    {call.customer_phone ? `(${call.customer_phone})` : ''}
                  </span>
                </div>
                <p className="wrap-anywhere text-xs text-slate-600 sm:text-sm">{call.issue_description}</p>

                {call.status === 'Pending' && call.pending_reason && (
                  <div className="mt-1 inline-flex max-w-full items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span className="wrap-anywhere">Pending Reason: {call.pending_reason}</span>
                  </div>
                )}
              </div>

              <div className="grid w-full shrink-0 grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-2.5">
                <select
                  value={call.assigned_engineer_id || ''}
                  onChange={(e) =>
                    updateCallAssignmentAndStatus(call.call_id, {
                      assigned_engineer_id: e.target.value,
                    })
                  }
                  className="w-full min-w-0 rounded-lg border border-slate-200 bg-pearl-50 px-2.5 py-2 text-xs font-semibold text-slate-700 sm:w-auto sm:py-1.5"
                >
                  <option value="">Unassigned</option>
                  {engineers.map((eng) => (
                    <option key={eng.uid} value={eng.uid}>
                      {eng.name}
                    </option>
                  ))}
                </select>

                <select
                  value={call.status}
                  onChange={(e) => {
                    const nextStatus = e.target.value;
                    if (nextStatus === 'Completed') {
                      setCompletingCall(call);
                      return;
                    }
                    if (nextStatus === 'Pending') {
                      setPendingModalCall(call);
                      setPendingReasonInput(call.pending_reason || '');
                      return;
                    }
                    updateCallAssignmentAndStatus(call.call_id, {
                      status: nextStatus,
                      pending_reason: '',
                    });
                  }}
                  className="w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 sm:w-auto sm:py-1.5"
                >
                  <option value="Pending">Pending</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Completed">Completed</option>
                </select>

                {call.status === 'Completed' && (
                  <button
                    type="button"
                    onClick={() => setSelectedCall(call)}
                    className="orbis-btn-primary col-span-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white sm:col-span-1 sm:w-auto sm:py-1.5"
                  >
                    <Lock className="h-3.5 w-3.5 shrink-0 text-orbis-gold-300" />
                    Authorized Tech Drawer
                  </button>
                )}
              </div>
            </div>
          ))}
          {filteredCalls.length === 0 && (
            <div className="py-12 text-center text-sm text-slate-500">
              No daily calls match the selected date / status filter.
            </div>
          )}
        </div>
      </div>

      {/* Mandatory Pending Reason Modal */}
      {pendingModalCall && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-orbis-blue-900/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h4 className="text-base font-bold text-ink-800">
              Mandatory Pending Reason — {pendingModalCall.ticket_no}
            </h4>
            <p className="mt-1 text-xs text-slate-500">
              This exact reason is synced to 4_Daily_Calls and broadcast to the Engineers WhatsApp Group.
            </p>
            <textarea
              rows={3}
              required
              value={pendingReasonInput}
              onChange={(e) => setPendingReasonInput(e.target.value)}
              placeholder="e.g. Waiting for customer approval on SSD replacement..."
              className="mt-3 w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-orbis-blue-500 focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingModalCall(null)}
                className="orbis-btn-glass-light rounded-xl px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!pendingReasonInput.trim()}
                onClick={async () => {
                  await updateCallAssignmentAndStatus(pendingModalCall.call_id, {
                    status: 'Pending',
                    pending_reason: pendingReasonInput.trim(),
                  });
                  setPendingModalCall(null);
                }}
                className="orbis-btn-amber rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                Save Pending Status
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Authorized Technical Drawer for Completed Calls */}
      {selectedCall && (
        <div className="fixed inset-0 z-50 flex justify-end bg-orbis-blue-900/40 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl">
            <div className="orbis-brand-surface flex items-center justify-between gap-3 px-4 py-3.5 text-white sm:px-6 sm:py-4">
              <div className="min-w-0 flex-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-orbis-gold-300">
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                  5_Service_Tech_Log (Authorized Only)
                </div>
                <h4 className="mt-0.5 wrap-anywhere text-base font-bold sm:text-lg">
                  {selectedCall.ticket_no} — {selectedCall.customer_name}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCall(null)}
                className="shrink-0 rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
              <div className="rounded-xl bg-pearl-50 p-4 text-sm">
                <div className="font-semibold text-ink-800">Resolution Summary</div>
                <p className="mt-1 text-slate-600">
                  {selectedCall.resolution_notes || 'Completed by engineer.'}
                </p>
                <div className="mt-2 text-xs text-slate-500">
                  Completed At: {formatTimestamp(selectedCall.completed_at || selectedCall.updated_at)}
                </div>
              </div>

              <div>
                <h5 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Replaced Parts, Serial Numbers &amp; Material Numbers
                </h5>

                {selectedTechLogs.length > 0 ? (
                  <div className="mt-3 space-y-3">
                    {selectedTechLogs.map((log) => (
                      <div
                        key={log.tech_log_id}
                        className="rounded-xl border border-slate-200 p-4 text-sm"
                      >
                        <div className="text-xs text-slate-500">
                          Diagnosis: <span className="font-medium text-slate-800">{log.diagnosis}</span>
                        </div>
                        <div className="mt-1 text-xs text-slate-500">
                          Action: <span className="font-medium text-slate-800">{log.action_taken}</span>
                        </div>
                        <div className="mt-3 space-y-2">
                          {(log.parts_replaced || []).map((part, idx) => (
                            <div
                              key={`${part.item_id}-${idx}`}
                              className="rounded-lg bg-pearl-50 p-3 text-xs"
                            >
                              <div className="font-bold text-ink-800">
                                {part.part_name} × {part.quantity}
                              </div>
                              <div className="mt-1 grid grid-cols-1 gap-1.5 font-mono text-slate-600 sm:grid-cols-2 sm:gap-2">
                                <div className="wrap-anywhere">Material No: {part.material_number}</div>
                                <div className="wrap-anywhere">New Serial: {part.replaced_part_serial}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-3 space-y-2">
                    {(selectedCall.parts_used || []).map((part, idx) => (
                      <div
                        key={`${part.item_id}-${idx}`}
                        className="rounded-xl border border-slate-200 p-3 text-xs"
                      >
                        <div className="font-bold text-ink-800">
                          {part.part_name || part.item_id} × {part.quantity}
                        </div>
                        <div className="mt-1 font-mono text-slate-600">
                          Material No: {part.material_number || 'N/A'} | Serial:{' '}
                          {part.serial_number || 'N/A'}
                        </div>
                      </div>
                    ))}
                    {(!selectedCall.parts_used || selectedCall.parts_used.length === 0) && (
                      <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                        No replaced parts were logged on this call.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {completingCall && (
        <CompleteJobModal
          call={completingCall}
          onClose={() => setCompletingCall(null)}
          onCompleted={(result) => {
            setSyncNotice(
              `Completed ${completingCall.ticket_no || completingCall.call_id} on ${result.completed_date} at ${result.completed_time} and synced to 5_Service_Tech_Log (top of stack).`
            );
          }}
        />
      )}
    </div>
  );
}
