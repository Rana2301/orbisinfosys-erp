import { useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  PackageCheck,
  Plus,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { useOrbisData } from '../context/useOrbisData';
import {
  formatTimeOnly,
  getTodayHtmlInputDate,
  htmlDateToDdMmYyyy,
} from '../lib/time';

function createEmptyPartRow() {
  return {
    part_name: '',
    material_number: '',
    replaced_part_serial: '',
    old_part_serial: '',
    quantity: 1,
  };
}

export function CompleteJobModal({
  call,
  initialResolutionNotes = '',
  onClose,
  onCompleted,
}) {
  const { completeCallWithDetails } = useOrbisData();

  const [completedHtmlDate, setCompletedHtmlDate] = useState(() =>
    getTodayHtmlInputDate()
  );
  const [completedTime, setCompletedTime] = useState(() =>
    formatTimeOnly(new Date()) || '12:00:00'
  );
  const [diagnosis, setDiagnosis] = useState(call?.diagnosis || '');
  const [resolutionNotes, setResolutionNotes] = useState(
    initialResolutionNotes || call?.resolution_notes || ''
  );
  const [deviceSerialNo, setDeviceSerialNo] = useState(call?.device_serial_no || '');
  const [warrantyCovered, setWarrantyCovered] = useState(
    Boolean(call?.warranty_covered)
  );
  const [hasReplacedParts, setHasReplacedParts] = useState(true);
  const [partRows, setPartRows] = useState(() => [createEmptyPartRow()]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!call) return null;

  function handleAddPartRow() {
    setPartRows((prev) => [...prev, createEmptyPartRow()]);
  }

  function handleRemovePartRow(idx) {
    setPartRows((prev) => prev.filter((_, i) => i !== idx));
  }

  function handleRowFieldChange(idx, field, value) {
    setPartRows((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row))
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!resolutionNotes.trim()) {
      setError('Please enter Action Taken / Resolution Details before completing.');
      return;
    }

    const activeParts = hasReplacedParts ? partRows : [];
    for (let i = 0; i < activeParts.length; i += 1) {
      const p = activeParts[i];
      if (!String(p.part_name || '').trim()) {
        setError(`Row ${i + 1}: Please enter the replaced part name.`);
        return;
      }
      if (!String(p.replaced_part_serial || '').trim()) {
        setError(
          `Row ${i + 1}: Please enter the Serial Number for "${p.part_name}".`
        );
        return;
      }
      if (Number(p.quantity || 0) < 1) {
        setError(`Row ${i + 1}: Quantity must be at least 1.`);
        return;
      }
    }

    const normalizedDate = htmlDateToDdMmYyyy(completedHtmlDate);
    const normalizedTime =
      completedTime && completedTime.length === 5
        ? `${completedTime}:00`
        : completedTime || formatTimeOnly(new Date());

    setSubmitting(true);
    try {
      const result = await completeCallWithDetails(call, {
        diagnosis: diagnosis.trim() || call.issue_description || 'Service completed',
        resolution_notes: resolutionNotes.trim(),
        device_serial_no: deviceSerialNo.trim(),
        warranty_covered: warrantyCovered,
        completed_date: normalizedDate,
        completed_time: normalizedTime,
        parts_replaced: activeParts.map((p) => ({
          part_name: String(p.part_name || '').trim(),
          material_number: String(p.material_number || '').trim(),
          replaced_part_serial: String(p.replaced_part_serial || '').trim(),
          old_part_serial: String(p.old_part_serial || '').trim() || 'N/A',
          quantity: Number(p.quantity || 1),
        })),
      });
      if (onCompleted) {
        onCompleted(result);
      }
      onClose();
    } catch (err) {
      setError(err.message || 'Unable to complete job. Please review details.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-orbis-blue-900/55 p-0 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="flex h-dvh w-full max-w-2xl flex-col overflow-hidden rounded-none border-0 border-orbis-gold-300/80 bg-white shadow-2xl sm:h-auto sm:max-h-[92dvh] sm:rounded-2xl sm:border">
        {/* Modal Header */}
        <div className="orbis-brand-surface flex shrink-0 items-start justify-between gap-3 px-4 py-3.5 text-white sm:px-5 sm:py-4">
          <div className="min-w-0 flex-1">
            <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-orbis-gold-300 sm:text-[11px]">
              <PackageCheck className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Complete Job &amp; Tech Log</span>
            </div>
            <h3 className="mt-0.5 wrap-anywhere text-sm font-extrabold sm:text-lg">
              {call.ticket_no || call.call_id} — {call.customer_name || 'Customer'}
            </h3>
            <p className="mt-0.5 truncate text-[11px] text-slate-300 sm:text-xs">
              {call.device_category || 'Service'} • {call.issue_description || 'Service call'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close completion modal"
            className="shrink-0 rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Form */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="orbis-scrollbar flex-1 space-y-3.5 overflow-y-auto p-3.5 sm:space-y-4 sm:p-5">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Completion Date & Time */}
          <div className="rounded-xl border border-orbis-gold-300/80 bg-orbis-gold-50/50 p-3 sm:p-3.5">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-orbis-blue-800">
              <CalendarClock className="h-4 w-4 shrink-0 text-orbis-blue-600" />
              <span>Job Completion Date &amp; Time</span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="min-w-0">
                <label className="mb-1 block text-[11px] font-bold text-slate-600">
                  Completion Date *
                </label>
                <input
                  type="date"
                  required
                  value={completedHtmlDate}
                  onChange={(e) => setCompletedHtmlDate(e.target.value)}
                  className="w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-ink-800 focus:border-orbis-blue-500 focus:outline-none"
                />
              </div>
              <div className="min-w-0">
                <label className="mb-1 block text-[11px] font-bold text-slate-600">
                  Completion Time (HH:MM:SS) *
                </label>
                <input
                  type="time"
                  step="1"
                  required
                  value={completedTime}
                  onChange={(e) => setCompletedTime(e.target.value)}
                  className="w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-ink-800 focus:border-orbis-blue-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Diagnosis & Resolution */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Diagnosis / Fault Found
              </label>
              <input
                type="text"
                value={diagnosis}
                onChange={(e) => setDiagnosis(e.target.value)}
                placeholder="e.g. Faulty NVMe SSD / Damaged hinge"
                className="w-full min-w-0 rounded-xl border border-slate-200 bg-pearl-50 px-3 py-2 text-xs focus:border-orbis-blue-500 focus:bg-white focus:outline-none sm:text-sm"
              />
            </div>
            <div className="min-w-0">
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Device Serial No (Optional)
              </label>
              <input
                type="text"
                value={deviceSerialNo}
                onChange={(e) => setDeviceSerialNo(e.target.value)}
                placeholder="e.g. LPT-998877"
                className="w-full min-w-0 rounded-xl border border-slate-200 bg-pearl-50 px-3 py-2 font-mono text-xs focus:border-orbis-blue-500 focus:bg-white focus:outline-none sm:text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Action Taken / Work Done Summary *
            </label>
            <textarea
              rows={2}
              required
              value={resolutionNotes}
              onChange={(e) => setResolutionNotes(e.target.value)}
              placeholder="e.g. Replaced dead 512GB NVMe SSD and reinstalled OS"
              className="w-full rounded-xl border border-slate-200 bg-pearl-50 px-3 py-2 text-xs focus:border-orbis-blue-500 focus:bg-white focus:outline-none sm:text-sm"
            />
          </div>

          {/* Replaced / Changed Parts Section */}
          <div className="rounded-xl border border-orbis-blue-200 bg-orbis-blue-50/40 p-3 sm:p-3.5">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-orbis-blue-800">
                <Wrench className="h-4 w-4 shrink-0 text-orbis-blue-600" />
                <span>Replaced / Changed Part Details</span>
              </div>
              <div className="orbis-tab-track grid w-full grid-cols-2 gap-1 rounded-xl p-1 text-[11px] font-bold sm:inline-flex sm:w-auto">
                <button
                  type="button"
                  onClick={() => {
                    setHasReplacedParts(true);
                    if (partRows.length === 0) setPartRows([createEmptyPartRow()]);
                  }}
                  className={`rounded-lg px-2.5 py-1.5 text-center transition sm:px-3 sm:py-1 ${
                    hasReplacedParts
                      ? 'orbis-tab-active'
                      : 'text-slate-600 hover:bg-orbis-gold-50/70'
                  }`}
                >
                  Part Replaced
                </button>
                <button
                  type="button"
                  onClick={() => setHasReplacedParts(false)}
                  className={`rounded-lg px-2.5 py-1.5 text-center transition sm:px-3 sm:py-1 ${
                    !hasReplacedParts
                      ? 'orbis-tab-active'
                      : 'text-slate-600 hover:bg-orbis-gold-50/70'
                  }`}
                >
                  No Part Changed
                </button>
              </div>
            </div>

            {hasReplacedParts ? (
              <div className="mt-3 space-y-3">
                {partRows.map((row, idx) => (
                  <div
                    key={`part-row-${idx}`}
                    className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold uppercase tracking-wide text-orbis-blue-700">
                        Replaced Part #{idx + 1}
                      </span>
                      {partRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemovePartRow(idx)}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3 w-3" />
                          Remove
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                      <div className="min-w-0 sm:col-span-6">
                        <label className="mb-1 block text-[11px] font-bold text-slate-600">
                          Changed / Replaced Part Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={row.part_name}
                          onChange={(e) =>
                            handleRowFieldChange(idx, 'part_name', e.target.value)
                          }
                          placeholder="e.g. HP Laptop Cooling Fan / 512GB SSD"
                          className="w-full rounded-lg border border-slate-200 bg-pearl-50 px-2.5 py-1.5 text-xs focus:border-orbis-blue-500 focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <label className="mb-1 block text-[11px] font-bold text-slate-600">
                          Material / Part Code (Optional)
                        </label>
                        <input
                          type="text"
                          value={row.material_number}
                          onChange={(e) =>
                            handleRowFieldChange(idx, 'material_number', e.target.value)
                          }
                          placeholder="e.g. MAT-FAN-01"
                          className="w-full rounded-lg border border-slate-200 bg-pearl-50 px-2.5 py-1.5 font-mono text-xs focus:border-orbis-blue-500 focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[11px] font-bold text-slate-600">
                          Qty *
                        </label>
                        <input
                          type="number"
                          min={1}
                          required
                          value={row.quantity}
                          onChange={(e) =>
                            handleRowFieldChange(idx, 'quantity', e.target.value)
                          }
                          className="w-full rounded-lg border border-slate-200 bg-pearl-50 px-2.5 py-1.5 text-xs font-bold focus:border-orbis-blue-500 focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-6">
                        <label className="mb-1 block text-[11px] font-bold text-orbis-blue-800">
                          New / Replaced Part Serial Number *
                        </label>
                        <input
                          type="text"
                          required
                          value={row.replaced_part_serial}
                          onChange={(e) =>
                            handleRowFieldChange(
                              idx,
                              'replaced_part_serial',
                              e.target.value
                            )
                          }
                          placeholder="Enter exact serial no..."
                          className="w-full rounded-lg border border-orbis-blue-300 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-ink-800 focus:border-orbis-blue-600 focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-6">
                        <label className="mb-1 block text-[11px] font-bold text-slate-600">
                          Old / Faulty Part Serial No (Optional)
                        </label>
                        <input
                          type="text"
                          value={row.old_part_serial}
                          onChange={(e) =>
                            handleRowFieldChange(idx, 'old_part_serial', e.target.value)
                          }
                          placeholder="e.g. OLD-SN-102 or N/A"
                          className="w-full rounded-lg border border-slate-200 bg-pearl-50 px-2.5 py-1.5 font-mono text-xs focus:border-orbis-blue-500 focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={handleAddPartRow}
                  className="orbis-btn-glass-light inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold text-orbis-blue-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Another Part
                </button>
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-600">
                Service-only closure — job completion date, time, diagnosis, and action taken
                will be logged in <strong>5_Service_Tech_Log</strong> without changing parts.
              </p>
            )}
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={warrantyCovered}
              onChange={(e) => setWarrantyCovered(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-orbis-blue-600 focus:ring-orbis-blue-500"
            />
            Warranty Covered (Yes / No)
          </label>
          </div>

          {/* Sticky Footer Buttons */}
          <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 bg-white px-3.5 py-3 sm:flex-row sm:items-center sm:justify-end sm:px-5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="orbis-btn-glass-light w-full rounded-xl px-4 py-2.5 text-xs font-bold text-slate-700 sm:w-auto sm:py-2"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="orbis-btn-emerald inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold text-white disabled:opacity-60 sm:w-auto sm:py-2"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                {submitting
                  ? 'Completing Job...'
                  : 'Complete Job & Save Tech Log'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
