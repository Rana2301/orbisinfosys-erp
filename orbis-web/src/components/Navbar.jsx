import {
  BellRing,
  CalendarClock,
  ClipboardList,
  LogOut,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import { useOrbisData } from '../context/useOrbisData';

export function Navbar({ isAdmin = false, adminView = 'calls', onChangeAdminView, onLogout }) {
  const {
    isAuthenticated,
    userProfile,
    officeSettings,
    assignedNotifications = [],
    logout,
  } = useOrbisData();
  const handleSignOut = onLogout || logout;
  const officeName = (officeSettings?.office_name || '').trim() || 'Orbis Infosys';

  return (
    <header className="orbis-brand-surface sticky top-0 z-40 border-b border-orbis-gold-300/45 text-white shadow-md backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-col gap-2 px-3 py-2.5 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:gap-3 lg:px-8 lg:py-3">
        {/* Top Row (Mobile & Tablet) / Left Group (Desktop) */}
        <div className="flex min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5 text-left sm:gap-3">
            <div className="flex h-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-cyan-300/45 bg-[#011e2c] px-1.5 py-0.5 shadow-md sm:h-11 sm:px-2 sm:py-1">
              <img
                src="/orbis-logo.png"
                alt="Orbis Infosys Logo"
                className="h-full w-auto max-w-[68px] object-contain sm:max-w-[104px]"
              />
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-extrabold tracking-tight text-white sm:text-lg">
                Orbis Infosys
              </div>
              <div className="truncate text-[11px] font-medium text-orbis-gold-100 sm:text-xs">
                {officeName !== 'Orbis Infosys'
                  ? `${officeName} • IT Service & Office Suite`
                  : 'IT Service & Office Suite'}
              </div>
            </div>
          </div>

          {/* Mobile Action Controls (Bell + Sign Out stay aligned on top row) */}
          <div className="flex shrink-0 items-center gap-1.5 lg:hidden">
            {assignedNotifications.length > 0 && (
              <button
                type="button"
                onClick={() => onChangeAdminView?.('assign')}
                className="orbis-btn-glass-dark inline-flex items-center gap-1 rounded-xl border-amber-300/60 bg-amber-400/20 px-2.5 py-1.5 text-[11px] font-bold text-amber-100"
                title="Open Assign Task to view your assigned jobs"
              >
                <BellRing className="h-3.5 w-3.5 text-amber-300" />
                <span>{assignedNotifications.length}</span>
              </button>
            )}
            {isAuthenticated && (
              <button
                type="button"
                onClick={handleSignOut}
                className="orbis-btn-glass-gold inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-bold text-orbis-gold-50 sm:px-3"
                title={`Signed in as ${userProfile?.name || 'User'} (${userProfile?.role || ''})`}
              >
                <LogOut className="h-3.5 w-3.5 text-white/85" strokeWidth={1.75} />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            )}
          </div>
        </div>

        {/* Navigation Tabs + Desktop Actions */}
        <nav className="flex min-w-0 items-center gap-2 sm:gap-3">
          {assignedNotifications.length > 0 && (
            <button
              type="button"
              onClick={() => onChangeAdminView?.('assign')}
              className="orbis-btn-glass-dark hidden shrink-0 items-center gap-1.5 rounded-xl border-amber-300/60 bg-amber-400/20 px-2.5 py-1.5 text-xs font-bold text-amber-100 lg:inline-flex"
              title="Open Assign Task to view your assigned jobs"
            >
              <BellRing className="h-3.5 w-3.5 text-amber-300" />
              <span>{assignedNotifications.length} Assigned</span>
            </button>
          )}

          {isAuthenticated && onChangeAdminView && (
            <div
              className={`orbis-tab-track-dark w-full min-w-0 gap-1 rounded-xl p-1 lg:inline-flex lg:w-auto lg:flex-nowrap ${
                isAdmin ? 'grid grid-cols-2 sm:flex sm:flex-wrap' : 'grid grid-cols-3'
              }`}
            >
              <button
                type="button"
                onClick={() => onChangeAdminView('calls')}
                className={`inline-flex min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 py-1.5 text-[10.5px] font-bold transition sm:gap-1.5 sm:px-3 sm:text-xs ${
                  isAdmin ? 'sm:flex-1 lg:flex-initial' : ''
                } ${
                  adminView === 'calls'
                    ? 'bg-orbis-gold-100/95 text-orbis-blue-900 shadow-xs ring-1 ring-orbis-gold-200/80'
                    : 'text-white/95 hover:bg-white/15'
                }`}
              >
                <ClipboardList className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                <span className="truncate">Call List</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeAdminView('assign')}
                className={`inline-flex min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 py-1.5 text-[10.5px] font-bold transition sm:gap-1.5 sm:px-3 sm:text-xs ${
                  isAdmin ? 'sm:flex-1 lg:flex-initial' : ''
                } ${
                  adminView === 'assign'
                    ? 'bg-orbis-gold-100/95 text-orbis-blue-900 shadow-xs ring-1 ring-orbis-gold-200/80'
                    : 'text-white/95 hover:bg-white/15'
                }`}
              >
                <UserCheck className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                <span className="truncate">Assign Task</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeAdminView('attendance')}
                className={`inline-flex min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 py-1.5 text-[10.5px] font-bold transition sm:gap-1.5 sm:px-3 sm:text-xs ${
                  isAdmin ? 'sm:flex-1 lg:flex-initial' : ''
                } ${
                  adminView === 'attendance'
                    ? 'bg-orbis-gold-100/95 text-orbis-blue-900 shadow-xs ring-1 ring-orbis-gold-200/80'
                    : 'text-white/95 hover:bg-white/15'
                }`}
              >
                <CalendarClock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                <span className="truncate">Attendance</span>
              </button>
              {isAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => onChangeAdminView('employees')}
                    className={`inline-flex min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 py-1.5 text-[10.5px] font-bold transition sm:flex-1 sm:gap-1.5 sm:px-3 sm:text-xs lg:flex-initial ${
                      adminView === 'employees'
                        ? 'bg-orbis-gold-100/95 text-orbis-blue-900 shadow-xs ring-1 ring-orbis-gold-200/80'
                        : 'text-white/95 hover:bg-white/15'
                    }`}
                  >
                    <Users className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                    <span className="truncate">Employees</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeAdminView('automation')}
                    className={`col-span-2 inline-flex min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 py-1.5 text-[10.5px] font-bold transition sm:col-span-1 sm:flex-1 sm:gap-1.5 sm:px-3 sm:text-xs lg:flex-initial ${
                      adminView === 'automation'
                        ? 'bg-orbis-gold-100/95 text-orbis-blue-900 shadow-xs ring-1 ring-orbis-gold-200/80'
                        : 'text-white/95 hover:bg-white/15'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                    <span className="truncate">Automation Hub</span>
                  </button>
                </>
              )}
            </div>
          )}

          {isAuthenticated && (
            <button
              type="button"
              onClick={handleSignOut}
              className="orbis-btn-glass-gold hidden shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-orbis-gold-50 lg:inline-flex"
              title={`Signed in as ${userProfile?.name || 'User'} (${userProfile?.role || ''})`}
            >
              <LogOut className="h-3.5 w-3.5 text-white/85" strokeWidth={1.75} />
              <span>Sign Out</span>
            </button>
          )}
        </nav>
      </div>
    </header>
  );
}
