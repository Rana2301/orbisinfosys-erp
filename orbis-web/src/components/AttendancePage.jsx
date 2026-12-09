import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  LogIn,
  LogOut,
  MapPin,
  RefreshCw,
  Settings2,
  ShieldAlert,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useOrbisData } from '../context/useOrbisData';
import { dateSortKey } from '../lib/callRollover';
import { formatDateOnly, formatTimeOnly, formatTimestamp } from '../lib/time';
import { AttendanceReportPanel } from './admin/AttendanceReportPanel';

function haversineMeters(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function fetchPublicIp() {
  const endpoints = [
    'https://api.ipify.org?format=json',
    'https://api64.ipify.org?format=json',
  ];
  for (const url of endpoints) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);
      if (res.ok) {
        const data = await res.json();
        if (data?.ip) return String(data.ip).trim();
      }
    } catch {
      // Try next IP endpoint
    }
  }
  return '';
}

export function AttendancePage() {
  const {
    isFirebaseConfigured,
    userProfile,
    attendanceLogs,
    officeSettings,
    saveOfficeSettings,
    punchInOfficeWifi,
    punchOutOfficeWifi,
  } = useOrbisData();

  const isAdmin = ['admin', 'sub_admin'].includes(userProfile?.role);
  const canViewAllAttendance = ['admin', 'sub_admin'].includes(
    userProfile?.role
  );

  const [nowDateStr, setNowDateStr] = useState(() => formatDateOnly(new Date()));
  const [nowTimeStr, setNowTimeStr] = useState(() => formatTimeOnly(new Date()));
  const [detectedIp, setDetectedIp] = useState('');
  const [checkingWifi, setCheckingWifi] = useState(true);
  const [currentCoords, setCurrentCoords] = useState(null);
  const [punching, setPunching] = useState(false);
  const [punchMessage, setPunchMessage] = useState('');
  const [punchError, setPunchError] = useState('');

  const [showWifiSetup, setShowWifiSetup] = useState(false);
  const [wifiDraft, setWifiDraft] = useState({
    wifi_ssid: officeSettings.wifi_ssid || 'Orbis_Office_5G',
    office_public_ip: officeSettings.office_public_ip || '',
    shift_start: officeSettings.shift_start || '10:00',
    late_grace_minutes: Number(officeSettings.late_grace_minutes ?? 15),
    geofence_radius_meters: Number(officeSettings.geofence_radius_meters ?? 50),
    office_lat: officeSettings.office_lat ?? null,
    office_lng: officeSettings.office_lng ?? null,
  });
  const [savingWifiConfig, setSavingWifiConfig] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      setNowDateStr(formatDateOnly(now));
      setNowTimeStr(formatTimeOnly(now));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const refreshNetworkCheck = useCallback(async () => {
    setCheckingWifi(true);
    try {
      const ip = await fetchPublicIp();
      setDetectedIp(ip);
    } finally {
      setCheckingWifi(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchPublicIp()
      .then((ip) => {
        if (!cancelled) {
          setDetectedIp(ip);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setCheckingWifi(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const distanceMeters = useMemo(() => {
    if (
      !currentCoords ||
      officeSettings.office_lat == null ||
      officeSettings.office_lng == null
    ) {
      return null;
    }
    return haversineMeters(
      currentCoords.lat,
      currentCoords.lng,
      Number(officeSettings.office_lat),
      Number(officeSettings.office_lng)
    );
  }, [currentCoords, officeSettings.office_lat, officeSettings.office_lng]);

  const hasOfficeIpConfigured = Boolean((officeSettings.office_public_ip || '').trim());
  const hasGeofenceConfigured =
    officeSettings.office_lat != null && officeSettings.office_lng != null;
  const isOfficeConfigured =
    !isFirebaseConfigured || hasOfficeIpConfigured || hasGeofenceConfigured;

  const wifiMatchedByIp = Boolean(
    hasOfficeIpConfigured &&
      detectedIp &&
      detectedIp.trim() === String(officeSettings.office_public_ip).trim()
  );
  const geofenceVerified = Boolean(
    hasGeofenceConfigured &&
      distanceMeters != null &&
      distanceMeters <= Number(officeSettings.geofence_radius_meters || 50)
  );
  const isOfficeVerified = !isFirebaseConfigured || wifiMatchedByIp || geofenceVerified;

  const todayMyLog = useMemo(() => {
    if (!userProfile?.uid) return null;
    const expectedId = `${userProfile.uid}_${nowDateStr}`;
    return (
      attendanceLogs.find(
        (l) =>
          l.log_id === expectedId ||
          (l.engineer_id === userProfile.uid &&
            (l.date || formatDateOnly(l.check_in_at)) === nowDateStr)
      ) || null
    );
  }, [attendanceLogs, userProfile, nowDateStr]);

  const myHistoryLogs = useMemo(() => {
    if (!userProfile?.uid) return [];
    return attendanceLogs
      .filter((l) => l.engineer_id === userProfile.uid)
      .sort((a, b) => {
        const dA = a.date || formatDateOnly(a.check_in_at);
        const dB = b.date || formatDateOnly(b.check_in_at);
        const tA = formatTimeOnly(a.check_in_at) || '00:00:00';
        const tB = formatTimeOnly(b.check_in_at) || '00:00:00';
        return `${dateSortKey(dB)} ${tB}`.localeCompare(`${dateSortKey(dA)} ${tA}`);
      });
  }, [attendanceLogs, userProfile]);

  const isPunchedIn = Boolean(todayMyLog?.check_in_at);
  const isPunchedOut = Boolean(todayMyLog?.check_out_at);

  async function handleCheckGps() {
    setPunchError('');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setPunchError('Geolocation is not supported in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCurrentCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
      },
      (err) => {
        setPunchError(err.message || 'Unable to read GPS location.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  async function handlePunchIn() {
    setPunchError('');
    setPunchMessage('');
    setPunching(true);
    try {
      const saved = await punchInOfficeWifi({
        wifi_verified: !isFirebaseConfigured || wifiMatchedByIp,
        wifi_ssid: officeSettings.wifi_ssid || 'Orbis_Office_5G',
        office_public_ip: detectedIp,
        geofence_verified: geofenceVerified,
        distance_meters: distanceMeters != null ? Math.round(distanceMeters) : null,
        location: currentCoords || {},
      });
      setPunchMessage(
        saved.is_late
          ? `Office In punched at ${formatTimeOnly(saved.check_in_at)} (Late by ${saved.late_minutes} min).`
          : `Office In punched cleanly at ${formatTimeOnly(saved.check_in_at)}.`
      );
    } catch (err) {
      setPunchError(err.message || 'Unable to Punch In.');
    } finally {
      setPunching(false);
    }
  }

  async function handlePunchOut() {
    setPunchError('');
    setPunchMessage('');
    setPunching(true);
    try {
      const saved = await punchOutOfficeWifi({
        wifi_verified: !isFirebaseConfigured || wifiMatchedByIp,
        wifi_ssid: officeSettings.wifi_ssid || 'Orbis_Office_5G',
        office_public_ip: detectedIp,
        geofence_verified: geofenceVerified,
      });
      setPunchMessage(
        `Office Out punched at ${formatTimeOnly(saved.check_out_at)} • Working Hours: ${Number(saved.working_hours || 0).toFixed(2)}h.`
      );
    } catch (err) {
      setPunchError(err.message || 'Unable to Punch Out.');
    } finally {
      setPunching(false);
    }
  }

  async function handleUseCurrentWifiIp() {
    setPunchError('');
    setPunchMessage('');
    setSavingWifiConfig(true);
    try {
      const ip = detectedIp || (await fetchPublicIp());
      if (!ip) {
        throw new Error('Could not detect current network public IP. Try again.');
      }
      setDetectedIp(ip);
      const next = {
        ...wifiDraft,
        office_public_ip: ip,
      };
      setWifiDraft(next);
      await saveOfficeSettings(next);
      setPunchMessage(`Saved Office Wi-Fi IP (${ip}) for Office In / Out attendance.`);
    } catch (err) {
      setPunchError(err.message || 'Unable to save Office Wi-Fi settings.');
    } finally {
      setSavingWifiConfig(false);
    }
  }

  async function handleSaveWifiConfig(e) {
    e.preventDefault();
    setPunchError('');
    setPunchMessage('');
    setSavingWifiConfig(true);
    try {
      await saveOfficeSettings(wifiDraft);
      setPunchMessage('Office Wi-Fi & shift settings saved.');
      setShowWifiSetup(false);
    } catch (err) {
      setPunchError(err.message || 'Unable to save Office Wi-Fi settings.');
    } finally {
      setSavingWifiConfig(false);
    }
  }

  return (
    <main className="mx-auto w-full min-w-0 max-w-7xl space-y-4 px-3 py-3.5 sm:space-y-5 sm:px-6 sm:py-5 lg:px-8">
      {/* 1. Office Wi-Fi Punch In / Punch Out Card (Admin, Sub-Admin & Employees) */}
      <section className="orbis-card-light overflow-hidden rounded-2xl border border-orbis-gold-300/90 shadow-md">
        <div className="orbis-brand-surface border-b border-orbis-gold-300/35 px-3.5 py-3 text-white sm:px-6 sm:py-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white/90 sm:h-10 sm:w-10">
                <CalendarClock className="h-4.5 w-4.5 sm:h-5 sm:w-5" strokeWidth={1.75} />
              </div>
              <div className="min-w-0 flex-1">
                <h1 className="text-sm font-extrabold tracking-tight text-white sm:text-lg">
                  Office Wi-Fi Attendance Punch
                </h1>
                <p className="wrap-anywhere text-[11px] text-orbis-gold-100 sm:text-xs">
                  {userProfile?.name || userProfile?.email} ({userProfile?.role}) • {nowDateStr} • {nowTimeStr} IST
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={refreshNetworkCheck}
                disabled={checkingWifi}
                className="orbis-btn-glass-dark inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-white disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${checkingWifi ? 'animate-spin' : ''}`} />
                {checkingWifi ? 'Checking Wi-Fi...' : 'Re-check Wi-Fi'}
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setWifiDraft({
                      wifi_ssid: officeSettings.wifi_ssid || 'Orbis_Office_5G',
                      office_public_ip: officeSettings.office_public_ip || detectedIp || '',
                      shift_start: officeSettings.shift_start || '10:00',
                      late_grace_minutes: Number(officeSettings.late_grace_minutes ?? 15),
                      geofence_radius_meters: Number(officeSettings.geofence_radius_meters ?? 50),
                      office_lat: officeSettings.office_lat ?? null,
                      office_lng: officeSettings.office_lng ?? null,
                    });
                    setShowWifiSetup((prev) => !prev);
                  }}
                  className="orbis-btn-glass-gold inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-orbis-gold-50"
                >
                  <Settings2 className="h-3.5 w-3.5" />
                  Office Wi-Fi Setup
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-3.5 p-3.5 sm:p-5">
          {/* Wi-Fi Verification Status Bar */}
          <div
            className={`flex flex-col justify-between gap-3 rounded-xl border px-3.5 py-3 sm:flex-row sm:items-center sm:px-4 ${
              isOfficeVerified
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : !isOfficeConfigured
                  ? 'border-amber-200 bg-amber-50 text-amber-900'
                  : 'border-rose-200 bg-rose-50 text-rose-900'
            }`}
          >
            <div className="flex min-w-0 flex-1 items-start gap-2.5">
              {isOfficeVerified ? (
                <Wifi className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              ) : !isOfficeConfigured ? (
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              ) : (
                <WifiOff className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              )}
              <div className="min-w-0 flex-1 text-xs">
                <div className="wrap-anywhere font-bold">
                  {!isFirebaseConfigured
                    ? `Preview Mode — Office Wi-Fi (${officeSettings.wifi_ssid || 'Orbis_Office_5G'})`
                    : isOfficeVerified
                      ? `Office Wi-Fi Verified (${officeSettings.wifi_ssid || 'Orbis_Office_5G'})`
                      : !isOfficeConfigured
                        ? 'Office Wi-Fi Not Configured Yet'
                        : `Not Connected to Office Wi-Fi (${officeSettings.wifi_ssid || 'Orbis_Office_5G'})`}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] opacity-90">
                  {!isOfficeConfigured ? (
                    <span className="wrap-anywhere">
                      {isAdmin
                        ? 'Admin must save the Office Wi-Fi IP (while connected to office Wi-Fi) so staff can Punch In & Out.'
                        : 'Office Wi-Fi verification is not configured yet. Please contact Admin.'}
                    </span>
                  ) : (
                    <>
                      {isAdmin ? (
                        <>
                          <span className="inline-flex min-w-0 flex-wrap items-center gap-1">
                            Your Network IP:
                            <span className="wrap-anywhere font-mono font-bold">
                              {detectedIp || (checkingWifi ? 'Detecting...' : 'Unavailable')}
                            </span>
                          </span>
                          {hasOfficeIpConfigured && (
                            <span className="inline-flex min-w-0 flex-wrap items-center gap-1">
                              Office Wi-Fi IP:
                              <span className="wrap-anywhere font-mono font-bold">
                                {officeSettings.office_public_ip}
                              </span>
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="wrap-anywhere">
                          {isOfficeVerified
                            ? 'Office Wi-Fi verified — Ready to Punch In & Out.'
                            : checkingWifi
                              ? 'Checking Office Wi-Fi connection...'
                              : 'Please connect to the authorized Office Wi-Fi to Punch In & Out.'}
                        </span>
                      )}
                      {hasGeofenceConfigured && distanceMeters != null && (
                        <span className="inline-flex items-center gap-1">
                          Distance:
                          <span className="font-mono font-bold">
                            {Math.round(distanceMeters)}m
                          </span>
                        </span>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {hasGeofenceConfigured && (
                <button
                  type="button"
                  onClick={handleCheckGps}
                  className="orbis-btn-glass-light inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold text-orbis-blue-700"
                >
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  Verify GPS
                </button>
              )}
              {isAdmin && !isOfficeVerified && (
                <button
                  type="button"
                  disabled={savingWifiConfig || checkingWifi}
                  onClick={handleUseCurrentWifiIp}
                  className="orbis-btn-primary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-center text-[11px] font-bold text-white disabled:opacity-60 sm:w-auto"
                >
                  <Wifi className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {savingWifiConfig ? 'Saving...' : 'Save Current Network as Office Wi-Fi'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Admin Office Wi-Fi Config Drawer */}
          {isAdmin && showWifiSetup && (
            <form
              onSubmit={handleSaveWifiConfig}
              className="grid gap-3 rounded-xl border border-orbis-blue-200 bg-white p-3.5 sm:grid-cols-2 sm:p-4 lg:grid-cols-5"
            >
              <div className="min-w-0">
                <label className="block text-[11px] font-bold text-slate-700">
                  Office Wi-Fi Name (SSID)
                </label>
                <input
                  type="text"
                  value={wifiDraft.wifi_ssid}
                  onChange={(e) => setWifiDraft({ ...wifiDraft, wifi_ssid: e.target.value })}
                  className="mt-1 w-full min-w-0 rounded-lg border border-slate-200 bg-pearl-50 px-2.5 py-1.5 text-xs font-medium"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-[11px] font-bold text-slate-700">
                  Office Wi-Fi Public IP
                </label>
                <div className="mt-1 flex min-w-0 gap-1.5">
                  <input
                    type="text"
                    value={wifiDraft.office_public_ip}
                    onChange={(e) =>
                      setWifiDraft({ ...wifiDraft, office_public_ip: e.target.value })
                    }
                    placeholder="e.g. 103.x.x.x"
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-pearl-50 px-2.5 py-1.5 font-mono text-xs"
                  />
                  {detectedIp && (
                    <button
                      type="button"
                      onClick={() =>
                        setWifiDraft({ ...wifiDraft, office_public_ip: detectedIp })
                      }
                      className="orbis-btn-glass-light shrink-0 rounded-xl px-2.5 py-1 text-[10px] font-bold text-orbis-blue-700"
                    >
                      Use Mine
                    </button>
                  )}
                </div>
              </div>
              <div className="min-w-0">
                <label className="block text-[11px] font-bold text-slate-700">
                  Shift Start (IST)
                </label>
                <input
                  type="time"
                  value={wifiDraft.shift_start}
                  onChange={(e) => setWifiDraft({ ...wifiDraft, shift_start: e.target.value })}
                  className="mt-1 w-full min-w-0 rounded-lg border border-slate-200 bg-pearl-50 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-[11px] font-bold text-slate-700">
                  Late Grace (mins)
                </label>
                <input
                  type="number"
                  min="0"
                  value={wifiDraft.late_grace_minutes}
                  onChange={(e) =>
                    setWifiDraft({
                      ...wifiDraft,
                      late_grace_minutes: Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full min-w-0 rounded-lg border border-slate-200 bg-pearl-50 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="flex min-w-0 items-end gap-2 sm:col-span-2 lg:col-span-1">
                <button
                  type="submit"
                  disabled={savingWifiConfig}
                  className="orbis-btn-primary w-full rounded-xl px-3 py-1.5 text-xs font-bold text-white disabled:opacity-60"
                >
                  {savingWifiConfig ? 'Saving...' : 'Save Wi-Fi Rules'}
                </button>
              </div>
            </form>
          )}

          {punchError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
              {punchError}
            </div>
          )}
          {punchMessage && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{punchMessage}</span>
            </div>
          )}

          {/* Today's Office In (Left Box) & Office Out (Right Box) — Single Row */}
          <div className="grid grid-cols-2 gap-3 sm:gap-5">
            {/* Left Box: Office In + Punch In Button */}
            <div className="flex min-w-0 flex-col justify-between gap-2.5 rounded-xl border border-emerald-200/80 bg-white p-3 shadow-xs sm:gap-3 sm:p-4">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 sm:text-[11px]">
                  Office In (Today)
                </div>
                <div className="mt-1 flex min-w-0 items-center gap-1.5 font-mono text-sm font-extrabold text-ink-800 sm:gap-2 sm:text-lg">
                  <Clock className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span className="truncate">
                    {todayMyLog?.check_in_at ? formatTimeOnly(todayMyLog.check_in_at) : '—'}
                  </span>
                </div>
                {todayMyLog?.is_late && (
                  <div className="mt-0.5 text-[10.5px] font-semibold text-amber-700 sm:text-[11px]">
                    Late by {todayMyLog.late_minutes || 0} min
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={punching || isPunchedIn || !isOfficeVerified}
                onClick={handlePunchIn}
                className="orbis-btn-emerald inline-flex w-full min-w-0 items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50 sm:gap-2 sm:px-4 sm:py-2.5 sm:text-sm"
              >
                <LogIn className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                <span className="truncate">
                  {isPunchedIn ? 'Office In Done' : 'Punch In'}
                </span>
              </button>
            </div>

            {/* Right Box: Office Out + Punch Out Button */}
            <div className="flex min-w-0 flex-col justify-between gap-2.5 rounded-xl border border-orbis-blue-200/80 bg-white p-3 shadow-xs sm:gap-3 sm:p-4">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 sm:text-[11px]">
                  Office Out (Today)
                </div>
                <div className="mt-1 flex min-w-0 items-center gap-1.5 font-mono text-sm font-extrabold text-ink-800 sm:gap-2 sm:text-lg">
                  <Clock className="h-4 w-4 shrink-0 text-orbis-blue-600" />
                  <span className="truncate">
                    {todayMyLog?.check_out_at
                      ? formatTimeOnly(todayMyLog.check_out_at)
                      : isPunchedIn
                        ? 'On Duty'
                        : '—'}
                  </span>
                </div>
                {Number(todayMyLog?.working_hours || 0) > 0 && (
                  <div className="mt-0.5 text-[10.5px] font-semibold text-emerald-700 sm:text-[11px]">
                    Working Hours: {Number(todayMyLog.working_hours).toFixed(2)}h
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={punching || !isPunchedIn || isPunchedOut || !isOfficeVerified}
                onClick={handlePunchOut}
                className="orbis-btn-primary inline-flex w-full min-w-0 items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50 sm:gap-2 sm:px-4 sm:py-2.5 sm:text-sm"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                <span className="truncate">
                  {isPunchedOut ? 'Office Out Done' : 'Punch Out'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Admin / Sub-Admin: Full Employee Attendance Board; Engineer: Personal Attendance History */}
      {canViewAllAttendance ? (
        <AttendanceReportPanel />
      ) : (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 px-4 py-3 sm:px-5 sm:py-3.5">
            <h2 className="text-sm font-extrabold text-ink-800 sm:text-base">
              My Attendance History ({myHistoryLogs.length})
            </h2>
          </div>

          {/* Mobile Card Layout */}
          <div className="divide-y divide-slate-100 md:hidden">
            {myHistoryLogs.map((log) => (
              <div key={log.log_id} className="space-y-2 px-3.5 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-ink-800">
                    {log.date || formatDateOnly(log.check_in_at)}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        log.wifi_verified
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {log.wifi_verified ? (
                        <Wifi className="h-2.5 w-2.5 shrink-0" />
                      ) : (
                        <WifiOff className="h-2.5 w-2.5 shrink-0" />
                      )}
                      {log.wifi_verified ? 'Wi-Fi' : 'Unverified'}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        log.is_late || log.status === 'late'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {log.is_late ? `Late (${log.late_minutes || 0}m)` : log.status || 'present'}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 rounded-xl bg-pearl-50 px-2.5 py-2 text-[11px]">
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold uppercase text-slate-500">In</div>
                    <div className="truncate font-mono font-bold text-slate-800">
                      {log.check_in_at ? formatTimeOnly(log.check_in_at) : '—'}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold uppercase text-slate-500">Out</div>
                    <div className="truncate font-mono font-bold text-slate-800">
                      {log.check_out_at ? formatTimeOnly(log.check_out_at) : '—'}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold uppercase text-slate-500">Hours</div>
                    <div className="truncate font-bold text-ink-800">
                      {Number(log.working_hours || 0).toFixed(2)}h
                    </div>
                  </div>
                </div>
              </div>
            ))}
            {myHistoryLogs.length === 0 && (
              <div className="px-4 py-8 text-center text-xs text-slate-500">
                No attendance punches recorded yet. Connect to Office Wi-Fi and click Punch In.
              </div>
            )}
          </div>

          {/* Desktop Table Layout */}
          <div className="hidden overflow-x-auto md:block">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="whitespace-nowrap px-5 py-3">Date</th>
                  <th className="whitespace-nowrap px-5 py-3">Office In</th>
                  <th className="whitespace-nowrap px-5 py-3">Office Out</th>
                  <th className="whitespace-nowrap px-5 py-3">Hours</th>
                  <th className="whitespace-nowrap px-5 py-3">Wi-Fi</th>
                  <th className="whitespace-nowrap px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {myHistoryLogs.map((log) => (
                  <tr key={log.log_id}>
                    <td className="whitespace-nowrap px-5 py-3 font-mono text-xs font-semibold text-slate-700">
                      {log.date || formatDateOnly(log.check_in_at)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 font-mono text-xs text-slate-600">
                      {formatTimestamp(log.check_in_at)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 font-mono text-xs text-slate-600">
                      {formatTimestamp(log.check_out_at)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 font-bold text-slate-900">
                      {Number(log.working_hours || 0).toFixed(2)}h
                    </td>
                    <td className="whitespace-nowrap px-5 py-3">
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
                        {log.wifi_verified ? 'Office Wi-Fi' : 'Unverified'}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          log.is_late || log.status === 'late'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {log.is_late ? `Late (${log.late_minutes || 0}m)` : log.status || 'present'}
                      </span>
                    </td>
                  </tr>
                ))}
                {myHistoryLogs.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs text-slate-500">
                      No attendance punches recorded yet. Connect to Office Wi-Fi and click Punch In.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}
