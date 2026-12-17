import React, { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toPng } from 'html-to-image';
import {
  Maximize2,
  Minimize2,
  Download,
  Layers,
  Calendar,
  CheckCircle2,
  Clock,
  AlertCircle,
  Loader2,
  Lock,
  ExternalLink,
} from 'lucide-react';

interface GanttJob {
  id: number;
  ticket_no: string;
  title: string;
  description?: string | null;
  unit: string;
  unit_id?: number | null;
  department_id?: number | null;
  department_name?: string | null;
  status: string;
  start_date?: string | null;
  deadline?: string | null;
  created_at?: string | null;
  can_view?: boolean;
  restricted_label?: string;
}

interface MegaProjectGanttChartProps {
  project: {
    id: number;
    code: string;
    title: string;
    status: string;
    start_date: string | null;
    target_deadline: string | null;
    progress_percent: number;
    jobs: GanttJob[];
  };
  canOpenDeliverable: (job: any) => boolean;
}

const DAY_MS = 86400000;

function parseIsoDay(val?: string | null): Date | null {
  if (!val) return null;
  const clean = String(val).trim().split('T')[0].split(' ')[0];
  const parts = clean.split('-').map(Number);
  if (parts.length === 3 && !parts.some(isNaN)) {
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }
  const d = new Date(val);
  if (isNaN(d.getTime())) return null;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function formatShortDate(d: Date | null): string {
  if (!d) return '-';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatFullDate(d: Date | null): string {
  if (!d) return '-';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function getDepartmentVisualTheme(deptName: string): {
  leftBar: string;
  groupBg: string;
  dot: string;
} {
  const d = (deptName || '').toLowerCase();
  if (d.includes('comm')) {
    return {
      leftBar: 'border-l-4 border-l-emerald-500',
      groupBg: 'bg-emerald-50/80 text-emerald-900',
      dot: 'bg-emerald-500',
    };
  }
  if (d.includes('design') || d.includes('identity') || d.includes('creative') || d.includes('cdi')) {
    return {
      leftBar: 'border-l-4 border-l-indigo-500',
      groupBg: 'bg-indigo-50/80 text-indigo-900',
      dot: 'bg-indigo-500',
    };
  }
  if (d.includes('tech') || d.includes('digital') || d.includes('it')) {
    return {
      leftBar: 'border-l-4 border-l-sky-500',
      groupBg: 'bg-sky-50/80 text-sky-900',
      dot: 'bg-sky-500',
    };
  }
  if (d.includes('event') || d.includes('ops') || d.includes('operation')) {
    return {
      leftBar: 'border-l-4 border-l-purple-500',
      groupBg: 'bg-purple-50/80 text-purple-900',
      dot: 'bg-purple-500',
    };
  }
  return {
    leftBar: 'border-l-4 border-l-amber-500',
    groupBg: 'bg-amber-50/80 text-amber-900',
    dot: 'bg-amber-500',
  };
}

function getUnitBadgeColor(unitName: string): string {
  const u = (unitName || '').toLowerCase();
  if (u.includes('social')) return 'bg-emerald-100 text-emerald-800 border-emerald-200/80';
  if (u.includes('digital') || u.includes('graphic') || u.includes('design')) return 'bg-blue-100 text-blue-800 border-blue-200/80';
  if (u.includes('content') || u.includes('pr') || u.includes('media') || u.includes('writer')) return 'bg-sky-100 text-sky-800 border-sky-200/80';
  if (u.includes('event') || u.includes('corporate')) return 'bg-purple-100 text-purple-800 border-purple-200/80';
  if (u.includes('3d') || u.includes('video') || u.includes('model')) return 'bg-amber-100 text-amber-800 border-amber-200/80';
  if (u.includes('web') || u.includes('tech')) return 'bg-indigo-100 text-indigo-800 border-indigo-200/80';
  return 'bg-slate-100 text-slate-700 border-slate-200/80';
}

function getBarColorClass(status: string, isOverdue: boolean): string {
  if (status === 'completed') return 'bg-emerald-500 hover:bg-emerald-600';
  if (status === 'cancelled' || status === 'rejected') return 'bg-slate-400 hover:bg-slate-500';
  if (isOverdue) return 'bg-rose-500 hover:bg-rose-600';
  if (status === 'on_hold' || status === 'manager_approval') return 'bg-amber-400 hover:bg-amber-500 text-amber-950';
  return 'bg-indigo-500 hover:bg-indigo-600';
}

function getStatusLabel(status: string, isOverdue: boolean): string {
  if (status === 'completed') return 'Completed';
  if (status === 'cancelled') return 'Cancelled';
  if (status === 'rejected') return 'Rejected';
  if (isOverdue) return 'Overdue';
  if (status === 'on_hold') return 'On Hold';
  if (status === 'manager_approval') return 'Pending Approval';
  return 'In Progress';
}

export const MegaProjectGanttChart: React.FC<MegaProjectGanttChartProps> = ({
  project,
  canOpenDeliverable,
}) => {
  const navigate = useNavigate();
  const chartExportRef = useRef<HTMLDivElement>(null);

  const [groupMode, setGroupMode] = useState<'department' | 'deadline'>('department');
  const [scaleMode, setScaleMode] = useState<'fit' | 'detailed'>('fit');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [hoveredItem, setHoveredItem] = useState<{
    title: string;
    ticketNo: string;
    unit: string;
    statusLabel: string;
    startText: string;
    endText: string;
    durationDays: number | null;
    canOpen: boolean;
    restrictedLabel?: string;
    isMaster?: boolean;
    x: number;
    y: number;
  } | null>(null);

  const today = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);

  const masterStart = useMemo(() => parseIsoDay(project.start_date), [project.start_date]);
  const masterEnd = useMemo(() => parseIsoDay(project.target_deadline), [project.target_deadline]);

  // Normalize all jobs with computed start/end dates
  const normalizedJobs = useMemo(() => {
    const items = (project.jobs || []).map((job) => {
      const rawStart = parseIsoDay(job.start_date);
      const rawEnd = parseIsoDay(job.deadline);
      const fallbackStart = parseIsoDay(job.created_at) || masterStart;

      const start = rawStart || (rawEnd ? fallbackStart || rawEnd : null);
      const end = rawEnd || start;

      const safeStart = start && end && start > end ? end : start;
      const safeEnd = start && end && start > end ? start : end;

      const isOverdue = Boolean(
        safeEnd &&
          safeEnd.getTime() < today.getTime() &&
          !['completed', 'cancelled', 'rejected'].includes(job.status)
      );

      const durationDays =
        safeStart && safeEnd
          ? Math.max(1, Math.round((safeEnd.getTime() - safeStart.getTime()) / DAY_MS) + 1)
          : null;

      return {
        ...job,
        _department: job.department_name || 'General Department',
        _start: safeStart,
        _end: safeEnd,
        _isOverdue: isOverdue,
        _durationDays: durationDays,
        _canOpen: canOpenDeliverable(job),
      };
    });

    if (groupMode === 'department') {
      // Pin departments containing jobs accessible to the current user/manager to the top
      const accessibleDepts = new Set(items.filter((i) => i._canOpen).map((i) => i._department));
      return items.sort((a, b) => {
        const aMine = accessibleDepts.has(a._department) ? 0 : 1;
        const bMine = accessibleDepts.has(b._department) ? 0 : 1;
        if (aMine !== bMine) return aMine - bMine;
        const dCmp = a._department.localeCompare(b._department);
        if (dCmp !== 0) return dCmp;
        const uCmp = (a.unit || '').localeCompare(b.unit || '');
        if (uCmp !== 0) return uCmp;
        const aEnd = a._end ? a._end.getTime() : Number.MAX_SAFE_INTEGER;
        const bEnd = b._end ? b._end.getTime() : Number.MAX_SAFE_INTEGER;
        return aEnd - bEnd;
      });
    }

    return items.sort((a, b) => {
      const aEnd = a._end ? a._end.getTime() : Number.MAX_SAFE_INTEGER;
      const bEnd = b._end ? b._end.getTime() : Number.MAX_SAFE_INTEGER;
      if (aEnd !== bEnd) return aEnd - bEnd;
      return (a.unit || '').localeCompare(b.unit || '');
    });
  }, [project.jobs, masterStart, today, groupMode, canOpenDeliverable]);

  // Compute timeline window (month-aligned for clean header columns)
  const timeline = useMemo(() => {
    const allDates: Date[] = [];
    if (masterStart) allDates.push(masterStart);
    if (masterEnd) allDates.push(masterEnd);
    normalizedJobs.forEach((j) => {
      if (j._start) allDates.push(j._start);
      if (j._end) allDates.push(j._end);
    });
    if (allDates.length === 0) {
      allDates.push(today);
    }

    let minMs = Math.min(...allDates.map((d) => d.getTime()));
    let maxMs = Math.max(...allDates.map((d) => d.getTime()));

    // Pad at least 3 days on each end, then snap to month boundaries for clean columns
    const minDate = new Date(minMs - 3 * DAY_MS);
    const maxDate = new Date(maxMs + 5 * DAY_MS);

    const rangeStart = new Date(minDate.getFullYear(), minDate.getMonth(), 1);
    const rangeEnd = new Date(maxDate.getFullYear(), maxDate.getMonth() + 1, 0); // last day of end month

    const totalMs = Math.max(DAY_MS, rangeEnd.getTime() - rangeStart.getTime() + DAY_MS);

    // Generate month columns
    const months: Array<{ label: string; startMs: number; endMs: number; widthPct: number }> = [];
    const cursor = new Date(rangeStart.getFullYear(), rangeStart.getMonth(), 1);
    while (cursor <= rangeEnd) {
      const mStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
      const mEnd = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
      const spanMs = mEnd.getTime() - mStart.getTime() + DAY_MS;
      months.push({
        label: mStart.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
        startMs: mStart.getTime(),
        endMs: mEnd.getTime(),
        widthPct: (spanMs / totalMs) * 100,
      });
      cursor.setMonth(cursor.getMonth() + 1);
    }

    const toPct = (d: Date) => {
      const pct = ((d.getTime() - rangeStart.getTime()) / totalMs) * 100;
      return Math.max(0, Math.min(100, pct));
    };

    const getBarGeometry = (start: Date | null, end: Date | null) => {
      if (!start || !end) return null;
      const leftPct = toPct(start);
      const rightEdgeMs = end.getTime() + DAY_MS;
      const rightPct = Math.max(0, Math.min(100, ((rightEdgeMs - rangeStart.getTime()) / totalMs) * 100));
      const widthPct = Math.max(1.5, rightPct - leftPct);
      return { leftPct, widthPct };
    };

    const todayInRange = today.getTime() >= rangeStart.getTime() && today.getTime() <= rangeEnd.getTime() + DAY_MS;
    const todayPct = todayInRange ? toPct(today) : null;

    return { months, getBarGeometry, todayPct };
  }, [masterStart, masterEnd, normalizedJobs, today]);

  const handleExportPng = async () => {
    if (!chartExportRef.current) return;
    setExporting(true);
    setHoveredItem(null);
    try {
      const dataUrl = await toPng(chartExportRef.current, {
        backgroundColor: '#ffffff',
        pixelRatio: 2,
      });
      const link = document.createElement('a');
      link.download = `Gantt-${project.code}-${new Date().toISOString().slice(0, 10)}.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('Failed to export Gantt PNG:', err);
      alert('Failed to export Gantt chart image.');
    } finally {
      setExporting(false);
    }
  };

  const masterGeom = timeline.getBarGeometry(masterStart, masterEnd);
  const masterDuration =
    masterStart && masterEnd
      ? Math.max(1, Math.round((masterEnd.getTime() - masterStart.getTime()) / DAY_MS) + 1)
      : null;

  const minTimelineWidth =
    scaleMode === 'detailed' ? `${Math.max(820, timeline.months.length * 220)}px` : '680px';

  const renderChartContent = (inModal = false) => (
    <div className="space-y-3">
      {/* Toolbar: Legend & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-slate-50/90 border border-slate-200/70 rounded-2xl px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-semibold text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            Completed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
            In Progress
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
            Overdue
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
            Pending / On Hold
          </span>
          {timeline.todayPct !== null && (
            <span className="inline-flex items-center gap-1.5 text-rose-600 font-bold">
              <span className="w-0.5 h-3.5 bg-rose-500 inline-block rounded-full" />
              Today ({formatShortDate(today)})
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Group / Sort Toggle */}
          <div className="inline-flex items-center bg-white p-0.5 rounded-xl border border-slate-200 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setGroupMode('department')}
              className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1 ${
                groupMode === 'department' ? 'bg-indigo-600 text-white shadow-2xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Layers className="w-3 h-3" /> By Department
            </button>
            <button
              type="button"
              onClick={() => setGroupMode('deadline')}
              className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1 ${
                groupMode === 'deadline' ? 'bg-indigo-600 text-white shadow-2xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Calendar className="w-3 h-3" /> By Deadline
            </button>
          </div>

          {/* Fit vs Detailed Scroll */}
          <div className="inline-flex items-center bg-white p-0.5 rounded-xl border border-slate-200 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setScaleMode('fit')}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                scaleMode === 'fit' ? 'bg-slate-800 text-white shadow-2xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Fit Screen
            </button>
            <button
              type="button"
              onClick={() => setScaleMode('detailed')}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                scaleMode === 'detailed' ? 'bg-slate-800 text-white shadow-2xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Detailed
            </button>
          </div>

          {/* Export PNG */}
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportPng}
            className="btn btn-xs bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl font-bold normal-case gap-1 px-2.5 h-7"
            title="Download Gantt chart as PNG for presentation slides"
          >
            {exporting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
            <span>PNG</span>
          </button>

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={() => setIsFullscreen(!inModal)}
            className="btn btn-xs bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-xl font-bold normal-case gap-1 px-2.5 h-7"
            title={inModal ? 'Exit Fullscreen' : 'Open Fullscreen Gantt View'}
          >
            {inModal ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            <span>{inModal ? 'Close' : 'Fullscreen'}</span>
          </button>
        </div>
      </div>

      {/* Main Exportable Gantt Canvas */}
      <div
        ref={chartExportRef}
        className="rounded-2xl border border-slate-200/80 bg-white overflow-hidden shadow-2xs"
      >
        <div className="overflow-x-auto">
          <div style={{ minWidth: minTimelineWidth }}>
            {/* Month Header Axis */}
            <div className="grid grid-cols-[240px_1fr] border-b border-slate-200 bg-slate-50/80 text-[11px] font-black text-slate-500 uppercase tracking-wider">
              <div className="px-4 py-2.5 border-r border-slate-200 sticky left-0 z-20 bg-slate-50">
                Deliverable &amp; Unit
              </div>
              <div className="flex relative">
                {timeline.months.map((m, idx) => (
                  <div
                    key={idx}
                    style={{ width: `${m.widthPct}%` }}
                    className="px-2.5 py-2.5 border-r border-slate-200/70 last:border-r-0 truncate"
                  >
                    {m.label}
                  </div>
                ))}
              </div>
            </div>

            {/* Rows + Vertical Today Line */}
            <div className="relative divide-y divide-slate-100 text-xs">
              {/* Vertical TODAY Marker Line */}
              {timeline.todayPct !== null && (
                <div className="pointer-events-none absolute top-0 bottom-0 left-[240px] right-0 z-10">
                  <div
                    className="absolute top-0 bottom-0 border-l-2 border-dashed border-rose-500/80"
                    style={{ left: `${timeline.todayPct}%` }}
                  >
                    <span className="absolute top-0.5 -translate-x-1/2 px-1.5 py-0.5 rounded-md bg-rose-500 text-white text-[9px] font-black leading-none shadow-xs">
                      TODAY
                    </span>
                  </div>
                </div>
              )}

              {/* Master Mega Project Row */}
              <div className="grid grid-cols-[240px_1fr] bg-indigo-50/50 items-center">
                <div className="px-4 py-2.5 border-r border-slate-200 sticky left-0 z-10 bg-indigo-50/95">
                  <div className="font-black text-indigo-950 truncate" title={project.title}>
                    #{project.code} · Master Timeline
                  </div>
                  <div className="text-[10px] font-bold text-indigo-600 mt-0.5">
                    {formatShortDate(masterStart)} → {formatShortDate(masterEnd)}
                    {masterDuration ? ` (${masterDuration}d)` : ''}
                  </div>
                </div>
                <div className="relative h-12 flex items-center">
                  {/* Subtle month grid columns */}
                  <div className="absolute inset-0 flex pointer-events-none">
                    {timeline.months.map((m, idx) => (
                      <div
                        key={idx}
                        style={{ width: `${m.widthPct}%` }}
                        className="border-r border-slate-200/40 last:border-r-0 h-full"
                      />
                    ))}
                  </div>
                  {masterGeom ? (
                    <div
                      onMouseEnter={(e) =>
                        setHoveredItem({
                          title: project.title,
                          ticketNo: `#${project.code}`,
                          unit: 'Mega Project Master Timeline',
                          statusLabel: `${project.progress_percent}% Completed`,
                          startText: formatFullDate(masterStart),
                          endText: formatFullDate(masterEnd),
                          durationDays: masterDuration,
                          canOpen: false,
                          isMaster: true,
                          x: e.clientX,
                          y: e.clientY,
                        })
                      }
                      onMouseMove={(e) =>
                        setHoveredItem((prev) => (prev ? { ...prev, x: e.clientX, y: e.clientY } : null))
                      }
                      onMouseLeave={() => setHoveredItem(null)}
                      style={{
                        left: `${masterGeom.leftPct}%`,
                        width: `${masterGeom.widthPct}%`,
                      }}
                      className="absolute z-10 h-6 rounded-full bg-gradient-to-r from-indigo-700 via-blue-600 to-violet-600 text-white px-3 flex items-center justify-between text-[10px] font-extrabold shadow-sm cursor-default overflow-hidden"
                    >
                      {project.status !== 'completed' && project.status !== 'cancelled' && (
                        <span className="master-timeline-particles pointer-events-none absolute inset-0 rounded-full opacity-90" />
                      )}
                      <span className="relative z-10 truncate">
                        {formatShortDate(masterStart)} → {formatShortDate(masterEnd)}
                      </span>
                      {masterGeom.widthPct > 18 && (
                        <span className="relative z-10 shrink-0 ml-2 bg-white/20 px-1.5 py-0.5 rounded-full text-[9px] backdrop-blur-[2px]">
                          {project.progress_percent}%
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="relative z-10 ml-3 text-[10px] italic text-slate-400">
                      Master timeline dates not set
                    </span>
                  )}
                </div>
              </div>

              {/* Deliverable Rows (with Department Group Headers in By Department mode + Left Department Color Strip) */}
              {normalizedJobs.map((job, jobIdx) => {
                const geom = timeline.getBarGeometry(job._start, job._end);
                const barColor = getBarColorClass(job.status, job._isOverdue);
                const statusLabel = getStatusLabel(job.status, job._isOverdue);
                const deptTheme = getDepartmentVisualTheme(job._department);
                const unitBadge = getUnitBadgeColor(job.unit);

                const prevJob = jobIdx > 0 ? normalizedJobs[jobIdx - 1] : null;
                const showDeptGroupHeader = groupMode === 'department' && (!prevJob || prevJob._department !== job._department);
                const deptGroupJobs = showDeptGroupHeader
                  ? normalizedJobs.filter((j) => j._department === job._department)
                  : [];
                const deptGroupDone = showDeptGroupHeader
                  ? deptGroupJobs.filter((j) => j.status === 'completed').length
                  : 0;

                const openJob = () => {
                  if (job._canOpen) {
                    setHoveredItem(null);
                    setIsFullscreen(false);
                    navigate(`/portal/job-requests/${job.id}`);
                  }
                };

                const showTooltip = (e: React.MouseEvent) => {
                  setHoveredItem({
                    title: job.title,
                    ticketNo: `#${job.ticket_no}`,
                    unit: `${job.unit} (${job._department})`,
                    statusLabel,
                    startText: formatFullDate(job._start),
                    endText: formatFullDate(job._end),
                    durationDays: job._durationDays,
                    canOpen: job._canOpen,
                    restrictedLabel: job.restricted_label,
                    x: e.clientX,
                    y: e.clientY,
                  });
                };

                return (
                  <React.Fragment key={job.id}>
                    {showDeptGroupHeader && (
                      <div className={`grid grid-cols-[240px_1fr] items-center ${deptTheme.groupBg} ${deptTheme.leftBar}`}>
                        <div className="px-3.5 py-1.5 border-r border-slate-200/80 sticky left-0 z-10 bg-inherit flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[10.5px] font-black uppercase tracking-wider truncate" title={job._department}>
                            <span className={`w-2 h-2 rounded-full shrink-0 ${deptTheme.dot}`} />
                            <span className="truncate">{job._department}</span>
                          </span>
                          <span className="text-[10px] font-extrabold opacity-75 shrink-0 font-mono">
                            {deptGroupDone}/{deptGroupJobs.length}
                          </span>
                        </div>
                        <div className="h-7 relative">
                          <div className="absolute inset-0 flex pointer-events-none">
                            {timeline.months.map((m, idx) => (
                              <div
                                key={idx}
                                style={{ width: `${m.widthPct}%` }}
                                className="border-r border-slate-200/40 last:border-r-0 h-full"
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-[240px_1fr] items-center hover:bg-slate-50/90 transition-colors">
                      {/* Left Sticky Label Column with Department Color Strip */}
                      <div className={`px-3.5 py-2 border-r border-slate-200 sticky left-0 z-10 bg-white ${deptTheme.leftBar}`}>
                        <button
                          type="button"
                          onClick={openJob}
                          disabled={!job._canOpen}
                          className={`text-left w-full block ${
                            job._canOpen ? 'cursor-pointer group' : 'cursor-default'
                          }`}
                          title={job.title}
                        >
                          <div
                            className={`font-bold text-slate-800 truncate text-xs flex items-center gap-1 ${
                              job._canOpen ? 'group-hover:text-indigo-600 transition-colors' : ''
                            }`}
                          >
                            <span className="truncate">{job.title}</span>
                            {!job._canOpen && <Lock className="w-2.5 h-2.5 text-slate-300 shrink-0" />}
                          </div>
                          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                            <span
                              className={`px-1.5 py-0.5 rounded-md border text-[9.5px] font-extrabold leading-none ${unitBadge}`}
                            >
                              {job.unit}
                            </span>
                            <span className="text-[10px] font-mono font-bold text-slate-400">
                              #{job.ticket_no}
                            </span>
                          </div>
                        </button>
                      </div>

                      {/* Right Timeline Track */}
                      <div className="relative h-12 flex items-center">
                        {/* Month column dividers */}
                        <div className="absolute inset-0 flex pointer-events-none">
                          {timeline.months.map((m, idx) => (
                            <div
                              key={idx}
                              style={{ width: `${m.widthPct}%` }}
                              className="border-r border-slate-100 last:border-r-0 h-full"
                            />
                          ))}
                        </div>

                        {geom ? (
                          <button
                            type="button"
                            onClick={openJob}
                            onMouseEnter={showTooltip}
                            onMouseMove={(e) =>
                              setHoveredItem((prev) => (prev ? { ...prev, x: e.clientX, y: e.clientY } : null))
                            }
                            onMouseLeave={() => setHoveredItem(null)}
                            style={{
                              left: `${geom.leftPct}%`,
                              width: `${geom.widthPct}%`,
                            }}
                            className={`absolute z-10 h-6 rounded-lg px-2 flex items-center justify-between text-[10px] font-extrabold text-white shadow-2xs transition-all ${barColor} ${
                              job._canOpen
                                ? 'cursor-pointer hover:shadow-md hover:-translate-y-[1px] active:scale-[0.99]'
                                : 'cursor-default opacity-90'
                            }`}
                          >
                            <span className="truncate flex items-center gap-1">
                              {job.status === 'completed' && <CheckCircle2 className="w-3 h-3 shrink-0" />}
                              {job._isOverdue && <AlertCircle className="w-3 h-3 shrink-0" />}
                              {geom.widthPct >= 14
                                ? `${formatShortDate(job._start)} → ${formatShortDate(job._end)}`
                                : geom.widthPct >= 7
                                ? formatShortDate(job._end)
                                : ''}
                            </span>
                            {geom.widthPct >= 26 && (
                              <span className="shrink-0 ml-2 opacity-90 text-[9px] uppercase tracking-wider">
                                {statusLabel}
                              </span>
                            )}
                          </button>
                        ) : (
                          <span className="relative z-10 ml-3 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-400 text-[10px] font-bold">
                            <Clock className="w-3 h-3" /> Unscheduled
                          </span>
                        )}
                      </div>
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {renderChartContent(false)}

      {/* Floating Rollover Tooltip (Shows Full Project Title cleanly without cluttering bars) */}
      {hoveredItem && (
        <div
          className="fixed z-[120] pointer-events-none max-w-xs rounded-2xl bg-slate-900/95 backdrop-blur-md text-white p-3.5 shadow-2xl border border-white/15 space-y-1.5"
          style={{
            left: Math.min(window.innerWidth - 300, Math.max(12, hoveredItem.x + 14)),
            top: Math.max(12, hoveredItem.y - 120),
          }}
        >
          <div className="flex items-center justify-between gap-2 text-[10px] font-extrabold">
            <span className="font-mono text-indigo-300">{hoveredItem.ticketNo}</span>
            <span className="px-1.5 py-0.5 rounded-md bg-white/10 text-slate-200">
              {hoveredItem.statusLabel}
            </span>
          </div>
          <div className="text-xs font-extrabold text-white leading-snug">
            {hoveredItem.title}
          </div>
          <div className="text-[11px] font-semibold text-indigo-200">
            Unit: {hoveredItem.unit}
          </div>
          <div className="pt-1 border-t border-white/10 flex items-center justify-between gap-2 text-[10px] text-slate-300 font-medium">
            <span>
              {hoveredItem.startText} → {hoveredItem.endText}
            </span>
            {hoveredItem.durationDays && (
              <span className="font-mono font-bold text-white shrink-0">
                {hoveredItem.durationDays}d
              </span>
            )}
          </div>
          {!hoveredItem.isMaster && (
            <div className="text-[10px] font-bold pt-0.5 flex items-center gap-1">
              {hoveredItem.canOpen ? (
                <span className="text-emerald-300 inline-flex items-center gap-1">
                  <ExternalLink className="w-2.5 h-2.5" /> Click bar to open project
                </span>
              ) : (
                <span className="text-slate-400 inline-flex items-center gap-1">
                  <Lock className="w-2.5 h-2.5" /> View only ({hoveredItem.restrictedLabel || 'Restricted'})
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Fullscreen Presentation Modal */}
      {isFullscreen && (
        <div
          className="fixed inset-0 z-[100] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
          onClick={() => setIsFullscreen(false)}
        >
          <div
            className="bg-white rounded-3xl w-full max-w-[96vw] max-h-[92vh] overflow-y-auto p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-mono font-black text-indigo-600 uppercase">
                  #{project.code} · Executive Gantt View
                </span>
                <h3 className="text-lg font-black text-slate-900">{project.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsFullscreen(false)}
                className="btn btn-sm bg-slate-100 hover:bg-slate-200 text-slate-700 border-none rounded-xl font-bold"
              >
                Close Fullscreen
              </button>
            </div>
            {renderChartContent(true)}
          </div>
        </div>
      )}
    </>
  );
};
