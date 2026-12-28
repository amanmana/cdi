import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, LogOut, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const ImpersonationBanner: React.FC = () => {
  const { user, isImpersonating, impersonatedBy, stopImpersonation } = useAuth();
  const navigate = useNavigate();
  const [exiting, setExiting] = useState(false);

  if (!isImpersonating || !user) {
    return null;
  }

  const roleLabel = user.is_unit_head
    ? 'Head of Unit'
    : user.role === 'manager'
    ? 'Department Manager'
    : user.role === 'director'
    ? 'Director'
    : user.role === 'client'
    ? 'Client'
    : 'Staff';

  const handleExit = async () => {
    setExiting(true);
    try {
      const restored = await stopImpersonation();
      if (restored) {
        navigate('/portal/impersonate', { replace: true });
      } else {
        navigate('/login', { replace: true });
      }
    } finally {
      setExiting(false);
    }
  };

  return (
    <div className="sticky top-0 z-[60] bg-gradient-to-r from-amber-500 via-orange-500 to-rose-600 text-white shadow-lg border-b border-amber-300/40">
      <div className="max-w-7xl mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold min-w-0">
          <span className="w-7 h-7 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center shrink-0">
            <ShieldAlert className="w-4 h-4 text-white" />
          </span>
          <div className="leading-snug truncate">
            <span className="uppercase tracking-wider text-[10px] font-black bg-black/25 px-2 py-0.5 rounded-md mr-2">
              Impersonation Mode
            </span>
            <span>
              Viewing as <strong className="underline decoration-white/60">{user.name}</strong>{' '}
              <span className="text-amber-100 font-semibold">
                ({roleLabel}{user.unit ? ` • ${user.unit}` : ''})
              </span>
            </span>
            {impersonatedBy?.name && (
              <span className="hidden md:inline text-amber-100/90 font-medium ml-2">
                — Logged in by {impersonatedBy.name}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleExit}
          disabled={exiting}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white text-rose-700 hover:bg-amber-50 font-black text-xs shadow-md transition-all cursor-pointer shrink-0 disabled:opacity-60"
        >
          {exiting ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Returning to Admin...</span>
            </>
          ) : (
            <>
              <LogOut className="w-3.5 h-3.5" />
              <span>Log Out As {user.name.split(' ')[0]} (Return to Admin)</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
