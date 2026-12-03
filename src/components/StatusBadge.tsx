import React from 'react';
import { Clock, CheckCircle2, XCircle, UserCheck, Wrench, PauseCircle } from 'lucide-react';

interface StatusBadgeProps {
  status: string;
  stepName?: string;
  isInterUnit?: boolean;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, stepName, isInterUnit }) => {
  const getBadgeConfig = () => {
    switch (status) {
      case 'manager_approval':
      case 'pending':
        if (isInterUnit) {
          return {
            bg: 'bg-teal-600 text-white border-teal-700/60 font-extrabold shadow-xs',
            icon: <Clock className="w-3.5 h-3.5 mr-1 text-white" />,
            label: 'Head Unit Approval',
          };
        }
        if (stepName?.includes('Unit Head') || stepName?.includes('Head Unit')) {
          return {
            bg: 'bg-teal-600 text-white border-teal-700/60 font-extrabold shadow-xs',
            icon: <Clock className="w-3.5 h-3.5 mr-1 text-white" />,
            label: 'Unit Head Review',
          };
        }
        return {
          bg: 'bg-amber-400 text-amber-950 border-amber-500/70 font-extrabold shadow-xs',
          icon: <Clock className="w-3.5 h-3.5 mr-1 text-amber-950" />,
          label: 'Manager Approval',
        };
      case 'staff_processing':
        return {
          bg: 'bg-purple-600 text-white border-purple-700/60 font-extrabold shadow-xs',
          icon: <Wrench className="w-3.5 h-3.5 mr-1 text-white" />,
          label: 'Staff Processing',
        };
      case 'completed':
        return {
          bg: 'bg-emerald-500 text-white border-emerald-600/60 font-extrabold shadow-xs',
          icon: <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-white" />,
          label: 'Completed',
        };
      case 'on_hold':
        return {
          bg: 'bg-orange-500 text-white border-orange-600/60 font-extrabold shadow-xs',
          icon: <PauseCircle className="w-3.5 h-3.5 mr-1 text-white" />,
          label: 'On Hold',
        };
      case 'cancelled':
        return {
          bg: 'bg-slate-700 text-white border-slate-800/60 font-extrabold shadow-xs',
          icon: <XCircle className="w-3.5 h-3.5 mr-1 text-white" />,
          label: 'Cancelled',
        };
      case 'rejected':
        return {
          bg: 'bg-rose-500 text-white border-rose-600/60 font-extrabold shadow-xs',
          icon: <XCircle className="w-3.5 h-3.5 mr-1 text-white" />,
          label: 'Rejected',
        };
      default:
        return {
          bg: 'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-300',
          icon: <UserCheck className="w-3.5 h-3.5 mr-1" />,
          label: stepName || status,
        };
    }
  };

  const config = getBadgeConfig();

  return (
    <span className={`inline-flex items-center whitespace-nowrap px-3 py-1 rounded-full text-xs font-extrabold border ${config.bg}`}>
      {config.icon}
      {config.label}
    </span>
  );
};
