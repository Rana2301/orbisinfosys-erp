import { useState } from 'react';
import { Eye, EyeOff, Lock, Sparkles } from 'lucide-react';
import { useOrbisData } from '../context/useOrbisData';

export function LoginPage() {
  const { isFirebaseConfigured, authError, officeSettings, login } = useOrbisData();
  const officeName = (officeSettings?.office_name || '').trim() || 'Orbis Infosys';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleLogin(e) {
    e.preventDefault();
    setLoginError('');
    setSubmitting(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      setLoginError(err.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="orbis-light-surface flex w-full min-w-0 flex-1 items-center justify-center px-3 py-4 sm:px-4 sm:py-8">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-orbis-blue-200 bg-white shadow-xl sm:rounded-3xl">
        <div className="orbis-brand-surface border-b border-orbis-gold-300/40 p-4 text-white sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex h-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-cyan-300/45 bg-[#011e2c] px-2.5 py-1 shadow-lg sm:h-14 sm:px-3">
              <img
                src="/orbis-logo.png"
                alt="Orbis Infosys Logo"
                className="h-full w-auto max-w-[140px] object-contain sm:max-w-[180px]"
              />
            </div>
            <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full bg-orbis-gold-100 px-3 py-1 text-[11px] font-bold text-orbis-gold-800 ring-1 ring-orbis-gold-300">
              <Sparkles className="h-3 w-3 shrink-0 text-orbis-gold-700" strokeWidth={1.75} />
              <span className="truncate">{officeName}</span>
            </span>
          </div>
          <h1 className="mt-4 text-xl font-extrabold tracking-tight text-white sm:mt-5 sm:text-2xl">
            Orbis Infosys
          </h1>
          <p className="mt-0.5 text-xs font-semibold text-cyan-200">
            {officeName} — IT Service, CCTV &amp; Automated Office ERP
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-orbis-gold-100">
            {isFirebaseConfigured
              ? 'Sign in with your active Orbis Infosys account to access the Daily Call List.'
              : 'Preview Mode active. Sign in to access the Daily Call List.'}
          </p>
        </div>

        <div className="p-4 sm:p-6">
          {(authError || loginError) && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">
              {authError || loginError}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Email Address
              </label>
              <input
                type="email"
                required={isFirebaseConfigured}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@orbisinfosys.com"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-pearl-50 px-3.5 py-2.5 text-sm focus:border-orbis-blue-500 focus:bg-white focus:outline-none"
              />
            </div>

            {isFirebaseConfigured && (
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Password
                </label>
                <div className="relative mt-1">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-slate-200 bg-pearl-50 py-2.5 pr-10 pl-3.5 text-sm focus:border-orbis-blue-500 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    title={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 transition hover:text-orbis-blue-600"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="orbis-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold text-white disabled:opacity-60"
            >
              <Lock className="h-4 w-4 text-white/85" strokeWidth={1.75} />
              {submitting
                ? 'Signing In...'
                : isFirebaseConfigured
                  ? 'Sign In'
                  : 'Enter Preview Mode'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
