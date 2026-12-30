import React, { useEffect, useState } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LayoutDashboard, FileText, Users, FolderGit2, Settings, HardDrive, Shield, Globe, GitBranch, FolderKanban, UserCheck } from 'lucide-react';

export const Sidebar: React.FC = () => {
  const { user, token } = useAuth();
  const location = useLocation();
  const isHeadUnit = Boolean(user?.is_unit_head);
  const isReviewerRole = Boolean(
    user &&
      (isHeadUnit || user.role === 'manager' || (user as any)?.is_acting_manager || user.role === 'admin')
  );
  const [actionBadgeCount, setActionBadgeCount] = useState<number>(0);

  useEffect(() => {
    if (!token || !isReviewerRole) {
      setActionBadgeCount(0);
      return;
    }
    let cancelled = false;
    fetch('/api/admin/dashboard-stats', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data?.stats) {
          setActionBadgeCount(Number(data.stats.actionRequiredCount || 0));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [token, isReviewerRole, location.pathname]);

  const getWorkspaceLabel = () => {
    if (['admin', 'director', 'manager'].includes(user?.role) || (user as any)?.is_acting_manager) {
      return 'Unit Workspaces';
    }
    return user?.unit || 'My Workspace';
  };

  const links = [
    { to: '/portal/director-dashboard', label: 'Executive Dashboard', icon: <LayoutDashboard className="w-5 h-5" />, roles: ['admin', 'director'] },
    { to: '/portal/dashboard', label: user?.role === 'staff' ? 'My Dashboard' : 'Dashboard', icon: <LayoutDashboard className="w-5 h-5" />, roles: ['admin', 'manager', 'staff', 'client'] },
    { to: '/portal/projects', label: 'Mega Projects', icon: <FolderKanban className="w-5 h-5" />, roles: ['admin', 'director', 'manager', 'staff'] },
    { to: '/portal/job-requests', label: user?.role === 'client' ? 'My Requests' : 'Job Requests', icon: <FileText className="w-5 h-5" />, roles: ['admin', 'manager', 'staff', 'client', 'director'] },
    { to: '/portal/workspace', label: getWorkspaceLabel(), icon: <FolderKanban className="w-5 h-5" />, roles: ['admin', 'manager', 'staff', 'director'] },
    { to: '/portal/team', label: 'Team Members', icon: <Users className="w-5 h-5" />, roles: ['admin', 'manager'] },
    { to: '/portal/units', label: isHeadUnit ? 'Form' : 'Units & Org', icon: <FolderGit2 className="w-5 h-5" />, roles: ['admin'] },
    { to: '/portal/users', label: 'User Management', icon: <Shield className="w-5 h-5" />, roles: ['admin'] },
    { to: '/portal/impersonate', label: 'Login As User', icon: <UserCheck className="w-5 h-5" />, roles: ['admin'] },
    { to: '/portal/settings', label: 'System Settings', icon: <Settings className="w-5 h-5" />, roles: ['admin'] },
    { to: '/portal/backup', label: 'Backup & Restore', icon: <HardDrive className="w-5 h-5" />, roles: ['admin'] },
  ];

  const allowedLinks = links.filter((link) => {
    if (!user) return false;
    if (link.to === '/portal/dashboard' && isHeadUnit) return true;
    if (link.to === '/portal/units' && isHeadUnit) return true;
    return link.roles.includes(user.role);
  });

  return (
    <aside className="w-64 bg-white border-r border-slate-200 min-h-[calc(100vh-4.25rem)] p-5 hidden md:block shrink-0">
      <div className="text-[11px] font-bold text-slate-400 uppercase tracking-widest px-3 mb-4">
        Navigation
      </div>
      <ul className="space-y-1.5 p-0">
        {allowedLinks.map((link) => (
          <li key={link.to}>
            <NavLink
              to={link.to}
              className={({ isActive }) =>
                `flex items-center gap-3 px-4 py-3 rounded-2xl font-bold text-sm transition-all duration-200 ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/25'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-blue-600'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {link.icon}
                  <span className="truncate">{link.label}</span>
                  {link.to === '/portal/job-requests' && actionBadgeCount > 0 && (
                    <span
                      className={`ml-auto min-w-[22px] h-5 px-1.5 rounded-full text-[10px] font-black inline-flex items-center justify-center shadow-xs ${
                        isHeadUnit && user?.role === 'staff'
                          ? isActive
                            ? 'bg-white text-teal-700'
                            : 'bg-teal-600 text-white'
                          : 'bg-amber-400 text-amber-950 border border-amber-500/50'
                      }`}
                      title={
                        isHeadUnit && user?.role === 'staff'
                          ? `${actionBadgeCount} awaiting Unit Head Review`
                          : `${actionBadgeCount} awaiting Manager Approval`
                      }
                    >
                      {actionBadgeCount}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          </li>
        ))}

        {/* View Public Site & Changelogs Links (Hidden for Client role) */}
        {user?.role !== 'client' && (
          <>
            <li className="pt-4 mt-4 border-t border-slate-100">
              <Link
                to="/"
                className="flex items-center gap-3 px-4 py-3 rounded-2xl font-bold text-sm text-slate-600 hover:bg-slate-50 hover:text-blue-600 transition-all"
              >
                <Globe className="w-5 h-5" />
                <span>View Public Site</span>
              </Link>
            </li>
            <li>
              <Link
                to="/changelogs"
                className="flex items-center gap-3 px-4 py-3 rounded-2xl font-bold text-sm text-slate-500 hover:bg-slate-50 hover:text-blue-600 transition-all"
              >
                <GitBranch className="w-5 h-5 text-slate-400" />
                <span>Changelogs</span>
                <span className="ml-auto text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-100">
                  v1.18.0
                </span>
              </Link>
            </li>
          </>
        )}
      </ul>
    </aside>
  );
};
