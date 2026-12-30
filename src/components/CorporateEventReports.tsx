import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ReportsPage } from '../pages/ReportsPage';
import {
  BarChart3,
  Calendar,
  Download,
  FileText,
  User,
  Award,
  Sparkles,
  CheckCircle2,
  Clock,
  Info,
  Handshake,
  Crown,
  ChevronDown,
  ChevronUp,
  Printer,
  Eye,
  ExternalLink,
} from 'lucide-react';

interface CorporateEventReportsProps {
  jobs: any[];
  user: any;
  currentUnit: string;
  allUsers?: any[];
  unitFormSchema?: any[];
}

type QuarterFilter = 'all' | 'Q1' | 'Q2' | 'Q3' | 'Q4';
type StatusScope = 'all_active' | 'completed_only';

interface CategoryMetric {
  key: string;
  label: string;
  shortLabel: string;
  q: [number, number, number, number];
  total: number;
  // Optional Local / International split per quarter (used for Agreement / MOU)
  qLocal?: [number, number, number, number];
  qIntl?: [number, number, number, number];
  isCoreHeadline?: boolean;
  isSeparateRow?: boolean;
}

interface VipRecord {
  id: number;
  ticket_no: string;
  title: string;
  date: string;
  vipNames: string;
}

// Q3 2026 sample dataset matching the MIMOS Corporate Communications PDF brief
const SAMPLE_Q3_2026 = {
  uniqueActivities: 279,
  headlines: [
    { key: 'national', label: 'National-level events', shortLabel: 'National-level event', q: [3, 4, 5, 0] as [number, number, number, number] },
    { key: 'speaking', label: 'Speaking engagements', shortLabel: 'Speaking engagement', q: [13, 2, 7, 0] as [number, number, number, number] },
    { key: 'visit', label: 'Visits & meetings', shortLabel: 'Visit / Meeting', q: [24, 43, 36, 0] as [number, number, number, number] },
    { key: 'showcase', label: 'Showcases', shortLabel: 'Showcase', q: [1, 7, 6, 0] as [number, number, number, number] },
    { key: 'internal', label: 'Internal events', shortLabel: 'Internal event', q: [19, 28, 81, 0] as [number, number, number, number] },
  ],
  agreement: {
    key: 'agreement',
    label: 'Agreement / MOU',
    shortLabel: 'Agreement / MOU',
    q: [4, 11, 13, 0] as [number, number, number, number],
    qLocal: [3, 8, 9, 0] as [number, number, number, number],
    qIntl: [1, 3, 4, 0] as [number, number, number, number],
  },
  vipCount: 18,
  stakeholders: {
    industry: 40,
    government: 38,
    academia: 25,
  },
  geographic: {
    local: 69,
    international: 34,
  },
};

function parseStringList(val: any): string[] {
  if (!val) return [];
  if (Array.isArray(val)) {
    return val.map((v) => String(v || '').trim()).filter(Boolean);
  }
  if (typeof val === 'string') {
    return val
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function extractEventFields(job: any): Record<string, any> {
  const merged: Record<string, any> = {};
  let addData: any = job?.additional_data;
  if (typeof addData === 'string' && addData.trim()) {
    try {
      addData = JSON.parse(addData);
    } catch {
      addData = {};
    }
  }
  if (!addData || typeof addData !== 'object') return merged;

  const mergeObj = (obj: any) => {
    if (!obj || typeof obj !== 'object') return;
    for (const [k, v] of Object.entries(obj)) {
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        merged[k] = v;
        merged[k.toLowerCase().trim()] = v;
      }
    }
  };

  mergeObj(addData.custom_fields);

  // Check unit_scopes (PublicHome stores answers under unit_scopes[key].fields)
  if (addData.unit_scopes && typeof addData.unit_scopes === 'object') {
    for (const [key, val] of Object.entries<any>(addData.unit_scopes)) {
      const kLower = key.toLowerCase();
      const uLower = String(val?.unit || val?.service_name || '').toLowerCase();
      if (kLower.includes('event') || uLower.includes('event')) {
        mergeObj(val?.fields);
      }
    }
  }

  // Check selected_services array
  if (Array.isArray(addData.selected_services)) {
    for (const srv of addData.selected_services) {
      const sName = String(srv?.target_unit_name || srv?.name || '').toLowerCase();
      if (sName.includes('event')) {
        mergeObj(srv?.fields);
      }
    }
  }

  // Check unit_specifications
  if (addData.unit_specifications && typeof addData.unit_specifications === 'object') {
    for (const [key, val] of Object.entries<any>(addData.unit_specifications)) {
      if (key.toLowerCase().includes('event')) {
        mergeObj(val?.custom_answers);
        mergeObj(val?.fields);
      }
    }
  }

  return merged;
}

function getFieldValue(fields: Record<string, any>, exactKeys: string[], fuzzyTerms: string[] = []): any {
  for (const k of exactKeys) {
    if (fields[k] !== undefined) return fields[k];
    const kl = k.toLowerCase();
    if (fields[kl] !== undefined) return fields[kl];
  }
  for (const [k, v] of Object.entries(fields)) {
    const kl = k.toLowerCase();
    if (fuzzyTerms.some((term) => kl.includes(term))) {
      return v;
    }
  }
  return undefined;
}

function resolveEventDate(job: any, fields: Record<string, any>): Date | null {
  const candidates = [
    getFieldValue(fields, ['start_date', 'Start Date'], ['start_date', 'event date']),
    job?.start_date,
    job?.deadline,
    job?.created_at,
  ];
  for (const raw of candidates) {
    if (!raw) continue;
    const str = String(raw).trim();
    const d = new Date(str.length === 10 ? `${str}T00:00:00` : str);
    if (!isNaN(d.getTime())) return d;
  }
  return null;
}

interface DoughnutSlice {
  label: string;
  value: number;
  color: string;
}

const SimpleDoughnutChart: React.FC<{
  title: string;
  slices: DoughnutSlice[];
  emptyText?: string;
  baseLabel?: string;
  footnote?: string;
}> = ({ title, slices, emptyText = 'No data recorded yet', baseLabel, footnote }) => {
  const activeSlices = slices.filter((s) => s.value > 0);
  const total = activeSlices.reduce((sum, s) => sum + s.value, 0);

  const cx = 90;
  const cy = 90;
  const outerR = 80;
  const innerR = 50;
  const labelR = (outerR + innerR) / 2;

  const polar = (r: number, angleDeg: number) => {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad),
    };
  };

  const buildArcPath = (startDeg: number, endDeg: number) => {
    const largeArc = endDeg - startDeg > 180 ? 1 : 0;
    const p1 = polar(outerR, startDeg);
    const p2 = polar(outerR, endDeg);
    const p3 = polar(innerR, endDeg);
    const p4 = polar(innerR, startDeg);
    return [
      `M ${p1.x} ${p1.y}`,
      `A ${outerR} ${outerR} 0 ${largeArc} 1 ${p2.x} ${p2.y}`,
      `L ${p3.x} ${p3.y}`,
      `A ${innerR} ${innerR} 0 ${largeArc} 0 ${p4.x} ${p4.y}`,
      'Z',
    ].join(' ');
  };

  let currentAngle = 0;
  const arcItems = activeSlices.map((slice) => {
    const sweep = total > 0 ? (slice.value / total) * 360 : 0;
    const startDeg = currentAngle;
    const endDeg = currentAngle + sweep;
    const midDeg = startDeg + sweep / 2;
    const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0;
    currentAngle = endDeg;
    return {
      ...slice,
      startDeg,
      endDeg,
      midDeg,
      pct,
      labelPos: polar(labelR, midDeg),
    };
  });

  return (
    <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-5 sm:p-6 flex flex-col justify-between gap-4">
      <div>
        <div className="flex items-center justify-between gap-2 mb-4">
          <h4 className="text-sm font-black text-slate-900 tracking-tight">{title}</h4>
          {baseLabel && (
            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
              {baseLabel}
            </span>
          )}
        </div>

        {total === 0 ? (
          <div className="py-12 text-center text-xs font-semibold text-slate-400 bg-slate-50/70 rounded-2xl border border-dashed border-slate-200">
            {emptyText}
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row items-center gap-6">
            {/* Razor-sharp SVG Annular Path Doughnut */}
            <div className="relative w-44 h-44 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 180 180" className="w-full h-full">
                {arcItems.length === 1 ? (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={(outerR + innerR) / 2}
                    fill="none"
                    stroke={arcItems[0].color}
                    strokeWidth={outerR - innerR}
                  />
                ) : (
                  arcItems.map((arc) => (
                    <g key={arc.label}>
                      <path
                        d={buildArcPath(arc.startDeg, arc.endDeg)}
                        fill={arc.color}
                        stroke="#ffffff"
                        strokeWidth={1.5}
                        strokeLinejoin="round"
                      />
                      {arc.pct >= 12 && (
                        <text
                          x={arc.labelPos.x}
                          y={arc.labelPos.y}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fill="#ffffff"
                          fontSize="10"
                          fontWeight="800"
                        >
                          {arc.pct}%
                        </text>
                      )}
                    </g>
                  ))
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                <span className="text-2xl font-black text-slate-900 leading-none">{total}</span>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-1">Total</span>
              </div>
            </div>

            {/* Clean Legend & Breakdown Table */}
            <div className="flex-1 w-full space-y-2.5">
              {slices.map((slice) => {
                const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0;
                return (
                  <div
                    key={slice.label}
                    className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-slate-50/80 border border-slate-100"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: slice.color }}
                      />
                      <span className="text-xs font-bold text-slate-800 truncate">{slice.label}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-sm font-black text-slate-900">{slice.value}</span>
                      <span className="text-[11px] font-bold text-slate-500 bg-white px-2 py-0.5 rounded-md border border-slate-200/80 min-w-[42px] text-center">
                        {pct}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {footnote && (
        <p className="text-[11px] text-slate-500 font-medium flex items-start gap-1.5 pt-2 border-t border-slate-100">
          <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
          <span>{footnote}</span>
        </p>
      )}
    </div>
  );
};

export const CorporateEventReports: React.FC<CorporateEventReportsProps> = ({
  jobs,
  user,
  currentUnit,
  allUsers = [],
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'dashboard' | 'staff' | 'weekly'>('dashboard');
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [quarterFilter, setQuarterFilter] = useState<QuarterFilter>('all');
  const [statusScope, setStatusScope] = useState<StatusScope>('all_active');
  const [useSampleData, setUseSampleData] = useState<boolean>(false);
  const [showVipDrawer, setShowVipDrawer] = useState<boolean>(false);
  const [exportingPdfId, setExportingPdfId] = useState<string | null>(null);

  const handleExportSectionPdf = async (elementId: string, title: string) => {
    const elem = document.getElementById(elementId);
    if (!elem || exportingPdfId) return;

    setExportingPdfId(elementId);
    try {
      const [{ jsPDF }, { toPng }] = await Promise.all([
        import('jspdf'),
        import('html-to-image'),
      ]);

      const scrollChild = elem.querySelector('.overflow-x-auto') as HTMLElement | null;
      const captureWidth = Math.max(
        elem.offsetWidth,
        scrollChild ? scrollChild.scrollWidth + 32 : 0
      ) + 16;
      const captureHeight = Math.max(elem.scrollHeight, elem.offsetHeight) + 28;

      const captureOptions = {
        pixelRatio: 2,
        backgroundColor: '#ffffff',
        cacheBust: true,
        width: captureWidth,
        height: captureHeight,
        style: {
          overflow: 'visible',
          width: `${captureWidth - 16}px`,
          maxWidth: 'none',
          padding: '8px 8px 20px 8px',
          boxSizing: 'border-box',
        },
        filter: (node: HTMLElement) => {
          if (!(node instanceof HTMLElement)) return true;
          if (node.dataset?.pdfIgnore === 'true') return false;
          if (node.classList?.contains('no-print')) return false;
          if (node.tagName === 'BUTTON') return false;
          return true;
        },
      };

      let dataUrl: string;
      try {
        dataUrl = await toPng(elem, captureOptions);
      } catch {
        dataUrl = await toPng(elem, { ...captureOptions, skipFonts: true });
      }

      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = dataUrl;
      });

      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4',
      });

      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 12;

      pdf.setFontSize(13);
      pdf.setFont('helvetica', 'bold');
      pdf.setTextColor(15, 23, 42);
      pdf.text(`MIMOS Corporate Communications — ${title}`, margin, margin + 4);

      pdf.setFontSize(8.5);
      pdf.setFont('helvetica', 'normal');
      pdf.setTextColor(100, 116, 139);
      pdf.text(
        `Generated on ${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}${useSampleData ? ' (Sample Data Preview)' : ''}`,
        margin,
        margin + 9.5
      );

      const contentTop = margin + 14;
      const availWidth = pageWidth - margin * 2;
      const availHeight = pageHeight - contentTop - margin;
      const ratio = Math.min(availWidth / img.width, availHeight / img.height);
      const renderW = img.width * ratio;
      const renderH = img.height * ratio;

      pdf.addImage(dataUrl, 'PNG', margin, contentTop, renderW, renderH);

      const safeFilename = title.replace(/[^a-zA-Z0-9_-]+/g, '_');
      pdf.save(`${safeFilename}.pdf`);
    } catch (err) {
      console.error('Failed to export PDF:', err);
      alert('Failed to generate PDF. Please try again.');
    } finally {
      setExportingPdfId(null);
    }
  };

  // Determine available years from jobs (always include 2026)
  const availableYears = useMemo(() => {
    const set = new Set<number>([2026, new Date().getFullYear()]);
    for (const job of jobs) {
      const fields = extractEventFields(job);
      const d = resolveEventDate(job, fields);
      if (d) set.add(d.getFullYear());
    }
    return Array.from(set).sort((a, b) => b - a);
  }, [jobs]);

  // Filter live Corporate Event jobs by year, quarter, and status
  const liveAnalytics = useMemo(() => {
    const validJobs = (jobs || []).filter((j) => {
      const st = String(j?.status || '').toLowerCase();
      if (st === 'rejected' || st === 'cancelled') return false;
      if (statusScope === 'completed_only' && st !== 'completed') return false;
      return true;
    });

    const headlineDefs = [
      { key: 'national', label: 'National-level events', shortLabel: 'National-level event' },
      { key: 'speaking', label: 'Speaking engagements', shortLabel: 'Speaking engagement' },
      { key: 'visit', label: 'Visits & meetings', shortLabel: 'Visit / Meeting' },
      { key: 'showcase', label: 'Showcases', shortLabel: 'Showcase' },
      { key: 'internal', label: 'Internal events', shortLabel: 'Internal event' },
    ];

    const extraDefs = [
      { key: 'seminar', label: 'Seminars', shortLabel: 'Seminar' },
      { key: 'training', label: 'Training / Workshops', shortLabel: 'Training / Workshop' },
    ];

    const quarterlyBuckets: Record<string, [number, number, number, number]> = {};
    [...headlineDefs, ...extraDefs].forEach((d) => {
      quarterlyBuckets[d.key] = [0, 0, 0, 0];
    });
    const dynamicCategoryLabels: Record<string, string> = {};
    const agreementQ: [number, number, number, number] = [0, 0, 0, 0];
    const agreementQLocal: [number, number, number, number] = [0, 0, 0, 0];
    const agreementQIntl: [number, number, number, number] = [0, 0, 0, 0];

    const uniqueIdsYear = new Set<number>();
    const uniqueIdsFiltered = new Set<number>();
    const vipRecords: VipRecord[] = [];

    let stakeholderIndustry = 0;
    let stakeholderGovernment = 0;
    let stakeholderAcademia = 0;
    let geoLocal = 0;
    let geoInternational = 0;

    const quarterIdxFilter =
      quarterFilter === 'Q1' ? 0 : quarterFilter === 'Q2' ? 1 : quarterFilter === 'Q3' ? 2 : quarterFilter === 'Q4' ? 3 : -1;

    for (const job of validJobs) {
      const fields = extractEventFields(job);
      const dt = resolveEventDate(job, fields);
      if (!dt || dt.getFullYear() !== selectedYear) continue;

      const qIdx = Math.floor(dt.getMonth() / 3); // 0..3
      uniqueIdsYear.add(Number(job.id));

      const rawCategories = parseStringList(
        getFieldValue(fields, ['event_category', 'Event Category'], ['event_category', 'event category'])
      );
      const rawStakeholders = parseStringList(
        getFieldValue(fields, ['guest_category', 'Guest Category'], ['guest_category', 'guest category'])
      );
      const rawOrigins = parseStringList(
        getFieldValue(fields, ['guest_origin', 'Guest Origin'], ['guest_origin', 'guest origin'])
      );
      const rawVip = getFieldValue(
        fields,
        ['are_you_expecting_vip_s__to_attend_this_event_', 'External VIP(s) involved'],
        ['expecting_vip', 'external vip']
      );
      const rawVipNames = getFieldValue(
        fields,
        ['if_yes_please_state_the_name_s__of_vip_s_', 'If yes please state the name(s) of VIP(s)'],
        ['name_s__of_vip', 'name(s) of vip']
      );

      // Classify origin for this job
      let hasLocal = false;
      let hasIntl = false;
      for (const orig of rawOrigins) {
        const ol = orig.toLowerCase();
        if (ol.includes('international') || ol.includes('non-malaysian') || ol.includes('foreign')) {
          hasIntl = true;
        } else if (ol.includes('local') || ol.includes('malaysian')) {
          hasLocal = true;
        }
      }

      // Deduplicate category hits per job so a single job doesn't double-count the same bucket
      const matchedKeys = new Set<string>();
      for (const cat of rawCategories) {
        const cleanCat = cat.trim();
        if (!cleanCat) continue;
        const cl = cleanCat.toLowerCase();
        if (cl.includes('national') || cl.includes('launching')) matchedKeys.add('national');
        else if (cl.includes('speaking')) matchedKeys.add('speaking');
        else if (cl.includes('visit') || cl.includes('meeting')) matchedKeys.add('visit');
        else if (cl.includes('showcase') || cl.includes('exhibition')) matchedKeys.add('showcase');
        else if (cl.includes('internal')) matchedKeys.add('internal');
        else if (cl.includes('agreement') || cl.includes('mou') || cl.includes('moa')) matchedKeys.add('agreement');
        else if (cl.includes('seminar')) matchedKeys.add('seminar');
        else if (cl.includes('training') || cl.includes('workshop')) matchedKeys.add('training');
        else {
          const dynKey = `custom:${cl}`;
          if (!quarterlyBuckets[dynKey]) {
            quarterlyBuckets[dynKey] = [0, 0, 0, 0];
            dynamicCategoryLabels[dynKey] = cleanCat;
          }
          matchedKeys.add(dynKey);
        }
      }

      // Update quarterly table buckets (always full year for the Quarterly Performance Table)
      matchedKeys.forEach((k) => {
        if (k === 'agreement') {
          agreementQ[qIdx] += 1;
          if (hasLocal) agreementQLocal[qIdx] += 1;
          if (hasIntl) agreementQIntl[qIdx] += 1;
        } else if (quarterlyBuckets[k]) {
          quarterlyBuckets[k][qIdx] += 1;
        }
      });

      // Apply optional quarter filter for Headline Figures & Doughnuts
      if (quarterIdxFilter !== -1 && qIdx !== quarterIdxFilter) continue;

      uniqueIdsFiltered.add(Number(job.id));

      // Stakeholders
      const matchedStakeholders = new Set<string>();
      for (const st of rawStakeholders) {
        const sl = st.toLowerCase();
        if (sl.includes('industry')) matchedStakeholders.add('industry');
        if (sl.includes('government') || sl.includes('agency')) matchedStakeholders.add('government');
        if (sl.includes('academia') || sl.includes('university')) matchedStakeholders.add('academia');
      }
      if (matchedStakeholders.has('industry')) stakeholderIndustry += 1;
      if (matchedStakeholders.has('government')) stakeholderGovernment += 1;
      if (matchedStakeholders.has('academia')) stakeholderAcademia += 1;

      if (hasLocal) geoLocal += 1;
      if (hasIntl) geoInternational += 1;

      // VIP check (counted once per activity)
      const isVip = String(rawVip || '').toLowerCase().trim() === 'yes' || rawVip === true;
      if (isVip) {
        vipRecords.push({
          id: Number(job.id),
          ticket_no: job.ticket_no || `#${job.id}`,
          title: job.title || 'Untitled Event',
          date: dt.toISOString().slice(0, 10),
          vipNames: rawVipNames ? String(rawVipNames).trim() : '',
        });
      }
    }

    const pickCount = (q: [number, number, number, number]) =>
      quarterIdxFilter === -1 ? q[0] + q[1] + q[2] + q[3] : q[quarterIdxFilter];

    const headlineMetrics: CategoryMetric[] = headlineDefs.map((d) => ({
      ...d,
      q: quarterlyBuckets[d.key],
      total: pickCount(quarterlyBuckets[d.key]),
      isCoreHeadline: true,
    }));

    const dynamicDefs = Object.entries(dynamicCategoryLabels).map(([key, label]) => ({
      key,
      label,
      shortLabel: label,
    }));

    const extraMetrics: CategoryMetric[] = [...extraDefs, ...dynamicDefs]
      .map((d) => ({
        ...d,
        q: quarterlyBuckets[d.key],
        total: pickCount(quarterlyBuckets[d.key]),
        isCoreHeadline: false,
      }))
      .filter((m) => m.q[0] + m.q[1] + m.q[2] + m.q[3] > 0);

    const agreementMetric: CategoryMetric = {
      key: 'agreement',
      label: 'Agreement / MOU',
      shortLabel: 'Agreement / MOU',
      q: agreementQ,
      qLocal: agreementQLocal,
      qIntl: agreementQIntl,
      total: pickCount(agreementQ),
      isSeparateRow: true,
    };

    const agreementLocalTotal = pickCount(agreementQLocal);
    const agreementIntlTotal = pickCount(agreementQIntl);

    return {
      uniqueActivitiesYear: uniqueIdsYear.size,
      uniqueActivitiesFiltered: uniqueIdsFiltered.size,
      headlineMetrics,
      extraMetrics,
      agreementMetric,
      agreementLocalTotal,
      agreementIntlTotal,
      vipCount: vipRecords.length,
      vipRecords,
      stakeholders: {
        industry: stakeholderIndustry,
        government: stakeholderGovernment,
        academia: stakeholderAcademia,
      },
      geographic: {
        local: geoLocal,
        international: geoInternational,
      },
    };
  }, [jobs, selectedYear, quarterFilter, statusScope]);

  // Active view data (Live vs Q3 2026 Sample Preview)
  const viewData = useMemo(() => {
    if (!useSampleData) return liveAnalytics;

    const qIdxFilter =
      quarterFilter === 'Q1' ? 0 : quarterFilter === 'Q2' ? 1 : quarterFilter === 'Q3' ? 2 : quarterFilter === 'Q4' ? 3 : -1;
    const pick = (q: [number, number, number, number]) =>
      qIdxFilter === -1 ? q[0] + q[1] + q[2] + q[3] : q[qIdxFilter];

    const headlineMetrics: CategoryMetric[] = SAMPLE_Q3_2026.headlines.map((h) => ({
      ...h,
      total: pick(h.q),
      isCoreHeadline: true,
    }));

    const agreementMetric: CategoryMetric = {
      ...SAMPLE_Q3_2026.agreement,
      total: pick(SAMPLE_Q3_2026.agreement.q),
      isSeparateRow: true,
    };

    return {
      uniqueActivitiesYear: SAMPLE_Q3_2026.uniqueActivities,
      uniqueActivitiesFiltered: qIdxFilter === -1
        ? SAMPLE_Q3_2026.uniqueActivities
        : headlineMetrics.reduce((s, m) => s + m.total, 0),
      headlineMetrics,
      extraMetrics: [] as CategoryMetric[],
      agreementMetric,
      agreementLocalTotal: pick(SAMPLE_Q3_2026.agreement.qLocal),
      agreementIntlTotal: pick(SAMPLE_Q3_2026.agreement.qIntl),
      vipCount: SAMPLE_Q3_2026.vipCount,
      vipRecords: [] as VipRecord[],
      stakeholders: SAMPLE_Q3_2026.stakeholders,
      geographic: SAMPLE_Q3_2026.geographic,
    };
  }, [useSampleData, liveAnalytics, quarterFilter]);

  // Quarterly table rows in exact PDF order
  const quarterlyTableRows = useMemo(() => {
    const byKey = Object.fromEntries(viewData.headlineMetrics.map((m) => [m.key, m]));
    const ordered: CategoryMetric[] = [
      byKey.national,
      byKey.speaking,
      viewData.agreementMetric,
      byKey.visit,
      byKey.internal,
      byKey.showcase,
      ...viewData.extraMetrics,
    ].filter(Boolean);
    return ordered;
  }, [viewData]);

  // Staff KPI breakdown for Tab 2
  const staffKpiRows = useMemo(() => {
    const unitStaff = (allUsers || []).filter((u: any) =>
      String(u.unit || '').toLowerCase().includes('event')
    );
    const map = new Map<number, { id: number; name: string; email: string; active: number; completed: number; total: number }>();
    unitStaff.forEach((u: any) => {
      map.set(Number(u.id), {
        id: Number(u.id),
        name: u.name,
        email: u.email || '',
        active: 0,
        completed: 0,
        total: 0,
      });
    });

    for (const job of jobs || []) {
      const st = String(job?.status || '').toLowerCase();
      if (st === 'rejected' || st === 'cancelled') continue;
      const fields = extractEventFields(job);
      const dt = resolveEventDate(job, fields);
      if (dt && dt.getFullYear() !== selectedYear) continue;

      const ids = String(job.assigned_staff_ids || '')
        .split(',')
        .map((x) => Number(x.trim()))
        .filter((n) => !isNaN(n) && n > 0);

      for (const sid of ids) {
        if (!map.has(sid)) {
          const found = (allUsers || []).find((u: any) => Number(u.id) === sid);
          if (!found) continue;
          map.set(sid, {
            id: sid,
            name: found.name,
            email: found.email || '',
            active: 0,
            completed: 0,
            total: 0,
          });
        }
        const entry = map.get(sid)!;
        entry.total += 1;
        if (st === 'completed') entry.completed += 1;
        else entry.active += 1;
      }
    }

    return Array.from(map.values()).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  }, [jobs, allUsers, selectedYear]);

  const handleExportCsv = () => {
    const lines: string[] = [];
    lines.push(`"MIMOS Corporate Communications — Events & Engagement Dashboard (${selectedYear}${useSampleData ? ' - SAMPLE DATA' : ''})"`);
    lines.push('');
    lines.push(`"Unique Activities (${selectedYear})",${viewData.uniqueActivitiesYear}`);
    lines.push(`"Key VIP Engagements",${viewData.vipCount}`);
    lines.push('');
    lines.push(`"Activity / Metric","Q1 ${selectedYear}","Q2 ${selectedYear}","Q3 ${selectedYear}","Q4 ${selectedYear}","Total ${selectedYear}"`);
    for (const row of quarterlyTableRows) {
      const rowTotal = row.q[0] + row.q[1] + row.q[2] + row.q[3];
      lines.push(`"${row.shortLabel}",${row.q[0]},${row.q[1]},${row.q[2]},${row.q[3]},${rowTotal}`);
    }
    lines.push('');
    lines.push('"Stakeholder Coverage","Count"');
    lines.push(`"Industry",${viewData.stakeholders.industry}`);
    lines.push(`"Government / Agency",${viewData.stakeholders.government}`);
    lines.push(`"Academia",${viewData.stakeholders.academia}`);
    lines.push('');
    lines.push('"Geographic Reach","Count"');
    lines.push(`"Local",${viewData.geographic.local}`);
    lines.push(`"International",${viewData.geographic.international}`);

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Corporate_Event_Dashboard_${selectedYear}${useSampleData ? '_Sample' : ''}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const maxBarValue = Math.max(
    1,
    ...viewData.headlineMetrics.map((m) => m.total),
    ...viewData.extraMetrics.map((m) => m.total)
  );

  const geoTotal = viewData.geographic.local + viewData.geographic.international;

  return (
    <div className="space-y-6">
      {/* Top Header Banner */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-50 border border-sky-200/80 text-sky-700 text-[10px] font-black uppercase tracking-wider">
              <Sparkles className="w-3 h-3" />
              <span>MIMOS • Corporate Communications Events Hub</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Events &amp; Engagement Dashboard
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Live annual summary aggregated from Corporate Event public intake submissions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Year Selector */}
            <div className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 h-10">
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              <span className="text-[11px] font-bold text-slate-500">Year:</span>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="bg-transparent text-xs font-black text-slate-800 focus:outline-none cursor-pointer"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>

            {/* Optional Quarter Filter */}
            <div className="inline-flex items-center bg-slate-100/90 p-1 rounded-xl border border-slate-200/80">
              {(['all', 'Q1', 'Q2', 'Q3', 'Q4'] as QuarterFilter[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setQuarterFilter(q)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-all ${
                    quarterFilter === q
                      ? 'bg-white text-sky-700 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {q === 'all' ? 'Full Year' : q}
                </button>
              ))}
            </div>

            {/* Sample Data Preview Toggle */}
            <button
              type="button"
              onClick={() => setUseSampleData((v) => !v)}
              className={`btn btn-sm h-10 rounded-xl text-xs font-bold gap-1.5 normal-case border transition-all ${
                useSampleData
                  ? 'bg-amber-500 hover:bg-amber-600 text-white border-amber-500 shadow-sm'
                  : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{useSampleData ? 'Sample Preview ON' : 'Preview Sample Data'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="btn btn-sm h-10 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold gap-1.5 normal-case"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="btn btn-sm h-10 rounded-xl bg-slate-900 hover:bg-slate-800 border-none text-white text-xs font-bold gap-1.5 normal-case"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 mt-5 pt-4 border-t border-slate-100">
          <div className="inline-flex flex-wrap items-center gap-1.5 bg-slate-100/80 p-1 rounded-2xl">
            <button
              type="button"
              onClick={() => setActiveSubTab('dashboard')}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 ${
                activeSubTab === 'dashboard'
                  ? 'bg-white text-sky-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>EVENTS &amp; ENGAGEMENT DASHBOARD</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('staff')}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 ${
                activeSubTab === 'staff'
                  ? 'bg-white text-sky-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span>INDIVIDUAL STAFF KPI</span>
              <span className="px-1.5 py-0.2 rounded-md bg-slate-200/80 text-slate-700 text-[10px]">
                {staffKpiRows.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('weekly')}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 ${
                activeSubTab === 'weekly'
                  ? 'bg-white text-sky-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>WEEKLY ACTIVITY LOG</span>
            </button>
          </div>

          {/* Live Status Filter */}
          {activeSubTab === 'dashboard' && !useSampleData && (
            <div className="inline-flex items-center gap-1.5 text-[11px]">
              <span className="text-slate-400 font-bold">Scope:</span>
              <button
                type="button"
                onClick={() => setStatusScope('all_active')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                  statusScope === 'all_active'
                    ? 'bg-sky-100 text-sky-800'
                    : 'bg-slate-100 text-slate-500 hover:text-slate-800'
                }`}
              >
                All Active &amp; Completed
              </button>
              <button
                type="button"
                onClick={() => setStatusScope('completed_only')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                  statusScope === 'completed_only'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-100 text-slate-500 hover:text-slate-800'
                }`}
              >
                Completed Only
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Sample Data Banner */}
      {useSampleData && activeSubTab === 'dashboard' && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-bold">
            <Eye className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              SAMPLE DATA PREVIEW (Q3 2026 Brief Example) — Displaying example figures from the design brief for visual review.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setUseSampleData(false)}
            className="text-xs font-extrabold text-amber-800 underline hover:text-amber-950 self-start sm:self-auto"
          >
            Switch back to Live Data
          </button>
        </div>
      )}

      {/* Live Empty State Hint */}
      {!useSampleData && activeSubTab === 'dashboard' && viewData.uniqueActivitiesYear === 0 && (
        <div className="p-4 rounded-2xl bg-sky-50/80 border border-sky-200/80 text-sky-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5">
            <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-extrabold">No Corporate Event public form submissions recorded for {selectedYear} yet.</p>
              <p className="text-sky-700/90 mt-0.5">
                Metrics below will populate automatically as soon as clients submit requests via the Corporate Event public form. You can click <strong>Preview Sample Data</strong> to inspect the full layout with Q3 2026 example figures.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setUseSampleData(true)}
            className="btn btn-sm bg-sky-600 hover:bg-sky-700 text-white border-none rounded-xl text-xs font-bold shrink-0 normal-case"
          >
            Preview Sample Data
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 1: EVENTS & ENGAGEMENT DASHBOARD (PDF SECTIONS 1, 2, 3)   */}
      {/* ================================================================= */}
      {activeSubTab === 'dashboard' && (
        <div className="space-y-6">
          {/* SECTION 1: HEADLINE FIGURES + SEPARATE OVERLAP SUMMARY + CATEGORY CHART */}
          <div id="ce-section-overview" className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-slate-900 tracking-tight">
                  1. Activity Overview &amp; Category Breakdown
                </h3>
                <p className="text-xs text-slate-500 font-medium">
                  {quarterFilter === 'all' ? `Full-year ${selectedYear}` : `${quarterFilter} ${selectedYear}`} summary — category counts are tagged counts and may overlap.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-slate-900 text-white">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                    Unique Activities ({quarterFilter === 'all' ? selectedYear : quarterFilter})
                  </span>
                  <span className="text-lg font-black leading-none">{viewData.uniqueActivitiesFiltered}</span>
                </div>
                <button
                  type="button"
                  data-pdf-ignore="true"
                  disabled={exportingPdfId === 'ce-section-overview'}
                  onClick={() =>
                    handleExportSectionPdf(
                      'ce-section-overview',
                      `Corporate Event Activity Overview (${quarterFilter === 'all' ? selectedYear : `${quarterFilter} ${selectedYear}`})`
                    )
                  }
                  className="btn btn-xs bg-white hover:bg-slate-100 text-slate-700 font-extrabold rounded-xl border border-slate-200 shadow-2xs flex items-center gap-1 transition-all h-9 px-3 disabled:opacity-60 normal-case"
                  title="Download this section as PDF"
                >
                  {exportingPdfId === 'ce-section-overview' ? (
                    <span className="loading loading-spinner loading-xs text-sky-600" />
                  ) : (
                    <Download className="w-3.5 h-3.5 text-slate-500" />
                  )}
                  <span>{exportingPdfId === 'ce-section-overview' ? 'Exporting...' : 'Export PDF'}</span>
                </button>
              </div>
            </div>

            {/* 5 Headline Figures Strip (matching PDF page 1 clean horizontal strip) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 bg-sky-50/70 border border-sky-100 rounded-2xl p-4">
              {viewData.headlineMetrics.map((m) => (
                <div
                  key={m.key}
                  className="bg-white/90 rounded-2xl border border-sky-100/80 p-4 text-center flex flex-col items-center justify-center shadow-2xs"
                >
                  <span className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight leading-none">
                    {m.total}
                  </span>
                  <span className="text-xs font-bold text-slate-600 mt-2 leading-snug">
                    {m.label}
                  </span>
                </div>
              ))}
            </div>

            {/* Separate Small Summary Row: Strategic Agreements & Key VIP Engagements */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-200/70 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                    <Handshake className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-black text-indigo-950 uppercase tracking-wide">
                      Strategic Agreements / MOUs
                    </div>
                    <div className="text-[11px] text-indigo-700/90 font-semibold mt-0.5">
                      Local: <strong>{viewData.agreementLocalTotal}</strong> &bull; International: <strong>{viewData.agreementIntlTotal}</strong>
                    </div>
                  </div>
                </div>
                <span className="text-2xl font-black text-indigo-900">{viewData.agreementMetric.total}</span>
              </div>

              <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200/80 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                    <Crown className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-black text-amber-950 uppercase tracking-wide">
                      Key VIP Engagements
                    </div>
                    <div className="text-[11px] text-amber-800/80 font-semibold mt-0.5">
                      Activities with ≥1 External VIP (counted once each)
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-2xl font-black text-amber-900">{viewData.vipCount}</span>
                  {!useSampleData && viewData.vipRecords.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowVipDrawer((v) => !v)}
                      className="btn btn-xs bg-white hover:bg-amber-100 border border-amber-300 text-amber-900 rounded-lg font-bold gap-1 normal-case"
                    >
                      <span>Names</span>
                      {showVipDrawer ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Optional Expandable VIP Details (Authorized Internal Portal Users Only) */}
            {showVipDrawer && !useSampleData && viewData.vipRecords.length > 0 && (
              <div className="p-4 rounded-2xl bg-amber-50/40 border border-amber-200/70 space-y-2">
                <div className="text-[11px] font-black text-amber-900 uppercase tracking-wider">
                  External VIP Engagements List (Internal Access Only)
                </div>
                <div className="divide-y divide-amber-100">
                  {viewData.vipRecords.map((vr) => (
                    <div key={vr.id} className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                      <div className="min-w-0">
                        <Link
                          to={`/portal/job-requests/${vr.id}`}
                          className="font-extrabold text-slate-900 hover:text-sky-700 inline-flex items-center gap-1"
                        >
                          <span>#{vr.ticket_no} — {vr.title}</span>
                          <ExternalLink className="w-3 h-3 text-slate-400" />
                        </Link>
                        {vr.vipNames && (
                          <div className="text-[11px] text-amber-900/90 font-semibold mt-0.5">
                            VIP(s): {vr.vipNames}
                          </div>
                        )}
                      </div>
                      <span className="text-[11px] font-bold text-slate-500 shrink-0">{vr.date}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <p className="text-[11px] text-slate-500 font-medium flex items-start gap-1.5">
              <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
              <span>
                Strategic Agreements / MOUs and Key VIP Engagements are displayed separately because they can overlap with the headline activities above. Do not sum overlapping category numbers into the unique activity total.
              </span>
            </p>

            {/* Horizontal Bar Chart: Activities by category */}
            <div className="pt-3 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-black text-slate-900">Activities by category</h4>
                <span className="text-[11px] font-semibold text-slate-400">
                  Reported count ({quarterFilter === 'all' ? `${selectedYear} cumulative` : `${quarterFilter} ${selectedYear}`})
                </span>
              </div>

              <div className="space-y-3 bg-slate-50/70 border border-slate-200/70 rounded-2xl p-4 sm:p-5">
                {[...viewData.headlineMetrics, ...viewData.extraMetrics.filter((m) => m.total > 0)].map((m) => {
                  const pctWidth = Math.max(0, Math.round((m.total / maxBarValue) * 100));
                  return (
                    <div key={m.key} className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2 sm:gap-4">
                      <div className="sm:col-span-3 text-xs font-bold text-slate-700 sm:text-right truncate">
                        {m.label}
                      </div>
                      <div className="sm:col-span-8 h-7 bg-white rounded-lg border border-slate-200/70 overflow-hidden flex items-center">
                        <div
                          className="h-full bg-[#1f77b4] rounded-r-md transition-all duration-500"
                          style={{ width: `${m.total > 0 ? Math.max(2, pctWidth) : 0}%` }}
                        />
                      </div>
                      <div className="sm:col-span-1 text-xs font-black text-slate-900 text-right">
                        {m.total}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* SECTION 2: TWO SIDE-BY-SIDE DOUGHNUT CHARTS */}
          <div id="ce-section-reach" className="space-y-3 p-1">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-slate-900 tracking-tight">
                  2. Stakeholder and geographic reach
                </h3>
                <p className="text-xs text-slate-500 font-medium">
                  Separate views of the same activities — should not be added to the activity totals.
                </p>
              </div>
              <button
                type="button"
                data-pdf-ignore="true"
                disabled={exportingPdfId === 'ce-section-reach'}
                onClick={() =>
                  handleExportSectionPdf(
                    'ce-section-reach',
                    `Corporate Event Stakeholder & Geographic Reach (${quarterFilter === 'all' ? selectedYear : `${quarterFilter} ${selectedYear}`})`
                  )
                }
                className="btn btn-xs bg-white hover:bg-slate-100 text-slate-700 font-extrabold rounded-xl border border-slate-200 shadow-2xs flex items-center gap-1 transition-all h-9 px-3 disabled:opacity-60 normal-case self-start sm:self-auto"
                title="Download both charts as PDF"
              >
                {exportingPdfId === 'ce-section-reach' ? (
                  <span className="loading loading-spinner loading-xs text-sky-600" />
                ) : (
                  <Download className="w-3.5 h-3.5 text-slate-500" />
                )}
                <span>{exportingPdfId === 'ce-section-reach' ? 'Exporting...' : 'Export PDF'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <SimpleDoughnutChart
                title="Stakeholder coverage"
                slices={[
                  { label: 'Industry', value: viewData.stakeholders.industry, color: '#1f77b4' },
                  { label: 'Government / Agency', value: viewData.stakeholders.government, color: '#ff7f0e' },
                  { label: 'Academia', value: viewData.stakeholders.academia, color: '#2ca02c' },
                ]}
                footnote="One activity may involve more than one stakeholder group."
              />

              <SimpleDoughnutChart
                title="Local / international"
                baseLabel={`Base shown: ${geoTotal}`}
                slices={[
                  { label: 'Local (Malaysian)', value: viewData.geographic.local, color: '#1f77b4' },
                  { label: 'International (Non-Malaysian)', value: viewData.geographic.international, color: '#ff7f0e' },
                ]}
                footnote="Based on the Guest Origin field in the Corporate Event public intake form."
              />
            </div>
          </div>

          {/* SECTION 3: QUARTERLY PERFORMANCE TABLE */}
          <div id="ce-section-quarterly" className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-slate-900 tracking-tight">
                  3. Quarterly performance table
                </h3>
                <p className="text-xs text-slate-500 font-medium">
                  Quarter-by-quarter annual trend summary for {selectedYear}. Empty quarters display “—”.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <span className="text-[11px] font-bold px-3 py-1.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
                  Cumulative Total: {selectedYear}
                </span>
                <button
                  type="button"
                  data-pdf-ignore="true"
                  disabled={exportingPdfId === 'ce-section-quarterly'}
                  onClick={() =>
                    handleExportSectionPdf(
                      'ce-section-quarterly',
                      `Corporate Event Quarterly Performance Table (${selectedYear})`
                    )
                  }
                  className="btn btn-xs bg-white hover:bg-slate-100 text-slate-700 font-extrabold rounded-xl border border-slate-200 shadow-2xs flex items-center gap-1 transition-all h-9 px-3 disabled:opacity-60 normal-case"
                  title="Download quarterly table as PDF"
                >
                  {exportingPdfId === 'ce-section-quarterly' ? (
                    <span className="loading loading-spinner loading-xs text-sky-600" />
                  ) : (
                    <Download className="w-3.5 h-3.5 text-slate-500" />
                  )}
                  <span>{exportingPdfId === 'ce-section-quarterly' ? 'Exporting...' : 'Export PDF'}</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="table w-full text-xs">
                <thead>
                  <tr className="bg-[#0e7490] text-white text-[11px] font-black uppercase tracking-wider">
                    <th className="py-3.5 px-5 text-left">Activity / metric</th>
                    <th className="py-3.5 px-4 text-center">Q1 {selectedYear}</th>
                    <th className="py-3.5 px-4 text-center">Q2 {selectedYear}</th>
                    <th className="py-3.5 px-4 text-center">Q3 {selectedYear}</th>
                    <th className="py-3.5 px-4 text-center">Q4 {selectedYear}</th>
                    <th className="py-3.5 px-5 text-center bg-[#0c5d73]">Total {selectedYear}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {quarterlyTableRows.map((row) => {
                    const rowTotal = row.q[0] + row.q[1] + row.q[2] + row.q[3];
                    const isAgreement = row.key === 'agreement';
                    return (
                      <tr
                        key={row.key}
                        className={`hover:bg-slate-50/80 transition-colors ${
                          isAgreement ? 'bg-indigo-50/30' : ''
                        }`}
                      >
                        <td className="py-3.5 px-5 font-extrabold text-slate-800">
                          <div className="flex items-center gap-2">
                            <span>{row.shortLabel}</span>
                            {isAgreement && (
                              <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700">
                                Signed
                              </span>
                            )}
                          </div>
                        </td>
                        {[0, 1, 2, 3].map((qi) => {
                          const val = row.q[qi];
                          const loc = row.qLocal?.[qi] ?? 0;
                          const intl = row.qIntl?.[qi] ?? 0;
                          return (
                            <td key={qi} className="py-3.5 px-4 text-center">
                              {val > 0 ? (
                                <div>
                                  <span className="font-black text-slate-900 text-sm">{val}</span>
                                  {isAgreement && (loc > 0 || intl > 0) && (
                                    <div className="text-[10px] font-semibold text-indigo-600 mt-0.5 whitespace-nowrap">
                                      L: {loc} &middot; I: {intl}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-slate-300 font-bold">—</span>
                              )}
                            </td>
                          );
                        })}
                        <td className="py-3.5 px-5 text-center bg-slate-50/80">
                          <span className="font-black text-slate-900 text-sm">
                            {rowTotal > 0 ? rowTotal : '—'}
                          </span>
                          {isAgreement && rowTotal > 0 && (
                            <div className="text-[10px] font-bold text-indigo-700 mt-0.5 whitespace-nowrap">
                              L: {(row.qLocal?.[0] || 0) + (row.qLocal?.[1] || 0) + (row.qLocal?.[2] || 0) + (row.qLocal?.[3] || 0)} &middot; I: {(row.qIntl?.[0] || 0) + (row.qIntl?.[1] || 0) + (row.qIntl?.[2] || 0) + (row.qIntl?.[3] || 0)}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="px-5 py-3 bg-slate-50/70 border-t border-slate-100 text-[11px] text-slate-500 font-medium">
              <strong>Note:</strong> For Agreement / MOU, <code>L</code> = Local (Malaysian) and <code>I</code> = International (Non-Malaysian) split per quarter. Totals update automatically as new quarters are recorded.
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 2: INDIVIDUAL STAFF KPI                                   */}
      {/* ================================================================= */}
      {activeSubTab === 'staff' && (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-base font-black text-slate-900">Corporate Event Staff KPI ({selectedYear})</h3>
              <p className="text-xs text-slate-500 font-medium">
                Individual workload and completion breakdown for {currentUnit} team members.
              </p>
            </div>
            <Award className="w-5 h-5 text-sky-600" />
          </div>

          {staffKpiRows.length === 0 ? (
            <div className="p-10 text-center text-xs font-semibold text-slate-400">
              No staff assignment records found for {selectedYear}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="table w-full text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-black tracking-wider">
                  <tr>
                    <th className="py-3 px-5">Staff Member</th>
                    <th className="py-3 px-4 text-center">In Progress</th>
                    <th className="py-3 px-4 text-center">Completed</th>
                    <th className="py-3 px-4 text-center">Total Assigned</th>
                    <th className="py-3 px-5 text-right">Completion Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {staffKpiRows.map((row) => {
                    const rate = row.total > 0 ? Math.round((row.completed / row.total) * 100) : 0;
                    return (
                      <tr key={row.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-5">
                          <div className="font-bold text-slate-900">{row.name}</div>
                          {row.email && <div className="text-[10px] text-slate-400">{row.email}</div>}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 font-bold">
                            <Clock className="w-3 h-3" /> {row.active}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold">
                            <CheckCircle2 className="w-3 h-3" /> {row.completed}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center font-black text-slate-900">{row.total}</td>
                        <td className="py-3.5 px-5 text-right">
                          <span className="font-black text-sky-700">{rate}%</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 3: WEEKLY ACTIVITY LOG                                    */}
      {/* ================================================================= */}
      {activeSubTab === 'weekly' && (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-4 sm:p-6">
          <ReportsPage embeddedUnit={currentUnit} />
        </div>
      )}
    </div>
  );
};
