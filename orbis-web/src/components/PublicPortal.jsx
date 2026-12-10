import { useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  MapPin,
  Phone,
  Send,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { useOrbisData } from '../context/useOrbisData';
import {
  dateSortKey,
  deduplicateCallsByRoot,
  resolveCallTimeForDateSort,
} from '../lib/callRollover';
import { formatDateOnly, htmlDateToDdMmYyyy } from '../lib/time';
import { MultiCategoryDropdown } from './MultiCategoryDropdown';

const STATUS_STYLES = {
  Pending: {
    badge: 'bg-amber-100 text-amber-800 ring-1 ring-amber-300',
    dot: 'bg-amber-500',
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

const VISIT_TYPE_LABELS = {
  in_store: 'In-Store',
  onsite: 'Onsite Visit',
  amc: 'AMC Contract',
};

function getDateHeadingLabel(ddMmYyyy) {
  const today = formatDateOnly(new Date());
  if (ddMmYyyy === today) return `Today (${ddMmYyyy})`;
  return ddMmYyyy || 'Unscheduled';
}

const SERVICE_CATEGORIES = [
  { value: 'Computer', label: 'Computer Repair' },
  { value: 'Laptop', label: 'Laptop Repair' },
  { value: 'CCTV', label: 'CCTV Installation' },
  { value: 'Networking', label: 'Networking & Wi-Fi' },
  { value: 'IT Accessories', label: 'IT Accessories' },
  { value: 'Printer', label: 'Printer Service' },
];

export function PublicPortal() {
  const { calls, userProfile, officeSettings, bookPublicCall } = useOrbisData();
  const officeName = (officeSettings?.office_name || '').trim() || 'Orbis Infosys';

  const [form, setForm] = useState({
    customer_name: '',
    customer_phone: '',
    customer_address: '',
    device_category: 'Laptop',
    device_categories: ['Laptop'],
    device_brand_model: '',
    call_type: 'in_store',
    issue_description: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [createdTicket, setCreatedTicket] = useState(null);
  const [formError, setFormError] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [dateFilter, setDateFilter] = useState('');

  const normalizedCalls = useMemo(() => {
    return calls.map((c) => {
      const callDate = c.call_date || formatDateOnly(c.created_at || c.updated_at);
      const callTime = resolveCallTimeForDateSort(c);
      const logStatus =
        c.status === 'In Progress' || c.status === 'Completed' ? c.status : 'Pending';
      return {
        ...c,
        _callDate: callDate,
        _callTime: callTime,
        _logStatus: logStatus,
        _categories:
          Array.isArray(c.device_categories) && c.device_categories.length > 0
            ? c.device_categories
            : String(c.device_category || 'Service')
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
      };
    });
  }, [calls]);

  const uniqueCalls = useMemo(
    () => deduplicateCallsByRoot(normalizedCalls),
    [normalizedCalls]
  );

  const statusCounts = useMemo(() => {
    const counts = {
      All: uniqueCalls.length,
      Pending: 0,
      'In Progress': 0,
      Completed: 0,
    };
    for (const c of uniqueCalls) {
      if (c._logStatus === 'Pending') counts.Pending += 1;
      else if (c._logStatus === 'In Progress') counts['In Progress'] += 1;
      else if (c._logStatus === 'Completed') counts.Completed += 1;
    }
    return counts;
  }, [uniqueCalls]);

  const groupedRecentCalls = useMemo(() => {
    const targetDate = htmlDateToDdMmYyyy(dateFilter);
    const filtered = normalizedCalls
      .filter((c) => {
        if (targetDate && c._callDate !== targetDate) return false;
        if (statusFilter === 'All') return true;
        return c._logStatus === statusFilter;
      })
      .sort((a, b) => {
        const keyA = `${dateSortKey(a._callDate)} ${a._callTime}`;
        const keyB = `${dateSortKey(b._callDate)} ${b._callTime}`;
        return keyB.localeCompare(keyA);
      });

    const groups = new Map();
    for (const call of filtered) {
      const key = call._callDate || 'Undated';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(call);
    }
    return Array.from(groups.entries()).map(([date, items]) => ({ date, items }));
  }, [normalizedCalls, dateFilter, statusFilter]);

  const totalFilteredCalls = useMemo(() => {
    if (!dateFilter) {
      return statusCounts[statusFilter] ?? 0;
    }
    return groupedRecentCalls.reduce((sum, group) => sum + group.items.length, 0);
  }, [dateFilter, statusFilter, statusCounts, groupedRecentCalls]);

  async function handleDailyCallSubmit(e) {
    e.preventDefault();
    setFormError('');
    if (form.device_categories.length === 0) {
      setFormError('Please select at least one Service Category.');
      return;
    }
    setSubmitting(true);
    try {
      const created = await bookPublicCall({
        ...form,
        device_category: form.device_categories.join(', '),
      });
      setCreatedTicket(created);
      setForm({
        customer_name: '',
        customer_phone: '',
        customer_address: '',
        device_category: 'Laptop',
        device_categories: ['Laptop'],
        device_brand_model: '',
        call_type: 'in_store',
        issue_description: '',
      });
    } catch (err) {
      setFormError(err.message || 'Unable to submit daily call. Please retry.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="w-full min-w-0 bg-pearl-50 pb-6 sm:pb-8">
      {/* Royal Sapphire Blue + Light Sky + Champagne Gold Hero WITH Embedded Daily Call List Form */}
      <section
        id="daily-call-form"
        className="orbis-brand-surface relative overflow-x-clip border-b border-orbis-gold-300/30 py-3 text-white sm:py-4"
      >
        <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8">
          {/* Compact Top Welcome + User Name Header */}
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-orbis-gold-200/25 pb-2.5 sm:mb-3.5 sm:pb-3">
            <div className="min-w-0 flex-1">
              <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-orbis-gold-100/90 sm:text-xs">
                <Sparkles className="h-3 w-3 text-white/75 sm:h-3.5 sm:w-3.5" strokeWidth={1.75} />
                {officeName}
              </div>
              <h1 className="mt-0.5 wrap-anywhere text-lg font-extrabold tracking-tight text-white sm:text-2xl lg:text-3xl">
                Welcome,{' '}
                <span className="text-orbis-gold-200">
                  {userProfile?.name || userProfile?.email || 'Team Member'}
                </span>
              </h1>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-orbis-gold-100/95 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-orbis-gold-800 shadow-xs ring-1 ring-orbis-gold-300 sm:px-3 sm:py-1 sm:text-xs">
              {userProfile?.role || 'active'}
            </span>
          </div>

          {/* Compact Attractive Daily Call List Form inside Hero Section */}
          <div className="mx-auto max-w-3xl">
            <div className="orbis-form-surface overflow-visible rounded-2xl border border-orbis-gold-300/90 text-ink-800 shadow-2xl">
              <div className="flex items-center justify-between gap-2 border-b border-orbis-blue-200/70 bg-white/65 px-3.5 py-2 backdrop-blur-xs rounded-t-2xl sm:px-5 sm:py-2.5">
                <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-orbis-blue-200/80 bg-white text-orbis-blue-700 sm:h-8 sm:w-8">
                    <ClipboardList className="h-4 w-4" strokeWidth={1.75} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-extrabold tracking-tight text-ink-800 sm:text-base">
                      Daily Call List
                    </h2>
                    <p className="truncate text-[10.5px] leading-tight text-slate-500 sm:text-[11px]">
                      Quick entry • Saves directly to live workflow
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-3 sm:p-4">
                {createdTicket && (
                  <div className="mb-2.5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/95 px-3 py-2 text-xs text-emerald-900">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    <div className="font-bold">
                      Added to Daily Call List — ID:{' '}
                      <span className="font-mono">{createdTicket.ticket_no}</span>
                    </div>
                  </div>
                )}

                {formError && (
                  <div className="mb-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                    {formError}
                  </div>
                )}

                <form
                  onSubmit={handleDailyCallSubmit}
                  className="grid grid-cols-2 gap-x-2.5 gap-y-2 sm:gap-x-4 sm:gap-y-3"
                >
                  {/* Row 1: Customer / Company Name & Phone / WhatsApp */}
                  <div className="col-span-1 min-w-0">
                    <label className="block truncate text-[11px] font-semibold text-slate-700 sm:text-xs">
                      Customer / Company <span className="text-rose-500">*</span>
                    </label>
                    <input
                      required
                      type="text"
                      value={form.customer_name}
                      onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                      placeholder="e.g. Acme Diagnostics"
                      className="mt-1 w-full min-w-0 rounded-lg border border-orbis-blue-200/80 bg-white px-2.5 py-1.5 text-xs text-ink-800 shadow-[0_1px_2px_rgba(26,64,102,0.05)] placeholder:text-slate-400 focus:border-orbis-blue-500 focus:ring-2 focus:ring-orbis-blue-200/60 focus:outline-none sm:rounded-xl sm:px-3 sm:py-2 sm:text-sm"
                    />
                  </div>

                  <div className="col-span-1 min-w-0">
                    <label className="block truncate text-[11px] font-semibold text-slate-700 sm:text-xs">
                      Phone / WhatsApp <span className="text-rose-500">*</span>
                    </label>
                    <input
                      required
                      type="tel"
                      value={form.customer_phone}
                      onChange={(e) => setForm({ ...form, customer_phone: e.target.value })}
                      placeholder="+91 98XXXXXXXX"
                      className="mt-1 w-full min-w-0 rounded-lg border border-orbis-blue-200/80 bg-white px-2.5 py-1.5 text-xs text-ink-800 shadow-[0_1px_2px_rgba(26,64,102,0.05)] placeholder:text-slate-400 focus:border-orbis-blue-500 focus:ring-2 focus:ring-orbis-blue-200/60 focus:outline-none sm:rounded-xl sm:px-3 sm:py-2 sm:text-sm"
                    />
                  </div>

                  {/* Row 2: Service Category & Visit Type */}
                  <div className="col-span-1 min-w-0">
                    <label className="block truncate text-[11px] font-semibold text-slate-700 sm:text-xs">
                      Service Category <span className="text-rose-500">*</span>
                    </label>
                    <MultiCategoryDropdown
                      options={SERVICE_CATEGORIES}
                      selected={form.device_categories}
                      onChange={(next) =>
                        setForm((prev) => ({
                          ...prev,
                          device_categories: next,
                          device_category: next.join(', '),
                        }))
                      }
                      placeholder="Select..."
                      buttonClassName="mt-1 border-orbis-blue-200/80 bg-white shadow-[0_1px_2px_rgba(26,64,102,0.05)]"
                    />
                  </div>

                  <div className="col-span-1 min-w-0">
                    <label className="block truncate text-[11px] font-semibold text-slate-700 sm:text-xs">
                      Visit Type
                    </label>
                    <select
                      value={form.call_type}
                      onChange={(e) => setForm({ ...form, call_type: e.target.value })}
                      className="mt-1 w-full min-w-0 rounded-lg border border-orbis-blue-200/80 bg-white px-2 py-1.5 text-xs font-medium text-ink-800 shadow-[0_1px_2px_rgba(26,64,102,0.05)] focus:border-orbis-blue-500 focus:ring-2 focus:ring-orbis-blue-200/60 focus:outline-none sm:rounded-xl sm:px-3 sm:py-2 sm:text-sm"
                    >
                      <option value="in_store">In-Store Dropoff</option>
                      <option value="onsite">Onsite Engineer Visit</option>
                      <option value="amc">AMC Contract Visit</option>
                    </select>
                  </div>

                  {/* Row 3: Device Brand & Model & Site Address */}
                  <div className="col-span-1 min-w-0">
                    <label className="block truncate text-[11px] font-semibold text-slate-700 sm:text-xs">
                      Device Brand &amp; Model
                    </label>
                    <input
                      type="text"
                      value={form.device_brand_model}
                      onChange={(e) =>
                        setForm({ ...form, device_brand_model: e.target.value })
                      }
                      placeholder="e.g. HP ProBook 450"
                      className="mt-1 w-full min-w-0 rounded-lg border border-orbis-blue-200/80 bg-white px-2.5 py-1.5 text-xs text-ink-800 shadow-[0_1px_2px_rgba(26,64,102,0.05)] placeholder:text-slate-400 focus:border-orbis-blue-500 focus:ring-2 focus:ring-orbis-blue-200/60 focus:outline-none sm:rounded-xl sm:px-3 sm:py-2 sm:text-sm"
                    />
                  </div>

                  <div className="col-span-1 min-w-0">
                    <label className="block truncate text-[11px] font-semibold text-slate-700 sm:text-xs">
                      Site Address
                    </label>
                    <input
                      type="text"
                      value={form.customer_address}
                      onChange={(e) => setForm({ ...form, customer_address: e.target.value })}
                      placeholder="Office / Shop address"
                      className="mt-1 w-full min-w-0 rounded-lg border border-orbis-blue-200/80 bg-white px-2.5 py-1.5 text-xs text-ink-800 shadow-[0_1px_2px_rgba(26,64,102,0.05)] placeholder:text-slate-400 focus:border-orbis-blue-500 focus:ring-2 focus:ring-orbis-blue-200/60 focus:outline-none sm:rounded-xl sm:px-3 sm:py-2 sm:text-sm"
                    />
                  </div>

                  {/* Row 4: Full-Width Issue Description */}
                  <div className="col-span-2 min-w-0">
                    <label className="block text-[11px] font-semibold text-slate-700 sm:text-xs">
                      Issue Description <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      required
                      rows={2}
                      value={form.issue_description}
                      onChange={(e) =>
                        setForm({ ...form, issue_description: e.target.value })
                      }
                      placeholder="Describe hardware fault, CCTV issue, or network problem..."
                      className="mt-1 w-full min-w-0 resize-y rounded-lg border border-orbis-blue-200/80 bg-white px-2.5 py-1.5 text-xs leading-snug text-ink-800 shadow-[0_1px_2px_rgba(26,64,102,0.05)] placeholder:text-slate-400 focus:border-orbis-blue-500 focus:ring-2 focus:ring-orbis-blue-200/60 focus:outline-none sm:rounded-xl sm:px-3 sm:py-2 sm:text-sm"
                    />
                  </div>

                  {/* Row 5: Centered Submit Button */}
                  <div className="col-span-2 flex justify-center pt-0.5 sm:pt-1">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="orbis-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-xl px-6 py-2 text-xs font-bold text-white disabled:opacity-60 sm:w-auto sm:min-w-[230px] sm:py-2.5 sm:text-sm"
                    >
                      <Send className="h-3.5 w-3.5 shrink-0 text-white/90 sm:h-4 sm:w-4" strokeWidth={1.75} />
                      <span>
                        {submitting ? 'Submitting...' : 'Submit to Daily Call List'}
                      </span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live Recent Daily Call List Feed (Date-Wise & Time-Wise) */}
      <section id="recent-daily-calls" className="mx-auto w-full min-w-0 max-w-7xl px-3 pt-3.5 sm:px-6 sm:pt-5 lg:px-8">
        <div className="orbis-card-light overflow-hidden rounded-2xl border border-orbis-gold-300/90 shadow-md">
          {/* Compact Header with Summary Counts + Date/Status Filters */}
          <div className="border-b border-orbis-gold-200 bg-gradient-to-r from-orbis-blue-50 via-pearl-50 to-orbis-gold-50 px-3.5 py-3 sm:px-5 sm:py-3.5">
            <div className="flex flex-col justify-between gap-2.5 lg:flex-row lg:items-center">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-orbis-blue-200/80 bg-white text-orbis-blue-700">
                  <ClipboardList className="h-4 w-4" strokeWidth={1.75} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-extrabold text-ink-800 sm:text-base">
                    Recent Daily Call List
                  </h2>
                  <p className="text-[11px] text-slate-600">
                    Live service calls grouped by date &amp; time
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="flex w-full items-center justify-between gap-2 rounded-lg border border-orbis-gold-300 bg-white px-2.5 py-1.5 shadow-xs sm:w-auto sm:py-1">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <CalendarDays className="h-3.5 w-3.5 shrink-0 text-orbis-blue-600" />
                    <span className="shrink-0 text-[11px] font-semibold text-slate-500">
                      Date:
                    </span>
                    <input
                      type="date"
                      aria-label="Filter calls by date"
                      value={dateFilter}
                      onChange={(e) => setDateFilter(e.target.value)}
                      className="w-full min-w-0 bg-transparent text-xs font-semibold text-ink-800 focus:outline-none sm:w-auto"
                    />
                  </div>
                  {dateFilter && (
                    <button
                      type="button"
                      onClick={() => setDateFilter('')}
                      className="orbis-btn-glass-light shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-bold text-orbis-blue-700 hover:text-rose-600"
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
                      className={`min-w-0 truncate whitespace-nowrap rounded-lg px-2 py-1.5 text-center text-[11px] font-bold transition sm:px-3 sm:py-1 ${
                        statusFilter === tab
                          ? 'orbis-tab-active'
                          : 'text-slate-600 hover:bg-orbis-gold-50/70'
                      }`}
                    >
                      {tab} ({statusCounts[tab] ?? 0})
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Scrollable Date-Wise Call List */}
          <div className="orbis-scrollbar max-h-[420px] space-y-3 overflow-x-hidden overflow-y-auto p-2.5 sm:max-h-[460px] sm:space-y-3.5 sm:p-4">
            {groupedRecentCalls.map((group) => (
              <div
                key={group.date}
                className="overflow-clip rounded-xl border border-orbis-gold-200 bg-white shadow-xs"
              >
                <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-orbis-gold-200/80 bg-gradient-to-r from-orbis-blue-700 to-orbis-blue-600 px-3 py-2 text-white shadow-xs sm:px-4">
                  <div className="flex min-w-0 items-center gap-1.5 text-xs font-bold">
                    <CalendarDays className="h-3.5 w-3.5 shrink-0 text-white/80" strokeWidth={1.75} />
                    <span className="truncate">{getDateHeadingLabel(group.date)}</span>
                  </div>
                  <span className="shrink-0 rounded-full bg-orbis-gold-100 px-2 py-0.5 text-[10px] font-bold text-orbis-gold-800 sm:text-[11px]">
                    {group.items.length} {group.items.length === 1 ? 'Call' : 'Calls'}
                  </span>
                </div>

                <div className="divide-y divide-slate-100">
                  {group.items.map((call) => {
                    const statusStyle = STATUS_STYLES[call._logStatus] || STATUS_STYLES.Pending;
                    const visitLabel = VISIT_TYPE_LABELS[call.call_type] || 'In-Store';

                    return (
                      <div
                        key={call.call_id}
                        className="px-3 py-2.5 transition hover:bg-pearl-50/70 sm:px-4 sm:py-3"
                      >
                        {/* Row 1: Time + Ticket + Status Pill aligned top-right */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 ring-1 ring-slate-200 sm:text-[11px]">
                              <Clock className="h-3 w-3 text-slate-500" strokeWidth={1.75} />
                              {call._callTime}
                            </span>
                            <span className="font-mono text-[11px] font-bold text-orbis-blue-700">
                              {call.ticket_no || call.call_id}
                            </span>
                            <span className="rounded bg-orbis-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-orbis-blue-700 ring-1 ring-orbis-blue-200">
                              {visitLabel}
                            </span>
                            {call.carried_from_date && (
                              <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200">
                                Moved from {call.carried_from_date}
                                {call.original_call_time ? ` (${call.original_call_time})` : ''}
                              </span>
                            )}
                          </div>

                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold sm:px-2.5 sm:text-[11px] ${statusStyle.badge}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${statusStyle.dot}`} />
                            {call._logStatus}
                          </span>
                        </div>

                        {/* Row 2: Customer Name & Phone */}
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <span className="wrap-anywhere text-xs font-extrabold text-ink-800 sm:text-[13px]">
                            {call.customer_name || 'Customer'}
                          </span>
                          {call.customer_phone && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600">
                              <Phone className="h-3 w-3 shrink-0 text-slate-500" strokeWidth={1.75} />
                              <span>{call.customer_phone}</span>
                            </span>
                          )}
                        </div>

                        {/* Row 3: Issue Summary + Service Categories + Device + Address */}
                        <div className="mt-1 space-y-1.5 text-xs">
                          <p className="wrap-anywhere text-xs font-medium leading-relaxed text-slate-700">
                            {call.issue_description || 'No issue description'}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {call.status === 'Pending' &&
                              call.pending_reason &&
                              call.pending_reason !== 'Booked via Public Website — awaiting dispatch' && (
                                <span className="wrap-anywhere rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200">
                                  Reason: {call.pending_reason}
                                </span>
                              )}
                            {call._categories.map((cat) => (
                              <span
                                key={cat}
                                className="inline-flex items-center gap-1 rounded-full bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-700 ring-1 ring-slate-200"
                              >
                                <Wrench className="h-2.5 w-2.5 text-slate-500" strokeWidth={1.75} />
                                {cat}
                              </span>
                            ))}
                            {call.device_brand_model && (
                              <span className="wrap-anywhere rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                                {call.device_brand_model}
                              </span>
                            )}
                            {call.customer_address && (
                              <span className="inline-flex min-w-0 items-center gap-1 wrap-anywhere text-[10px] text-slate-500">
                                <MapPin className="h-2.5 w-2.5 shrink-0 text-slate-400" strokeWidth={1.75} />
                                <span className="wrap-anywhere">{call.customer_address}</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}

            {groupedRecentCalls.length === 0 && (
              <div className="flex items-center justify-center py-4">
                <div className="w-full rounded-xl border border-dashed border-orbis-gold-300 bg-pearl-50 px-4 py-8 text-center text-xs font-medium text-slate-500 sm:text-sm">
                  No calls found for the selected filter. Submit a call in the Daily Call List form above.
                </div>
              </div>
            )}
          </div>

          {/* Compact Footer with Total Count & Scroll Hint */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-orbis-gold-200 bg-pearl-50/80 px-3.5 py-2 text-[11px] font-medium text-slate-600 sm:px-5">
            <span>
              Showing <strong className="font-bold text-ink-800">{totalFilteredCalls}</strong>{' '}
              {totalFilteredCalls === 1 ? 'call' : 'calls'}
              {dateFilter ? ` on ${htmlDateToDdMmYyyy(dateFilter)}` : ''}
              {statusFilter !== 'All' ? ` (${statusFilter})` : ''}
            </span>
            {totalFilteredCalls > 0 && (
              <span className="font-semibold text-orbis-blue-700">
                Scroll list to view more
              </span>
            )}
          </div>
        </div>
      </section>

    </main>
  );
}
