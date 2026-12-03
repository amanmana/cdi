import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Link } from 'react-router-dom';
import {
  TrendingUp,
  FolderCheck,
  Clock,
  AlertTriangle,
  Users,
  Building2,
  PieChart as PieChartIcon,
  BarChart3,
  Search,
  Filter,
  Eye,
  RefreshCw,
  Sparkles,
  Layers,
  ArrowRight,
  X,
  CheckCircle2,
  Hourglass,
  Calendar,
  UserCheck,
  Mail,
  Phone,
  PauseCircle,
  XCircle,
  FolderKanban,
  Download,
  ChevronRight,
  LayoutList,
  Table2,
} from 'lucide-react';

interface ExecutiveKPIs {
  total_projects: number;
  completed_projects: number;
  active_projects: number;
  pending_approval: number;
  on_hold_projects?: number;
  cancelled_projects?: number;
  on_hold_cancelled?: number;
  completion_rate: number;
}

interface UnitBreakdown {
  unit_id: number;
  unit_name: string;
  department_id?: number | null;
  department_name?: string | null;
  total_projects: number;
  completed_projects: number;
  active_projects: number;
  pending_projects: number;
  on_hold_projects?: number;
  cancelled_projects?: number;
  hold_rejected_projects?: number;
  staff_count: number;
  completion_rate: number;
}

interface StatusItem {
  label: string;
  value: number;
  color: string;
}

interface SlaHealth {
  sla_compliance_rate: number;
  on_time_count: number;
  overdue_count: number;
  active_count: number;
}

interface ClientDemandItem {
  client_name: string;
  client_email: string;
  project_count: number;
  completed_count: number;
  percentage_share: number;
}

interface OrganizationMetricItem {
  company: string;
  sector: string | null;
  division: string | null;
  department: string | null;
  total_projects: number;
  completed_projects: number;
  active_projects: number;
  pending_projects: number;
  departments_count: number;
  completion_rate: number;
  percentage_share: number;
  cdi_units_used: Array<{ unit: string; count: number }>;
}

interface OrganizationAnalytics {
  summary: {
    total_tagged_requests: number;
    untagged_requests: number;
    unique_companies: number;
    unique_divisions: number;
    unique_departments: number;
  };
  by_company: OrganizationMetricItem[];
  by_division: OrganizationMetricItem[];
  by_department: OrganizationMetricItem[];
}

interface DrillOrgFilter {
  company?: string;
  sector?: string | null;
  division?: string | null;
  department?: string | null;
}

interface ClientProfile {
  name: string;
  email: string;
  company: string;
  phone?: string;
  role: string;
}

interface ProjectItem {
  id: number;
  ticket_no: string;
  title: string;
  client_name: string;
  client_email: string;
  status: string;
  current_step_name: string;
  unit_name: string;
  raw_unit?: string;
  is_multi_unit?: boolean;
  start_date: string;
  deadline: string;
  assigned_staff_names: string[];
  created_at: string;
  additional_data?: any;
}

export const formatUnitDisplayName = (name: string) => {
  if (!name) return '';
  const clean = name.trim();
  return clean.toLowerCase().endsWith('unit') ? clean : `${clean} Unit`;
};

export const DirectorDashboard: React.FC = () => {
  const { token } = useAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  
  const [kpis, setKpis] = useState<ExecutiveKPIs>({
    total_projects: 0,
    completed_projects: 0,
    active_projects: 0,
    pending_approval: 0,
    on_hold_cancelled: 0,
    completion_rate: 0,
  });
  const [units, setUnits] = useState<UnitBreakdown[]>([]);
  const [statusDist, setStatusDist] = useState<StatusItem[]>([]);
  const [slaHealth, setSlaHealth] = useState<SlaHealth>({
    sla_compliance_rate: 100,
    on_time_count: 0,
    overdue_count: 0,
    active_count: 0,
  });
  const [clientDemand, setClientDemand] = useState<ClientDemandItem[]>([]);
  const [orgAnalytics, setOrgAnalytics] = useState<OrganizationAnalytics>({
    summary: {
      total_tagged_requests: 0,
      untagged_requests: 0,
      unique_companies: 0,
      unique_divisions: 0,
      unique_departments: 0,
    },
    by_company: [],
    by_division: [],
    by_department: [],
  });
  const [orgViewLevel, setOrgViewLevel] = useState<'department' | 'division' | 'company'>('department');
  const [orgDisplayMode, setOrgDisplayMode] = useState<'detailed' | 'table'>('detailed');
  const [orgCompanyFilter, setOrgCompanyFilter] = useState<string>('all');
  const [orgSearchQuery, setOrgSearchQuery] = useState<string>('');
  const [showAllOrgs, setShowAllOrgs] = useState<boolean>(false);
  const [megaProjects, setMegaProjects] = useState<any[]>([]);

  // Synchronous read from localStorage to eliminate image loading flicker
  const [bannerSettings, setBannerSettings] = useState<{
    type: string;
    imageUrl: string;
    isLoaded: boolean;
  }>(() => {
    try {
      const cached = localStorage.getItem('cdi_banner_settings');
      if (cached) {
        const parsed = JSON.parse(cached);
        return {
          type: parsed.type || '3d_mesh',
          imageUrl: parsed.imageUrl || '',
          isLoaded: true,
        };
      }
    } catch {}
    return {
      type: 'loading',
      imageUrl: '',
      isLoaded: false,
    };
  });

  // Fetch Public Banner & Theme Settings
  useEffect(() => {
    fetch('/api/public/settings')
      .then((res) => res.json())
      .then((data) => {
        const resolvedType = data.dashboard_banner_type || '3d_mesh';
        const resolvedUrl = data.dashboard_banner_image_url || '';
        const newSettings = {
          type: resolvedType,
          imageUrl: resolvedUrl,
          isLoaded: true,
        };
        setBannerSettings(newSettings);
        try {
          localStorage.setItem('cdi_banner_settings', JSON.stringify(newSettings));
        } catch {}
      })
      .catch(() => {
        setBannerSettings((prev) => ({ ...prev, isLoaded: true }));
      });
  }, []);

  // Preload custom image into browser cache
  useEffect(() => {
    if (bannerSettings.type === 'custom_image' && bannerSettings.imageUrl) {
      const img = new Image();
      img.src = bannerSettings.imageUrl;
    }
  }, [bannerSettings.imageUrl, bannerSettings.type]);

  // Timeframe Filter State (Default: Current Year / All Months)
  const currentYear = new Date().getFullYear().toString();
  const currentMonthNum = String(new Date().getMonth() + 1).padStart(2, '0');
  const currentMonthName = new Date().toLocaleString('en-US', { month: 'long' });

  const getMonthDisplayName = (m: string) => {
    const months: Record<string, string> = {
      '01': 'January', '02': 'February', '03': 'March', '04': 'April',
      '05': 'May', '06': 'June', '07': 'July', '08': 'August',
      '09': 'September', '10': 'October', '11': 'November', '12': 'December',
    };
    return months[m] || `Month ${m}`;
  };

  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [selectedMonth, setSelectedMonth] = useState('all');

  // Drill Deep Modal State
  const [drillModalOpen, setDrillModalOpen] = useState(false);
  const [drillTitle, setDrillTitle] = useState('All Projects');
  const [drillProjects, setDrillProjects] = useState<ProjectItem[]>([]);
  const [drillLoading, setDrillLoading] = useState(false);
  const [drillSearch, setDrillSearch] = useState('');
  const [drillUnitFilter, setDrillUnitFilter] = useState('all');
  const [drillStatusFilter, setDrillStatusFilter] = useState('all');
  const [drillScopeFilter, setDrillScopeFilter] = useState<'all' | 'single' | 'multi'>('all');
  const [drillClientFilter, setDrillClientFilter] = useState('all');
  const [drillClientProfile, setDrillClientProfile] = useState<ClientProfile | null>(null);
  const [drillOrgFilter, setDrillOrgFilter] = useState<DrillOrgFilter | null>(null);

  const fetchStats = async () => {
    try {
      setRefreshing(true);
      const res = await fetch(`/api/director/stats?year=${selectedYear}&month=${selectedMonth}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.kpis) setKpis(data.kpis);
      if (data.unit_breakdown) setUnits(data.unit_breakdown);
      if (data.status_distribution) setStatusDist(data.status_distribution);
      if (data.sla_health) setSlaHealth(data.sla_health);
      if (data.client_demand) setClientDemand(data.client_demand);
      if (data.organization_analytics) setOrgAnalytics(data.organization_analytics);

      // Fetch Mega Projects summary
      const projRes = await fetch('/api/projects', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const projData = await projRes.json();
      if (projData.success && Array.isArray(projData.projects)) {
        setMegaProjects(projData.projects);
      }
    } catch (err) {
      console.error('Error loading director stats:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, [token, selectedYear, selectedMonth]);

  const openDrillModal = async (title: string, unitFilter = 'all', statusFilter = 'all', scopeFilter: 'all' | 'single' | 'multi' = 'all') => {
    setDrillTitle(title);
    setDrillUnitFilter(unitFilter);
    setDrillStatusFilter(statusFilter);
    setDrillScopeFilter(scopeFilter);
    setDrillClientFilter('all');
    setDrillClientProfile(null);
    setDrillOrgFilter(null);
    setDrillSearch('');
    setDrillModalOpen(true);
    fetchDrillProjects(unitFilter, statusFilter, '', 'all', scopeFilter, null);
  };

  const openDrillModalOrg = async (title: string, orgFilter: DrillOrgFilter) => {
    setDrillTitle(title);
    setDrillUnitFilter('all');
    setDrillStatusFilter('all');
    setDrillScopeFilter('all');
    setDrillClientFilter('all');
    setDrillClientProfile(null);
    setDrillOrgFilter(orgFilter);
    setDrillSearch('');
    setDrillModalOpen(true);
    fetchDrillProjects('all', 'all', '', 'all', 'all', orgFilter);
  };

  const fetchDrillProjects = async (
    unit: string,
    status: string,
    search: string,
    client = drillClientFilter,
    scope = drillScopeFilter,
    orgFilter: DrillOrgFilter | null = drillOrgFilter
  ) => {
    setDrillLoading(true);
    try {
      const params = new URLSearchParams();
      if (unit && unit !== 'all') params.append('unit', unit);
      if (status && status !== 'all') params.append('status', status);
      if (client && client !== 'all') params.append('client', client);
      if (scope && scope !== 'all') params.append('scope', scope);
      if (orgFilter?.company) params.append('org_company', orgFilter.company);
      if (orgFilter?.division) params.append('org_division', orgFilter.division);
      if (orgFilter?.department) params.append('org_department', orgFilter.department);
      if (selectedYear && selectedYear !== 'all') params.append('year', selectedYear);
      if (selectedMonth && selectedMonth !== 'all') params.append('month', selectedMonth);
      if (search) params.append('search', search);

      const res = await fetch(`/api/director/projects?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      setDrillProjects(data.projects || []);
      setDrillClientProfile(data.client_profile || null);
    } catch (err) {
      console.error('Error loading drill-deep projects:', err);
    } finally {
      setDrillLoading(false);
    }
  };

  // Filtered Organization Utilization list for active view level
  const rawOrgList =
    orgViewLevel === 'company'
      ? orgAnalytics.by_company
      : orgViewLevel === 'division'
      ? orgAnalytics.by_division
      : orgAnalytics.by_department;

  const filteredOrgList = rawOrgList.filter((item) => {
    if (orgCompanyFilter !== 'all' && item.company !== orgCompanyFilter) {
      return false;
    }
    if (orgSearchQuery.trim()) {
      const q = orgSearchQuery.trim().toLowerCase();
      const hay = `${item.company || ''} ${item.sector || ''} ${item.division || ''} ${item.department || ''}`.toLowerCase();
      return hay.includes(q);
    }
    return true;
  });

  const maxOrgProjects = filteredOrgList.length > 0 ? Math.max(...filteredOrgList.map((i) => i.total_projects), 1) : 1;
  const displayedOrgList = showAllOrgs ? filteredOrgList : filteredOrgList.slice(0, 8);

  const getCdiUnitChipColor = (unitName: string) => {
    const u = unitName.toLowerCase();
    if (u.includes('social') || u.includes('socmed')) return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (u.includes('graphic') || u.includes('web') || u.includes('design')) return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    if (u.includes('event')) return 'bg-amber-50 text-amber-800 border-amber-200';
    if (u.includes('video') || u.includes('3d') || u.includes('media') || u.includes('photo')) return 'bg-rose-50 text-rose-700 border-rose-200';
    if (u.includes('writer') || u.includes('content') || u.includes('comm')) return 'bg-sky-50 text-sky-700 border-sky-200';
    return 'bg-slate-100 text-slate-700 border-slate-200';
  };

  const handleExportOrgCsv = () => {
    const escapeCsv = (val: string | number | null | undefined) => {
      const s = String(val ?? '');
      return `"${s.replace(/"/g, '""')}"`;
    };

    const periodLabel = selectedYear === 'all'
      ? 'All Time'
      : selectedMonth === 'all'
      ? `Year ${selectedYear}`
      : `${getMonthDisplayName(selectedMonth)} ${selectedYear}`;

    const rows: string[] = [];
    rows.push(`"CDI Organization & Department Service Utilization Report (${orgViewLevel.toUpperCase()})"`);
    rows.push(`"Period","${periodLabel}"`);
    rows.push(`"Generated On","${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}"`);
    rows.push('');

    if (orgViewLevel === 'company') {
      rows.push(['Rank', 'Company / Organization', 'Active Departments', 'Total Requests', 'Completed', 'Active', 'Pending', 'Completion Rate (%)', 'Workload Share (%)', 'CDI Units Used'].map(escapeCsv).join(','));
      filteredOrgList.forEach((item, idx) => {
        rows.push([
          idx + 1,
          item.company,
          item.departments_count,
          item.total_projects,
          item.completed_projects,
          item.active_projects,
          item.pending_projects,
          `${item.completion_rate}%`,
          `${item.percentage_share}%`,
          item.cdi_units_used.map((u) => `${u.unit} (${u.count})`).join('; '),
        ].map(escapeCsv).join(','));
      });
    } else if (orgViewLevel === 'division') {
      rows.push(['Rank', 'Company', 'Sector', 'Division', 'Active Departments', 'Total Requests', 'Completed', 'Active', 'Pending', 'Completion Rate (%)', 'Workload Share (%)', 'CDI Units Used'].map(escapeCsv).join(','));
      filteredOrgList.forEach((item, idx) => {
        rows.push([
          idx + 1,
          item.company,
          item.sector || '-',
          item.division || '-',
          item.departments_count,
          item.total_projects,
          item.completed_projects,
          item.active_projects,
          item.pending_projects,
          `${item.completion_rate}%`,
          `${item.percentage_share}%`,
          item.cdi_units_used.map((u) => `${u.unit} (${u.count})`).join('; '),
        ].map(escapeCsv).join(','));
      });
    } else {
      rows.push(['Rank', 'Department / Unit', 'Company', 'Sector', 'Division', 'Total Requests', 'Completed', 'Active', 'Pending', 'Completion Rate (%)', 'Workload Share (%)', 'CDI Units Used'].map(escapeCsv).join(','));
      filteredOrgList.forEach((item, idx) => {
        rows.push([
          idx + 1,
          item.department || '-',
          item.company,
          item.sector || '-',
          item.division || '-',
          item.total_projects,
          item.completed_projects,
          item.active_projects,
          item.pending_projects,
          `${item.completion_rate}%`,
          `${item.percentage_share}%`,
          item.cdi_units_used.map((u) => `${u.unit} (${u.count})`).join('; '),
        ].map(escapeCsv).join(','));
      });
    }

    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `CDI_Organization_Utilization_${orgViewLevel}_${selectedYear}_${selectedMonth}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const getStatusBadge = (status: string, isInterUnit?: boolean) => {
    switch (status) {
      case 'completed':
        return <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">COMPLETED</span>;
      case 'staff_processing':
        return <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-blue-50 text-blue-700 border border-blue-200">IN PROCESSING</span>;
      case 'manager_approval':
      case 'pending':
        if (isInterUnit) {
          return <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-teal-50 text-teal-700 border border-teal-200">HEAD UNIT APPROVAL</span>;
        }
        return <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-amber-50 text-amber-700 border border-amber-200">PENDING APPROVAL</span>;
      case 'on_hold':
        return <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-orange-50 text-orange-700 border border-orange-200">ON HOLD</span>;
      default:
        return <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-slate-100 text-slate-700">{status.toUpperCase()}</span>;
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-3">
          <div className="loading loading-spinner loading-lg text-purple-600"></div>
          <p className="text-xs font-extrabold text-slate-500 uppercase tracking-widest">
            Loading Executive Intelligence...
          </p>
        </div>
      </div>
    );
  }

  // Calculate SVG Pie/Donut Chart Paths
  const totalDist = statusDist.reduce((acc, curr) => acc + curr.value, 0);
  let accumulatedAngle = 0;

  return (
    <div className="flex flex-col gap-8 pb-16 animate-in fade-in duration-300">
      {/* EXECUTIVE HERO HEADER */}
      <div className="relative overflow-hidden bg-slate-900 rounded-3xl p-6 md:p-8 text-white shadow-2xl border border-slate-800">
        <div className="absolute top-0 right-0 -mt-8 -mr-8 w-64 h-64 rounded-full bg-purple-600/20 blur-3xl pointer-events-none"></div>
        <div className="absolute bottom-0 left-1/3 -mb-12 w-80 h-80 rounded-full bg-blue-600/20 blur-3xl pointer-events-none"></div>

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-500/20 border border-purple-500/30 text-purple-300 text-[10px] font-black uppercase tracking-widest">
              <Sparkles className="w-3.5 h-3.5" /> EXECUTIVE OVERVIEW & INTELLIGENCE
            </div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white">
              Director Executive Dashboard
            </h1>
            <p className="text-xs md:text-sm text-slate-400 font-medium max-w-xl">
              Cross-departmental performance monitoring, live project status tracking, and workload insights across all operational units.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={fetchStats}
              disabled={refreshing}
              className="btn btn-sm bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-extrabold text-xs rounded-xl px-4 gap-2 uppercase tracking-wider"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              onClick={() => openDrillModal('All System Projects', 'all', 'all')}
              className="btn btn-sm bg-purple-600 hover:bg-purple-500 text-white border-none font-extrabold text-xs rounded-xl px-5 gap-2 uppercase tracking-wider shadow-lg shadow-purple-600/30"
            >
              <Eye className="w-3.5 h-3.5" /> Drill Deep (All)
            </button>
          </div>
        </div>
      </div>

      {/* EXECUTIVE TIMEFRAME & TOP KPI CARDS WITH DYNAMIC BACKGROUND */}
      <div
        className={`relative overflow-hidden rounded-[2.5rem] border border-white/80 shadow-2xl shadow-indigo-900/5 p-6 sm:p-8 transition-all space-y-6 ${
          bannerSettings.type === 'custom_image' && bannerSettings.imageUrl
            ? 'bg-slate-900'
            : 'bg-gradient-to-br from-[#EEF4FF] via-[#E9EFFF] to-[#F3EEFF]'
        }`}
        style={
          bannerSettings.type === 'custom_image' && bannerSettings.imageUrl
            ? {
                backgroundImage: `url(${bannerSettings.imageUrl})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }
            : undefined
        }
      >
        {/* Soft Frosted Tint Overlay if Custom Image is active */}
        {bannerSettings.type === 'custom_image' && bannerSettings.imageUrl && (
          <div className="absolute inset-0 bg-white/60 backdrop-blur-[1px] pointer-events-none" />
        )}

        {/* Layer 1: 3D Organic Wave & Mesh Glow Art (When Default 3D Mesh is active) */}
        {bannerSettings.isLoaded && bannerSettings.type !== 'custom_image' && (
          <div className="absolute inset-0 pointer-events-none overflow-hidden select-none">
            <div className="absolute -top-20 -right-20 w-96 h-96 rounded-full bg-gradient-to-br from-cyan-400/40 via-sky-400/30 to-indigo-500/25 blur-3xl animate-pulse duration-1000"></div>
            <div className="absolute top-1/3 -right-10 w-96 h-96 rounded-full bg-gradient-to-tr from-purple-400/30 via-indigo-400/25 to-pink-300/20 blur-3xl"></div>
            <div className="absolute -bottom-24 left-1/3 w-80 h-80 rounded-full bg-gradient-to-r from-blue-300/30 to-cyan-400/20 blur-2xl"></div>

            <svg
              className="absolute right-0 top-0 h-full w-full max-w-[700px] object-cover opacity-65 mix-blend-multiply pointer-events-none"
              viewBox="0 0 700 450"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                <linearGradient id="dirWaveGradA" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.85" />
                  <stop offset="45%" stopColor="#818CF8" stopOpacity="0.75" />
                  <stop offset="100%" stopColor="#C084FC" stopOpacity="0.5" />
                </linearGradient>
                <linearGradient id="dirWaveGradB" x1="100%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.8" />
                  <stop offset="50%" stopColor="#A855F7" stopOpacity="0.6" />
                  <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.4" />
                </linearGradient>
                <radialGradient id="dirSphere3D_1" cx="30%" cy="30%" r="70%">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
                  <stop offset="25%" stopColor="#7DD3FC" stopOpacity="0.8" />
                  <stop offset="60%" stopColor="#38BDF8" stopOpacity="0.6" />
                  <stop offset="100%" stopColor="#1E40AF" stopOpacity="0.4" />
                </radialGradient>
                <radialGradient id="dirSphere3D_2" cx="35%" cy="35%" r="65%">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
                  <stop offset="30%" stopColor="#C4B5FD" stopOpacity="0.75" />
                  <stop offset="70%" stopColor="#818CF8" stopOpacity="0.5" />
                  <stop offset="100%" stopColor="#4338CA" stopOpacity="0.3" />
                </radialGradient>
              </defs>

              <circle cx="580" cy="110" r="120" fill="url(#dirSphere3D_1)" opacity="0.9" />
              <circle cx="340" cy="270" r="85" fill="url(#dirSphere3D_2)" opacity="0.85" />
              <circle cx="220" cy="140" r="45" fill="url(#dirSphere3D_1)" opacity="0.45" />

              <path
                d="M80,450 C220,240 320,320 460,160 C550,70 630,90 700,40"
                stroke="url(#dirWaveGradA)"
                strokeWidth="32"
                strokeLinecap="round"
                strokeDasharray="4 16"
                opacity="0.45"
              />
              <path
                d="M110,450 C240,260 340,335 480,180 C565,90 640,105 710,55"
                stroke="url(#dirWaveGradB)"
                strokeWidth="28"
                strokeLinecap="round"
                strokeDasharray="4 16"
                opacity="0.5"
              />
              <path
                d="M140,450 C265,280 360,350 500,200 C580,110 655,120 720,70"
                stroke="url(#dirWaveGradA)"
                strokeWidth="24"
                strokeLinecap="round"
                strokeDasharray="4 16"
                opacity="0.55"
              />
              <path
                d="M170,450 C290,300 380,365 520,220 C600,130 670,135 730,85"
                stroke="#818CF8"
                strokeWidth="20"
                strokeLinecap="round"
                strokeDasharray="4 16"
                opacity="0.45"
              />
            </svg>
          </div>
        )}

        <div className="relative z-10 space-y-6">
          {/* EXECUTIVE TIMEFRAME FILTER BAR */}
          <div className="bg-white/95 backdrop-blur-md rounded-2xl border border-white/90 shadow-md shadow-slate-200/40 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                <Calendar className="w-4.5 h-4.5" />
              </div>
              <div>
                <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                  Executive Timeframe Filter
                </h3>
                <span className="text-[10px] text-slate-400 font-medium">
                  Showing data for {selectedYear === 'all' ? 'All Years' : `Year ${selectedYear}`} {selectedMonth !== 'all' ? `(${getMonthDisplayName(selectedMonth)})` : ''}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Quick Presets */}
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => { setSelectedYear(currentYear); setSelectedMonth('all'); }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${
                    selectedYear === currentYear && selectedMonth === 'all'
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  This Year ({currentYear})
                </button>
                <button
                  type="button"
                  onClick={() => { setSelectedYear(currentYear); setSelectedMonth(currentMonthNum); }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${
                    selectedYear === currentYear && selectedMonth === currentMonthNum
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  This Month ({currentMonthName})
                </button>
                <button
                  type="button"
                  onClick={() => { setSelectedYear('all'); setSelectedMonth('all'); }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${
                    selectedYear === 'all' && selectedMonth === 'all'
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All Time
                </button>
              </div>

              {/* Year Dropdown */}
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-extrabold text-slate-500 hidden sm:inline">Year:</span>
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(e.target.value)}
                  className="bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-extrabold text-slate-800 focus:border-purple-600 focus:outline-none"
                >
                  <option value="2026">2026</option>
                  <option value="2025">2025</option>
                  <option value="2024">2024</option>
                  <option value="all">All Years</option>
                </select>
              </div>

              {/* Month Dropdown */}
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-extrabold text-slate-500 hidden sm:inline">Month:</span>
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-extrabold text-slate-800 focus:border-purple-600 focus:outline-none"
                >
                  <option value="all">All Months (Jan-Dec)</option>
                  <option value="01">January (01)</option>
                  <option value="02">February (02)</option>
                  <option value="03">March (03)</option>
                  <option value="04">April (04)</option>
                  <option value="05">May (05)</option>
                  <option value="06">June (06)</option>
                  <option value="07">July (07)</option>
                  <option value="08">August (08)</option>
                  <option value="09">September (09)</option>
                  <option value="10">October (10)</option>
                  <option value="11">November (11)</option>
                  <option value="12">December (12)</option>
                </select>
              </div>
            </div>
          </div>

          {/* TOP KPI CARDS - 2 ROWS, 3 COLUMNS PER ROW */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {/* ROW 1 — CARD 1: Total Projects */}
            <div
              onClick={() => openDrillModal('All System Projects', 'all', 'all')}
              className="bg-white/95 backdrop-blur-md p-6 rounded-3xl border border-white/90 shadow-md shadow-slate-200/40 hover:shadow-xl hover:-translate-y-1 transition-all cursor-pointer group flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">
                    TOTAL PROJECTS
                  </span>
                  <div className="w-10 h-10 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Layers className="w-5 h-5" />
                  </div>
                </div>
                <div className="mt-4 flex items-baseline justify-between">
                  <span className="text-3xl font-black text-slate-900 tracking-tight">
                    {kpis.total_projects}
                  </span>
                  <span className="text-xs font-black text-purple-600 bg-purple-50 px-2 py-0.5 rounded-lg border border-purple-100">
                    100% Total
                  </span>
                </div>
              </div>
              <p className="mt-2 text-[11px] font-semibold text-slate-400">
                Across all service departments
              </p>
            </div>

            {/* ROW 1 — CARD 2: Staff In-Processing */}
            <div
              onClick={() => openDrillModal('Active In-Processing Projects', 'all', 'active')}
              className="bg-white/95 backdrop-blur-md p-6 rounded-3xl border border-white/90 shadow-md shadow-slate-200/40 hover:shadow-xl hover:-translate-y-1 transition-all cursor-pointer group flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">
                    STAFF IN-PROCESSING
                  </span>
                  <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Clock className="w-5 h-5" />
                  </div>
                </div>
                <div className="mt-4 flex items-baseline justify-between">
                  <span className="text-3xl font-black text-slate-900 tracking-tight">
                    {kpis.active_projects}
                  </span>
                  <span className="text-xs font-black text-blue-600 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-100">
                    Active Load
                  </span>
                </div>
              </div>
              <p className="mt-2 text-[11px] font-semibold text-slate-400">
                Currently worked on by staff
              </p>
            </div>

            {/* ROW 1 — CARD 3: Pending Approval */}
            <div
              onClick={() => openDrillModal('Pending Approval Projects', 'all', 'pending')}
              className="bg-white/95 backdrop-blur-md p-6 rounded-3xl border border-white/90 shadow-md shadow-slate-200/40 hover:shadow-xl hover:-translate-y-1 transition-all cursor-pointer group flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">
                    PENDING APPROVAL
                  </span>
                  <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                </div>
                <div className="mt-4 flex items-baseline justify-between">
                  <span className="text-3xl font-black text-slate-900 tracking-tight">
                    {kpis.pending_approval}
                  </span>
                  <span className="text-xs font-black text-amber-600 bg-amber-50 px-2 py-0.5 rounded-lg border border-amber-100">
                    Awaiting Action
                  </span>
                </div>
              </div>
              <p className="mt-2 text-[11px] font-semibold text-slate-400">
                Requests awaiting manager review
              </p>
            </div>

            {/* ROW 2 — CARD 4: On Hold Projects */}
            <div
              onClick={() => openDrillModal('On Hold Projects', 'all', 'on_hold')}
              className="bg-white/95 backdrop-blur-md p-6 rounded-3xl border border-white/90 shadow-md shadow-slate-200/40 hover:shadow-xl hover:-translate-y-1 transition-all cursor-pointer group flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">
                    ON HOLD PROJECTS
                  </span>
                  <div className="w-10 h-10 rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <PauseCircle className="w-5 h-5" />
                  </div>
                </div>
                <div className="mt-4 flex items-baseline justify-between">
                  <span className="text-3xl font-black text-slate-900 tracking-tight">
                    {kpis.on_hold_projects ?? 0}
                  </span>
                  <span className="text-xs font-black text-orange-600 bg-orange-50 px-2 py-0.5 rounded-lg border border-orange-100">
                    On Hold
                  </span>
                </div>
              </div>
              <p className="mt-2 text-[11px] font-semibold text-slate-400">
                Projects on temporary hold
              </p>
            </div>

            {/* ROW 2 — CARD 5: Cancel Projects */}
            <div
              onClick={() => openDrillModal('Cancelled / Rejected Projects', 'all', 'cancelled')}
              className="bg-white/95 backdrop-blur-md p-6 rounded-3xl border border-white/90 shadow-md shadow-slate-200/40 hover:shadow-xl hover:-translate-y-1 transition-all cursor-pointer group flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">
                    CANCEL PROJECTS
                  </span>
                  <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <XCircle className="w-5 h-5" />
                  </div>
                </div>
                <div className="mt-4 flex items-baseline justify-between">
                  <span className="text-3xl font-black text-slate-900 tracking-tight">
                    {kpis.cancelled_projects ?? 0}
                  </span>
                  <span className="text-xs font-black text-rose-600 bg-rose-50 px-2 py-0.5 rounded-lg border border-rose-100">
                    Cancelled
                  </span>
                </div>
              </div>
              <p className="mt-2 text-[11px] font-semibold text-slate-400">
                Requests cancelled or rejected
              </p>
            </div>

            {/* ROW 2 — CARD 6: Completed Projects */}
            <div
              onClick={() => openDrillModal('Completed Projects', 'all', 'completed')}
              className="bg-white/95 backdrop-blur-md p-6 rounded-3xl border border-white/90 shadow-md shadow-slate-200/40 hover:shadow-xl hover:-translate-y-1 transition-all cursor-pointer group flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">
                    COMPLETED PROJECTS
                  </span>
                  <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <FolderCheck className="w-5 h-5" />
                  </div>
                </div>
                <div className="mt-4 flex items-baseline justify-between">
                  <span className="text-3xl font-black text-slate-900 tracking-tight">
                    {kpis.completed_projects}
                  </span>
                  <span className="text-xs font-black text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-100 flex items-center gap-1">
                    <TrendingUp className="w-3 h-3" /> {kpis.completion_rate}%
                  </span>
                </div>
              </div>
              <div className="mt-2 w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                <div
                  className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                  style={{ width: `${kpis.completion_rate}%` }}
                ></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ACTIVE MEGA PROJECTS EXECUTIVE OVERVIEW */}
      <div className="bg-white rounded-3xl border border-slate-100 shadow-xl shadow-slate-200/50 p-6 md:p-8 space-y-5">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-black">
                <FolderKanban className="w-4.5 h-4.5" />
              </div>
              <h2 className="text-lg font-black text-slate-900 tracking-tight">
                Active Mega Projects Portfolio
              </h2>
            </div>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              Collective cross-unit projects tracking for management presentation & executive review.
            </p>
          </div>

          <Link
            to="/portal/projects"
            className="btn btn-sm bg-white hover:bg-indigo-600 text-indigo-600 hover:text-white border border-indigo-200 hover:border-indigo-600 rounded-xl text-xs font-bold uppercase tracking-wider gap-1 transition-all shadow-2xs"
          >
            <span>Manage All Projects</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {megaProjects.length === 0 ? (
          <div className="p-8 text-center bg-slate-50 rounded-2xl border border-slate-200/60 text-slate-400 text-xs italic space-y-2">
            <p>No active Mega Projects initiated yet.</p>
            <Link
              to="/portal/projects"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:underline"
            >
              <span>+ Launch First Mega Project</span>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {megaProjects.slice(0, 6).map((proj: any) => (
              <Link
                key={proj.id}
                to={`/portal/projects/${proj.id}`}
                className="bg-slate-50/70 hover:bg-white rounded-2xl p-5 border border-slate-200/70 hover:border-indigo-300 hover:shadow-lg transition-all flex flex-col justify-between group space-y-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-black text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-100">
                      #{proj.code}
                    </span>
                    <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${
                      proj.status === 'completed'
                        ? 'bg-emerald-100 text-emerald-800'
                        : proj.status === 'pending'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-blue-100 text-blue-800'
                    }`}>
                      {proj.status}
                    </span>
                  </div>

                  <h3 className="font-extrabold text-sm text-slate-900 group-hover:text-indigo-600 transition-colors line-clamp-1">
                    {proj.title}
                  </h3>

                  {proj.status_note && (
                    <p className="text-[11px] text-amber-800 font-medium line-clamp-1 bg-amber-50/80 px-2 py-1 rounded-md border border-amber-200/60">
                      Note: {proj.status_note}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5 pt-2 border-t border-slate-200/60">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-500">Progress</span>
                    <span className="font-mono text-slate-900 font-black">{proj.progress_percent}%</span>
                  </div>
                  <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        proj.progress_percent === 100
                          ? 'bg-emerald-500'
                          : 'bg-indigo-600'
                      }`}
                      style={{ width: `${proj.progress_percent}%` }}
                    />
                  </div>
                  <div className="text-[10px] text-slate-400 font-semibold flex items-center justify-between pt-1">
                    <span>{proj.completed_jobs} / {proj.total_jobs} tasks done</span>
                    <span className="text-indigo-600 font-bold group-hover:underline">Details &rarr;</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* MULTI-UNIT OVERVIEW GRID */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
              <Building2 className="w-5 h-5 text-purple-600" /> Unit-by-Unit Performance Breakdown
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Click any unit card to drill deep into its project list.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {units
            .filter((u) => !['administrator', 'admin', 'it support', 'executive management'].includes(u.unit_name.toLowerCase().trim()))
            .map((u) => (
            <div
              key={u.unit_id}
              onClick={() => openDrillModal(`Unit: ${u.unit_name}`, u.unit_name, 'all')}
              className="bg-white rounded-3xl border border-slate-100 shadow-xl shadow-slate-200/50 p-6 hover:shadow-2xl transition-all cursor-pointer group space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-2xl bg-slate-900 text-white flex items-center justify-center font-black text-xs">
                    {u.unit_name.substring(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900 group-hover:text-purple-600 transition-colors">
                      {formatUnitDisplayName(u.unit_name)}
                    </h3>
                    <span className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                      <Users className="w-3 h-3" /> {u.staff_count} Staff Assigned
                    </span>
                  </div>
                </div>

                <span className="text-xs font-black text-purple-600 bg-purple-50 px-2.5 py-1 rounded-xl border border-purple-100 flex items-center gap-1 group-hover:bg-purple-600 group-hover:text-white transition-all">
                  Drill <ArrowRight className="w-3 h-3" />
                </span>
              </div>

              {/* Stats Grid */}
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-slate-50 p-2.5 rounded-2xl border border-slate-100">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">TOTAL</span>
                  <span className="text-base font-black text-slate-800">{u.total_projects}</span>
                </div>
                <div className="bg-blue-50/60 p-2.5 rounded-2xl border border-blue-100/60">
                  <span className="text-[10px] font-bold text-blue-600 uppercase block">ACTIVE</span>
                  <span className="text-base font-black text-blue-700">{u.active_projects}</span>
                </div>
                <div className="bg-emerald-50/60 p-2.5 rounded-2xl border border-emerald-100/60">
                  <span className="text-[10px] font-bold text-emerald-600 uppercase block">DONE</span>
                  <span className="text-base font-black text-emerald-700">{u.completed_projects}</span>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between text-[11px] font-extrabold">
                  <span className="text-slate-400">Completion Rate</span>
                  <span className="text-slate-800">{u.completion_rate}%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-purple-600 h-full rounded-full transition-all duration-500"
                    style={{ width: `${u.completion_rate}%` }}
                  ></div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* CHARTS SECTION */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Status Distribution Donut Chart */}
        <div className="bg-white rounded-3xl border border-slate-100 shadow-xl shadow-slate-200/50 p-6 space-y-5 lg:col-span-1 flex flex-col justify-between">
          <div className="flex items-center gap-2">
            <PieChartIcon className="w-4 h-4 text-purple-600" />
            <h3 className="text-sm font-extrabold text-slate-900">Status Distribution</h3>
          </div>

          {/* Donut Visual */}
          <div className="relative flex items-center justify-center py-4">
            <svg className="w-44 h-44 transform -rotate-90" viewBox="0 0 36 36">
              <path
                className="text-slate-100"
                strokeWidth="4"
                stroke="currentColor"
                fill="none"
                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              />
              {statusDist.map((item, idx) => {
                const percentage = totalDist > 0 ? (item.value / totalDist) * 100 : 0;
                const strokeDasharray = `${percentage} ${100 - percentage}`;
                const strokeDashoffset = -accumulatedAngle;
                accumulatedAngle += percentage;
                return (
                  <path
                    key={idx}
                    stroke={item.color}
                    strokeWidth="4"
                    strokeDasharray={strokeDasharray}
                    strokeDashoffset={strokeDashoffset}
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    className="transition-all duration-700"
                  />
                );
              })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-2xl font-black text-slate-900">{totalDist}</span>
              <span className="text-[10px] font-bold text-slate-400 uppercase">Projects</span>
            </div>
          </div>

          {/* Legend List */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            {statusDist.map((s, idx) => (
              <div key={idx} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: s.color }}></div>
                  <span className="font-extrabold text-slate-700">{s.label}</span>
                </div>
                <span className="font-black text-slate-900">{s.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Unit Workload Comparison Bar Chart */}
        <div className="bg-white rounded-3xl border border-slate-100 shadow-xl shadow-slate-200/50 p-6 space-y-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-purple-600" />
              <h3 className="text-sm font-extrabold text-slate-900">Unit Workload Comparison</h3>
            </div>
            <span className="text-[10px] font-black text-slate-400 uppercase">Active vs Completed</span>
          </div>

          <div className="space-y-4 pt-2">
            {units
              .filter((u) => !['administrator', 'admin', 'it support', 'executive management'].includes(u.unit_name.toLowerCase().trim()))
              .map((u) => (
              <div key={u.unit_id} className="space-y-1.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                  <span className="text-slate-800 font-extrabold">{formatUnitDisplayName(u.unit_name)}</span>
                  <div className="flex items-center gap-1.5 flex-wrap text-[11px] font-semibold text-slate-500">
                    <span className="text-emerald-700 font-bold">{u.completed_projects} Completed</span>
                    <span className="text-slate-300">,</span>
                    <span className="text-blue-700 font-bold">{u.active_projects} Active</span>
                    <span className="text-slate-300">,</span>
                    <span className="text-amber-600 font-bold">{u.pending_projects} Pending</span>
                    <span className="text-slate-300">,</span>
                    <span className={`${(u.hold_rejected_projects || 0) > 0 ? 'text-rose-600 font-black' : 'text-slate-400 font-medium'}`}>
                      {u.hold_rejected_projects || 0} Hold/Rejected
                    </span>
                    <span className="text-slate-400 font-extrabold ml-1">/ {u.total_projects} total</span>
                  </div>
                </div>

                {(() => {
                  // Option B: Active Workload scale (excludes hold/cancelled so active pipeline fills 100% cleanly)
                  const activeWorkloadTotal = u.completed_projects + u.active_projects + u.pending_projects;
                  const baseTotal = activeWorkloadTotal > 0 ? activeWorkloadTotal : u.total_projects;

                  return (
                    <div className="w-full bg-slate-100 rounded-2xl h-4 overflow-hidden flex">
                      <div
                        className="bg-emerald-500 h-full transition-all duration-500"
                        style={{ width: `${baseTotal > 0 ? (u.completed_projects / baseTotal) * 100 : 0}%` }}
                        title={`Completed: ${u.completed_projects} (${baseTotal > 0 ? Math.round((u.completed_projects / baseTotal) * 100) : 0}% of active workload)`}
                      ></div>
                      <div
                        className="bg-blue-500 h-full transition-all duration-500"
                        style={{ width: `${baseTotal > 0 ? (u.active_projects / baseTotal) * 100 : 0}%` }}
                        title={`Active Processing: ${u.active_projects} (${baseTotal > 0 ? Math.round((u.active_projects / baseTotal) * 100) : 0}% of active workload)`}
                      ></div>
                      <div
                        className="bg-amber-400 h-full transition-all duration-500"
                        style={{ width: `${baseTotal > 0 ? (u.pending_projects / baseTotal) * 100 : 0}%` }}
                        title={`Pending Approval: ${u.pending_projects} (${baseTotal > 0 ? Math.round((u.pending_projects / baseTotal) * 100) : 0}% of active workload)`}
                      ></div>
                    </div>
                  );
                })()}
              </div>
            ))}
          </div>

          <div className="flex items-center gap-4 text-[11px] font-bold text-slate-500 pt-2 border-t border-slate-100">
            <span className="flex items-center gap-1.5"><div className="w-3 h-3 rounded-md bg-emerald-500"></div> Completed</span>
            <span className="flex items-center gap-1.5"><div className="w-3 h-3 rounded-md bg-blue-500"></div> Active Processing</span>
            <span className="flex items-center gap-1.5"><div className="w-3 h-3 rounded-md bg-amber-400"></div> Pending Approval</span>
          </div>
        </div>
      </div>

      {/* ORGANIZATION & DEPARTMENT SERVICE UTILIZATION (Full-Width Executive Intelligence — Pilihan A) */}
      <div className="bg-white rounded-3xl border border-slate-100 shadow-xl shadow-slate-200/50 p-6 md:p-8 space-y-6">
        {/* Header Bar & Controls */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/20 shrink-0 mt-0.5">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-black text-slate-900 tracking-tight">
                  Organization & Department Service Utilization
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/80 text-[10px] font-black uppercase tracking-wider">
                  Executive Insight
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                Track which companies, divisions, and departments actively utilize CDI services — click any row to drill deep into their requests.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* 3-Tier View Switcher */}
            <div className="bg-slate-100 p-1 rounded-2xl border border-slate-200/70 inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => { setOrgViewLevel('department'); setShowAllOrgs(false); }}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all ${
                  orgViewLevel === 'department'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                By Department
              </button>
              <button
                type="button"
                onClick={() => { setOrgViewLevel('division'); setShowAllOrgs(false); }}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all ${
                  orgViewLevel === 'division'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                By Division
              </button>
              <button
                type="button"
                onClick={() => { setOrgViewLevel('company'); setShowAllOrgs(false); }}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all ${
                  orgViewLevel === 'company'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                By Company
              </button>
            </div>

            {/* Display Mode Switcher: Detailed vs Simple Table */}
            <div className="bg-slate-100 p-1 rounded-2xl border border-slate-200/70 inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => setOrgDisplayMode('detailed')}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 ${
                  orgDisplayMode === 'detailed'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Detailed cards with status bar and CDI unit breakdown"
              >
                <LayoutList className="w-3.5 h-3.5" />
                <span>Detailed</span>
              </button>
              <button
                type="button"
                onClick={() => setOrgDisplayMode('table')}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 ${
                  orgDisplayMode === 'table'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Compact summary table with name and total count"
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>Simple Table</span>
              </button>
            </div>

            {/* Export CSV Button */}
            <button
              type="button"
              disabled={filteredOrgList.length === 0}
              onClick={handleExportOrgCsv}
              className="btn btn-sm bg-white hover:bg-indigo-600 text-slate-700 hover:text-white border border-slate-200 hover:border-indigo-600 rounded-xl font-extrabold text-xs h-9 px-3.5 shadow-2xs flex items-center gap-1.5 transition-all disabled:opacity-50"
              title="Download Organization & Department Utilization report as CSV"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* 4 Executive Summary Strip KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="p-4 rounded-2xl bg-gradient-to-br from-[#090d16] via-[#111827] to-[#312e81] text-white border border-indigo-500/30 shadow-md">
            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-300 block">
              TOP UTILIZING DEPARTMENT
            </span>
            <div className="text-sm font-black text-white mt-1 truncate" title={orgAnalytics.by_department[0]?.department || 'No Data'}>
              {orgAnalytics.by_department[0]?.department || 'No Data Yet'}
            </div>
            <span className="text-[10px] font-bold text-emerald-300 mt-0.5 block">
              {orgAnalytics.by_department[0]
                ? `${orgAnalytics.by_department[0].total_projects} ${orgAnalytics.by_department[0].total_projects === 1 ? 'Request' : 'Requests'} • ${orgAnalytics.by_department[0].percentage_share}% Share`
                : 'Awaiting tagged requests'}
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-100">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-600 block">
              ORGANIZATIONS SERVED
            </span>
            <div className="text-2xl font-black text-slate-900 mt-0.5">
              {orgAnalytics.summary.unique_companies}
            </div>
            <span className="text-[10px] font-semibold text-slate-500">
              Distinct Companies / Subsidiaries
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-100">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-600 block">
              DIVISIONS ENGAGED
            </span>
            <div className="text-2xl font-black text-slate-900 mt-0.5">
              {orgAnalytics.summary.unique_divisions}
            </div>
            <span className="text-[10px] font-semibold text-slate-500">
              Across active corporate sectors
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-100">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 block">
              DEPARTMENTS REACHED
            </span>
            <div className="text-2xl font-black text-slate-900 mt-0.5">
              {orgAnalytics.summary.unique_departments}
            </div>
            <span className="text-[10px] font-semibold text-slate-500">
              {orgAnalytics.summary.total_tagged_requests} total tagged requests
            </span>
          </div>
        </div>

        {/* Search & Company Filter Bar (when data exists) */}
        {rawOrgList.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={orgSearchQuery}
                onChange={(e) => setOrgSearchQuery(e.target.value)}
                placeholder={`Search ${orgViewLevel === 'company' ? 'company' : orgViewLevel === 'division' ? 'division or sector' : 'department, division, or company'}...`}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-8 py-2 text-xs font-semibold text-slate-800 focus:bg-white focus:border-indigo-500 focus:outline-none transition-all"
              />
              {orgSearchQuery && (
                <button
                  type="button"
                  onClick={() => setOrgSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {orgViewLevel !== 'company' && orgAnalytics.by_company.length > 1 && (
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Filter Company:</span>
                <select
                  value={orgCompanyFilter}
                  onChange={(e) => setOrgCompanyFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:bg-white focus:border-indigo-500 focus:outline-none"
                >
                  <option value="all">All Companies ({orgAnalytics.by_company.length})</option>
                  {orgAnalytics.by_company.map((c) => (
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
        {displayedOrgList.length > 0 ? (
          orgDisplayMode === 'table' ? (
            <div className="overflow-x-auto rounded-2xl border border-slate-200/90 bg-white">
              <table className="table w-full">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200/80 text-[11px] font-black uppercase tracking-wider text-slate-500">
                    <th className="w-14 text-center py-3">#</th>
                    <th className="py-3">
                      {orgViewLevel === 'company'
                        ? 'Organization / Company'
                        : orgViewLevel === 'division'
                        ? 'Division'
                        : 'Department'}
                    </th>
                    <th className="w-36 text-right py-3">Total Requests</th>
                    <th className="w-28 text-right py-3">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredOrgList.map((item, idx) => {
                    const primaryLabel =
                      orgViewLevel === 'company'
                        ? item.company
                        : orgViewLevel === 'division'
                        ? item.division || 'General Division'
                        : item.department || 'General Department';

                    const drillConfig: DrillOrgFilter =
                      orgViewLevel === 'company'
                        ? { company: item.company }
                        : orgViewLevel === 'division'
                        ? { company: item.company, sector: item.sector, division: item.division }
                        : { company: item.company, sector: item.sector, division: item.division, department: item.department };

                    const drillHeading =
                      orgViewLevel === 'company'
                        ? `Organization: ${item.company}`
                        : orgViewLevel === 'division'
                        ? `Division: ${item.division} (${item.company})`
                        : `Department: ${item.department} (${item.company})`;

                    return (
                      <tr
                        key={`tbl-${item.company}-${item.division || ''}-${item.department || ''}-${idx}`}
                        onClick={() => openDrillModalOrg(drillHeading, drillConfig)}
                        className="hover:bg-indigo-50/50 transition-colors cursor-pointer group"
                        title={`Click to view projects requested by ${primaryLabel}`}
                      >
                        <td className="text-center text-xs font-extrabold text-slate-400 py-3">
                          {idx + 1}
                        </td>
                        <td className="py-3">
                          <div className="text-sm font-bold text-slate-900 group-hover:text-indigo-700 transition-colors">
                            {primaryLabel}
                          </div>
                          {orgViewLevel !== 'company' && orgAnalytics.by_company.length > 1 && (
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
                      Total ({filteredOrgList.length}{' '}
                      {orgViewLevel === 'company'
                        ? filteredOrgList.length === 1 ? 'Organization' : 'Organizations'
                        : orgViewLevel === 'division'
                        ? filteredOrgList.length === 1 ? 'Division' : 'Divisions'
                        : filteredOrgList.length === 1 ? 'Department' : 'Departments'}
                      )
                    </td>
                    <td className="text-right py-3 text-sm font-black text-indigo-700 tabular-nums">
                      {filteredOrgList.reduce((acc, item) => acc + item.total_projects, 0)}
                    </td>
                    <td className="text-right py-3 text-xs font-black text-slate-600 tabular-nums">
                      {filteredOrgList.reduce((acc, item) => acc + item.percentage_share, 0)}%
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : (
          <div className="space-y-3">
            {displayedOrgList.map((item, idx) => {
              const primaryLabel =
                orgViewLevel === 'company'
                  ? item.company
                  : orgViewLevel === 'division'
                  ? item.division || 'General Division'
                  : item.department || 'General Department';

              const drillConfig: DrillOrgFilter =
                orgViewLevel === 'company'
                  ? { company: item.company }
                  : orgViewLevel === 'division'
                  ? { company: item.company, sector: item.sector, division: item.division }
                  : { company: item.company, sector: item.sector, division: item.division, department: item.department };

              const drillHeading =
                orgViewLevel === 'company'
                  ? `Organization: ${item.company}`
                  : orgViewLevel === 'division'
                  ? `Division: ${item.division} (${item.company})`
                  : `Department: ${item.department} (${item.company})`;

              const barScale = Math.max(maxOrgProjects, 1);
              const donePct = (item.completed_projects / barScale) * 100;
              const activePct = (item.active_projects / barScale) * 100;
              const pendingPct = (item.pending_projects / barScale) * 100;

              return (
                <div
                  key={`${item.company}-${item.division || ''}-${item.department || ''}-${idx}`}
                  onClick={() => openDrillModalOrg(drillHeading, drillConfig)}
                  className="p-4 rounded-2xl bg-slate-50/80 hover:bg-indigo-50/40 border border-slate-200/80 hover:border-indigo-300 transition-all cursor-pointer group space-y-2.5 shadow-2xs hover:shadow-md"
                  title={`Click to view all CDI projects requested by ${primaryLabel}`}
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
                          {orgViewLevel !== 'company' && (
                            <span className="px-2 py-0.5 rounded-md bg-blue-600 text-white text-[9px] font-black uppercase tracking-wider shrink-0">
                              {item.company}
                            </span>
                          )}
                          {orgViewLevel !== 'department' && item.departments_count > 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/70 text-[9.5px] font-extrabold shrink-0">
                              {item.departments_count} {item.departments_count === 1 ? 'Dept' : 'Depts'}
                            </span>
                          )}
                        </div>

                        {/* Hierarchy Breadcrumb Path */}
                        {orgViewLevel !== 'company' && (item.sector || (orgViewLevel === 'department' && item.division)) && (
                          <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1 flex-wrap mt-0.5">
                            {item.sector && (
                              <span className="text-indigo-600 font-bold">{item.sector}</span>
                            )}
                            {item.sector && orgViewLevel === 'department' && item.division && (
                              <ChevronRight className="w-3 h-3 text-slate-300 shrink-0" />
                            )}
                            {orgViewLevel === 'department' && item.division && (
                              <span>{item.division}</span>
                            )}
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
                      <span className="px-2.5 py-1 rounded-xl bg-white group-hover:bg-indigo-600 border border-slate-200 group-hover:border-indigo-600 text-slate-600 group-hover:text-white text-[10px] font-black transition-all shrink-0">
                        Drill ➔
                      </span>
                    </div>
                  </div>

                  {/* Stacked Utilization Bar + CDI Units Consumed Chips */}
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

                    {item.cdi_units_used.length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                        <span className="text-[9.5px] font-extrabold text-slate-400 uppercase">CDI Units:</span>
                        {item.cdi_units_used.slice(0, 4).map((uChip) => (
                          <span
                            key={uChip.unit}
                            className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold ${getCdiUnitChipColor(uChip.unit)}`}
                          >
                            {uChip.unit} ({uChip.count})
                          </span>
                        ))}
                        {item.cdi_units_used.length > 4 && (
                          <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-500 border border-slate-200 text-[10px] font-bold">
                            +{item.cdi_units_used.length - 4} more
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {filteredOrgList.length > 8 && (
              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => setShowAllOrgs(!showAllOrgs)}
                  className="btn btn-xs bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 rounded-xl font-extrabold px-4 h-8"
                >
                  {showAllOrgs ? 'Show Top 8 Only' : `Show All ${filteredOrgList.length} ${orgViewLevel === 'company' ? 'Organizations' : orgViewLevel === 'division' ? 'Divisions' : 'Departments'}`}
                </button>
              </div>
            )}
          </div>
          )
        ) : (
          <div className="p-8 text-center bg-slate-50/80 rounded-2xl border border-dashed border-slate-200 space-y-1.5">
            <Building2 className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-xs font-bold text-slate-500">
              {orgSearchQuery || orgCompanyFilter !== 'all'
                ? 'No organizations or departments match your search filter.'
                : 'No requests with Applicant Organization & Department data recorded for this period yet.'}
            </p>
            <p className="text-[11px] text-slate-400 font-medium">
              Requests submitted via the Public Portal or Add Direct Work Task with Organization & Department selected will automatically appear here.
            </p>
          </div>
        )}

        {orgAnalytics.summary.untagged_requests > 0 && (
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 font-semibold">
            <span>
              Note: {orgAnalytics.summary.untagged_requests} {orgAnalytics.summary.untagged_requests === 1 ? 'request' : 'requests'} in this period did not specify an Organization & Department.
            </span>
            <span className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500" /> Done</span>
              <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-blue-500" /> Active</span>
              <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-400" /> Pending</span>
            </span>
          </div>
        )}
      </div>

      {/* EXECUTIVE SLA & ON-TIME DELIVERY HEALTH (Full-Width Balanced Layout) */}
      <div className="bg-white rounded-3xl border border-slate-100 shadow-xl shadow-slate-200/50 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-black text-slate-900 tracking-tight flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" /> SLA & On-Time Delivery Health
          </h3>
          <span className="text-[10px] font-black text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-100 uppercase">
            CEO Executive Metric
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
          <div className="bg-slate-900 rounded-2xl p-5 text-white flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">
                SYSTEM SLA COMPLIANCE
              </span>
              <div className="text-3xl font-black text-emerald-400">
                {slaHealth.sla_compliance_rate}%
              </div>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">
                {slaHealth.overdue_count === 0
                  ? 'All projects are currently within target SLA deadlines.'
                  : `${slaHealth.overdue_count} project(s) currently exceeding deadline.`}
              </p>
            </div>
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <TrendingUp className="w-7 h-7 text-emerald-400" />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex flex-col justify-center">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">ON-TIME DONE</span>
              <span className="text-2xl font-black text-slate-900 mt-1">{slaHealth.on_time_count}</span>
            </div>
            <div className="p-4 bg-blue-50/60 rounded-2xl border border-blue-100 flex flex-col justify-center">
              <span className="text-[10px] font-bold text-blue-600 uppercase block">PROCESSING</span>
              <span className="text-2xl font-black text-blue-700 mt-1">{slaHealth.active_count}</span>
            </div>
            <div className={`p-4 rounded-2xl border flex flex-col justify-center ${slaHealth.overdue_count > 0 ? 'bg-rose-50 border-rose-200 text-rose-700' : 'bg-slate-50 border-slate-100 text-slate-400'}`}>
              <span className="text-[10px] font-bold uppercase block">OVERDUE</span>
              <span className="text-2xl font-black mt-1">{slaHealth.overdue_count}</span>
            </div>
          </div>
        </div>
      </div>

      {/* DRILL-DEEP INTERACTIVE MODAL */}
      {drillModalOpen && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 max-w-4xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="p-6 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-black text-purple-400 uppercase tracking-widest block">
                    DRILL-DEEP INTELLIGENCE VIEW
                  </span>
                  {drillClientFilter !== 'all' && (
                    <span className="bg-purple-600 text-white text-[10px] font-extrabold px-2.5 py-0.5 rounded-full flex items-center gap-1">
                      Client: {drillClientFilter}
                      <button
                        onClick={() => {
                          setDrillClientFilter('all');
                          setDrillClientProfile(null);
                          setDrillTitle('All Projects');
                          fetchDrillProjects(drillUnitFilter, drillStatusFilter, drillSearch, 'all', drillScopeFilter, drillOrgFilter);
                        }}
                        className="hover:text-purple-200 font-black ml-1 text-xs"
                        title="Clear Client Filter"
                      >
                        ✕
                      </button>
                    </span>
                  )}
                  {drillOrgFilter && (
                    <span className="bg-indigo-600 text-white text-[10px] font-extrabold px-2.5 py-0.5 rounded-full flex items-center gap-1">
                      Org: {drillOrgFilter.department || drillOrgFilter.division || drillOrgFilter.company}
                      <button
                        onClick={() => {
                          setDrillOrgFilter(null);
                          setDrillTitle('All Projects');
                          fetchDrillProjects(drillUnitFilter, drillStatusFilter, drillSearch, drillClientFilter, drillScopeFilter, null);
                        }}
                        className="hover:text-indigo-200 font-black ml-1 text-xs"
                        title="Clear Organization Filter"
                      >
                        ✕
                      </button>
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-black text-white mt-0.5">{drillTitle}</h3>
              </div>
              <button
                onClick={() => setDrillModalOpen(false)}
                className="w-9 h-9 rounded-2xl bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Client Executive Profile Card */}
            {drillClientProfile && drillClientFilter !== 'all' && (
              <div className="mx-6 mt-4 p-4 rounded-2xl bg-gradient-to-r from-purple-900 via-indigo-900 to-slate-900 text-white shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-purple-700/40 shrink-0">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-purple-500/20 border border-purple-400/30 flex items-center justify-center font-black text-lg text-purple-300 shrink-0 shadow-inner">
                    {drillClientProfile.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-black text-white tracking-tight">{drillClientProfile.name}</h4>
                      <span className="text-[10px] font-extrabold text-purple-300 bg-purple-500/20 px-2.5 py-0.5 rounded-md border border-purple-400/20">
                        {drillClientProfile.role || 'Client'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-purple-200/80 font-medium mt-1">
                      <span className="flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-purple-400" /> {drillClientProfile.email}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-purple-400" /> {drillClientProfile.company}
                      </span>
                      {drillClientProfile.phone && drillClientProfile.phone !== 'Not specified' && (
                        <span className="flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-purple-400" /> {drillClientProfile.phone}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-4 border-t sm:border-t-0 sm:border-l border-purple-700/50 pt-2.5 sm:pt-0 sm:pl-5 shrink-0">
                  <div className="text-left sm:text-center">
                    <span className="text-[10px] font-bold text-purple-300/70 uppercase block tracking-wider">TOTAL CLIENT PROJECTS</span>
                    <span className="text-lg font-black text-white">{drillProjects.length}</span>
                  </div>
                </div>
              </div>
            )}

            {/* Organization Executive Breadcrumb Banner inside Drill-Deep Modal */}
            {drillOrgFilter && (
              <div className="mx-6 mt-4 p-4 rounded-2xl bg-gradient-to-r from-[#090d16] via-[#111827] to-[#312e81] text-white shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-indigo-500/30 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-indigo-500/25 border border-indigo-400/30 flex items-center justify-center text-indigo-200 shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-black text-white truncate">
                      {drillOrgFilter.department || drillOrgFilter.division || drillOrgFilter.company}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-indigo-200 font-semibold mt-0.5">
                      {drillOrgFilter.company && <span>{drillOrgFilter.company}</span>}
                      {drillOrgFilter.sector && (
                        <>
                          <ChevronRight className="w-3 h-3 text-indigo-400 shrink-0" />
                          <span>{drillOrgFilter.sector}</span>
                        </>
                      )}
                      {drillOrgFilter.division && (
                        <>
                          <ChevronRight className="w-3 h-3 text-indigo-400 shrink-0" />
                          <span>{drillOrgFilter.division}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                <div className="text-left sm:text-right border-t sm:border-t-0 sm:border-l border-white/15 pt-2 sm:pt-0 sm:pl-4 shrink-0">
                  <span className="text-[9.5px] font-bold text-indigo-300 uppercase block tracking-wider">MATCHED PROJECTS</span>
                  <span className="text-lg font-black text-white">{drillProjects.length}</span>
                </div>
              </div>
            )}

            {/* Filter Bar */}
            <div className="p-4 bg-slate-50 border-b border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  placeholder="Search ticket, title, client..."
                  value={drillSearch}
                  onChange={(e) => {
                    setDrillSearch(e.target.value);
                    fetchDrillProjects(drillUnitFilter, drillStatusFilter, e.target.value, drillClientFilter, drillScopeFilter);
                  }}
                  className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs font-medium focus:border-purple-600 focus:outline-none"
                />
              </div>

              <div>
                <select
                  value={drillUnitFilter}
                  onChange={(e) => {
                    setDrillUnitFilter(e.target.value);
                    fetchDrillProjects(e.target.value, drillStatusFilter, drillSearch, drillClientFilter, drillScopeFilter);
                  }}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 focus:border-purple-600 focus:outline-none"
                >
                  <option value="all">All Service Units</option>
                  {units.map((u) => (
                    <option key={u.unit_id} value={u.unit_name}>{formatUnitDisplayName(u.unit_name)}</option>
                  ))}
                </select>
              </div>

              <div>
                <select
                  value={drillStatusFilter}
                  onChange={(e) => {
                    setDrillStatusFilter(e.target.value);
                    fetchDrillProjects(drillUnitFilter, e.target.value, drillSearch, drillClientFilter, drillScopeFilter);
                  }}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 focus:border-purple-600 focus:outline-none"
                >
                  <option value="all">All Statuses</option>
                  <option value="completed">Completed</option>
                  <option value="active">Active Staff Processing</option>
                  <option value="pending">Pending Approval</option>
                  <option value="on_hold">Pending / On Hold</option>
                  <option value="cancelled">Cancel / Rejected</option>
                </select>
              </div>

              <div>
                <select
                  value={drillScopeFilter}
                  onChange={(e) => {
                    const val = e.target.value as 'all' | 'single' | 'multi';
                    setDrillScopeFilter(val);
                    fetchDrillProjects(drillUnitFilter, drillStatusFilter, drillSearch, drillClientFilter, val);
                  }}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 focus:border-purple-600 focus:outline-none"
                >
                  <option value="all">All Project Types</option>
                  <option value="single">Single-Unit Only</option>
                  <option value="multi">Multi-Unit Collaboration</option>
                </select>
              </div>
            </div>

            {/* Drill Deep Content List */}
            <div className="flex-1 overflow-y-auto p-6 space-y-3">
              {drillLoading ? (
                <div className="py-12 text-center">
                  <div className="loading loading-spinner loading-md text-purple-600"></div>
                </div>
              ) : drillProjects.length > 0 ? (
                drillProjects.map((p) => (
                  <div
                    key={p.id}
                    className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs hover:shadow-md transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-black text-purple-600 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-100">
                          #{p.ticket_no}
                        </span>
                        <span className="text-xs font-bold text-slate-400">{formatUnitDisplayName(p.unit_name)}</span>
                        {p.is_multi_unit && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">
                            Multi-Unit
                          </span>
                        )}
                        {getStatusBadge(p.status, p.ticket_no?.startsWith('IU') || p.additional_data?.is_inter_unit)}
                      </div>
                      <h4 className="text-sm font-extrabold text-slate-900">{p.title}</h4>
                      <div className="text-xs text-slate-500 font-medium">
                        Client: <span className="font-bold text-slate-700">{p.client_name}</span> ({p.client_email})
                      </div>
                      {Boolean(p.additional_data?.client_company || p.additional_data?.client_department) && (
                        <div className="text-[11px] font-semibold text-indigo-700 flex items-center gap-1 flex-wrap pt-0.5">
                          <Building2 className="w-3 h-3 shrink-0" />
                          <span>{p.additional_data?.client_company}</span>
                          {p.additional_data?.client_division && (
                            <>
                              <ChevronRight className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                              <span className="text-slate-600">{p.additional_data?.client_division}</span>
                            </>
                          )}
                          {p.additional_data?.client_department && (
                            <>
                              <ChevronRight className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                              <span className="font-extrabold text-blue-700">{p.additional_data?.client_department}</span>
                            </>
                          )}
                        </div>
                      )}
                      {p.assigned_staff_names && p.assigned_staff_names.length > 0 && (
                        <div className="text-[11px] font-semibold text-blue-600 flex items-center gap-1 pt-0.5">
                          <Users className="w-3 h-3" /> Staff: {p.assigned_staff_names.join(', ')}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right text-[11px] font-semibold text-slate-400 hidden sm:block">
                        <div>Start: {p.start_date || '-'}</div>
                        <div>Deadline: {p.deadline || '-'}</div>
                      </div>

                      <Link
                        to={`/portal/job-requests/${p.id}`}
                        target="_blank"
                        className="btn btn-xs bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-[10px] rounded-xl px-3 py-1.5 gap-1 uppercase"
                      >
                        <Eye className="w-3 h-3" /> View Project
                      </Link>
                    </div>
                  </div>
                ))
              ) : (
                <div className="py-12 text-center text-slate-400 italic text-xs">
                  No projects match your drill-deep filter criteria.
                </div>
              )}
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200/80 flex items-center justify-between text-xs font-bold text-slate-500">
              <span>Showing {drillProjects.length} projects</span>
              <button
                onClick={() => setDrillModalOpen(false)}
                className="btn btn-xs bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold rounded-lg px-4"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
