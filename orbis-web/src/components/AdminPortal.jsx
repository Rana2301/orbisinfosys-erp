import { useState } from 'react';
import {
  CalendarClock,
  ClipboardList,
  Lock,
  Sparkles,
  Users,
} from 'lucide-react';
import { useOrbisData } from '../context/useOrbisData';
import { deduplicateCallsByRoot } from '../lib/callRollover';
import { formatDateOnly } from '../lib/time';
import { AttendanceReportPanel } from './admin/AttendanceReportPanel';
import { AutomationHubPanel } from './admin/AutomationHubPanel';
import { EngineerAccessManager } from './admin/EngineerAccessManager';
import { LiveCallBoard } from './admin/LiveCallBoard';

const TABS = [
  { id: 'calls', label: 'Daily Call List', icon: ClipboardList },
  { id: 'engineers', label: 'Staff & Access', icon: Users },
  { id: 'attendance', label: 'Employee Attendance', icon: CalendarClock },
  { id: 'automation', label: 'Automation Hub', icon: Sparkles },
];

export function AdminPortal() {
  const { userProfile, officeSettings, calls, users, attendanceLogs } = useOrbisData();
  const officeName = (officeSettings?.office_name || '').trim() || 'Orbis Infosys';
  const [activeTab, setActiveTab] = useState('calls');
  const [todayStr] = useState(() => formatDateOnly(new Date()));
  const activeEmployees = users.filter(
    (u) => u.status === 'active' && ['engineer', 'sub_admin'].includes(u.role)
  );
  const presentIdsToday = new Set(
    attendanceLogs
      .filter((log) => {
        const logDate = log.date || formatDateOnly(log.check_in_at);
        return (
          logDate === todayStr &&
          log.status !== 'absent' &&
          log.status !== 'on_leave'
        );
      })
      .map((log) => log.engineer_id)
  );
  const presentTodayCount = activeEmployees.filter((emp) =>
    presentIdsToday.has(emp.uid)
  ).length;

  const hasOfficePortalAccess = ['admin', 'sub_admin'].includes(userProfile?.role);

  if (!hasOfficePortalAccess) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <div className="rounded-3xl border border-rose-200 bg-white p-8 text-center shadow-sm">
          <Lock className="mx-auto h-10 w-10 text-rose-600" />
          <h2 className="mt-4 text-xl font-bold text-ink-800">
            Office Portal Restricted
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Your role ({userProfile?.role || 'engineer'}) uses the Daily Call List home view.
            Contact an Admin for Office Portal access.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full min-w-0 max-w-7xl px-3 py-4 sm:px-6 sm:py-8 lg:px-8">
      {/* Obsidian + Blue + Gold Executive Header Card */}
      <div className="orbis-brand-surface flex flex-col justify-between gap-4 rounded-2xl border border-orbis-gold-300/30 p-4 text-white shadow-md sm:flex-row sm:items-center sm:p-6">
        <div className="flex min-w-0 items-center gap-3.5">
          <div className="hidden h-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-cyan-300/45 bg-[#011e2c] px-2.5 py-1 shadow-md sm:flex">
            <img
              src="/orbis-logo.png"
              alt="Orbis Infosys Logo"
              className="h-full w-auto max-w-[140px] object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold uppercase tracking-wider text-orbis-gold-300">
              {officeName} Automated Office ERP
            </div>
            <h1 className="mt-1 text-xl font-extrabold sm:text-2xl">
              Office Control Dashboard
            </h1>
            <p className="mt-1 wrap-anywhere text-xs text-slate-300">
              Signed in as <span className="font-semibold text-white">{userProfile?.name}</span>{' '}
              ({userProfile?.role}) • Spark Firestore + Google Sheets Real-Time Bridge
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs">
            <span className="text-slate-300">Open / Pending Calls: </span>
            <span className="font-extrabold text-orbis-blue-300">
              {deduplicateCallsByRoot(calls).filter((c) => c.status !== 'Completed').length}
            </span>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs">
            <span className="text-slate-300">Active Engineers: </span>
            <span className="font-extrabold text-orbis-gold-300">
              {users.filter((u) => u.role === 'engineer' && u.status === 'active').length}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('attendance')}
            className="rounded-xl border border-emerald-300/30 bg-emerald-500/15 px-4 py-2.5 text-xs transition hover:bg-emerald-500/25"
            title="View Today's Employee Attendance"
          >
            <span className="text-emerald-100">Today Present: </span>
            <span className="font-extrabold text-emerald-300">
              {presentTodayCount} / {activeEmployees.length}
            </span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="mt-5 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                active
                  ? 'orbis-btn-primary text-white'
                  : 'orbis-btn-glass-light text-slate-600 hover:text-orbis-blue-700'
              }`}
            >
              <Icon
                className={`h-4 w-4 ${
                  active ? 'text-orbis-gold-300' : 'text-orbis-blue-500'
                }`}
              />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Active Panel */}
      <div className="mt-6">
        {activeTab === 'calls' && <LiveCallBoard />}
        {activeTab === 'engineers' && <EngineerAccessManager />}
        {activeTab === 'attendance' && <AttendanceReportPanel />}
        {activeTab === 'automation' && <AutomationHubPanel />}
      </div>
    </div>
  );
}
