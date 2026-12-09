import { useState } from 'react';
import {
  CheckCircle2,
  Crown,
  Eye,
  EyeOff,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useOrbisData } from '../../context/useOrbisData';
import { SUPER_ADMIN_UID } from '../../lib/firebase';

const ROLE_LABELS = {
  super_admin: {
    label: 'Super Admin',
    cls: 'bg-orbis-gold-100 text-orbis-gold-800 ring-1 ring-orbis-gold-300',
  },
  admin: {
    label: 'Admin',
    cls: 'bg-orbis-blue-600 text-white',
  },
  sub_admin: {
    label: 'Sub Admin',
    cls: 'bg-orbis-blue-50 text-orbis-blue-700 ring-1 ring-orbis-blue-200',
  },
  engineer: {
    label: 'Engineer',
    cls: 'bg-slate-100 text-slate-700',
  },
};

export function EngineerAccessManager() {
  const {
    users,
    userProfile,
    canManageUserRole,
    createOrUpdateUser,
    toggleUserStatus,
    removeUser,
    sendUserPasswordReset,
  } = useOrbisData();

  const isSuper =
    userProfile?.role === 'super_admin' || userProfile?.uid === SUPER_ADMIN_UID;
  const isAdminActor =
    !isSuper && ['admin', 'sub_admin'].includes(userProfile?.role);
  const actorRoleLabel =
    userProfile?.role === 'sub_admin' ? 'Sub Admin' : 'Admin';

  // Super Admin ONLY creates/removes Admin; Admin adds/removes Sub-Admin & Employees
  const assignableRoles = isSuper
    ? ['admin']
    : isAdminActor
      ? ['sub_admin', 'engineer']
      : [];

  const visibleUsers = isSuper
    ? users.filter((u) => u.role === 'admin' || u.role === 'super_admin' || u.uid === SUPER_ADMIN_UID)
    : users.filter((u) => ['sub_admin', 'engineer'].includes(u.role));

  const [form, setForm] = useState({
    uid: '',
    name: '',
    email: '',
    password: '',
    phone: '',
    employee_code: '',
    role: isSuper ? 'admin' : 'engineer',
    department: isSuper ? 'Management' : 'Laptop & Chip-Level',
    branch: 'Main Branch',
    specialization: '',
  });
  const [saving, setSaving] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [removingUid, setRemovingUid] = useState('');
  const [canSendReset, setCanSendReset] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  async function handleRemoveUser(targetUser) {
    setActionError('');
    setActionSuccess('');
    setRemovingUid(targetUser.uid);
    try {
      await removeUser(targetUser);
      setActionSuccess(`Deleted ${targetUser.email} from database.`);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setRemovingUid('');
    }
  }

  async function handleAddUser(e) {
    e.preventDefault();
    setActionError('');
    setActionSuccess('');
    setCanSendReset(false);
    setSaving(true);
    try {
      const created = await createOrUpdateUser({
        ...form,
        role: isSuper ? 'admin' : form.role,
      });
      setActionSuccess(
        `${isSuper ? 'Admin' : 'Staff'} account created for ${created.email} (UID: ${created.uid}).`
      );
      setForm({
        uid: '',
        name: '',
        email: '',
        password: '',
        phone: '',
        employee_code: '',
        role: isSuper ? 'admin' : 'engineer',
        department: isSuper ? 'Management' : 'Laptop & Chip-Level',
        branch: 'Main Branch',
        specialization: '',
      });
      setShowPassword(false);
    } catch (err) {
      setActionError(err.message || 'Unable to save user.');
      setCanSendReset(err?.code === 'auth/email-already-in-use');
    } finally {
      setSaving(false);
    }
  }

  async function handleSendPasswordReset() {
    setActionError('');
    setActionSuccess('');
    setSendingReset(true);
    try {
      await sendUserPasswordReset(form.email);
      setCanSendReset(false);
      setActionSuccess(
        `Password reset email sent to ${form.email.trim()}. Once they set the password, enter that password above and click Grant Access to re-link their account.`
      );
    } catch (err) {
      setActionError(err.message || 'Unable to send password reset email.');
    } finally {
      setSendingReset(false);
    }
  }

  return (
    <div className="min-w-0 space-y-4">
      {/* Authority Banner */}
      <div className="orbis-brand-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-orbis-gold-300/40 px-3.5 py-3 text-white sm:px-6 sm:py-3.5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white/90">
            <Crown className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="break-words text-xs font-bold uppercase tracking-wider text-orbis-gold-200">
              {isSuper
                ? `Super ID: ${SUPER_ADMIN_UID}`
                : `${actorRoleLabel}: ${userProfile?.name || userProfile?.email || 'Access Manager'}`}
            </div>
            <div className="mt-0.5 text-sm font-semibold leading-snug text-white">
              {isSuper
                ? 'Super Admin — Create or Remove Admin Accounts Only'
                : isAdminActor
                  ? `${actorRoleLabel} Console — Add / Remove Employees & Grant / Revoke Access`
                  : 'Read-Only Directory — Contact Admin to change employee access'}
            </div>
          </div>
        </div>
      </div>

      {actionError && (
        <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
          <div className="wrap-anywhere">{actionError}</div>
          {canSendReset && form.email.trim() && (
            <button
              type="button"
              onClick={handleSendPasswordReset}
              disabled={sendingReset}
              className="orbis-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-[11px] font-bold text-white disabled:opacity-60"
            >
              {sendingReset ? 'Sending Reset Email...' : `Send Password Reset Email to ${form.email.trim()}`}
            </button>
          )}
        </div>
      )}

      {actionSuccess && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* Create Admin (for Super Admin) OR Add Sub-Admin / Employee (for Admin) */}
      {(isSuper || isAdminActor) && (
        <div className="orbis-card-light rounded-2xl border border-orbis-blue-200/80 p-3.5 shadow-xs sm:p-5">
          <div className="flex items-center gap-2.5">
            <UserPlus className="h-5 w-5 shrink-0 text-orbis-blue-600" />
            <h3 className="text-base font-bold text-ink-800">
              {isSuper ? 'Create New Admin' : 'Add Employee & Grant Access'}
            </h3>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Enter Email &amp; Password to automatically create their Firebase login and profile, or paste an existing Auth UID.
          </p>

          <form onSubmit={handleAddUser} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              required
              type="text"
              placeholder="Full Name *"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-orbis-blue-500 focus:outline-none"
            />
            <input
              required
              type="email"
              placeholder="Email Address *"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-orbis-blue-500 focus:outline-none"
            />
            <div className="relative w-full min-w-0">
              <input
                type={showPassword ? 'text' : 'password'}
                minLength={6}
                required={!form.uid.trim()}
                placeholder="Login Password (min 6 chars) *"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full min-w-0 rounded-xl border border-slate-200 bg-white py-2 pr-9 pl-3 text-sm focus:border-orbis-blue-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                title={showPassword ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 right-0 flex items-center pr-2.5 text-slate-400 transition hover:text-orbis-blue-600"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            <input
              type="tel"
              placeholder="Phone / WhatsApp"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-orbis-blue-500 focus:outline-none"
            />
            <input
              type="text"
              placeholder={isSuper ? 'Admin Code (e.g. ORB-ADM-02)' : 'Employee Code (e.g. ORB-ENG-05)'}
              value={form.employee_code}
              onChange={(e) => setForm({ ...form, employee_code: e.target.value })}
              className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-orbis-blue-500 focus:outline-none"
            />
            <input
              type="text"
              placeholder="Existing Auth UID (optional)"
              value={form.uid}
              onChange={(e) => setForm({ ...form, uid: e.target.value })}
              className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs focus:border-orbis-blue-500 focus:outline-none"
            />
            {isSuper ? (
              <div className="flex w-full items-center rounded-xl border border-orbis-blue-200 bg-orbis-blue-50 px-3 py-2 text-sm font-bold text-orbis-blue-700">
                Role: Admin
              </div>
            ) : (
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold focus:border-orbis-blue-500 focus:outline-none"
              >
                {assignableRoles.map((r) => (
                  <option key={r} value={r}>
                    Role: {ROLE_LABELS[r]?.label || r}
                  </option>
                ))}
              </select>
            )}
            <button
              type="submit"
              disabled={saving}
              className="orbis-btn-primary w-full rounded-xl px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60"
            >
              {saving ? 'Creating...' : isSuper ? 'Create Admin' : 'Grant Access'}
            </button>
          </form>
        </div>
      )}

      {/* Responsive Directory (Cards on Phone/Tablet, Table on Desktop) */}
      <div className="orbis-card-light overflow-hidden rounded-2xl border border-orbis-gold-300/80 shadow-xs">
        <div className="flex flex-col justify-between gap-2.5 border-b border-orbis-gold-200 bg-orbis-gold-50/70 px-3.5 py-3 sm:flex-row sm:items-center sm:px-6 sm:py-4">
          <h3 className="text-base font-bold text-ink-800">
            {isSuper
              ? `Admin Accounts (${visibleUsers.length})`
              : `Employee Access Directory (${visibleUsers.length})`}
          </h3>
        </div>

        {/* Mobile / Tablet Card Layout */}
        <div className="divide-y divide-slate-100 lg:hidden">
          {visibleUsers.map((u) => {
            const isActive = u.status === 'active';
            const isTargetSuper = u.uid === SUPER_ADMIN_UID || u.role === 'super_admin';
            const canManage = canManageUserRole(u.role, u.uid);
            const roleBadge = ROLE_LABELS[u.role] || {
              label: u.role,
              cls: 'bg-slate-100 text-slate-700',
            };

            return (
              <div
                key={u.uid}
                className={`space-y-3 p-3.5 sm:p-5 ${!isActive ? 'bg-rose-50/40' : ''}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="break-words text-base font-bold text-ink-800">{u.name}</div>
                    <div className="break-all text-xs text-slate-600">
                      {u.email}
                      {u.phone ? ` • ${u.phone}` : ''}
                    </div>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      isActive
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {isActive ? (
                      <ShieldCheck className="h-3.5 w-3.5" />
                    ) : (
                      <ShieldAlert className="h-3.5 w-3.5" />
                    )}
                    {isActive ? 'Active' : 'Revoked'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
                  <span className="font-mono font-semibold text-slate-700">
                    Code: {u.employee_code || '—'}
                  </span>
                  <span>Dept: {u.department || 'Service'}</span>
                </div>

                <div className="break-all font-mono text-[10px] text-slate-400">
                  UID: {u.uid}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div>
                    {!isSuper && canManage ? (
                      <select
                        value={u.role}
                        onChange={async (e) => {
                          setActionError('');
                          try {
                            await createOrUpdateUser({ ...u, role: e.target.value });
                          } catch (err) {
                            setActionError(err.message);
                          }
                        }}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                      >
                        {assignableRoles.map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABELS[r]?.label || r}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${roleBadge.cls}`}
                      >
                        {roleBadge.label}
                      </span>
                    )}
                  </div>

                  {isTargetSuper ? (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-orbis-gold-100 px-3 py-1.5 text-xs font-bold text-orbis-gold-800 ring-1 ring-orbis-gold-300">
                      <Crown className="h-3.5 w-3.5" />
                      Protected Super ID
                    </span>
                  ) : canManage ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {!isSuper && (
                        <button
                          type="button"
                          onClick={async () => {
                            setActionError('');
                            try {
                              await toggleUserStatus(u);
                            } catch (err) {
                              setActionError(err.message);
                            }
                          }}
                          className={`whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold text-white ${
                            isActive ? 'orbis-btn-amber' : 'orbis-btn-emerald'
                          }`}
                        >
                          {isActive ? 'Revoke Access' : 'Grant Access'}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={removingUid === u.uid}
                        onClick={() => handleRemoveUser(u)}
                        className="orbis-btn-danger inline-flex items-center gap-1 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                        title={isSuper ? 'Remove Admin' : 'Remove account'}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {removingUid === u.uid
                          ? 'Deleting...'
                          : isSuper
                            ? 'Remove Admin'
                            : 'Remove'}
                      </button>
                    </div>
                  ) : u.uid === userProfile?.uid ? (
                    <span className="inline-flex items-center rounded-lg bg-orbis-blue-50 px-3 py-1.5 text-xs font-bold text-orbis-blue-700 ring-1 ring-orbis-blue-200">
                      Current Account
                    </span>
                  ) : (
                    <span className="text-xs font-medium text-slate-400">
                      Super Admin Only
                    </span>
                  )}
                </div>
              </div>
            );
          })}
          {visibleUsers.length === 0 && (
            <div className="py-8 text-center text-xs font-medium text-slate-500">
              No accounts added yet.
            </div>
          )}
        </div>

        {/* Desktop Table Layout */}
        <div className="hidden overflow-x-auto lg:block">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-pearl-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Name &amp; UID</th>
                <th className="whitespace-nowrap px-5 py-3">Code &amp; Dept</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleUsers.map((u) => {
                const isActive = u.status === 'active';
                const isTargetSuper = u.uid === SUPER_ADMIN_UID || u.role === 'super_admin';
                const canManage = canManageUserRole(u.role, u.uid);
                const roleBadge = ROLE_LABELS[u.role] || {
                  label: u.role,
                  cls: 'bg-slate-100 text-slate-700',
                };

                return (
                  <tr key={u.uid} className={!isActive ? 'bg-rose-50/40' : ''}>
                    <td className="px-5 py-4">
                      <div className="font-semibold text-ink-800">{u.name}</div>
                      <div className="break-all text-xs text-slate-500">
                        {u.email} {u.phone ? `• ${u.phone}` : ''}
                      </div>
                      <div className="mt-0.5 break-all font-mono text-[10px] text-slate-400">
                        UID: {u.uid}
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <div className="whitespace-nowrap font-mono text-xs font-semibold text-slate-700">
                        {u.employee_code || '—'}
                      </div>
                      <div className="text-xs text-slate-500">{u.department || 'Service'}</div>
                    </td>
                    <td className="px-5 py-4">
                      {!isSuper && canManage ? (
                        <select
                          value={u.role}
                          onChange={async (e) => {
                            setActionError('');
                            try {
                              await createOrUpdateUser({ ...u, role: e.target.value });
                            } catch (err) {
                              setActionError(err.message);
                            }
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700"
                        >
                          {assignableRoles.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_LABELS[r]?.label || r}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span
                          className={`inline-flex whitespace-nowrap items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${roleBadge.cls}`}
                        >
                          {roleBadge.label}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex whitespace-nowrap items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          isActive
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {isActive ? (
                          <ShieldCheck className="h-3.5 w-3.5" />
                        ) : (
                          <ShieldAlert className="h-3.5 w-3.5" />
                        )}
                        {isActive ? 'Active' : 'Revoked'}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      {isTargetSuper ? (
                        <span className="inline-flex whitespace-nowrap items-center gap-1 rounded-lg bg-orbis-gold-100 px-3 py-1.5 text-xs font-bold text-orbis-gold-800 ring-1 ring-orbis-gold-300">
                          <Crown className="h-3.5 w-3.5" />
                          Protected Super ID
                        </span>
                      ) : canManage ? (
                        <div className="inline-flex items-center gap-2">
                          {!isSuper && (
                            <button
                              type="button"
                              onClick={async () => {
                                setActionError('');
                                try {
                                  await toggleUserStatus(u);
                                } catch (err) {
                                  setActionError(err.message);
                                }
                              }}
                              className={`whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold text-white ${
                                isActive ? 'orbis-btn-amber' : 'orbis-btn-emerald'
                              }`}
                            >
                              {isActive ? 'Revoke Access' : 'Grant Access'}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={removingUid === u.uid}
                            onClick={() => handleRemoveUser(u)}
                            className="orbis-btn-danger inline-flex whitespace-nowrap items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                            title={isSuper ? 'Remove Admin' : 'Remove account'}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {removingUid === u.uid
                              ? 'Deleting...'
                              : isSuper
                                ? 'Remove Admin'
                                : 'Remove'}
                          </button>
                        </div>
                      ) : u.uid === userProfile?.uid ? (
                        <span className="inline-flex whitespace-nowrap items-center rounded-lg bg-orbis-blue-50 px-3 py-1.5 text-xs font-bold text-orbis-blue-700 ring-1 ring-orbis-blue-200">
                          Current Account
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-slate-400">
                          Super Admin Only
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
