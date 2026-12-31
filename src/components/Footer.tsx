import React from 'react';
import { Link } from 'react-router-dom';

export const Footer: React.FC<{ className?: string; lightOnDark?: boolean }> = ({
  className = '',
  lightOnDark = false,
}) => {
  return (
    <footer
      className={`mt-auto ${lightOnDark ? 'pt-4 pb-4 text-white/80' : 'pt-10 pb-6 text-slate-400'} text-xs font-medium ${className}`}
    >
      <div
        className={`border-t ${
          lightOnDark ? 'border-white/20' : 'border-slate-200/70'
        } pt-5 flex flex-col sm:flex-row items-center justify-between gap-4`}
      >
        {/* Left: Branding & Copyright */}
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-center sm:text-left">
          <span className={`font-extrabold tracking-tight ${lightOnDark ? 'text-white' : 'text-slate-700'}`}>
            CCI Portal
          </span>
          <span className={lightOnDark ? 'text-white/40' : 'text-slate-300'}>•</span>
          <span>Corporate Communication &amp; Identity</span>
          <span className={lightOnDark ? 'text-white/40' : 'text-slate-300'}>•</span>
          <span>© 2026 All rights reserved</span>
        </div>

        {/* Right: Quick Links */}
        <div className="flex items-center flex-wrap justify-center gap-5">
          <Link
            to="/track"
            className={`${lightOnDark ? 'text-white/90 hover:text-white' : 'hover:text-blue-600'} transition-colors font-semibold`}
          >
            Track Ticket
          </Link>

          <Link
            to="/terms"
            className={`${lightOnDark ? 'text-white/90 hover:text-white' : 'hover:text-blue-600'} transition-colors font-semibold`}
          >
            Terms &amp; Privacy
          </Link>
        </div>
      </div>
    </footer>
  );
};
