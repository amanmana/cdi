import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UserCheck,
  Search,
  ShieldAlert,
  LogIn,
  History,
  Users,
  Crown,
  Building2,
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
  LogOut,
  Trash2,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface DirectoryUser {
  id: number;
  name: string;
  email: string;
  role: 'admin' | 'director' | 'manager' | 'staff' | 'client' | 'archived';
  unit?: string | null;
  department_name?: string | null;
  is_unit_head?: boolean | number;
  avatar_url?: string | null;
}

interface AuditLogEntry {
  id: number;
  admin_name: string;
  admin_email: string;
  target_user_name: string;
  target_user_email: string;
  target_role: string;
  action: 'IMPERSONATE_START' | 'IMPERSONATE_END';
  reason?: string | null;
  created_at: string;
}

export const LoginAsUserPage: React.FC = () => {
  const { user, token, startImpersonation } = useAuth();
  const navigate = useNavigate();

  const [activeSection, setActiveSection] = useState<'directory' | 'logs'>('directory');
  const [users, setUsers] = useState<DirectoryUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsPage, setLogsPage] = useState(1);
  const [clearingLogs, setClearingLogs] = useState(false);
  const LOGS_PER_PAGE = 10;

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'director' | 'manager' | 'head_unit' | 'staff' | 'client'>('all');

  // Confirmation modal state
  const [selectedTarget, setSelectedTarget] = useState<DirectoryUser | null>(null);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchUsers = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch('/api/admin/users', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (Array.isArray(data)) {
        // Exclude other admins and archived users per security policy
        setUsers(data.filter((u: DirectoryUser) => u.role !== 'admin' && u.role !== 'archived'));
      }
    } catch (err) {
      console.error('Failed to load users for impersonation:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchAuditLogs = async () => {
    if (!token) return;
    setLogsLoading(true);
    try {
      const res = await fetch('/api/auth/impersonate/logs', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (Array.isArray(data?.logs)) {
        setAuditLogs(data.logs);
      }
    } catch (err) {
      console.error('Failed to load impersonation logs:', err);
    } finally {
      setLogsLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === 'admin') {
      fetchUsers();
      fetchAuditLogs();
    } else {
      setLoading(false);
    }
  }, [token, user?.role]);

  const counts = useMemo(() => {
    return {
      all: users.length,
      director: users.filter((u) => u.role === 'director').length,
      manager: users.filter((u) => u.role === 'manager').length,
      head_unit: users.filter((u) => u.role === 'staff' && Boolean(u.is_unit_head)).length,
      staff: users.filter((u) => u.role === 'staff' && !u.is_unit_head).length,
      client: users.filter((u) => u.role === 'client').length,
    };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter === 'director' && u.role !== 'director') return false;
      if (roleFilter === 'manager' && u.role !== 'manager') return false;
      if (roleFilter === 'head_unit' && !(u.role === 'staff' && Boolean(u.is_unit_head))) return false;
      if (roleFilter === 'staff' && !(u.role === 'staff' && !u.is_unit_head)) return false;
      if (roleFilter === 'client' && u.role !== 'client') return false;

      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        String(u.unit || '').toLowerCase().includes(q) ||
        String(u.department_name || '').toLowerCase().includes(q)
      );
    });
  }, [users, roleFilter, search]);

  if (user?.role !== 'admin') {
    return (
      <div className="bg-white rounded-3xl border border-rose-100 shadow-lg p-8 text-center space-y-3 max-w-lg mx-auto mt-10">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-black text-slate-900">Access Restricted</h2>
        <p className="text-xs text-slate-500 font-medium">
          Only System Administrators can access the Login As User (Impersonation) console.
        </p>
      </div>
    );
  }

  const handleConfirmImpersonate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTarget || !token) return;

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/auth/impersonate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          target_user_id: selectedTarget.id,
          reason: reason.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.token || !data.user) {
        setErrorMsg(data.error || `Failed to switch user (HTTP ${res.status}).`);
        return;
      }

      startImpersonation(data.token, data.user);
      setSelectedTarget(null);
      setReason('');

      if (data.user.role === 'director') {
        navigate('/portal/director-dashboard', { replace: true });
      } else {
        navigate('/portal/dashboard', { replace: true });
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Network error while switching user.');
    } finally {
      setSubmitting(false);
    }
  };

  const getRoleBadge = (u: DirectoryUser) => {
    if (u.role === 'director') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black uppercase tracking-wider">
          <Crown className="w-3 h-3" /> Director
        </span>
      );
    }
    if (u.role === 'manager') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-black uppercase tracking-wider">
          Dept Manager
        </span>
      );
    }
    if (u.role === 'staff' && Boolean(u.is_unit_head)) {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-teal-100 text-teal-800 text-[10px] font-black uppercase tracking-wider">
          Head of Unit ★
        </span>
      );
    }
    if (u.role === 'client') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-black uppercase tracking-wider">
          Client
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-black uppercase tracking-wider">
        Staff
      </span>
    );
  };

  const formatTime = (iso: string) => {
    try {
      return new Date(iso.endsWith('Z') ? iso : `${iso}Z`).toLocaleString('en-MY', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="space-y-6 antialiased">
      {/* Hero Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-amber-950 to-orange-900 rounded-3xl p-6 sm:p-8 text-white shadow-xl shadow-slate-900/15 relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-amber-200 text-[11px] font-extrabold uppercase tracking-wider">
              <UserCheck className="w-3.5 h-3.5" /> Admin Support &amp; Diagnostics
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              Login As User <span className="text-amber-300 font-bold text-lg sm:text-xl">(Impersonation)</span>
            </h1>
            <p className="text-xs sm:text-sm text-amber-100/90 max-w-2xl font-medium">
              Temporarily view dashboards, tickets, and permissions exactly as any user sees them to investigate bugs — without needing their password. Every session is audit-logged and can be exited with 1 click.
            </p>
          </div>

          <div className="flex items-center gap-2 bg-black/25 p-1.5 rounded-2xl border border-white/10 shrink-0 self-start md:self-center">
            <button
              type="button"
              onClick={() => setActiveSection('directory')}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer ${
                activeSection === 'directory'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-amber-100 hover:bg-white/10'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>User Directory ({users.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveSection('logs');
                fetchAuditLogs();
              }}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer ${
                activeSection === 'logs'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-amber-100 hover:bg-white/10'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Audit Logs ({auditLogs.length})</span>
            </button>
          </div>
        </div>
      </div>

      {activeSection === 'directory' ? (
        <div className="space-y-4">
          {/* Search + Role Filter Bar */}
          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'All Users', count: counts.all },
                  { id: 'director', label: 'Director', count: counts.director },
                  { id: 'manager', label: 'Managers', count: counts.manager },
                  { id: 'head_unit', label: 'Head of Units', count: counts.head_unit },
                  { id: 'staff', label: 'Staff', count: counts.staff },
                  { id: 'client', label: 'Clients', count: counts.client },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRoleFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    roleFilter === tab.id
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${
                      roleFilter === tab.id ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-700'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>

            <div className="relative w-full lg:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, or unit (e.g. Azni)..."
                className="input input-bordered w-full h-10 pl-10 pr-4 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-amber-500"
              />
            </div>
          </div>

          {/* Users Grid */}
          {loading ? (
            <div className="bg-white rounded-3xl border border-slate-100 p-12 flex items-center justify-center">
              <span className="loading loading-spinner loading-md text-amber-600"></span>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-100 p-12 text-center space-y-2">
              <Users className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-600">No matching users found.</p>
              <p className="text-xs text-slate-400">Try clearing the search query or switching the role filter.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredUsers.map((u) => (
                <div
                  key={u.id}
                  className="bg-white rounded-3xl border border-slate-100 hover:border-amber-300 shadow-sm hover:shadow-md transition-all p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-slate-800 to-indigo-900 text-white font-black text-sm flex items-center justify-center shrink-0 overflow-hidden shadow-sm">
                      {u.avatar_url ? (
                        <img src={u.avatar_url} alt={u.name} className="w-full h-full object-cover" />
                      ) : (
                        u.name.charAt(0).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-black text-slate-900 truncate">{u.name}</h3>
                      </div>
                      <p className="text-[11px] font-medium text-slate-500 truncate">{u.email}</p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {getRoleBadge(u)}
                        {u.unit && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-50 border border-slate-200 text-slate-600 text-[10px] font-bold truncate max-w-[160px]">
                            <Building2 className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                            <span className="truncate">{u.unit}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setReason('');
                      setSelectedTarget(u);
                    }}
                    className="btn w-full h-10 min-h-0 bg-amber-50 hover:bg-amber-500 text-amber-900 hover:text-white border border-amber-200 hover:border-amber-500 rounded-2xl font-extrabold text-xs gap-2 normal-case transition-all"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Login As {u.name.split(' ')[0]}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Audit Logs Table */
        <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-black text-slate-900">Impersonation Audit Trail</h3>
              <p className="text-xs text-slate-500 font-medium">
                Login As &amp; Log Out As events recorded for security accountability ({auditLogs.length} {auditLogs.length === 1 ? 'record' : 'records'}).
              </p>
            </div>
            {auditLogs.length > 0 && (
              <button
                type="button"
                disabled={clearingLogs}
                onClick={async () => {
                  if (!confirm(`Clear all ${auditLogs.length} impersonation audit log(s)? This cannot be undone.`)) return;
                  setClearingLogs(true);
                  try {
                    const res = await fetch('/api/auth/impersonate/logs', {
                      method: 'DELETE',
                      headers: { Authorization: `Bearer ${token}` },
                    });
                    if (res.ok) {
                      setAuditLogs([]);
                      setLogsPage(1);
                    }
                  } finally {
                    setClearingLogs(false);
                  }
                }}
                className="btn btn-sm bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 hover:border-rose-600 rounded-xl text-xs font-bold gap-1.5 normal-case self-start sm:self-auto transition-all"
              >
                {clearingLogs ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                <span>Clear Logs</span>
              </button>
            )}
          </div>

          {logsLoading ? (
            <div className="p-10 flex items-center justify-center">
              <span className="loading loading-spinner loading-md text-amber-600"></span>
            </div>
          ) : auditLogs.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400 font-semibold">
              No impersonation sessions have been recorded yet.
            </div>
          ) : (() => {
            const totalPages = Math.max(1, Math.ceil(auditLogs.length / LOGS_PER_PAGE));
            const safePage = Math.min(logsPage, totalPages);
            const startIdx = (safePage - 1) * LOGS_PER_PAGE;
            const paginatedLogs = auditLogs.slice(startIdx, startIdx + LOGS_PER_PAGE);

            return (
              <>
                <div className="overflow-x-auto">
                  <table className="table w-full text-xs">
                    <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-black tracking-wider">
                      <tr>
                        <th className="py-3 px-5">Timestamp</th>
                        <th className="py-3 px-4">Action</th>
                        <th className="py-3 px-4">Admin</th>
                        <th className="py-3 px-4">Target User</th>
                        <th className="py-3 px-4">Reason</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {paginatedLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-5 font-semibold text-slate-600 whitespace-nowrap">
                            {formatTime(log.created_at)}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            {log.action === 'IMPERSONATE_START' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">
                                <LogIn className="w-3 h-3" /> Login As
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                                <LogOut className="w-3 h-3" /> Log Out As
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900">{log.admin_name}</div>
                            <div className="text-[10px] text-slate-400">{log.admin_email}</div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900">{log.target_user_name}</div>
                            <div className="text-[10px] text-slate-400">
                              {log.target_user_email} • <span className="uppercase">{log.target_role}</span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-600 font-medium">
                            {log.reason || <span className="text-slate-300 italic">—</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Bar */}
                {totalPages > 1 && (
                  <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/60 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500 font-semibold">
                      Showing <strong className="text-slate-800">{startIdx + 1}–{Math.min(startIdx + LOGS_PER_PAGE, auditLogs.length)}</strong> of{' '}
                      <strong className="text-slate-800">{auditLogs.length}</strong> records
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setLogsPage((p) => Math.max(1, p - 1))}
                        className="btn btn-xs h-8 px-3 bg-white hover:bg-slate-100 disabled:opacity-40 border border-slate-200 text-slate-700 rounded-xl font-bold gap-1 normal-case"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Previous</span>
                      </button>
                      <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-black text-slate-700">
                        Page {safePage} / {totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setLogsPage((p) => Math.min(totalPages, p + 1))}
                        className="btn btn-xs h-8 px-3 bg-white hover:bg-slate-100 disabled:opacity-40 border border-slate-200 text-slate-700 rounded-xl font-bold gap-1 normal-case"
                      >
                        <span>Next</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            );
          })()}
        </div>
      )}

      {/* Confirmation Modal */}
      {selectedTarget && (
        <div className="fixed inset-0 z-50 !mt-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-md overflow-hidden">
            <div className="bg-gradient-to-r from-amber-500 to-orange-600 text-white px-6 py-5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base tracking-tight">Confirm Login As User</h3>
                  <p className="text-[11px] text-amber-100 font-medium">Temporary 2-hour diagnostic session</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTarget(null)}
                className="btn btn-sm btn-ghost btn-circle text-amber-100 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmImpersonate} className="p-6 space-y-4">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Target Account</div>
                <div className="text-sm font-black text-slate-900">{selectedTarget.name}</div>
                <div className="text-xs text-slate-500 font-medium">{selectedTarget.email}</div>
                <div className="pt-1 flex items-center gap-2">
                  {getRoleBadge(selectedTarget)}
                  {selectedTarget.unit && (
                    <span className="text-[11px] font-bold text-slate-600">{selectedTarget.unit}</span>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider mb-1.5">
                  Reason for Inspection <span className="text-slate-400 font-semibold normal-case">(Optional — saved to Audit Log)</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g., Check Unit Head Review badge count bug..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="input input-bordered w-full h-11 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-amber-500"
                />
              </div>

              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 font-medium flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  An orange <strong>Impersonation Mode</strong> banner will stay pinned at the top of every page. Click <strong>Log Out As</strong> anytime to return to your Admin account immediately.
                </span>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSelectedTarget(null)}
                  className="btn btn-ghost btn-sm rounded-xl font-bold text-xs text-slate-500 normal-case px-4"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn bg-amber-500 hover:bg-amber-600 border-none text-white font-extrabold text-xs rounded-xl px-5 h-10 shadow-md shadow-amber-500/25 gap-2 normal-case"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Switching...</span>
                    </>
                  ) : (
                    <>
                      <LogIn className="w-4 h-4" />
                      <span>Login As {selectedTarget.name.split(' ')[0]}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
