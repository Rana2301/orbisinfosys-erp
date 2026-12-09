import { useMemo, useState } from 'react';
import {
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Download,
  MapPin,
  UserCheck,
  UserX,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { useOrbisData } from '../../context/useOrbisData';
import { dateSortKey } from '../../lib/callRollover';
import {
  formatDateOnly,
  formatTimeOnly,
  formatTimestamp,
  getCurrentMonthKey,
} from '../../lib/time';

const ROLE_LABELS = {
  admin: 'Admin',
  sub_admin: 'Sub-Admin',
  engineer: 'Engineer',
};

export function AttendanceReportPanel() {
  const { attendanceLogs, users } = useOrbisData();
  const [monthFilter, setMonthFilter] = useState(getCurrentMonthKey());
  const [engineerFilter, setEngineerFilter] = useState('All');
  const [todayFilter, setTodayFilter] = useState('All'); // 'All' | 'Present' | 'Not Present'
  const [todayStr] = useState(() => formatDateOnly(new Date()));

  const employees = useMemo(
    () =>
      users.filter(
        (u) =>
          u.status === 'active' &&
          ['admin', 'sub_admin', 'engineer'].includes(u.role)
      ),
    [users]
  );

  // Today's Present vs Not Present status per active employee
  const todayAttendanceRows = useMemo(() => {
    const todayLogByEmp = new Map();
    for (const log of attendanceLogs) {
      const logDate = log.date || formatDateOnly(log.check_in_at);
      if (logDate === todayStr && log.engineer_id) {
        todayLogByEmp.set(log.engineer_id, log);
      }
    }

    return employees.map((emp) => {
      const log = todayLogByEmp.get(emp.uid) || null;
      const isExplicitAbsent =
        log?.status === 'absent' || log?.status === 'on_leave';
      const isPresent = Boolean(log && !isExplicitAbsent);
      const isLate = Boolean(isPresent && (log?.is_late || log?.status === 'late'));
      return {
        uid: emp.uid,
        name: emp.name || emp.email || 'Employee',
        employee_code: emp.employee_code || '',
        role: emp.role,
        department: emp.department || '',
        isPresent,
        isLate,
        log,
      };
    });
  }, [employees, attendanceLogs, todayStr]);

  const todayCounts = useMemo(() => {
    let present = 0;
    let notPresent = 0;
    let late = 0;
    for (const row of todayAttendanceRows) {
      if (row.isPresent) {
        present += 1;
        if (row.isLate) late += 1;
      } else {
        notPresent += 1;
      }
    }
    return {
      total: todayAttendanceRows.length,
      present,
      notPresent,
      late,
    };
  }, [todayAttendanceRows]);

  const filteredTodayRows = useMemo(() => {
    if (todayFilter === 'Present') return todayAttendanceRows.filter((r) => r.isPresent);
    if (todayFilter === 'Not Present') return todayAttendanceRows.filter((r) => !r.isPresent);
    return todayAttendanceRows;
  }, [todayAttendanceRows, todayFilter]);

  const filteredLogs = useMemo(() => {
    return attendanceLogs
      .filter((log) => {
        const mOk = !monthFilter || log.month_key === monthFilter;
        const eOk = engineerFilter === 'All' || log.engineer_id === engineerFilter;
        return mOk && eOk;
      })
      .sort((a, b) => {
        const dateA = a.date || formatDateOnly(a.check_in_at);
        const dateB = b.date || formatDateOnly(b.check_in_at);
        const timeA = formatTimeOnly(a.check_in_at) || '00:00:00';
        const timeB = formatTimeOnly(b.check_in_at) || '00:00:00';
        return `${dateSortKey(dateB)} ${timeB}`.localeCompare(
          `${dateSortKey(dateA)} ${timeA}`
        );
      });
  }, [attendanceLogs, monthFilter, engineerFilter]);

  const monthlyRollup = useMemo(() => {
    const map = new Map();
    for (const log of filteredLogs) {
      const id = log.engineer_id || 'unknown';
      if (!map.has(id)) {
        map.set(id, {
          engineer_id: id,
          engineer_name: log.engineer_name || id,
          employee_code: log.employee_code || '',
          present_days: 0,
          late_marks: 0,
          working_hours: 0,
        });
      }
      const row = map.get(id);
      if (log.status === 'present' || log.status === 'late') row.present_days += 1;
      if (log.status === 'half_day') row.present_days += 0.5;
      if (log.is_late || log.status === 'late') row.late_marks += 1;
      row.working_hours += Number(log.working_hours || 0);
    }
    return Array.from(map.values());
  }, [filteredLogs]);

  function exportCsv() {
    const headers = [
      'Employee_Code',
      'Engineer_Name',
      'Date',
      'Month_Key',
      'Check_In_At',
      'Check_Out_At',
      'Working_Hours',
      'Status',
      'Late_Minutes',
      'WiFi_Verified',
      'WiFi_SSID',
      'WiFi_BSSID',
      'Geofence_Verified',
    ];
    const rows = filteredLogs.map((l) => [
      l.employee_code || '',
      l.engineer_name || '',
      l.date || '',
      l.month_key || '',
      formatTimestamp(l.check_in_at),
      formatTimestamp(l.check_out_at),
      Number(l.working_hours || 0).toFixed(2),
      l.status || 'present',
      l.late_minutes || 0,
      l.wifi_verified ? 'YES' : 'NO',
      l.wifi_ssid || '',
      l.wifi_bssid || '',
      l.geofence_verified ? 'YES' : 'NO',
    ]);

    const csvContent = [headers, ...rows]
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `orbis-attendance-${monthFilter || 'all'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="min-w-0 space-y-4">
      {/* Today's Live Employee Attendance: Present vs Not Present */}
      <div className="overflow-hidden rounded-2xl border border-orbis-gold-300/80 bg-white shadow-xs">
        <div className="border-b border-orbis-gold-200 bg-gradient-to-r from-orbis-blue-50 via-pearl-50 to-orbis-gold-50 px-3.5 py-3.5 sm:px-5">
          <div className="flex flex-col justify-between gap-3 sm:gap-4 lg:flex-row lg:items-center">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-orbis-blue-200/80 bg-white text-orbis-blue-700">
                <CalendarCheck2 className="h-5 w-5" strokeWidth={1.75} />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-extrabold text-ink-800 sm:text-lg">
                  Today&apos;s Employee Attendance ({todayStr})
                </h2>
                <p className="text-[11px] text-slate-600 sm:text-xs">
                  Live check-in status showing which employees are Present or Not Present today
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-800 ring-1 ring-emerald-300">
                <UserCheck className="h-3.5 w-3.5" />
                Present: {todayCounts.present}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-rose-100 px-3 py-1.5 text-xs font-bold text-rose-800 ring-1 ring-rose-300">
                <UserX className="h-3.5 w-3.5" />
                Not Present: {todayCounts.notPresent}
              </span>
              {todayCounts.late > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-800 ring-1 ring-amber-300">
                  <Clock className="h-3.5 w-3.5" />
                  Late: {todayCounts.late}
                </span>
              )}
            </div>
          </div>

          {/* Present / Not Present Filter Tabs */}
          <div className="orbis-tab-track mt-3 grid w-full grid-cols-3 gap-1 rounded-xl p-1 sm:inline-flex sm:w-auto">
            {[
              { key: 'All', count: todayCounts.total },
              { key: 'Present', count: todayCounts.present },
              { key: 'Not Present', count: todayCounts.notPresent },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setTodayFilter(tab.key)}
                className={`min-w-0 truncate whitespace-nowrap rounded-lg px-1.5 py-1.5 text-center text-[10.5px] font-bold transition sm:px-3 sm:text-xs ${
                  todayFilter === tab.key
                    ? 'orbis-tab-active'
                    : 'text-slate-600 hover:bg-orbis-gold-50/70'
                }`}
              >
                {tab.key} ({tab.count})
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {filteredTodayRows.map((row) => {
            const log = row.log;
            const checkInTime = log?.check_in_at ? formatTimeOnly(log.check_in_at) : null;
            const checkOutTime = log?.check_out_at ? formatTimeOnly(log.check_out_at) : null;
            return (
              <div
                key={row.uid}
                className="flex flex-col justify-between gap-2.5 px-3.5 py-3 transition hover:bg-pearl-50/60 sm:flex-row sm:items-center sm:px-6"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                      row.isPresent
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {row.isPresent ? (
                      <CheckCircle2 className="h-4.5 w-4.5" />
                    ) : (
                      <XCircle className="h-4.5 w-4.5" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="wrap-anywhere text-sm font-bold text-ink-800">{row.name}</span>
                      {row.employee_code && (
                        <span className="font-mono text-[11px] font-semibold text-slate-500">
                          {row.employee_code}
                        </span>
                      )}
                      <span className="rounded bg-orbis-blue-50 px-2 py-0.5 text-[10px] font-semibold text-orbis-blue-700 ring-1 ring-orbis-blue-200">
                        {ROLE_LABELS[row.role] || row.role}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                      {row.isPresent ? (
                        <>
                          <span>
                            In: <strong className="font-mono text-slate-800">{checkInTime || '—'}</strong>
                          </span>
                          <span>
                            Out:{' '}
                            <strong className="font-mono text-slate-800">
                              {checkOutTime || 'On Duty'}
                            </strong>
                          </span>
                          {Number(log?.working_hours || 0) > 0 && (
                            <span>
                              Hours:{' '}
                              <strong className="text-slate-800">
                                {Number(log.working_hours).toFixed(2)}h
                              </strong>
                            </span>
                          )}
                          {log?.wifi_verified && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                              <Wifi className="h-3 w-3" />
                              Wi-Fi
                            </span>
                          )}
                          {log?.geofence_verified && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-orbis-blue-700">
                              <MapPin className="h-3 w-3" />
                              Office Range
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-rose-700">
                          {log?.status === 'on_leave'
                            ? 'Marked On Leave today'
                            : 'No check-in recorded today'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {row.isPresent ? (
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ring-1 ${
                        row.isLate
                          ? 'bg-amber-100 text-amber-800 ring-amber-300'
                          : 'bg-emerald-100 text-emerald-800 ring-emerald-300'
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          row.isLate ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                      />
                      {row.isLate
                        ? `Present (Late ${log?.late_minutes || 0}m)`
                        : checkOutTime
                          ? 'Present (Checked Out)'
                          : 'Present (On Duty)'}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-3 py-1 text-xs font-bold text-rose-800 ring-1 ring-rose-300">
                      <span className="h-2 w-2 rounded-full bg-rose-500" />
                      {log?.status === 'on_leave' ? 'On Leave' : 'Not Present'}
                    </span>
                  )}
                </div>
              </div>
            );
          })}

          {filteredTodayRows.length === 0 && (
            <div className="py-8 text-center text-sm text-slate-500">
              {employees.length === 0
                ? 'No active employees found. Add employees in Staff & Access.'
                : `No employees in "${todayFilter}" for today.`}
            </div>
          )}
        </div>
      </div>

      {/* Filter & Export Bar */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:p-5 lg:flex-row lg:items-center">
        <div className="grid grid-cols-1 gap-3 sm:flex sm:flex-wrap sm:items-center">
          <div className="min-w-0">
            <label className="block text-[11px] font-semibold uppercase text-slate-500">
              Month (MM-YYYY)
            </label>
            <input
              type="text"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              placeholder="12-2026"
              className="mt-1 w-full min-w-0 rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-medium sm:w-32"
            />
          </div>
          <div className="min-w-0">
            <label className="block text-[11px] font-semibold uppercase text-slate-500">
              Employee
            </label>
            <select
              value={engineerFilter}
              onChange={(e) => setEngineerFilter(e.target.value)}
              className="mt-1 w-full min-w-0 rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-medium sm:w-auto"
            >
              <option value="All">All Employees</option>
              {employees.map((emp) => (
                <option key={emp.uid} value={emp.uid}>
                  {emp.name} ({ROLE_LABELS[emp.role] || emp.role})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <button
            type="button"
            onClick={exportCsv}
            className="orbis-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white sm:w-auto sm:text-sm"
          >
            <Download className="h-4 w-4" />
            Export CSV / Excel
          </button>
        </div>
      </div>

      {/* Monthly Rollup Cards */}
      <div className="grid gap-3.5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
        {monthlyRollup.map((summary) => (
          <div
            key={summary.engineer_id}
            className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 wrap-anywhere font-bold text-slate-900">
                {summary.engineer_name}
              </div>
              <span className="shrink-0 font-mono text-xs font-semibold text-slate-500">
                {summary.employee_code}
              </span>
            </div>
            <div className="mt-3.5 grid grid-cols-3 gap-2 text-center sm:mt-4">
              <div className="min-w-0 rounded-xl bg-emerald-50 p-2 sm:p-2.5">
                <div className="text-base font-extrabold text-emerald-700 sm:text-lg">
                  {summary.present_days}
                </div>
                <div className="truncate text-[10px] font-semibold text-emerald-800 sm:text-[11px]">
                  Present Days
                </div>
              </div>
              <div className="min-w-0 rounded-xl bg-amber-50 p-2 sm:p-2.5">
                <div className="text-base font-extrabold text-amber-700 sm:text-lg">
                  {summary.late_marks}
                </div>
                <div className="truncate text-[10px] font-semibold text-amber-800 sm:text-[11px]">
                  Late Marks
                </div>
              </div>
              <div className="min-w-0 rounded-xl bg-blue-50 p-2 sm:p-2.5">
                <div className="text-base font-extrabold text-blue-700 sm:text-lg">
                  {summary.working_hours.toFixed(1)}h
                </div>
                <div className="truncate text-[10px] font-semibold text-blue-800 sm:text-[11px]">
                  Total Hours
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Detailed Check-In / Out Logs with Wi-Fi Verification Badges */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 px-3.5 py-3 sm:px-6 sm:py-4">
          <h3 className="text-sm font-bold text-slate-900 sm:text-base">
            Detailed Check-In / Check-Out Logs ({filteredLogs.length})
          </h3>
        </div>

        {/* Mobile Card Layout */}
        <div className="divide-y divide-slate-100 lg:hidden">
          {filteredLogs.map((log) => (
            <div key={log.log_id} className="space-y-2 px-3.5 py-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="wrap-anywhere text-sm font-bold text-slate-900">
                    {log.engineer_name}
                  </div>
                  <div className="font-mono text-[11px] text-slate-500">
                    {log.employee_code ? `${log.employee_code} • ` : ''}
                    {log.date}
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    log.is_late || log.status === 'late'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {log.is_late ? `Late (${log.late_minutes || 0}m)` : log.status}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-xl bg-pearl-50 px-2.5 py-2 text-[11px]">
                <div>
                  <div className="text-[10px] font-semibold uppercase text-slate-500">In</div>
                  <div className="font-mono font-semibold text-slate-700">
                    {log.check_in_at ? formatTimeOnly(log.check_in_at) : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase text-slate-500">Out</div>
                  <div className="font-mono font-semibold text-slate-700">
                    {log.check_out_at ? formatTimeOnly(log.check_out_at) : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase text-slate-500">Hours</div>
                  <div className="font-bold text-slate-900">
                    {Number(log.working_hours || 0).toFixed(2)}h
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    log.wifi_verified
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {log.wifi_verified ? (
                    <Wifi className="h-3 w-3" />
                  ) : (
                    <WifiOff className="h-3 w-3" />
                  )}
                  {log.wifi_verified
                    ? `Wi-Fi Verified${log.wifi_ssid ? ` (${log.wifi_ssid})` : ''}`
                    : 'No Wi-Fi'}
                </span>
                {log.geofence_verified && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-semibold text-blue-800">
                    <MapPin className="h-3 w-3" />
                    50m Geofence
                  </span>
                )}
              </div>
            </div>
          ))}
          {filteredLogs.length === 0 && (
            <div className="px-4 py-8 text-center text-xs text-slate-500 sm:text-sm">
              No attendance logs recorded for {monthFilter}.
            </div>
          )}
        </div>

        {/* Desktop Table Layout */}
        <div className="hidden overflow-x-auto lg:block">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="whitespace-nowrap px-6 py-3">Engineer</th>
                <th className="whitespace-nowrap px-6 py-3">Date</th>
                <th className="whitespace-nowrap px-6 py-3">Check-In / Check-Out</th>
                <th className="whitespace-nowrap px-6 py-3">Hours</th>
                <th className="whitespace-nowrap px-6 py-3">Verification Badges</th>
                <th className="whitespace-nowrap px-6 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogs.map((log) => (
                <tr key={log.log_id}>
                  <td className="px-6 py-3.5">
                    <div className="font-semibold text-slate-900">{log.engineer_name}</div>
                    <div className="font-mono text-xs text-slate-500">{log.employee_code}</div>
                  </td>
                  <td className="px-6 py-3.5 font-mono text-xs font-semibold text-slate-700">
                    {log.date}
                  </td>
                  <td className="px-6 py-3.5 font-mono text-xs text-slate-600">
                    <div>In: {formatTimestamp(log.check_in_at)}</div>
                    <div>Out: {formatTimestamp(log.check_out_at)}</div>
                  </td>
                  <td className="px-6 py-3.5 font-bold text-slate-900">
                    {Number(log.working_hours || 0).toFixed(2)}h
                  </td>
                  <td className="px-6 py-3.5">
                    <div className="flex flex-wrap gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          log.wifi_verified
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {log.wifi_verified ? (
                          <Wifi className="h-3 w-3" />
                        ) : (
                          <WifiOff className="h-3 w-3" />
                        )}
                        {log.wifi_verified
                          ? `Wi-Fi Verified${log.wifi_ssid ? ` (${log.wifi_ssid})` : ''}`
                          : 'No Wi-Fi'}
                      </span>
                      {log.geofence_verified && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-800">
                          <MapPin className="h-3 w-3" />
                          50m Geofence
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-3.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        log.is_late || log.status === 'late'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {log.is_late ? `Late (${log.late_minutes || 0}m)` : log.status}
                    </span>
                  </td>
                </tr>
              ))}
              {filteredLogs.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                    No attendance logs recorded for {monthFilter}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
