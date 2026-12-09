import { useEffect, useRef, useState } from 'react';
import { BellRing, Check, CheckCheck, UserCheck } from 'lucide-react';
import { useOrbisData } from '../context/useOrbisData';

export function AssignedCallNotifications({ onOpenAssignTask }) {
  const {
    assignedNotifications,
    acknowledgeAlert,
    acknowledgeAllAssignedAlerts,
  } = useOrbisData();
  const notifiedIdsRef = useRef(new Set());
  const [browserPerm, setBrowserPerm] = useState(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? window.Notification.permission
      : 'unsupported'
  );

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      window.Notification.permission !== 'granted'
    ) {
      return;
    }

    for (const alert of assignedNotifications) {
      if (!alert?.alert_id || notifiedIdsRef.current.has(alert.alert_id)) {
        continue;
      }
      notifiedIdsRef.current.add(alert.alert_id);
      try {
        new window.Notification(alert.title || 'New Call Assigned', {
          body: alert.message || `Assigned call ${alert.ticket_no || alert.call_id}`,
          tag: alert.alert_id,
        });
      } catch {
        // Ignore browser notification errors in restricted contexts
      }
    }
  }, [assignedNotifications]);

  if (assignedNotifications.length === 0) {
    return null;
  }

  async function enableDesktopAlerts() {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const perm = await window.Notification.requestPermission();
      setBrowserPerm(perm);
    } catch {
      // Ignore permission request failure
    }
  }

  return (
    <div className="mx-auto w-full min-w-0 max-w-7xl px-3 pt-3 sm:px-6 sm:pt-4 lg:px-8">
      <div className="overflow-hidden rounded-2xl border border-orbis-blue-300 bg-gradient-to-r from-orbis-blue-50 via-white to-orbis-gold-50 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-orbis-blue-200/80 bg-orbis-blue-700 px-3.5 py-2.5 text-white sm:px-4">
          <div className="flex min-w-0 items-center gap-2 text-xs font-bold sm:text-sm">
            <BellRing className="h-4 w-4 shrink-0 text-orbis-gold-300" />
            <span className="truncate">
              Assigned Call Notifications ({assignedNotifications.length})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenAssignTask && (
              <button
                type="button"
                onClick={onOpenAssignTask}
                className="orbis-btn-glass-dark rounded-xl px-3 py-1 text-[11px] font-bold text-white"
              >
                Open Assign Task
              </button>
            )}
            {browserPerm === 'default' && (
              <button
                type="button"
                onClick={enableDesktopAlerts}
                className="orbis-btn-glass-dark rounded-xl px-3 py-1 text-[11px] font-semibold text-orbis-gold-100"
              >
                Enable Desktop Alerts
              </button>
            )}
            <button
              type="button"
              onClick={acknowledgeAllAssignedAlerts}
              className="orbis-btn-glass-gold inline-flex items-center gap-1 rounded-xl px-3 py-1 text-[11px] font-bold text-orbis-gold-50"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark All Seen
            </button>
          </div>
        </div>

        <div className="divide-y divide-orbis-blue-100">
          {assignedNotifications.map((alert) => (
            <div
              key={alert.alert_id}
              className="flex flex-col justify-between gap-2 px-3.5 py-2.5 sm:flex-row sm:items-center sm:px-4"
            >
              <div className="flex min-w-0 items-start gap-2.5">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-orbis-blue-100 text-orbis-blue-700">
                  <UserCheck className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="wrap-anywhere text-xs font-extrabold text-ink-800 sm:text-sm">
                    {alert.title || `Call Assigned: ${alert.ticket_no}`}
                  </div>
                  <p className="wrap-anywhere text-xs text-slate-600">
                    {alert.message}
                    {alert.issue_description ? ` — ${alert.issue_description}` : ''}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => acknowledgeAlert(alert.alert_id)}
                className="orbis-btn-glass-light inline-flex shrink-0 items-center gap-1 self-start rounded-xl px-3 py-1 text-[11px] font-bold text-orbis-blue-700 sm:self-center"
              >
                <Check className="h-3 w-3" />
                Seen
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
