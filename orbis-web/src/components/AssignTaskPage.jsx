import { useMemo, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  MapPin,
  Phone,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { useOrbisData } from '../context/useOrbisData';
import { dateSortKey, resolveCallTimeForDateSort } from '../lib/callRollover';
import { SUPER_ADMIN_UID } from '../lib/firebase';
import { formatDateOnly } from '../lib/time';
import { CompleteJobModal } from './CompleteJobModal';

const STATUS_STYLES = {
  Pending: {
    badge: 'bg-amber-100 text-amber-800 ring-1 ring-amber-300',
    dot: 'bg-amber-500',
  },
  Open: {
    badge: 'bg-amber-100 text-amber-800 ring-1 ring-amber-300',
    dot: 'bg-amber-500',
  },
  Assigned: {
    badge: 'bg-indigo-100 text-indigo-800 ring-1 ring-indigo-300',
    dot: 'bg-indigo-500',
  },
  'In Progress': {
    badge: 'bg-sky-100 text-sky-800 ring-1 ring-sky-300',
    dot: 'bg-sky-500',
  },
  Completed: {
    badge: 'bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300',
    dot: 'bg-emerald-500',
  },
};

const ROLE_LABELS = {
  admin: 'Admin',
  sub_admin: 'Sub Admin',
  engineer: 'Engineer',
};

export function AssignTaskPage() {
  const {
    calls,
    users,
    userProfile,
    assignCall,
    updateOwnAssignedJobStatus,
  } = useOrbisData();

  const [myJobsTab, setMyJobsTab] = useState('Active');
  const [assignTab, setAssignTab] = useState('Unassigned');
  const [draftAssignees, setDraftAssignees] = useState({});
  const [assigningCallId, setAssigningCallId] = useState('');
  const [assignNotice, setAssignNotice] = useState('');
  const [updatingJobId, setUpdatingJobId] = useState('');
  const [pendingPromptCallId, setPendingPromptCallId] = useState('');
  const [pendingReasonText, setPendingReasonText] = useState('');
  const [resolutionTextById, setResolutionTextById] = useState({});
  const [completingCall, setCompletingCall] = useState(null);
  const [statusNotice, setStatusNotice] = useState('');

  const assignableUsers = useMemo(() => {
    const rolePriority = { engineer: 0, sub_admin: 1, admin: 2 };
    return users
      .filter(
        (u) =>
          u.status === 'active' &&
          u.role !== 'super_admin' &&
          u.uid !== SUPER_ADMIN_UID
      )
      .sort((a, b) => {
        const pa = rolePriority[a.role] ?? 9;
        const pb = rolePriority[b.role] ?? 9;
        if (pa !== pb) return pa - pb;
        return (a.name || '').localeCompare(b.name || '');
      });
  }, [users]);

  const normalizedCalls = useMemo(() => {
    const sorted = calls
      .map((c) => {
        const callDate = c.call_date || formatDateOnly(c.created_at || c.updated_at);
        const callTime = resolveCallTimeForDateSort(c);
        return {
          ...c,
          _callDate: callDate,
          _callTime: callTime,
          _categories:
            Array.isArray(c.device_categories) && c.device_categories.length > 0
              ? c.device_categories
              : String(c.device_category || 'Service')
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean),
        };
      })
      .sort((a, b) => {
        const keyA = `${dateSortKey(a._callDate)} ${a._callTime}`;
        const keyB = `${dateSortKey(b._callDate)} ${b._callTime}`;
        return keyB.localeCompare(keyA);
      });

    // Keep only the latest calendar-day entry per job so assigned/in-progress jobs
    // don't appear twice across rollover boundaries.
    const latestByRoot = new Map();
    for (const item of sorted) {
      const rootKey = String(
        item.root_call_id || item.ticket_no || item.call_id || ''
      ).trim();
      if (!rootKey || latestByRoot.has(rootKey)) continue;
      latestByRoot.set(rootKey, item);
    }
    return Array.from(latestByRoot.values());
  }, [calls]);

  // Jobs assigned specifically to the currently logged-in user (engineer/staff)
  const myAssignedJobs = useMemo(() => {
    if (!userProfile?.uid) return [];
    return normalizedCalls.filter((c) => c.assigned_engineer_id === userProfile.uid);
  }, [normalizedCalls, userProfile]);

  const myJobCounts = useMemo(() => {
    const completed = myAssignedJobs.filter((c) => c.status === 'Completed').length;
    return {
      Active: myAssignedJobs.length - completed,
      Completed: completed,
      All: myAssignedJobs.length,
    };
  }, [myAssignedJobs]);

  const filteredMyJobs = useMemo(() => {
    if (myJobsTab === 'Active') {
      return myAssignedJobs.filter((c) => c.status !== 'Completed');
    }
    if (myJobsTab === 'Completed') {
      return myAssignedJobs.filter((c) => c.status === 'Completed');
    }
    return myAssignedJobs;
  }, [myAssignedJobs, myJobsTab]);

  // Calls available to assign / reassign
  const activeAssignableCalls = useMemo(() => {
    return normalizedCalls.filter(
      (c) => c.status !== 'Completed' && c.status !== 'Cancelled'
    );
  }, [normalizedCalls]);

  const assignCounts = useMemo(() => {
    let unassigned = 0;
    let assigned = 0;
    for (const c of activeAssignableCalls) {
      if (c.assigned_engineer_id) assigned += 1;
      else unassigned += 1;
    }
    return {
      Unassigned: unassigned,
      Assigned: assigned,
      'All Active': activeAssignableCalls.length,
    };
  }, [activeAssignableCalls]);

  const filteredAssignCalls = useMemo(() => {
    if (assignTab === 'Unassigned') {
      return activeAssignableCalls.filter((c) => !c.assigned_engineer_id);
    }
    if (assignTab === 'Assigned') {
      return activeAssignableCalls.filter((c) => Boolean(c.assigned_engineer_id));
    }
    return activeAssignableCalls;
  }, [activeAssignableCalls, assignTab]);

  // All assigned jobs across the team (read-only status overview for Admin, Sub-Admin & Engineers)
  const teamAssignedJobs = useMemo(() => {
    return normalizedCalls.filter((c) => Boolean(c.assigned_engineer_id));
  }, [normalizedCalls]);

  async function handleAssignSubmit(call, targetUid) {
    setAssignNotice('');
    setAssigningCallId(call.call_id);
    try {
      await assignCall(call, targetUid);
      const targetUser = assignableUsers.find((u) => u.uid === targetUid);
      setAssignNotice(
        targetUser
          ? `Assigned ${call.ticket_no || call.call_id} to ${targetUser.name || targetUser.email} and sent notification.`
          : `Unassigned ${call.ticket_no || call.call_id}.`
      );
    } catch (err) {
      setAssignNotice(err.message || 'Unable to assign task.');
    } finally {
      setAssigningCallId('');
    }
  }

  async function handleOwnStatusChange(call, nextStatus) {
    setStatusNotice('');
    if (!nextStatus || nextStatus === call.status) return;
    if (nextStatus === 'Completed') {
      setPendingPromptCallId('');
      setCompletingCall(call);
      return;
    }
    if (nextStatus === 'Pending') {
      setPendingPromptCallId(call.call_id);
      setPendingReasonText(call.pending_reason || '');
      return;
    }
    setPendingPromptCallId('');
    setUpdatingJobId(call.call_id);
    try {
      await updateOwnAssignedJobStatus(call, {
        status: nextStatus,
      });
      setStatusNotice(
        `Updated your job ${call.ticket_no || call.call_id} status to ${nextStatus}.`
      );
    } catch (err) {
      setStatusNotice(err.message || 'Unable to update job status.');
    } finally {
      setUpdatingJobId('');
    }
  }

  async function submitPendingReason(call) {
    setStatusNotice('');
    if (!pendingReasonText.trim()) {
      setStatusNotice('Please enter a pending reason.');
      return;
    }
    setUpdatingJobId(call.call_id);
    try {
      await updateOwnAssignedJobStatus(call, {
        status: 'Pending',
        pending_reason: pendingReasonText.trim(),
      });
      setPendingPromptCallId('');
      setPendingReasonText('');
      setStatusNotice(`Marked your job ${call.ticket_no || call.call_id} as Pending.`);
    } catch (err) {
      setStatusNotice(err.message || 'Unable to update pending reason.');
    } finally {
      setUpdatingJobId('');
    }
  }

  return (
    <main className="mx-auto w-full min-w-0 max-w-7xl space-y-4 px-3 py-3.5 sm:space-y-5 sm:px-6 sm:py-5 lg:px-8">
      {/* 1. My Assigned Jobs — Only Assigned Engineer Manipulates Own Job Status */}
      <section className="orbis-card-light overflow-hidden rounded-2xl border border-orbis-blue-300/90 shadow-md">
        <div className="border-b border-orbis-blue-200 bg-gradient-to-r from-orbis-blue-50 via-white to-orbis-gold-50 px-3.5 py-3 sm:px-5 sm:py-3.5">
          <div className="flex flex-col justify-between gap-2.5 lg:flex-row lg:items-center">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-orbis-blue-200/80 bg-white text-orbis-blue-700">
                <Briefcase className="h-4.5 w-4.5" strokeWidth={1.75} />
              </div>
              <div className="min-w-0">
                <h1 className="wrap-anywhere text-sm font-extrabold text-ink-800 sm:text-lg">
                  My Assigned Jobs ({userProfile?.name || userProfile?.email || 'Me'})
                </h1>
                <p className="text-[11px] text-slate-600 sm:text-xs">
                  Update the job status for calls assigned directly to you
                </p>
              </div>
            </div>

            <div className="orbis-tab-track grid w-full grid-cols-3 gap-1 rounded-xl p-1 sm:inline-flex sm:w-auto">
              {['Active', 'Completed', 'All'].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setMyJobsTab(tab)}
                  className={`min-w-0 truncate whitespace-nowrap rounded-lg px-1.5 py-1.5 text-center text-[10.5px] font-bold transition sm:px-3 sm:py-1 sm:text-xs ${
                    myJobsTab === tab
                      ? 'orbis-tab-active'
                      : 'text-slate-600 hover:bg-orbis-gold-50/70'
                  }`}
                >
                  {tab} ({myJobCounts[tab] ?? 0})
                </button>
              ))}
            </div>
          </div>

          {statusNotice && (
            <div className="mt-2.5 flex items-start gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span className="wrap-anywhere">{statusNotice}</span>
            </div>
          )}
        </div>

        <div className="orbis-scrollbar max-h-[420px] divide-y divide-slate-100 overflow-x-hidden overflow-y-auto bg-white sm:max-h-[460px]">
          {filteredMyJobs.map((call) => {
            const statusStyle = STATUS_STYLES[call.status] || STATUS_STYLES.Pending;
            const isPromptingPending = pendingPromptCallId === call.call_id;
            const isCompleted = call.status === 'Completed';
            return (
              <div
                key={call.call_id}
                className="px-3.5 py-3 transition hover:bg-pearl-50/60 sm:px-6"
              >
                <div className="flex flex-col justify-between gap-2.5 lg:flex-row lg:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-orbis-gold-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-orbis-gold-800 ring-1 ring-orbis-gold-300 sm:px-2 sm:text-[11px]">
                          <Clock className="h-3 w-3 text-orbis-blue-700" />
                          {call._callDate} {call._callTime}
                        </span>
                        <span className="font-mono text-[11px] font-bold text-orbis-blue-700 sm:text-xs">
                          {call.ticket_no || call.call_id}
                        </span>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold sm:px-2.5 sm:text-[11px] ${statusStyle.badge}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${statusStyle.dot}`} />
                        {call.status || 'Assigned'}
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span className="wrap-anywhere text-xs font-extrabold text-ink-800 sm:text-sm">
                        {call.customer_name || 'Customer'}
                      </span>
                      {call.customer_phone && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 sm:text-xs">
                          <Phone className="h-3 w-3 shrink-0 text-orbis-blue-600" />
                          {call.customer_phone}
                        </span>
                      )}
                    </div>

                    <p className="mt-1 wrap-anywhere text-xs font-medium leading-relaxed text-slate-700 sm:text-sm">
                      {call.issue_description || 'No issue description'}
                    </p>

                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                      {call._categories.map((cat) => (
                        <span
                          key={cat}
                          className="inline-flex items-center gap-1 rounded-full bg-orbis-gold-50 px-2 py-0.5 font-semibold text-orbis-gold-800 ring-1 ring-orbis-gold-300"
                        >
                          <Wrench className="h-2.5 w-2.5 text-orbis-blue-600" />
                          {cat}
                        </span>
                      ))}
                      {call.customer_address && (
                        <span className="inline-flex min-w-0 items-center gap-1 wrap-anywhere text-slate-500">
                          <MapPin className="h-3 w-3 shrink-0 text-orbis-gold-600" />
                          <span className="wrap-anywhere">{call.customer_address}</span>
                        </span>
                      )}
                      {call.assigned_by_name && (
                        <span className="text-slate-500">
                          Assigned by: <strong>{call.assigned_by_name}</strong>
                        </span>
                      )}
                    </div>
                  </div>

                  {!isCompleted && (
                    <div className="w-full shrink-0 sm:w-auto">
                      <select
                        aria-label={`Change job status for ${call.ticket_no || call.call_id}`}
                        value={call.status || 'Assigned'}
                        disabled={updatingJobId === call.call_id}
                        onChange={(e) => handleOwnStatusChange(call, e.target.value)}
                        className="w-full rounded-xl border border-orbis-blue-300 bg-pearl-50 px-2.5 py-2 text-xs font-bold text-orbis-blue-800 shadow-xs focus:border-orbis-blue-500 focus:bg-white focus:outline-none disabled:opacity-60 sm:w-auto sm:px-3 sm:py-1.5"
                      >
                        <option value="Assigned">Assigned</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Pending">Pending</option>
                        <option value="Completed">Completed</option>
                      </select>
                    </div>
                  )}
                </div>

                {isCompleted && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-emerald-800">
                    {(call.completed_date || call.completed_time) && (
                      <span className="rounded bg-emerald-50 px-2 py-0.5 font-semibold ring-1 ring-emerald-200">
                        Completed: {call.completed_date} {call.completed_time}
                      </span>
                    )}
                    {Array.isArray(call.parts_used) &&
                      call.parts_used.map((part, pIdx) => (
                        <span
                          key={`${call.call_id}-part-${pIdx}`}
                          className="wrap-anywhere rounded bg-orbis-blue-50 px-2 py-0.5 font-semibold text-orbis-blue-800 ring-1 ring-orbis-blue-200"
                        >
                          Part: {part.part_name} (S/N: {part.serial_number || part.replaced_part_serial || 'N/A'})
                        </span>
                      ))}
                  </div>
                )}

                {!isCompleted && (
                  <div className="mt-2.5 flex items-center gap-2">
                    <input
                      type="text"
                      value={resolutionTextById[call.call_id] ?? call.resolution_notes ?? ''}
                      onChange={(e) =>
                        setResolutionTextById((prev) => ({
                          ...prev,
                          [call.call_id]: e.target.value,
                        }))
                      }
                      placeholder="Optional resolution notes when marking Completed..."
                      className="w-full min-w-0 rounded-lg border border-slate-200 bg-pearl-50 px-2.5 py-1.5 text-xs focus:border-orbis-blue-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                )}

                {isPromptingPending && (
                  <div className="mt-2 flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50/90 p-2.5 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={pendingReasonText}
                      onChange={(e) => setPendingReasonText(e.target.value)}
                      placeholder="Enter mandatory pending reason..."
                      className="h-9 w-full min-w-0 flex-1 rounded-xl border border-amber-300 bg-white px-3 text-xs focus:outline-none"
                    />
                    <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0 sm:items-center">
                      <button
                        type="button"
                        disabled={updatingJobId === call.call_id}
                        onClick={() => submitPendingReason(call)}
                        className="orbis-btn-amber inline-flex h-9 items-center justify-center rounded-xl px-3.5 text-xs font-bold text-white disabled:opacity-60"
                      >
                        Save Pending
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPendingPromptCallId('');
                          setPendingReasonText('');
                        }}
                        className="orbis-btn-glass-light inline-flex h-9 items-center justify-center rounded-xl px-3.5 text-xs font-semibold text-slate-700"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {filteredMyJobs.length === 0 && (
            <div className="px-4 py-8 text-center text-xs font-medium text-slate-500 sm:text-sm">
              No {myJobsTab.toLowerCase()} jobs assigned to you yet.
            </div>
          )}
        </div>
      </section>

      {/* 2. Assign Task to Engineer & Send Login Notification */}
      <section className="orbis-card-light overflow-hidden rounded-2xl border border-orbis-gold-300/90 shadow-md">
        <div className="border-b border-orbis-gold-200 bg-gradient-to-r from-orbis-blue-50 via-pearl-50 to-orbis-gold-50 px-3.5 py-3 sm:px-5 sm:py-3.5">
          <div className="flex flex-col justify-between gap-2.5 lg:flex-row lg:items-center">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-orbis-blue-200/80 bg-white text-orbis-blue-700">
                <UserCheck className="h-4.5 w-4.5" strokeWidth={1.75} />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-extrabold text-ink-800 sm:text-lg">
                  Assign Task to Engineer
                </h2>
                <p className="text-[11px] leading-snug text-slate-600 sm:text-xs">
                  Assign calls to an engineer — sends an instant login notification to that engineer
                </p>
              </div>
            </div>

            <div className="orbis-tab-track grid w-full grid-cols-3 gap-1 rounded-xl p-1 sm:inline-flex sm:w-auto">
              {['Unassigned', 'Assigned', 'All Active'].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setAssignTab(tab)}
                  className={`min-w-0 truncate whitespace-nowrap rounded-lg px-1.5 py-1.5 text-center text-[10.5px] font-bold transition sm:px-3 sm:py-1 sm:text-xs ${
                    assignTab === tab
                      ? 'orbis-tab-active'
                      : 'text-slate-600 hover:bg-orbis-gold-50/70'
                  }`}
                >
                  {tab} ({assignCounts[tab] ?? 0})
                </button>
              ))}
            </div>
          </div>

          {assignNotice && (
            <div className="mt-2.5 wrap-anywhere rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
              {assignNotice}
            </div>
          )}
        </div>

        <div className="orbis-scrollbar max-h-[380px] divide-y divide-slate-100 overflow-x-hidden overflow-y-auto bg-white">
          {filteredAssignCalls.map((call) => {
            const statusStyle = STATUS_STYLES[call.status] || STATUS_STYLES.Pending;
            const selectedUid =
              draftAssignees[call.call_id] !== undefined
                ? draftAssignees[call.call_id]
                : call.assigned_engineer_id || '';
            return (
              <div
                key={call.call_id}
                className="flex flex-col justify-between gap-2.5 px-3.5 py-3 transition hover:bg-pearl-50/60 sm:px-6 lg:flex-row lg:items-center"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <span className="font-mono text-[11px] font-bold text-orbis-blue-700 sm:text-xs">
                      {call.ticket_no || call.call_id}
                    </span>
                    <span className="rounded bg-orbis-gold-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-orbis-gold-800 sm:text-[11px]">
                      {call._callDate} {call._callTime}
                    </span>
                    <span className="wrap-anywhere text-xs font-extrabold text-ink-800 sm:text-sm">
                      {call.customer_name || 'Customer'}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${statusStyle.badge}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${statusStyle.dot}`} />
                      {call.status || 'Pending'}
                    </span>
                  </div>
                  <p className="mt-1 wrap-anywhere text-xs text-slate-600">
                    {call.issue_description || 'No issue description'}
                  </p>
                  <div className="mt-1 text-[11px] font-semibold text-orbis-blue-700">
                    {call.assigned_engineer_name
                      ? `Assigned to: ${call.assigned_engineer_name}`
                      : 'Unassigned'}
                  </div>
                </div>

                <div className="grid w-full min-w-0 shrink-0 grid-cols-1 gap-2 sm:flex sm:w-auto sm:items-center">
                  <select
                    aria-label={`Select engineer for ${call.ticket_no || call.call_id}`}
                    value={selectedUid}
                    disabled={assigningCallId === call.call_id}
                    onChange={(e) =>
                      setDraftAssignees((prev) => ({
                        ...prev,
                        [call.call_id]: e.target.value,
                      }))
                    }
                    className="h-9 w-full min-w-0 rounded-xl border border-orbis-blue-200/80 bg-white/90 px-3 text-xs font-semibold text-ink-800 shadow-xs focus:border-orbis-blue-500 focus:bg-white focus:outline-none sm:w-auto sm:min-w-[180px]"
                  >
                    <option value="">Unassigned</option>
                    {assignableUsers.map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.name || u.email} ({ROLE_LABELS[u.role] || u.role})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={assigningCallId === call.call_id}
                    onClick={() => handleAssignSubmit(call, selectedUid)}
                    className={`inline-flex h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-4 text-xs font-bold disabled:opacity-60 sm:w-auto ${
                      selectedUid
                        ? 'orbis-btn-primary text-white'
                        : 'orbis-btn-glass-light text-slate-700'
                    }`}
                  >
                    <ClipboardCheck className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {assigningCallId === call.call_id
                        ? 'Assigning...'
                        : selectedUid
                          ? 'Assign & Notify'
                          : 'Unassign'}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}

          {filteredAssignCalls.length === 0 && (
            <div className="px-4 py-8 text-center text-xs font-medium text-slate-500 sm:text-sm">
              No {assignTab.toLowerCase()} calls available.
            </div>
          )}
        </div>
      </section>

      {/* 3. All Assigned Jobs Live Status Overview (Read-Only for Admin, Sub-Admin & Other Engineers) */}
      <section className="orbis-card-light overflow-hidden rounded-2xl border border-slate-200 shadow-sm">
        <div className="border-b border-slate-200 bg-slate-50 px-3.5 py-3 sm:px-6">
          <div className="flex items-center gap-2">
            <Eye className="h-4 w-4 shrink-0 text-orbis-blue-600" />
            <h2 className="text-sm font-extrabold text-ink-800 sm:text-base">
              All Assigned Jobs Status ({teamAssignedJobs.length})
            </h2>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-600">
            Live read-only view for Admins, Sub-Admins, and team engineers
          </p>
        </div>

        <div className="orbis-scrollbar max-h-[340px] divide-y divide-slate-100 overflow-x-hidden overflow-y-auto bg-white">
          {teamAssignedJobs.map((call) => {
            const statusStyle = STATUS_STYLES[call.status] || STATUS_STYLES.Pending;
            return (
              <div
                key={call.call_id}
                className="flex flex-col justify-between gap-2 px-3.5 py-2.5 sm:flex-row sm:items-center sm:px-6"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <span className="font-mono text-[11px] font-bold text-orbis-blue-700">
                      {call.ticket_no || call.call_id}
                    </span>
                    <span className="wrap-anywhere text-xs font-bold text-ink-800">
                      {call.customer_name || 'Customer'}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-800 ring-1 ring-indigo-200">
                      <UserCheck className="h-3 w-3 shrink-0" />
                      {call.assigned_engineer_name}
                    </span>
                  </div>
                  <p className="mt-1 wrap-anywhere text-xs text-slate-600">
                    {call.issue_description}
                    {call.status === 'Pending' && call.pending_reason
                      ? ` • Pending Reason: ${call.pending_reason}`
                      : ''}
                    {call.status === 'Completed' && call.resolution_notes
                      ? ` • Notes: ${call.resolution_notes}`
                      : ''}
                  </p>
                </div>

                <span
                  className={`inline-flex shrink-0 items-center gap-1 self-start rounded-full px-2.5 py-0.5 text-[11px] font-bold sm:self-center ${statusStyle.badge}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${statusStyle.dot}`} />
                  {call.status || 'Assigned'}
                </span>
              </div>
            );
          })}

          {teamAssignedJobs.length === 0 && (
            <div className="px-4 py-8 text-center text-xs font-medium text-slate-500">
              No jobs have been assigned yet.
            </div>
          )}
        </div>
      </section>

      {completingCall && (
        <CompleteJobModal
          call={completingCall}
          initialResolutionNotes={resolutionTextById[completingCall.call_id] || ''}
          onClose={() => setCompletingCall(null)}
          onCompleted={(result) => {
            setStatusNotice(
              `Completed ${completingCall.ticket_no || completingCall.call_id} on ${result.completed_date} at ${result.completed_time}${
                result.parts_replaced?.length
                  ? ` (${result.parts_replaced.length} replaced part(s) logged to 5_Service_Tech_Log)`
                  : ' (logged to 5_Service_Tech_Log)'
              }.`
            );
          }}
        />
      )}
    </main>
  );
}
