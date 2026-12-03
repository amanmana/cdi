import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Download,
  Search,
  X,
  ChevronRight,
  Calendar,
  Filter,
  ArrowRight,
  CheckCircle2,
  Clock,
  Hourglass,
  ExternalLink,
  Sparkles,
  Globe,
  ClipboardList,
  LayoutList,
  Table2,
} from 'lucide-react';

interface UnitClientAnalyticsProps {
  unitName: string;
  unitJobs: any[];
}

interface OrgBucketItem {
  company: string;
  sector: string | null;
  division: string | null;
  department: string | null;
  total_projects: number;
  completed_projects: number;
  active_projects: number;
  pending_projects: number;
  portal_projects: number;
  direct_projects: number;
  departments_count: number;
  completion_rate: number;
  percentage_share: number;
  service_tags: Array<{ label: string; count: number }>;
  jobs: any[];
}

const MONTH_OPTIONS = [
  { value: 'all', label: 'All Months' },
  { value: '01', label: 'January' },
  { value: '02', label: 'February' },
  { value: '03', label: 'March' },
  { value: '04', label: 'April' },
  { value: '05', label: 'May' },
  { value: '06', label: 'June' },
  { value: '07', label: 'July' },
  { value: '08', label: 'August' },
  { value: '09', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
];

const parseAddData = (raw: any): any => {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
};

const isDirectOrSelfJob = (job: any, addData: any): boolean => {
  return Boolean(
    job?.ticket_no?.startsWith('SELF') ||
      addData?.is_direct_task ||
      addData?.is_self_initiated ||
      (typeof job?.client_name === 'string' && job.client_name.startsWith('Self-Initiated'))
  );
};

const extractServiceLabel = (addData: any, unitName: string): string | null => {
  const unitLower = unitName.toLowerCase().trim();
  if (Array.isArray(addData?.selected_services) && addData.selected_services.length > 0) {
    const matched = addData.selected_services.find((s: any) => {
      const target = String(s?.target_unit_name || s?.name || '').toLowerCase().trim();
      return target === unitLower || target.includes(unitLower) || unitLower.includes(target);
    });
    const picked = matched || addData.selected_services[0];
    const lbl = String(picked?.display_label || picked?.name || '').trim();
    if (lbl) return lbl;
  }

  const cf = addData?.custom_fields && typeof addData.custom_fields === 'object' ? addData.custom_fields : addData;
  if (cf && typeof cf === 'object') {
    for (const [k, v] of Object.entries(cf)) {
      const kl = k.toLowerCase();
      if (
        (kl.includes('service') || kl.includes('category') || kl.includes('deliverable') || kl.includes('requesting')) &&
        v &&
        typeof v === 'string' &&
        v.trim().length > 0 &&
        v.trim().length <= 45
      ) {
        return v.trim();
      }
    }
  }
  return null;
};

const getJobYearMonth = (job: any): { years: Set<string>; months: Set<string> } => {
  const years = new Set<string>();
  const months = new Set<string>();
  const candidates = [job?.created_at, job?.start_date];
  candidates.forEach((d) => {
    if (!d || typeof d !== 'string') return;
    const clean = d.trim();
    if (clean.length >= 4) {
      const y = clean.slice(0, 4);
      if (/^\d{4}$/.test(y)) years.add(y);
    }
    if (clean.length >= 7 && clean[4] === '-') {
      const m = clean.slice(5, 7);
      if (/^\d{2}$/.test(m)) months.add(m);
    }
  });
  return { years, months };
};

export const UnitClientAnalytics: React.FC<UnitClientAnalyticsProps> = ({ unitName, unitJobs }) => {
  const currentYearStr = new Date().getFullYear().toString();

  // Filters
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'portal' | 'direct'>('all');
  const [viewLevel, setViewLevel] = useState<'department' | 'division' | 'company'>('department');
  const [displayMode, setDisplayMode] = useState<'detailed' | 'table'>('detailed');
  const [companyFilter, setCompanyFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showAllRows, setShowAllRows] = useState<boolean>(false);

  // Drill-Deep Modal State
  const [drillModal, setDrillModal] = useState<{
    title: string;
    subtitle: string;
    jobs: any[];
  } | null>(null);
  const [drillSearch, setDrillSearch] = useState<string>('');
  const [drillStatus, setDrillStatus] = useState<string>('all');

  // Available years derived dynamically from unit jobs + current year
  const availableYears = useMemo(() => {
    const yearSet = new Set<string>([currentYearStr]);
    unitJobs.forEach((job) => {
      const { years } = getJobYearMonth(job);
      years.forEach((y) => yearSet.add(y));
    });
    return Array.from(yearSet).sort((a, b) => Number(b) - Number(a));
  }, [unitJobs, currentYearStr]);

  // Filter unitJobs by Year, Month, and Job Source
  const scopedJobs = useMemo(() => {
    return unitJobs.filter((job) => {
      const addData = parseAddData(job.additional_data);
      const isDirect = isDirectOrSelfJob(job, addData);

      if (sourceFilter === 'portal' && isDirect) return false;
      if (sourceFilter === 'direct' && !isDirect) return false;

      if (selectedYear !== 'all' || selectedMonth !== 'all') {
        const { years, months } = getJobYearMonth(job);
        if (selectedYear !== 'all' && !years.has(selectedYear)) return false;
        if (selectedMonth !== 'all' && !months.has(selectedMonth)) return false;
      }

      return true;
    });
  }, [unitJobs, selectedYear, selectedMonth, sourceFilter]);

  // Source counts for filter pills (within selected Year/Month)
  const timeframeCounts = useMemo(() => {
    let all = 0;
    let portal = 0;
    let direct = 0;
    unitJobs.forEach((job) => {
      if (selectedYear !== 'all' || selectedMonth !== 'all') {
        const { years, months } = getJobYearMonth(job);
        if (selectedYear !== 'all' && !years.has(selectedYear)) return;
        if (selectedMonth !== 'all' && !months.has(selectedMonth)) return;
      }
      const addData = parseAddData(job.additional_data);
      all += 1;
      if (isDirectOrSelfJob(job, addData)) direct += 1;
      else portal += 1;
    });
    return { all, portal, direct };
  }, [unitJobs, selectedYear, selectedMonth]);

  // Aggregate Organization & Department analytics strictly for scopedJobs
  const analytics = useMemo(() => {
    type RawBucket = {
      company: string;
      sector: string | null;
      division: string | null;
      department: string | null;
      total_projects: number;
      completed_projects: number;
      active_projects: number;
      pending_projects: number;
      portal_projects: number;
      direct_projects: number;
      departments: Set<string>;
      serviceCounts: Record<string, number>;
      jobs: any[];
    };

    const companyMap = new Map<string, RawBucket>();
    const divisionMap = new Map<string, RawBucket>();
    const departmentMap = new Map<string, RawBucket>();

    let totalTagged = 0;
    let untagged = 0;
    const untaggedJobs: any[] = [];

    scopedJobs.forEach((job) => {
      const addData = parseAddData(job.additional_data);
      const company = String(addData?.client_company || addData?.applicant_organization?.company || '').trim();
      const rawSector = String(addData?.client_sector || addData?.applicant_organization?.sector || '').trim();
      const sector = rawSector && rawSector.toLowerCase() !== 'n/a' ? rawSector : null;
      const division = String(addData?.client_division || addData?.applicant_organization?.division || '').trim() || null;
      const department = String(addData?.client_department || addData?.applicant_organization?.department || '').trim() || null;

      if (!company && !department) {
        untagged += 1;
        untaggedJobs.push(job);
        return;
      }

      totalTagged += 1;
      const resolvedCompany = company || 'Unspecified Organization';
      const resolvedDivision = division || 'General Division';
      const resolvedDepartment = department || resolvedDivision;

      const isDirect = isDirectOrSelfJob(job, addData);
      const isCompleted = job.status === 'completed';
      const isActive = job.status === 'staff_processing';
      const isPending = job.status === 'manager_approval' || job.status === 'pending';
      const svcLabel = extractServiceLabel(addData, unitName);

      const applyBucket = (
        map: Map<string, RawBucket>,
        key: string,
        init: { company: string; sector: string | null; division: string | null; department: string | null }
      ) => {
        let bucket = map.get(key);
        if (!bucket) {
          bucket = {
            ...init,
            total_projects: 0,
            completed_projects: 0,
            active_projects: 0,
            pending_projects: 0,
            portal_projects: 0,
            direct_projects: 0,
            departments: new Set<string>(),
            serviceCounts: {},
            jobs: [],
          };
          map.set(key, bucket);
        }
        bucket.total_projects += 1;
        if (isCompleted) bucket.completed_projects += 1;
        else if (isActive) bucket.active_projects += 1;
        else if (isPending) bucket.pending_projects += 1;

        if (isDirect) bucket.direct_projects += 1;
        else bucket.portal_projects += 1;

        if (resolvedDepartment) bucket.departments.add(resolvedDepartment.toLowerCase());
        if (svcLabel) {
          bucket.serviceCounts[svcLabel] = (bucket.serviceCounts[svcLabel] || 0) + 1;
        }
        bucket.jobs.push(job);
      };

      applyBucket(companyMap, resolvedCompany.toLowerCase(), {
        company: resolvedCompany,
        sector: null,
        division: null,
        department: null,
      });

      applyBucket(divisionMap, `${resolvedCompany.toLowerCase()}||${resolvedDivision.toLowerCase()}`, {
        company: resolvedCompany,
        sector,
        division: resolvedDivision,
        department: null,
      });

      applyBucket(
        departmentMap,
        `${resolvedCompany.toLowerCase()}||${resolvedDivision.toLowerCase()}||${resolvedDepartment.toLowerCase()}`,
        {
          company: resolvedCompany,
          sector,
          division,
          department: resolvedDepartment,
        }
      );
    });

    const formatBucket = (b: RawBucket): OrgBucketItem => ({
      company: b.company,
      sector: b.sector,
      division: b.division,
      department: b.department,
      total_projects: b.total_projects,
      completed_projects: b.completed_projects,
      active_projects: b.active_projects,
      pending_projects: b.pending_projects,
      portal_projects: b.portal_projects,
      direct_projects: b.direct_projects,
      departments_count: b.departments.size,
      completion_rate: b.total_projects > 0 ? Math.round((b.completed_projects / b.total_projects) * 100) : 0,
      percentage_share: totalTagged > 0 ? Math.round((b.total_projects / totalTagged) * 100) : 0,
      service_tags: Object.entries(b.serviceCounts)
        .map(([label, count]) => ({ label, count }))
        .sort((a, b2) => b2.count - a.count),
      jobs: b.jobs,
    });

    const byCompany = Array.from(companyMap.values()).map(formatBucket).sort((a, b) => b.total_projects - a.total_projects);
    const byDivision = Array.from(divisionMap.values()).map(formatBucket).sort((a, b) => b.total_projects - a.total_projects);
    const byDepartment = Array.from(departmentMap.values()).map(formatBucket).sort((a, b) => b.total_projects - a.total_projects);

    return {
      summary: {
        total_tagged_requests: totalTagged,
        untagged_requests: untagged,
        unique_companies: byCompany.length,
        unique_divisions: byDivision.length,
        unique_departments: byDepartment.length,
      },
      by_company: byCompany,
      by_division: byDivision,
      by_department: byDepartment,
      untagged_jobs: untaggedJobs,
    };
  }, [scopedJobs, unitName]);

  const rawList =
    viewLevel === 'company'
      ? analytics.by_company
      : viewLevel === 'division'
      ? analytics.by_division
      : analytics.by_department;

  const filteredList = useMemo(() => {
    return rawList.filter((item) => {
      if (viewLevel !== 'company' && companyFilter !== 'all' && item.company !== companyFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${item.company} ${item.sector || ''} ${item.division || ''} ${item.department || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rawList, viewLevel, companyFilter, searchQuery]);

  const displayedList = showAllRows ? filteredList : filteredList.slice(0, 8);
  const maxProjects = filteredList.length > 0 ? Math.max(...filteredList.map((i) => i.total_projects)) : 1;

  // CSV Export scoped to this Unit
  const handleExportCsv = () => {
    const csvEscape = (val: any) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'Rank',
      'CDI Unit',
      'Company / Organization',
      'Sector',
      'Division',
      'Department / Unit',
      'Total Requests',
      'Completed',
      'Active',
      'Pending',
      'Portal Requests',
      'Direct Tasks',
      'Completion Rate (%)',
      'Share (%)',
    ];
    const rows = filteredList.map((item, idx) => [
      idx + 1,
      unitName,
      item.company,
      item.sector || '-',
      item.division || (viewLevel === 'company' ? `${item.departments_count} Depts` : '-'),
      item.department || (viewLevel === 'department' ? '-' : `${item.departments_count} Depts`),
      item.total_projects,
      item.completed_projects,
      item.active_projects,
      item.pending_projects,
      item.portal_projects,
      item.direct_projects,
      `${item.completion_rate}%`,
      `${item.percentage_share}%`,
    ]);

    const csvContent = '\uFEFF' + [headers, ...rows].map((r) => r.map(csvEscape).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeUnit = unitName.replace(/[^a-zA-Z0-9]+/g, '_');
    const periodLabel = `${selectedYear === 'all' ? 'AllYears' : selectedYear}_${selectedMonth === 'all' ? 'AllMonths' : selectedMonth}`;
    link.href = url;
    link.download = `CDI_${safeUnit}_Client_Analytics_${viewLevel}_${periodLabel}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Filtered jobs inside Drill-Deep modal
  const drillFilteredJobs = useMemo(() => {
    if (!drillModal) return [];
    return drillModal.jobs.filter((job) => {
      if (drillStatus !== 'all') {
        if (drillStatus === 'completed' && job.status !== 'completed') return false;
        if (drillStatus === 'active' && job.status !== 'staff_processing') return false;
        if (drillStatus === 'pending' && !['manager_approval', 'pending'].includes(job.status)) return false;
      }
      if (drillSearch.trim()) {
        const q = drillSearch.trim().toLowerCase();
        const hay = `${job.ticket_no || ''} ${job.title || ''} ${job.client_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [drillModal, drillStatus, drillSearch]);

  const formatDateShort = (d?: string) => {
    if (!d) return '—';
    const parsed = new Date(d.includes('T') ? d : `${d}T00:00:00`);
    if (isNaN(parsed.getTime())) return d;
    return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  return (
    <div className="space-y-5">
      {/* Main Executive Card */}
      <div className="bg-white rounded-3xl border border-slate-100 shadow-xl shadow-slate-200/50 p-6 md:p-7 space-y-6">
        {/* Header Row */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/20 shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base md:text-lg font-black text-slate-900 tracking-tight">
                  Organization & Department Service Utilization
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/80 text-[10px] font-black uppercase tracking-wider">
                  {unitName} Clients
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                Track which organizations, divisions, and departments request services from <strong className="text-slate-700">{unitName}</strong> — click any row to inspect tickets.
              </p>
            </div>
          </div>

          {/* Right Controls: 3-Tier View Switcher + Export CSV */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="bg-slate-100 p-1 rounded-2xl border border-slate-200/70 inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setViewLevel('department');
                  setShowAllRows(false);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all ${
                  viewLevel === 'department' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                By Department
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewLevel('division');
                  setShowAllRows(false);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all ${
                  viewLevel === 'division' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                By Division
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewLevel('company');
                  setShowAllRows(false);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all ${
                  viewLevel === 'company' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                By Company
              </button>
            </div>

            <div className="bg-slate-100 p-1 rounded-2xl border border-slate-200/70 inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => setDisplayMode('detailed')}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 ${
                  displayMode === 'detailed' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Detailed cards with status bar and breakdown"
              >
                <LayoutList className="w-3.5 h-3.5" />
                <span>Detailed</span>
              </button>
              <button
                type="button"
                onClick={() => setDisplayMode('table')}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 ${
                  displayMode === 'table' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Compact summary table with name and total count"
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>Simple Table</span>
              </button>
            </div>

            <button
              type="button"
              disabled={filteredList.length === 0}
              onClick={handleExportCsv}
              className="btn btn-sm bg-white hover:bg-indigo-600 text-slate-700 hover:text-white border border-slate-200 hover:border-indigo-600 rounded-xl font-extrabold text-xs h-9 px-3.5 shadow-2xs flex items-center gap-1.5 transition-all disabled:opacity-50"
              title={`Download ${unitName} Client Analytics report as CSV`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Timeframe (Year & Month) + Source Filter Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50/80 p-3 rounded-2xl border border-slate-200/70">
          {/* Job Source Toggle Pills */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider px-1.5 flex items-center gap-1">
              <Filter className="w-3 h-3" /> Source:
            </span>
            <button
              type="button"
              onClick={() => setSourceFilter('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 ${
                sourceFilter === 'all'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:border-indigo-300'
              }`}
            >
              <span>All Jobs</span>
              <span className={`px-1.5 py-0.2 rounded-md text-[10px] ${sourceFilter === 'all' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'}`}>
                {timeframeCounts.all}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSourceFilter('portal')}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 ${
                sourceFilter === 'portal'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:border-blue-300'
              }`}
            >
              <Globe className="w-3 h-3" />
              <span>Client Portal</span>
              <span className={`px-1.5 py-0.2 rounded-md text-[10px] ${sourceFilter === 'portal' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'}`}>
                {timeframeCounts.portal}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSourceFilter('direct')}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 ${
                sourceFilter === 'direct'
                  ? 'bg-purple-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:border-purple-300'
              }`}
            >
              <ClipboardList className="w-3 h-3" />
              <span>Direct Task</span>
              <span className={`px-1.5 py-0.2 rounded-md text-[10px] ${sourceFilter === 'direct' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'}`}>
                {timeframeCounts.direct}
              </span>
            </button>
          </div>

          {/* Year & Month Dropdowns */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <Calendar className="w-3 h-3" /> Period:
            </span>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-extrabold text-slate-700 focus:border-indigo-500 focus:outline-none shadow-2xs"
            >
              <option value="all">All Years</option>
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-extrabold text-slate-700 focus:border-indigo-500 focus:outline-none shadow-2xs"
            >
              {MONTH_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>

            {(selectedYear !== 'all' || selectedMonth !== 'all' || sourceFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSelectedYear('all');
                  setSelectedMonth('all');
                  setSourceFilter('all');
                }}
                className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 px-2 py-1 rounded-lg hover:bg-indigo-50 transition-colors"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* 4 Executive Summary Strip KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="p-4 rounded-2xl bg-gradient-to-br from-[#090d16] via-[#111827] to-[#312e81] text-white border border-indigo-500/30 shadow-md">
            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-300 block">
              TOP CLIENT DEPARTMENT
            </span>
            <div className="text-sm font-black text-white mt-1 truncate" title={analytics.by_department[0]?.department || 'No Data'}>
              {analytics.by_department[0]?.department || 'No Data Yet'}
            </div>
            <span className="text-[10px] font-bold text-emerald-300 mt-0.5 block">
              {analytics.by_department[0]
                ? `${analytics.by_department[0].total_projects} ${analytics.by_department[0].total_projects === 1 ? 'Request' : 'Requests'} • ${analytics.by_department[0].percentage_share}% Share`
                : 'Awaiting tagged requests'}
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-100">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-600 block">
              ORGANIZATIONS SERVED
            </span>
            <div className="text-2xl font-black text-slate-900 mt-0.5">{analytics.summary.unique_companies}</div>
            <span className="text-[10px] font-semibold text-slate-500">Distinct Companies / Subsidiaries</span>
          </div>

          <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-100">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-600 block">
              DIVISIONS ENGAGED
            </span>
            <div className="text-2xl font-black text-slate-900 mt-0.5">{analytics.summary.unique_divisions}</div>
            <span className="text-[10px] font-semibold text-slate-500">Across active corporate sectors</span>
          </div>

          <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-100">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 block">
              DEPARTMENTS REACHED
            </span>
            <div className="text-2xl font-black text-slate-900 mt-0.5">{analytics.summary.unique_departments}</div>
            <span className="text-[10px] font-semibold text-slate-500">
              {analytics.summary.total_tagged_requests} total tagged {analytics.summary.total_tagged_requests === 1 ? 'request' : 'requests'}
            </span>
          </div>
        </div>

        {/* Search & Company Filter Bar */}
        {rawList.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Search ${
                  viewLevel === 'company'
                    ? 'company'
                    : viewLevel === 'division'
                    ? 'division or sector'
                    : 'department, division, or company'
                }...`}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-8 py-2 text-xs font-semibold text-slate-800 focus:bg-white focus:border-indigo-500 focus:outline-none transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {viewLevel !== 'company' && analytics.by_company.length > 1 && (
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Filter Company:</span>
                <select
                  value={companyFilter}
                  onChange={(e) => setCompanyFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:bg-white focus:border-indigo-500 focus:outline-none"
                >
                  <option value="all">All Companies ({analytics.by_company.length})</option>
                  {analytics.by_company.map((c) => (
                    <option key={c.company} value={c.company}>
                      {c.company} ({c.total_projects})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {/* Ranked Organization & Department Breakdown List */}
        {displayedList.length > 0 ? (
          displayMode === 'table' ? (
            <div className="overflow-x-auto rounded-2xl border border-slate-200/90 bg-white">
              <table className="table w-full">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200/80 text-[11px] font-black uppercase tracking-wider text-slate-500">
                    <th className="w-14 text-center py-3">#</th>
                    <th className="py-3">
                      {viewLevel === 'company'
                        ? 'Organization / Company'
                        : viewLevel === 'division'
                        ? 'Division'
                        : 'Department'}
                    </th>
                    <th className="w-36 text-right py-3">Total Requests</th>
                    <th className="w-28 text-right py-3">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredList.map((item, idx) => {
                    const primaryLabel =
                      viewLevel === 'company'
                        ? item.company
                        : viewLevel === 'division'
                        ? item.division || 'General Division'
                        : item.department || 'General Department';

                    const modalTitle =
                      viewLevel === 'company'
                        ? `Organization: ${item.company}`
                        : viewLevel === 'division'
                        ? `Division: ${item.division}`
                        : `Department: ${item.department}`;

                    const modalSubtitle = [item.company, item.sector, viewLevel === 'department' ? item.division : null]
                      .filter(Boolean)
                      .join(' › ');

                    return (
                      <tr
                        key={`utbl-${item.company}-${item.division || ''}-${item.department || ''}-${idx}`}
                        onClick={() => {
                          setDrillSearch('');
                          setDrillStatus('all');
                          setDrillModal({
                            title: modalTitle,
                            subtitle: `${modalSubtitle || item.company} • ${unitName} Unit`,
                            jobs: item.jobs,
                          });
                        }}
                        className="hover:bg-indigo-50/50 transition-colors cursor-pointer group"
                        title={`Click to view all ${unitName} jobs requested by ${primaryLabel}`}
                      >
                        <td className="text-center text-xs font-extrabold text-slate-400 py-3">
                          {idx + 1}
                        </td>
                        <td className="py-3">
                          <div className="text-sm font-bold text-slate-900 group-hover:text-indigo-700 transition-colors">
                            {primaryLabel}
                          </div>
                          {viewLevel !== 'company' && analytics.by_company.length > 1 && (
                            <div className="text-[10px] font-semibold text-slate-400">{item.company}</div>
                          )}
                        </td>
                        <td className="text-right py-3">
                          <span className="text-sm font-black text-slate-900 tabular-nums">
                            {item.total_projects}
                          </span>
                        </td>
                        <td className="text-right py-3">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-extrabold text-xs tabular-nums">
                            {item.percentage_share}%
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50 border-t-2 border-slate-200 text-xs font-black text-slate-900">
                    <td className="py-3"></td>
                    <td className="py-3 uppercase tracking-wider text-[11px] text-slate-600">
                      Total ({filteredList.length}{' '}
                      {viewLevel === 'company'
                        ? filteredList.length === 1 ? 'Organization' : 'Organizations'
                        : viewLevel === 'division'
                        ? filteredList.length === 1 ? 'Division' : 'Divisions'
                        : filteredList.length === 1 ? 'Department' : 'Departments'}
                      )
                    </td>
                    <td className="text-right py-3 text-sm font-black text-indigo-700 tabular-nums">
                      {filteredList.reduce((acc, item) => acc + item.total_projects, 0)}
                    </td>
                    <td className="text-right py-3 text-xs font-black text-slate-600 tabular-nums">
                      {filteredList.reduce((acc, item) => acc + item.percentage_share, 0)}%
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : (
          <div className="space-y-3">
            {displayedList.map((item, idx) => {
              const primaryLabel =
                viewLevel === 'company'
                  ? item.company
                  : viewLevel === 'division'
                  ? item.division || 'General Division'
                  : item.department || 'General Department';

              const modalTitle =
                viewLevel === 'company'
                  ? `Organization: ${item.company}`
                  : viewLevel === 'division'
                  ? `Division: ${item.division}`
                  : `Department: ${item.department}`;

              const modalSubtitle = [item.company, item.sector, viewLevel === 'department' ? item.division : null]
                .filter(Boolean)
                .join(' › ');

              const barScale = Math.max(maxProjects, 1);
              const donePct = (item.completed_projects / barScale) * 100;
              const activePct = (item.active_projects / barScale) * 100;
              const pendingPct = (item.pending_projects / barScale) * 100;

              return (
                <div
                  key={`${item.company}-${item.division || ''}-${item.department || ''}-${idx}`}
                  onClick={() => {
                    setDrillSearch('');
                    setDrillStatus('all');
                    setDrillModal({
                      title: modalTitle,
                      subtitle: `${modalSubtitle || item.company} • ${unitName} Unit`,
                      jobs: item.jobs,
                    });
                  }}
                  className="p-4 rounded-2xl bg-slate-50/80 hover:bg-indigo-50/40 border border-slate-200/80 hover:border-indigo-300 transition-all cursor-pointer group space-y-2.5 shadow-2xs hover:shadow-md"
                  title={`Click to view all ${unitName} jobs requested by ${primaryLabel}`}
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-xl font-black text-xs flex items-center justify-center shrink-0 mt-0.5 border ${
                          idx === 0
                            ? 'bg-amber-100 text-amber-800 border-amber-300'
                            : idx === 1
                            ? 'bg-slate-200 text-slate-700 border-slate-300'
                            : idx === 2
                            ? 'bg-orange-100 text-orange-800 border-orange-200'
                            : 'bg-white text-slate-500 border-slate-200'
                        }`}
                      >
                        #{idx + 1}
                      </span>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-sm font-black text-slate-900 group-hover:text-indigo-700 transition-colors">
                            {primaryLabel}
                          </h4>
                          {viewLevel !== 'company' && (
                            <span className="px-2 py-0.5 rounded-md bg-blue-600 text-white text-[9px] font-black uppercase tracking-wider shrink-0">
                              {item.company}
                            </span>
                          )}
                          {viewLevel !== 'department' && item.departments_count > 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/70 text-[9.5px] font-extrabold shrink-0">
                              {item.departments_count} {item.departments_count === 1 ? 'Dept' : 'Depts'}
                            </span>
                          )}
                        </div>

                        {viewLevel !== 'company' && (item.sector || (viewLevel === 'department' && item.division)) && (
                          <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1 flex-wrap mt-0.5">
                            {item.sector && <span className="text-indigo-600 font-bold">{item.sector}</span>}
                            {item.sector && viewLevel === 'department' && item.division && (
                              <ChevronRight className="w-3 h-3 text-slate-300 shrink-0" />
                            )}
                            {viewLevel === 'department' && item.division && <span>{item.division}</span>}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between md:justify-end gap-3 shrink-0">
                      <div className="text-left md:text-right">
                        <div className="text-sm font-black text-indigo-700">
                          {item.total_projects} {item.total_projects === 1 ? 'Request' : 'Requests'}{' '}
                          <span className="text-xs font-extrabold text-slate-400">({item.percentage_share}%)</span>
                        </div>
                        <div className="text-[10px] font-bold text-slate-500">
                          <span className="text-emerald-600">{item.completed_projects} Done</span>
                          <span className="mx-1 text-slate-300">•</span>
                          <span className="text-blue-600">{item.active_projects} Active</span>
                          <span className="mx-1 text-slate-300">•</span>
                          <span className="text-amber-600">{item.pending_projects} Pending</span>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-xl bg-white group-hover:bg-indigo-600 border border-slate-200 group-hover:border-indigo-600 text-slate-600 group-hover:text-white text-[10px] font-black transition-all shrink-0 flex items-center gap-1">
                        Drill <ArrowRight className="w-3 h-3" />
                      </span>
                    </div>
                  </div>

                  {/* Stacked Progress Bar + Source / Service Chips */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                    <div className="flex-1 bg-slate-200/70 rounded-full h-2.5 overflow-hidden flex min-w-[140px]">
                      <div
                        className="bg-emerald-500 h-full transition-all duration-500"
                        style={{ width: `${donePct}%` }}
                        title={`Completed: ${item.completed_projects}`}
                      />
                      <div
                        className="bg-blue-500 h-full transition-all duration-500"
                        style={{ width: `${activePct}%` }}
                        title={`Active Processing: ${item.active_projects}`}
                      />
                      <div
                        className="bg-amber-400 h-full transition-all duration-500"
                        style={{ width: `${pendingPct}%` }}
                        title={`Pending Approval: ${item.pending_projects}`}
                      />
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                      {item.portal_projects > 0 && (
                        <span className="px-2 py-0.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold">
                          Portal ({item.portal_projects})
                        </span>
                      )}
                      {item.direct_projects > 0 && (
                        <span className="px-2 py-0.5 rounded-lg bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-bold">
                          Direct ({item.direct_projects})
                        </span>
                      )}
                      {item.service_tags.slice(0, 2).map((tag) => (
                        <span
                          key={tag.label}
                          className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold"
                        >
                          {tag.label} ({tag.count})
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}

            {filteredList.length > 8 && (
              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => setShowAllRows(!showAllRows)}
                  className="btn btn-xs bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 rounded-xl font-extrabold px-4 h-8"
                >
                  {showAllRows
                    ? 'Show Top 8 Only'
                    : `Show All ${filteredList.length} ${
                        viewLevel === 'company' ? 'Organizations' : viewLevel === 'division' ? 'Divisions' : 'Departments'
                      }`}
                </button>
              </div>
            )}
          </div>
          )
        ) : (
          <div className="p-10 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 space-y-2">
            <Building2 className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-xs font-extrabold text-slate-600">
              {searchQuery || companyFilter !== 'all'
                ? 'No organizations or departments match your search filter.'
                : `No ${unitName} requests with Applicant Organization & Department data found for this filter.`}
            </p>
            <p className="text-[11px] text-slate-400 font-medium max-w-md mx-auto">
              Requests submitted via the Public Portal or Add Direct Work Task with Organization & Department selected will automatically appear here.
            </p>
          </div>
        )}

        {/* Untagged Legacy Footnote (clickable to inspect if any exist) */}
        {analytics.summary.untagged_requests > 0 && (
          <div className="flex items-center justify-between flex-wrap gap-2 pt-3 border-t border-slate-100 text-[11px] text-slate-500 font-medium">
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>
                <strong>{analytics.summary.untagged_requests}</strong> older/legacy {analytics.summary.untagged_requests === 1 ? 'ticket' : 'tickets'} in {unitName} without Organization & Department tags.
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                setDrillSearch('');
                setDrillStatus('all');
                setDrillModal({
                  title: 'Untagged Legacy Requests',
                  subtitle: `${unitName} Unit • Missing Organization & Department metadata`,
                  jobs: analytics.untagged_jobs,
                });
              }}
              className="text-xs font-extrabold text-indigo-600 hover:text-indigo-800 hover:underline"
            >
              View untagged tickets &rarr;
            </button>
          </div>
        )}
      </div>

      {/* DRILL-DEEP MODAL */}
      {drillModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setDrillModal(null)}
        >
          <div
            className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-5 md:p-6 bg-gradient-to-r from-[#090d16] via-[#111827] to-[#312e81] text-white flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded-md bg-white/15 text-indigo-200 text-[10px] font-black uppercase tracking-wider">
                    Client Drill-Down
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[10px] font-black">
                    {drillFilteredJobs.length} {drillFilteredJobs.length === 1 ? 'Ticket' : 'Tickets'}
                  </span>
                </div>
                <h3 className="text-base md:text-lg font-black text-white mt-1.5 truncate">{drillModal.title}</h3>
                <p className="text-xs text-indigo-200/90 font-medium truncate">{drillModal.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setDrillModal(null)}
                className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Filters */}
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={drillSearch}
                  onChange={(e) => setDrillSearch(e.target.value)}
                  placeholder="Search ticket # or project title..."
                  className="w-full bg-white border border-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {(['all', 'active', 'completed', 'pending'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setDrillStatus(st)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold capitalize transition-all ${
                      drillStatus === st
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white text-slate-600 border border-slate-200 hover:border-indigo-300'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {/* Modal Tickets List */}
            <div className="p-5 overflow-y-auto space-y-2.5 flex-1">
              {drillFilteredJobs.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs font-semibold">
                  No tickets match your filter.
                </div>
              ) : (
                drillFilteredJobs.map((job) => {
                  const addData = parseAddData(job.additional_data);
                  const isDirect = isDirectOrSelfJob(job, addData);
                  const staffNames = Array.isArray(job.assigned_staff_details)
                    ? job.assigned_staff_details.map((s: any) => s.name).filter(Boolean).join(', ')
                    : job.assigned_staff_name || 'Unassigned';

                  return (
                    <Link
                      key={job.id}
                      to={`/portal/job-requests/${job.id}`}
                      onClick={() => setDrillModal(null)}
                      className="block p-4 rounded-2xl bg-slate-50 hover:bg-indigo-50/50 border border-slate-200/80 hover:border-indigo-300 transition-all group"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-[11px] font-black text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200/70">
                              #{job.ticket_no}
                            </span>
                            <span
                              className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md border ${
                                isDirect
                                  ? 'bg-purple-50 text-purple-700 border-purple-200'
                                  : 'bg-blue-50 text-blue-700 border-blue-200'
                              }`}
                            >
                              {isDirect ? 'Direct Task' : 'Client Portal'}
                            </span>
                            <span
                              className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
                                job.status === 'completed'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : job.status === 'staff_processing'
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {job.status === 'completed' ? (
                                <CheckCircle2 className="w-3 h-3" />
                              ) : job.status === 'staff_processing' ? (
                                <Clock className="w-3 h-3" />
                              ) : (
                                <Hourglass className="w-3 h-3" />
                              )}
                              {String(job.status || '').replace(/_/g, ' ')}
                            </span>
                          </div>
                          <h4 className="text-sm font-extrabold text-slate-900 group-hover:text-indigo-700 transition-colors truncate">
                            {job.title}
                          </h4>
                          <div className="text-[11px] text-slate-500 font-medium flex items-center gap-3 flex-wrap">
                            <span>Staff: <strong className="text-slate-700">{staffNames}</strong></span>
                            <span>Start: {formatDateShort(job.start_date)}</span>
                            <span>Deadline: <strong className="text-rose-600">{formatDateShort(job.deadline)}</strong></span>
                          </div>
                        </div>

                        <span className="inline-flex items-center gap-1 text-xs font-extrabold text-indigo-600 group-hover:translate-x-0.5 transition-transform shrink-0">
                          <span>View Ticket</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </Link>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
