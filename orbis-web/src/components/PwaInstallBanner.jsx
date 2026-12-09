import { useEffect, useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';

const DISMISS_SESSION_KEY = 'orbis_pwa_banner_dismissed';
const INSTALLED_STORAGE_KEY = 'orbis_pwa_installed';

function isRunningStandalone() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches === true ||
    window.navigator?.standalone === true
  );
}

function isIosDevice() {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function safeSessionGet(key) {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSessionSet(key, value) {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    // Ignore storage errors
  }
}

function safeLocalGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeLocalRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

export function PwaInstallBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState(() =>
    typeof window !== 'undefined' ? window.__orbisDeferredInstallPrompt || null : null
  );
  const [visible, setVisible] = useState(() => {
    if (typeof window === 'undefined') return false;
    if (isRunningStandalone()) return false;
    if (safeSessionGet(DISMISS_SESSION_KEY) === '1') return false;
    if (safeLocalGet(INSTALLED_STORAGE_KEY) === '1' && !window.__orbisDeferredInstallPrompt) {
      return false;
    }
    return true;
  });
  const [installing, setInstalling] = useState(false);
  const [showManualHint, setShowManualHint] = useState(false);

  const ios = isIosDevice();

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    function handlePromptReady() {
      const promptEvent = window.__orbisDeferredInstallPrompt || null;
      if (!promptEvent) return;
      safeLocalRemove(INSTALLED_STORAGE_KEY);
      setDeferredPrompt(promptEvent);
      if (!isRunningStandalone() && safeSessionGet(DISMISS_SESSION_KEY) !== '1') {
        setVisible(true);
      }
    }

    function handleAppInstalled() {
      setDeferredPrompt(null);
      setVisible(false);
    }

    const mediaQuery = window.matchMedia?.('(display-mode: standalone)');
    function handleDisplayModeChange(e) {
      if (e.matches) {
        setVisible(false);
      }
    }

    window.addEventListener('orbis:install-prompt-ready', handlePromptReady);
    window.addEventListener('orbis:app-installed', handleAppInstalled);
    mediaQuery?.addEventListener?.('change', handleDisplayModeChange);

    if (window.__orbisDeferredInstallPrompt) {
      handlePromptReady();
    }

    return () => {
      window.removeEventListener('orbis:install-prompt-ready', handlePromptReady);
      window.removeEventListener('orbis:app-installed', handleAppInstalled);
      mediaQuery?.removeEventListener?.('change', handleDisplayModeChange);
    };
  }, []);

  if (!visible || isRunningStandalone()) {
    return null;
  }

  function handleDismiss() {
    safeSessionSet(DISMISS_SESSION_KEY, '1');
    setVisible(false);
  }

  async function handleInstallClick() {
    const promptEvent = deferredPrompt || window.__orbisDeferredInstallPrompt;
    if (!promptEvent) {
      setShowManualHint((prev) => !prev);
      return;
    }

    setInstalling(true);
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      window.__orbisDeferredInstallPrompt = null;
      setDeferredPrompt(null);
      if (choice?.outcome === 'accepted') {
        setVisible(false);
      } else {
        handleDismiss();
      }
    } catch {
      setShowManualHint(true);
    } finally {
      setInstalling(false);
    }
  }

  return (
    <aside
      role="dialog"
      aria-label="Install Orbis Infosys Web App"
      className="orbis-slide-down orbis-brand-surface relative z-50 w-full max-w-full overflow-x-clip border-b border-orbis-gold-300/60 px-3 py-2.5 text-white shadow-md sm:px-6"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start justify-between gap-2.5 sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
            <div className="flex h-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-cyan-300/45 bg-[#011e2c] px-1.5 py-0.5 shadow-sm sm:h-10 sm:px-2">
              <img
                src="/orbis-logo.png"
                alt="Orbis Infosys"
                className="h-full w-auto max-w-[74px] object-contain sm:max-w-[96px]"
              />
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-extrabold tracking-tight text-white sm:text-sm">
                Install Orbis Infosys App
              </div>
              <p className="mt-0.5 text-[11px] leading-snug text-orbis-gold-100 sm:text-xs">
                {ios
                  ? 'Tap Share, then choose "Add to Home Screen" to install.'
                  : 'Install on your device for instant launch and full-screen access.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Close install popup"
            title="Dismiss"
            className="shrink-0 rounded-lg p-1 text-orbis-gold-100 transition hover:bg-white/15 hover:text-white sm:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid w-full shrink-0 grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
          <button
            type="button"
            onClick={handleDismiss}
            className="orbis-btn-glass-dark min-w-0 truncate rounded-xl px-3 py-1.5 text-center text-xs font-semibold text-white"
          >
            Not Now
          </button>
          <button
            type="button"
            onClick={handleInstallClick}
            disabled={installing}
            className="orbis-btn-glass-gold inline-flex min-w-0 items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold text-orbis-gold-50 disabled:opacity-60 sm:px-3.5"
          >
            {ios ? (
              <Share className="h-3.5 w-3.5 shrink-0 text-orbis-gold-200" />
            ) : (
              <Download className="h-3.5 w-3.5 shrink-0 text-orbis-gold-200" />
            )}
            <span className="truncate">
              {installing
                ? 'Installing...'
                : ios
                  ? 'How to Install'
                  : 'Install Web App'}
            </span>
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Close install popup"
            title="Dismiss"
            className="hidden shrink-0 rounded-lg p-1 text-orbis-gold-100 transition hover:bg-white/15 hover:text-white sm:inline-flex"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {showManualHint && (
        <div className="mx-auto mt-2 flex max-w-7xl items-start gap-2 rounded-xl border border-orbis-gold-200/40 bg-orbis-blue-900/60 px-3 py-2 text-[11px] text-orbis-gold-50">
          <Smartphone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orbis-gold-300" />
          <span>
            {ios
              ? 'In Safari, tap the Share button at the bottom/top bar, scroll down, and tap "Add to Home Screen".'
              : 'Open your browser menu (⋮ or Share icon) and select "Install Orbis Infosys" or "Add to Home Screen".'}
          </span>
        </div>
      )}
    </aside>
  );
}
