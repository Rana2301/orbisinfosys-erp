import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { AutomationHubPanel } from './components/admin/AutomationHubPanel';
import { AssignedCallNotifications } from './components/AssignedCallNotifications';
import { AssignTaskPage } from './components/AssignTaskPage';
import { AttendancePage } from './components/AttendancePage';
import { LoginPage } from './components/LoginPage';
import { Navbar } from './components/Navbar';
import { PublicPortal } from './components/PublicPortal';
import { PwaInstallBanner } from './components/PwaInstallBanner';
import { EngineerAccessManager } from './components/admin/EngineerAccessManager';
import { OrbisDataProvider } from './context/OrbisDataContext';
import { useOrbisData } from './context/useOrbisData';
import { SUPER_ADMIN_UID } from './lib/firebase';

function AppShell() {
  const { isAuthenticated, authLoading, userProfile, officeSettings, logout } = useOrbisData();
  const [adminView, setAdminView] = useState('calls');
  const officeName = (officeSettings?.office_name || '').trim() || 'Orbis Infosys';

  if (authLoading) {
    return (
      <div className="orbis-light-surface flex w-full min-w-0 flex-1 items-center justify-center px-4">
        <img
          src="/orbis-logo-clear.png"
          alt="Orbis Infosys Logo"
          className="orbis-splash-logo h-16 w-auto max-w-[230px] object-contain sm:h-20 sm:max-w-[280px]"
        />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  const isSuperAdmin =
    userProfile?.role === 'super_admin' || userProfile?.uid === SUPER_ADMIN_UID;
  const isAdmin =
    !isSuperAdmin && ['admin', 'sub_admin'].includes(userProfile?.role);

  async function handleLogout() {
    setAdminView('calls');
    await logout();
  }

  // Super Admin login ONLY manages Admins (Add / Remove Admin)
  if (isSuperAdmin) {
    return (
      <div className="flex w-full min-w-0 flex-1 flex-col bg-pearl-50 text-ink-800">
        <header className="orbis-brand-surface sticky top-0 z-40 border-b border-orbis-gold-300/45 text-white shadow-md backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6 sm:py-3 lg:px-8">
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <div className="flex h-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-cyan-300/45 bg-[#011e2c] px-1.5 py-0.5 shadow-md sm:h-10 sm:px-2">
                <img
                  src="/orbis-logo.png"
                  alt="Orbis Infosys Logo"
                  className="h-full w-auto max-w-[82px] object-contain sm:max-w-[100px]"
                />
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-extrabold tracking-tight text-white sm:text-base">
                  Orbis Infosys — Super Admin
                </div>
                <div className="truncate text-[11px] text-orbis-gold-100 sm:text-xs">
                  {officeName} • Admin Creation &amp; Removal Console
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="orbis-btn-glass-gold inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-orbis-gold-50 sm:px-3.5 sm:py-2"
            >
              <LogOut className="h-3.5 w-3.5 text-orbis-gold-200" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-6xl px-3 py-3.5 sm:px-6 sm:py-5 lg:px-8">
          <EngineerAccessManager />
        </main>
      </div>
    );
  }

  return (
    <div className="flex w-full min-w-0 flex-1 flex-col bg-pearl-50 text-ink-800">
      <Navbar
        isAdmin={isAdmin}
        adminView={adminView}
        onChangeAdminView={setAdminView}
        onLogout={handleLogout}
      />
      <AssignedCallNotifications onOpenAssignTask={() => setAdminView('assign')} />
      {isAdmin && adminView === 'employees' ? (
        <main className="mx-auto w-full min-w-0 max-w-6xl px-3 py-3.5 sm:px-6 sm:py-5 lg:px-8">
          <EngineerAccessManager />
        </main>
      ) : isAdmin && adminView === 'automation' ? (
        <main className="mx-auto w-full min-w-0 max-w-6xl px-3 py-3.5 sm:px-6 sm:py-5 lg:px-8">
          <AutomationHubPanel />
        </main>
      ) : adminView === 'assign' ? (
        <AssignTaskPage />
      ) : adminView === 'attendance' ? (
        <AttendancePage />
      ) : (
        <PublicPortal />
      )}
    </div>
  );
}

export default function App() {
  return (
    <OrbisDataProvider>
      <div className="flex min-h-dvh w-full min-w-0 flex-col overflow-x-clip">
        <PwaInstallBanner />
        <AppShell />
      </div>
    </OrbisDataProvider>
  );
}
