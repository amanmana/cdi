import React, { useState, useMemo, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ReportsPage } from '../pages/ReportsPage';
import {
  FileText,
  BarChart3,
  Calendar,
  Download,
  Layers,
  Share2,
  User,
  CheckCircle2,
  Clock,
  TrendingUp,
  Award,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Building2,
} from 'lucide-react';

interface SocialMediaReportsProps {
  jobs: any[];
  user: any;
  currentUnit: string;
  allUsers?: any[];
  unitFormSchema?: any[];
}

const MONTH_NAMES = [
  'JANUARY',
  'FEBRUARY',
  'MARCH',
  'APRIL',
  'MAY',
  'JUNE',
  'JULY',
  'AUGUST',
  'SEPTEMBER',
  'OCTOBER',
  'NOVEMBER',
  'DECEMBER',
];

const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

// Fallback lists used only if unit form_schema has no Pillar/Platform options configured
const FALLBACK_PILLARS = [
  'Innovation Highlights',
  'Thought leadership',
  'Community',
  'Edutainment',
  'Employee Advocacy',
];

const FALLBACK_PLATFORMS = [
  'Instagram',
  'Tiktok',
  'Facebook',
  'Facebook Repost',
  'LinkedIn',
  'LinkedIn Repost',
  'Youtube',
  'Thread',
];

const PILLAR_COLORS: Record<string, { bg: string; fill: string; border: string; text: string }> = {
  'innovation highlights': { bg: 'bg-blue-600', fill: '#2563eb', border: 'border-blue-700', text: 'text-blue-700' },
  'thought leadership': { bg: 'bg-amber-600', fill: '#d97706', border: 'border-amber-700', text: 'text-amber-700' },
  'community': { bg: 'bg-slate-500', fill: '#64748b', border: 'border-slate-600', text: 'text-slate-700' },
  'edutainment': { bg: 'bg-yellow-500', fill: '#eab308', border: 'border-yellow-600', text: 'text-yellow-700' },
  'employee advocacy': { bg: 'bg-cyan-600', fill: '#0891b2', border: 'border-cyan-700', text: 'text-cyan-700' },
  'engagement': { bg: 'bg-emerald-600', fill: '#059669', border: 'border-emerald-700', text: 'text-emerald-700' },
};

const DEFAULT_COLOR = { bg: 'bg-purple-600', fill: '#9333ea', border: 'border-purple-700', text: 'text-purple-700' };

const COLOR_PALETTE = [
  { bg: 'bg-blue-600', fill: '#2563eb', border: 'border-blue-700', text: 'text-blue-700' },
  { bg: 'bg-amber-600', fill: '#d97706', border: 'border-amber-700', text: 'text-amber-700' },
  { bg: 'bg-slate-500', fill: '#64748b', border: 'border-slate-600', text: 'text-slate-700' },
  { bg: 'bg-yellow-500', fill: '#eab308', border: 'border-yellow-600', text: 'text-yellow-700' },
  { bg: 'bg-cyan-600', fill: '#0891b2', border: 'border-cyan-700', text: 'text-cyan-700' },
  { bg: 'bg-emerald-600', fill: '#059669', border: 'border-emerald-700', text: 'text-emerald-700' },
  { bg: 'bg-purple-600', fill: '#9333ea', border: 'border-purple-700', text: 'text-purple-700' },
  { bg: 'bg-rose-500', fill: '#f43f5e', border: 'border-rose-600', text: 'text-rose-700' },
  { bg: 'bg-teal-600', fill: '#0d9488', border: 'border-teal-700', text: 'text-teal-700' },
  { bg: 'bg-indigo-600', fill: '#4f46e5', border: 'border-indigo-700', text: 'text-indigo-700' },
];

const normalizePlatform = (raw: string, activeSchemaPlatforms: string[] = FALLBACK_PLATFORMS): string => {
  const clean = raw.trim();
  if (!clean) return '';

  // 1. Exact case-insensitive match against active form schema options
  const exactMatch = activeSchemaPlatforms.find((cp) => cp.toLowerCase() === clean.toLowerCase());
  if (exactMatch) return exactMatch;

  // 2. Fuzzy alias matching — always prefer the exact label defined in activeSchemaPlatforms if present
  const lower = clean.toLowerCase().replace(/[^a-z0-9]/g, '');
  const findInSchema = (predicate: (cLower: string) => boolean, fallback: string) => {
    const schemaMatch = activeSchemaPlatforms.find((cp) =>
      predicate(cp.toLowerCase().replace(/[^a-z0-9]/g, ''))
    );
    return schemaMatch || fallback;
  };

  if (lower.includes('linke') && lower.includes('repost')) {
    return findInSchema((s) => s.includes('linke') && s.includes('repost'), 'LinkedIn Repost');
  }
  if (lower.includes('linke')) {
    return findInSchema((s) => s.includes('linke') && !s.includes('repost'), 'LinkedIn');
  }
  if (lower.includes('face') && lower.includes('repost')) {
    return findInSchema((s) => s.includes('face') && s.includes('repost'), 'Facebook Repost');
  }
  if (lower.includes('face')) {
    return findInSchema((s) => s.includes('face') && !s.includes('repost'), 'Facebook');
  }
  if (lower.includes('insta')) {
    return findInSchema((s) => s.includes('insta'), 'Instagram');
  }
  if (lower.includes('tik')) {
    return findInSchema((s) => s.includes('tik'), 'Tiktok');
  }
  if (lower.includes('you')) {
    return findInSchema((s) => s.includes('you'), 'Youtube');
  }
  if (lower.includes('thread')) {
    return findInSchema((s) => s.includes('thread'), 'Thread');
  }
  if (lower.includes('twit') || lower === 'x') {
    return findInSchema((s) => s.includes('twit') || s === 'x', 'Twitter');
  }

  return clean;
};

// ==============================================================
// 3-TIER SERVICE CATEGORY CLASSIFIER (FOR NON-SOCMED UNITS)
// Tier 1: Explicit Form Field (service_category / media_type / etc.)
// Tier 2: Canonical Sub-Service Name
// Tier 3: Smart Keyword Classifier
// ==============================================================
export const resolveNonSocmedCategory = (job: any, staffUnit: string): string => {
  const unitLower = (staffUnit || '').toLowerCase().trim();
  const addData = typeof job.additional_data === 'object' && job.additional_data !== null
    ? job.additional_data
    : (typeof job.additional_data === 'string' && (job.additional_data.startsWith('{') || job.additional_data.startsWith('['))
        ? (() => { try { return JSON.parse(job.additional_data); } catch { return {}; } })()
        : {});

  // 1. TIER 1: Check for explicit dropdown / field value entered in Form Builder
  const explicitCandidates: string[] = [];
  const checkFields = (fObj: any) => {
    if (!fObj || typeof fObj !== 'object') return;
    for (const [k, v] of Object.entries(fObj)) {
      if (typeof v !== 'string' || !v.trim()) continue;
      const kClean = k.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (
        kClean.includes('servicecategory') ||
        kClean.includes('category') ||
        kClean.includes('mediatype') ||
        kClean.includes('deliverable') ||
        kClean.includes('itemtype')
      ) {
        explicitCandidates.push(v.trim());
      }
    }
  };

  checkFields(addData.custom_fields);
  checkFields(addData.custom_fields_data);
  checkFields(addData.specifications);
  checkFields(addData);

  // Check inside unit_assignments
  if (addData.unit_assignments && typeof addData.unit_assignments === 'object') {
    for (const [uName, uMeta] of Object.entries(addData.unit_assignments as any)) {
      const uMetaObj = uMeta as any;
      if (uName.toLowerCase().includes(unitLower) || unitLower.includes(uName.toLowerCase())) {
        checkFields(uMetaObj?.fields);
        checkFields(uMetaObj?.custom_fields);
        if (uMetaObj?.service_name) explicitCandidates.push(uMetaObj.service_name);
        if (uMetaObj?.service_label) explicitCandidates.push(uMetaObj.service_label);
      }
    }
  }

  // Check inside selected_services
  if (Array.isArray(addData.selected_services)) {
    for (const s of addData.selected_services) {
      checkFields(s.fields);
      checkFields(s.custom_fields);
      if (s.title) explicitCandidates.push(s.title);
      else if (s.name) explicitCandidates.push(s.name);
    }
  }

  // --- UNIT: GRAPHIC & WEB ---
  if (unitLower.includes('graphic') || unitLower.includes('web') || unitLower.includes('design')) {
    const CANONICAL_GRAPHIC = [
      'Print & Event Collaterals',
      'Web & UI/UX Development',
      'Branding & Corporate Identity',
      'Digital & Social Media Graphics',
      '3D & Multimedia Design',
      'General Graphic Deliverables',
    ];

    // Priority 1: Match explicit dropdown selections
    for (const cand of explicitCandidates) {
      const matched = CANONICAL_GRAPHIC.find(
        (cg) => cg.toLowerCase() === cand.toLowerCase() || cand.toLowerCase().includes(cg.toLowerCase())
      );
      if (matched) return matched;
    }

    // Priority 2: Smart Keyword Classifier
    const textCorpus = `${job.title || ''} ${job.description || ''} ${explicitCandidates.join(' ')}`.toLowerCase();

    if (/(banting|banner|poster|backdrop|flyer|brochure|booklet|sijil|certificate|print|signage|billboard|collateral|gala dinner|loop)/i.test(textCorpus)) {
      return 'Print & Event Collaterals';
    }
    if (/(web|website|portal|landing|ui|ux|frontend|html|css)/i.test(textCorpus)) {
      return 'Web & UI/UX Development';
    }
    if (/(logo|brand|branding|identiti|corporate identity|guideline|kad nama|merchandise|cenderahati|merchandising|business card)/i.test(textCorpus)) {
      return 'Branding & Corporate Identity';
    }
    if (/(social|socmed|instagram|instargram|facebook|feed|story|post|infografik|infographic|thumbnail|digital)/i.test(textCorpus)) {
      return 'Digital & Social Media Graphics';
    }
    if (/(3d|render|mockup|booth|motion|animation|stage mockup|kv)/i.test(textCorpus)) {
      return '3D & Multimedia Design';
    }

    return 'General Graphic Deliverables';
  }

  // --- UNIT: WRITER ---
  if (unitLower.includes('writer') || unitLower.includes('penulis') || unitLower.includes('editorial')) {
    const CANONICAL_WRITER = [
      'Articles & Press Releases',
      'Speeches & Keynote Addresses',
      'Official Reports & Publications',
      'Video Scripts & Voiceovers',
      'Copywriting & Campaign Messaging',
      'Proofreading & Translation',
      'General Editorial Deliverables',
    ];

    for (const cand of explicitCandidates) {
      const matched = CANONICAL_WRITER.find(
        (cw) => cw.toLowerCase() === cand.toLowerCase() || cand.toLowerCase().includes(cw.toLowerCase())
      );
      if (matched) return matched;
    }

    const textCorpus = `${job.title || ''} ${job.description || ''} ${explicitCandidates.join(' ')}`.toLowerCase();

    if (/(artikel|article|press|siaran media|media release|news|berita|kenyataan media)/i.test(textCorpus)) {
      return 'Articles & Press Releases';
    }
    if (/(speech|ucapan|keynote|kata aluan|amanat|talking point)/i.test(textCorpus)) {
      return 'Speeches & Keynote Addresses';
    }
    if (/(report|laporan|annual report|tahunan|buletin|newsletter|modul|module|buku program)/i.test(textCorpus)) {
      return 'Official Reports & Publications';
    }
    if (/(script|skrip|voiceover|vo|montaj|montage)/i.test(textCorpus)) {
      return 'Video Scripts & Voiceovers';
    }
    if (/(copy|copywriting|caption|tagline|slogan|kempen|campaign|promosi)/i.test(textCorpus)) {
      return 'Copywriting & Campaign Messaging';
    }
    if (/(proofread|proofreading|sunting|penyuntingan|terjemah|translation|translate)/i.test(textCorpus)) {
      return 'Proofreading & Translation';
    }

    return 'General Editorial Deliverables';
  }

  // --- UNIT: EVENTS ---
  if (unitLower.includes('event') || unitLower.includes('acara') || unitLower.includes('majlis')) {
    const CANONICAL_EVENTS = [
      'VIP & Protocol Coordination',
      'Technical & Audio Visual (AV) Support',
      'Floor Plan & Stage Logistics',
      'Guest Registration & RSVP Management',
      'Event Kits & Souvenir Management',
      'General Event Operations',
    ];

    for (const cand of explicitCandidates) {
      const matched = CANONICAL_EVENTS.find(
        (ce) => ce.toLowerCase() === cand.toLowerCase() || cand.toLowerCase().includes(ce.toLowerCase())
      );
      if (matched) return matched;
    }

    const textCorpus = `${job.title || ''} ${job.description || ''} ${explicitCandidates.join(' ')}`.toLowerCase();

    if (/(protocol|protokol|vip|rundown|atur cara|emcee|pengacara)/i.test(textCorpus)) {
      return 'VIP & Protocol Coordination';
    }
    if (/(technical|teknikal|av|audio|visual|pa system|sound|lighting|led)/i.test(textCorpus)) {
      return 'Technical & Audio Visual (AV) Support';
    }
    if (/(logistic|logistik|dewan|stage|pentas|floor plan|setup|susun atur)/i.test(textCorpus)) {
      return 'Floor Plan & Stage Logistics';
    }
    if (/(rsvp|registration|pendaftaran|kehadiran|attendance|guest)/i.test(textCorpus)) {
      return 'Guest Registration & RSVP Management';
    }
    if (/(souvenir|cenderahati|kit|goodie|bag|sijil)/i.test(textCorpus)) {
      return 'Event Kits & Souvenir Management';
    }

    return 'General Event Operations';
  }

  // --- UNIT: MULTIMEDIA ---
  if (unitLower.includes('multi') || unitLower.includes('video') || unitLower.includes('foto') || unitLower.includes('photo')) {
    const CANONICAL_MULTIMEDIA = [
      'Photography & Photo Editing',
      'Video Production & Shoot',
      'Video Editing & Event Montages',
      'Motion Graphics & Animation',
      'Audio Production & Podcasts',
      'General Multimedia Deliverables',
    ];

    for (const cand of explicitCandidates) {
      const matched = CANONICAL_MULTIMEDIA.find(
        (cm) => cm.toLowerCase() === cand.toLowerCase() || cand.toLowerCase().includes(cm.toLowerCase())
      );
      if (matched) return matched;
    }

    const textCorpus = `${job.title || ''} ${job.description || ''} ${explicitCandidates.join(' ')}`.toLowerCase();

    if (/(photo|foto|fotografi|portrait|gambar)/i.test(textCorpus)) {
      return 'Photography & Photo Editing';
    }
    if (/(shoot|shooting|rakaman|camera|videografi|filming)/i.test(textCorpus)) {
      return 'Video Production & Shoot';
    }
    if (/(edit|editing|montaj|montage|teaser|wrap-up)/i.test(textCorpus)) {
      return 'Video Editing & Event Montages';
    }
    if (/(motion|animation|animasi|graphics|stinger)/i.test(textCorpus)) {
      return 'Motion Graphics & Animation';
    }
    if (/(audio|podcast|voice|suara)/i.test(textCorpus)) {
      return 'Audio Production & Podcasts';
    }

    return 'General Multimedia Deliverables';
  }

  // Any other unit
  if (explicitCandidates.length > 0) {
    return explicitCandidates[0];
  }

  return 'General Deliverables';
};

export const SocialMediaReports: React.FC<SocialMediaReportsProps> = ({
  jobs,
  user,
  currentUnit,
  allUsers,
  unitFormSchema,
}) => {
  const isSocMed = Boolean(
    currentUnit.toLowerCase().includes('social') ||
    currentUnit.toLowerCase().includes('socmed')
  );

  // Dynamically extract Pillar & Platform options from the unit's live form_schema
  const { activeSchemaPillars, activeSchemaPlatforms } = useMemo(() => {
    const schema = Array.isArray(unitFormSchema) ? unitFormSchema : [];
    const schemaPillars: string[] = [];
    const schemaPlatforms: string[] = [];
    const seenPillars = new Set<string>();
    const seenPlatforms = new Set<string>();

    for (const field of schema) {
      const idClean = String(field?.id || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const labelClean = String(field?.label || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const opts = Array.isArray(field?.options)
        ? field.options.map((o: any) => String(o || '').trim()).filter(Boolean)
        : [];
      if (opts.length === 0) continue;

      if (idClean.includes('pillar') || labelClean.includes('pillar')) {
        opts.forEach((opt: string) => {
          const key = opt.toLowerCase();
          if (!seenPillars.has(key)) {
            seenPillars.add(key);
            schemaPillars.push(opt);
          }
        });
      } else if (
        idClean.includes('plat') ||
        labelClean.includes('plat') ||
        idClean.includes('channel') ||
        labelClean.includes('channel') ||
        idClean.includes('socmed') ||
        labelClean.includes('socmed')
      ) {
        opts.forEach((opt: string) => {
          const key = opt.toLowerCase();
          if (!seenPlatforms.has(key)) {
            seenPlatforms.add(key);
            schemaPlatforms.push(opt);
          }
        });
      }
    }

    return {
      activeSchemaPillars: schemaPillars.length > 0 ? schemaPillars : FALLBACK_PILLARS,
      activeSchemaPlatforms: schemaPlatforms.length > 0 ? schemaPlatforms : FALLBACK_PLATFORMS,
    };
  }, [unitFormSchema]);

  // Current view: 'general' (Pillars & Platforms) vs 'individual' (Staff KPI) vs 'weekly' (Weekly Log)
  const [reportView, setReportView] = useState<'general' | 'individual' | 'weekly'>(
    isSocMed ? 'general' : 'individual'
  );

  useEffect(() => {
    if (!isSocMed && reportView === 'general') {
      setReportView('individual');
    }
  }, [isSocMed, currentUnit]);

  // Year filter (default to current year, e.g. 2026)
  const currentCalendarYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState<number>(currentCalendarYear);

  // Staff filter for Individual Report (for leadership / Head Unit)
  const [selectedStaffId, setSelectedStaffId] = useState<string>('all');
  const [expandedStaffList, setExpandedStaffList] = useState<Record<number, boolean>>({});

  // Interactive Monthly & Status Filter per staff member
  const [staffMonthFilter, setStaffMonthFilter] = useState<Record<number, number | 'all'>>({});
  const [staffStatusFilter, setStaffStatusFilter] = useState<Record<number, 'all' | 'in_progress' | 'completed'>>({});

  // Chart visual presentation: 'clustered' (Excel replica) vs 'stacked'
  const [chartStyle, setChartStyle] = useState<'clustered' | 'stacked'>('clustered');
  const [hoveredChartPoint, setHoveredChartPoint] = useState<{ pillar: string; month: string; val: number; x: number; y: number } | null>(null);
  const [exportingPdfId, setExportingPdfId] = useState<string | null>(null);

  // 1. Extract Years available in the dataset
  const availableYears = useMemo(() => {
    const yearsSet = new Set<number>([currentCalendarYear]);
    jobs.forEach((job) => {
      const dates = [job.completed_at, job.start_date, job.created_at, job.deadline];
      dates.forEach((d) => {
        if (d) {
          const y = new Date(d).getFullYear();
          if (!isNaN(y) && y >= 2020 && y <= 2035) {
            yearsSet.add(y);
          }
        }
      });
    });
    return Array.from(yearsSet).sort((a, b) => b - a);
  }, [jobs, currentCalendarYear]);

  // Helper to resolve completion date (Option A) with fallbacks
  const getJobDate = (job: any): Date => {
    if (job.status === 'completed' || job.is_done) {
      if (job.completed_at) return new Date(job.completed_at);
      if (job.additional_data?.completed_at) return new Date(job.additional_data.completed_at);
      if (job.updated_at) return new Date(job.updated_at);
    }
    if (job.start_date) return new Date(job.start_date);
    if (job.deadline) return new Date(job.deadline);
    if (job.created_at) return new Date(job.created_at);
    return new Date();
  };

  // Helper to parse JSON if stored as string
  const parseSafeJson = (val: any) => {
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
        try {
          return JSON.parse(trimmed);
        } catch {
          return val;
        }
      }
    }
    return val;
  };

  // Helper to extract pillars & platforms from job
  const extractPillarsAndPlatforms = (job: any) => {
    const pillars: string[] = [];
    const platforms: string[] = [];
    const addData = parseSafeJson(job.additional_data) || {};

    const checkObj = (rawObj: any) => {
      const obj = parseSafeJson(rawObj);
      if (!obj || typeof obj !== 'object') return;

      for (const [k, rawV] of Object.entries(obj)) {
        const v = parseSafeJson(rawV);
        const kLower = k.toLowerCase().replace(/[^a-z0-9]/g, '');

        // 1. Check for Pillar fields
        if (kLower.includes('pillar')) {
          if (Array.isArray(v)) {
            pillars.push(...v);
          } else if (typeof v === 'string') {
            pillars.push(...v.split(',').map((s: string) => s.trim()));
          } else if (typeof v === 'object' && v !== null) {
            Object.entries(v).forEach(([pk, pv]) => {
              if (pv === true || pv === 'true' || pv === '1' || pv === 1) pillars.push(pk);
            });
          }
        }

        // 2. Check for Platform / Channel / Socmed fields
        if (
          kLower.includes('plat') || // matches platform, platforms, platorm
          kLower.includes('channel') ||
          kLower.includes('socmed') ||
          kLower.includes('socialmedia') ||
          kLower.includes('distribut')
        ) {
          if (Array.isArray(v)) {
            platforms.push(...v);
          } else if (typeof v === 'string') {
            platforms.push(...v.split(',').map((s: string) => s.trim()));
          } else if (typeof v === 'object' && v !== null) {
            // Checkbox maps: e.g. { "Instagram": true, "Facebook": true }
            Object.entries(v).forEach(([subK, subV]) => {
              if (subV === true || subV === 'true' || subV === '1' || subV === 1 || subV === 'checked') {
                platforms.push(subK);
              }
            });
          }
        }

        // 3. Platform name itself as key (e.g. instagram: true, facebook: true, tiktok: true)
        const knownPlatformKeys = Array.from(new Set([...activeSchemaPlatforms, ...FALLBACK_PLATFORMS, 'Threads', 'Twitter']));
        const matchedCanonical = knownPlatformKeys.find(
          (cp) => cp.toLowerCase().replace(/[^a-z0-9]/g, '') === kLower
        );
        if (matchedCanonical) {
          if (v === true || v === 'true' || v === '1' || v === 1 || v === 'checked' || v === 'yes') {
            platforms.push(matchedCanonical);
          } else if (typeof v === 'string' && v.trim() && v !== 'false' && v !== '0') {
            platforms.push(matchedCanonical);
          }
        }
      }
    };

    // 1. From selected_services
    if (Array.isArray(addData.selected_services)) {
      for (const s of addData.selected_services) {
        checkObj(s.fields);
        checkObj(s.custom_fields);
      }
    }

    // 2. From unit_assignments
    if (addData.unit_assignments && typeof addData.unit_assignments === 'object') {
      for (const [_, uMeta] of Object.entries(addData.unit_assignments as any)) {
        checkObj((uMeta as any)?.fields);
        checkObj((uMeta as any)?.custom_fields);
      }
    }

    // 3. Direct from additional_data & custom_fields
    checkObj(addData.custom_fields);
    checkObj(addData.custom_fields_data);
    checkObj(addData.specifications);
    checkObj(addData);

    // Match case-insensitively against active form_schema pillars while preserving historical/custom pillars
    const cleanPillars = Array.from(new Set(pillars.filter(Boolean))).map((p) => {
      const pMatch = activeSchemaPillars.find((cp) => cp.toLowerCase() === p.toLowerCase().trim());
      return pMatch || p.trim();
    });

    // Match against active form_schema platforms while preserving historical/custom platforms
    const cleanPlatforms = Array.from(
      new Set(
        platforms
          .filter(Boolean)
          .map((pl) => normalizePlatform(pl, activeSchemaPlatforms))
          .filter((p) => p && !['true', 'false', 'null', 'undefined'].includes(p.toLowerCase()))
      )
    );

    return {
      pillars: cleanPillars.length > 0 ? cleanPillars : ['Unassigned Pillar'],
      platforms: cleanPlatforms.length > 0 ? cleanPlatforms : ['Unassigned Platform'],
    };
  };

  // 2. Filter jobs for the selected year (All Active + Completed)
  const yearlyJobs = useMemo(() => {
    return jobs.filter((job) => {
      const d = getJobDate(job);
      return d.getFullYear() === selectedYear;
    });
  }, [jobs, selectedYear]);

  // 3. Compute Dynamic Rows for Pillars & Platforms
  // Union of active unit form_schema options + any historical/legacy ones found in selected year's jobs
  const { allPillars, allPlatforms } = useMemo(() => {
    const pList: string[] = [...activeSchemaPillars];
    const pSeen = new Set<string>(activeSchemaPillars.map((p) => p.toLowerCase()));

    const plList: string[] = [...activeSchemaPlatforms];
    const plSeen = new Set<string>(activeSchemaPlatforms.map((pl) => pl.toLowerCase()));

    yearlyJobs.forEach((job) => {
      const { pillars, platforms } = extractPillarsAndPlatforms(job);
      pillars.forEach((p) => {
        if (p && p !== 'Unassigned Pillar' && !pSeen.has(p.toLowerCase())) {
          pSeen.add(p.toLowerCase());
          pList.push(p);
        }
      });
      platforms.forEach((pl) => {
        if (pl && pl !== 'Unassigned Platform' && !plSeen.has(pl.toLowerCase())) {
          plSeen.add(pl.toLowerCase());
          plList.push(pl);
        }
      });
    });

    return {
      allPillars: pList,
      allPlatforms: plList,
    };
  }, [yearlyJobs, activeSchemaPillars, activeSchemaPlatforms]);

  // 4. Matrix 1: Pillars by Month
  const pillarsMatrix = useMemo(() => {
    // 12 months array for each pillar
    const matrix: Record<string, number[]> = {};
    allPillars.forEach((p) => {
      matrix[p] = new Array(12).fill(0);
    });

    yearlyJobs.forEach((job) => {
      const d = getJobDate(job);
      const monthIdx = d.getMonth();
      const { pillars } = extractPillarsAndPlatforms(job);

      pillars.forEach((p) => {
        if (!matrix[p]) matrix[p] = new Array(12).fill(0);
        matrix[p][monthIdx] += 1;
      });
    });

    // Compute Monthly totals (columns) and row totals
    const monthlyTotals = new Array(12).fill(0);
    const rowTotals: Record<string, number> = {};

    allPillars.forEach((p) => {
      const total = (matrix[p] || []).reduce((sum, val, idx) => {
        monthlyTotals[idx] += val;
        return sum + val;
      }, 0);
      rowTotals[p] = total;
    });

    const grandTotal = monthlyTotals.reduce((a, b) => a + b, 0);

    return {
      matrix,
      monthlyTotals,
      rowTotals,
      grandTotal,
    };
  }, [yearlyJobs, allPillars]);

  // 5. Matrix 2: Platforms by Month
  const platformsMatrix = useMemo(() => {
    const matrix: Record<string, number[]> = {};
    allPlatforms.forEach((pl) => {
      matrix[pl] = new Array(12).fill(0);
    });

    yearlyJobs.forEach((job) => {
      const d = getJobDate(job);
      const monthIdx = d.getMonth();
      const { platforms } = extractPillarsAndPlatforms(job);

      platforms.forEach((pl) => {
        if (!matrix[pl]) matrix[pl] = new Array(12).fill(0);
        matrix[pl][monthIdx] += 1;
      });
    });

    const monthlyTotals = new Array(12).fill(0);
    const rowTotals: Record<string, number> = {};

    allPlatforms.forEach((pl) => {
      const total = (matrix[pl] || []).reduce((sum, val, idx) => {
        monthlyTotals[idx] += val;
        return sum + val;
      }, 0);
      rowTotals[pl] = total;
    });

    const grandTotal = monthlyTotals.reduce((a, b) => a + b, 0);

    return {
      matrix,
      monthlyTotals,
      rowTotals,
      grandTotal,
    };
  }, [yearlyJobs, allPlatforms]);

  // 6. Dynamic Y-Axis scale calculation for executive chart
  const yAxisConfig = useMemo(() => {
    let max = 0;
    if (chartStyle === 'stacked') {
      pillarsMatrix.monthlyTotals.forEach((tot) => {
        if (tot > max) max = tot;
      });
    } else {
      allPillars.forEach((p) => {
        (pillarsMatrix.matrix[p] || []).forEach((val) => {
          if (val > max) max = val;
        });
      });
    }

    if (max <= 5) return { yMax: 5, ticks: [0, 1, 2, 3, 4, 5] };
    if (max <= 10) return { yMax: 10, ticks: [0, 2, 4, 6, 8, 10] };
    if (max <= 20) return { yMax: 20, ticks: [0, 5, 10, 15, 20] };
    if (max <= 50) return { yMax: 50, ticks: [0, 10, 20, 30, 40, 50] };
    if (max <= 100) return { yMax: 100, ticks: [0, 20, 40, 60, 80, 100] };
    if (max <= 200) return { yMax: 200, ticks: [0, 40, 80, 120, 160, 200] };

    const step = Math.ceil(max / 5 / 10) * 10;
    const yMax = step * 5;
    return {
      yMax,
      ticks: [0, step, step * 2, step * 3, step * 4, yMax],
    };
  }, [allPillars, pillarsMatrix, chartStyle]);

  // 7. Individual Staff KPI Computations
  const isRegularStaff = user?.role === 'staff' && !user?.is_unit_head && !user?.is_acting_manager;

  const staffKpiData = useMemo(() => {
    const targetUnitClean = (currentUnit || '').toLowerCase().trim();

    const staffMap: Record<number, {
      id: number;
      name: string;
      email: string;
      unit: string;
      totalAssigned: number;
      completed: number;
      inProgress: number;
      monthlyCounts: number[];
      pillarsCount: Record<string, number>;
      platformsCount: Record<string, number>;
      servicesCount: Record<string, number>;
      jobsList: any[];
    }> = {};

    // 1. Pre-populate all active unit staff from allUsers (if available)
    if (Array.isArray(allUsers) && allUsers.length > 0) {
      allUsers.forEach((u: any) => {
        const uUnit = (u.unit || '').toLowerCase().trim();
        const isMatch = Boolean(
          (targetUnitClean && uUnit === targetUnitClean) ||
          (isSocMed && (uUnit.includes('social') || uUnit.includes('socmed')))
        );
        if (isMatch && (u.role === 'staff' || u.is_unit_head)) {
          const uId = Number(u.id);
          staffMap[uId] = {
            id: uId,
            name: u.name,
            email: u.email,
            unit: u.unit || currentUnit,
            totalAssigned: 0,
            completed: 0,
            inProgress: 0,
            monthlyCounts: new Array(12).fill(0),
            pillarsCount: {},
            platformsCount: {},
            servicesCount: {},
            jobsList: [],
          };
        }
      });
    }

    // 2. Aggregate yearly jobs
    yearlyJobs.forEach((job) => {
      const staffList = job.assigned_staff || job.assigned_staff_details || [];
      const d = getJobDate(job);
      const mIdx = d.getMonth();
      const { pillars, platforms } = extractPillarsAndPlatforms(job);
      const isDone = job.status === 'completed' || job.is_done;

      if (Array.isArray(staffList) && staffList.length > 0) {
        staffList.forEach((s: any) => {
          const sUnit = (s.unit || '').toLowerCase().trim();

          // STRICT UNIT FILTER: Only display staff who belong to current unit!
          // Exclude cross-unit collaborators (e.g. Graphic & Web, Writer)
          const isUnitMember = Boolean(
            (targetUnitClean && sUnit === targetUnitClean) ||
            (isSocMed && (sUnit.includes('social') || sUnit.includes('socmed')))
          );

          if (!isUnitMember) {
            return;
          }

          const sId = Number(s.id);
          if (!staffMap[sId]) {
            staffMap[sId] = {
              id: sId,
              name: s.name || 'Unknown Staff',
              email: s.email || '',
              unit: s.unit || currentUnit,
              totalAssigned: 0,
              completed: 0,
              inProgress: 0,
              monthlyCounts: new Array(12).fill(0),
              pillarsCount: {},
              platformsCount: {},
              servicesCount: {},
              jobsList: [],
            };
          }

          const isStaffDone = Boolean(isDone || s.is_done);
          staffMap[sId].totalAssigned += 1;
          if (isStaffDone) staffMap[sId].completed += 1;
          else staffMap[sId].inProgress += 1;

          staffMap[sId].monthlyCounts[mIdx] += 1;

          if (isSocMed) {
            pillars.forEach((p) => {
              staffMap[sId].pillarsCount[p] = (staffMap[sId].pillarsCount[p] || 0) + 1;
            });
            platforms.forEach((pl) => {
              staffMap[sId].platformsCount[pl] = (staffMap[sId].platformsCount[pl] || 0) + 1;
            });
          } else {
            // Robust 3-Tier classification: Dropdown field -> Official Service -> Keyword Classifier
            const resolvedCat = resolveNonSocmedCategory(job, s.unit || currentUnit);
            staffMap[sId].servicesCount[resolvedCat] = (staffMap[sId].servicesCount[resolvedCat] || 0) + 1;
          }

          staffMap[sId].jobsList.push({ ...job, _staff_is_done: isStaffDone });
        });
      }
    });

    let list = Object.values(staffMap);

    // If regular staff, strictly filter to viewing ONLY their own report
    if (isRegularStaff) {
      list = list.filter((s) => s.id === Number(user?.id));
    }

    // Sort each staff's jobsList by date descending (newest first)
    list.forEach((s) => {
      s.jobsList.sort((a, b) => getJobDate(b).getTime() - getJobDate(a).getTime());
    });

    return list.sort((a, b) => b.completed - a.completed);
  }, [yearlyJobs, currentUnit, isRegularStaff, user?.id, allUsers, isSocMed, activeSchemaPillars, activeSchemaPlatforms]);

  // Overall Unit Performance Stats for current year
  const yearlyUnitStats = useMemo(() => {
    const total = yearlyJobs.length;
    const completed = yearlyJobs.filter((j) => j.status === 'completed' || j.is_done).length;
    const inProgress = total - completed;
    const rate = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, inProgress, rate };
  }, [yearlyJobs]);

  // CSV Export Handler
  const handleExportCSV = () => {
    const rows: string[][] = [];

    if (isSocMed) {
      // Table 1: Pillars by Month
      rows.push([`PILLARS REPORT - ${selectedYear} (${currentUnit})`]);
      rows.push(['PILLARS', ...MONTH_NAMES, 'TOTAL']);

      allPillars.forEach((p) => {
        const counts = pillarsMatrix.matrix[p] || new Array(12).fill(0);
        rows.push([p, ...counts.map(String), String(pillarsMatrix.rowTotals[p] || 0)]);
      });
      rows.push(['TOTAL', ...pillarsMatrix.monthlyTotals.map(String), String(pillarsMatrix.grandTotal)]);
      rows.push([]);

      // Table 2: Platforms by Month
      rows.push([`PLATFORM REPORT - ${selectedYear} (${currentUnit})`]);
      rows.push(['SOCIAL MEDIA', ...MONTH_NAMES, 'TOTAL']);

      allPlatforms.forEach((pl) => {
        const counts = platformsMatrix.matrix[pl] || new Array(12).fill(0);
        rows.push([pl, ...counts.map(String), String(platformsMatrix.rowTotals[pl] || 0)]);
      });
      rows.push(['TOTAL', ...platformsMatrix.monthlyTotals.map(String), String(platformsMatrix.grandTotal)]);
      rows.push([]);
    }

    // Staff KPI Performance Table (included for all units!)
    rows.push([`STAFF KPI PERFORMANCE REPORT - ${selectedYear} (${currentUnit})`]);
    rows.push(['STAFF NAME', 'EMAIL', 'UNIT', 'ASSIGNED', 'COMPLETED', 'IN PROGRESS', 'COMPLETION RATE', ...MONTH_NAMES, 'DELIVERABLES']);
    staffKpiData.forEach((staff) => {
      const compRate = staff.totalAssigned > 0 ? `${Math.round((staff.completed / staff.totalAssigned) * 100)}%` : '0%';
      const categories = Object.keys(staff.servicesCount || staff.pillarsCount || {}).join('; ');
      rows.push([
        staff.name,
        staff.email,
        staff.unit,
        String(staff.totalAssigned),
        String(staff.completed),
        String(staff.inProgress),
        compRate,
        ...staff.monthlyCounts.map(String),
        categories || 'General Tasks',
      ]);
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + rows.map((e) => e.map(val => `"${val}"`).join(',')).join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    const filenameUnit = currentUnit.replace(/[^a-zA-Z0-9]/g, '_');
    link.setAttribute('download', `${filenameUnit}_KPI_Report_${selectedYear}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Direct PDF Download Handler (generates crisp A4 landscape executive PDF without opening print dialog)
  const handlePrintSection = async (elementId: string, title: string) => {
    const elem = document.getElementById(elementId);
    if (!elem || exportingPdfId) return;

    setExportingPdfId(elementId);
    try {
      const [{ jsPDF }, { toPng }] = await Promise.all([
        import('jspdf'),
        import('html-to-image'),
      ]);

      // Ensure wide tables/charts are captured at full unclipped width
      const scrollChild = elem.querySelector('.overflow-x-auto') as HTMLElement | null;
      const captureWidth = Math.max(
        elem.offsetWidth,
        scrollChild ? scrollChild.scrollWidth + 32 : 0
      );

      const captureOptions = {
        pixelRatio: 2,
        backgroundColor: '#ffffff',
        cacheBust: true,
        width: captureWidth,
        style: {
          overflow: 'visible',
          width: `${captureWidth}px`,
          maxWidth: 'none',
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
        // Fallback if external stylesheet blocks font inspection
        dataUrl = await toPng(elem, { ...captureOptions, skipFonts: true });
      }

      // Measure rendered PNG dimensions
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

      const pageWidth = pdf.internal.pageSize.getWidth(); // 297mm
      const pageHeight = pdf.internal.pageSize.getHeight(); // 210mm
      const marginX = 14;
      const marginTop = 14;
      const contentWidth = pageWidth - marginX * 2; // 269mm

      // --- Crisp Native Vector Executive Header ---
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8);
      pdf.setTextColor(79, 70, 229); // indigo-600
      pdf.text('CORPORATE DIGITAL INNOVATION (CDI)', marginX, marginTop);

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(16);
      pdf.setTextColor(15, 23, 42); // slate-900
      pdf.text(title, marginX, marginTop + 7);

      const generatedDate = new Date().toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.5);
      pdf.setTextColor(100, 116, 139); // slate-500
      pdf.text(
        `Unit: ${currentUnit}   •   Calendar Year: ${selectedYear}   •   Generated on: ${generatedDate}`,
        marginX,
        marginTop + 12.5
      );

      // Right badge pill: EXECUTIVE PRESENTATION REPORT
      const badgeLabel = 'EXECUTIVE PRESENTATION REPORT';
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(7.5);
      const badgeTextWidth = pdf.getTextWidth(badgeLabel);
      const badgeW = badgeTextWidth + 8;
      const badgeH = 6;
      const badgeX = pageWidth - marginX - badgeW;
      const badgeY = marginTop + 2;
      pdf.setFillColor(224, 231, 255); // indigo-100
      pdf.roundedRect(badgeX, badgeY, badgeW, badgeH, 2.5, 2.5, 'F');
      pdf.setTextColor(55, 48, 163); // indigo-800
      pdf.text(badgeLabel, badgeX + 4, badgeY + 4.1);

      // Header divider line
      const dividerY = marginTop + 16.5;
      pdf.setDrawColor(226, 232, 240); // slate-200
      pdf.setLineWidth(0.4);
      pdf.line(marginX, dividerY, pageWidth - marginX, dividerY);

      // --- Place Captured Section Image Proportionally ---
      const startY = dividerY + 6;
      const maxImgHeight = pageHeight - startY - 14;
      const aspectRatio = img.naturalHeight / Math.max(1, img.naturalWidth);

      let drawWidth = contentWidth;
      let drawHeight = drawWidth * aspectRatio;

      if (drawHeight > maxImgHeight) {
        drawHeight = maxImgHeight;
        drawWidth = drawHeight / aspectRatio;
      }

      const drawX = marginX + (contentWidth - drawWidth) / 2;
      pdf.addImage(dataUrl, 'PNG', drawX, startY, drawWidth, drawHeight, undefined, 'FAST');

      // --- Footer ---
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.5);
      pdf.setTextColor(148, 163, 184); // slate-400
      pdf.text('CDI Portal — Corporate Communication & Identity', marginX, pageHeight - 7);
      pdf.text('Page 1 of 1', pageWidth - marginX, pageHeight - 7, { align: 'right' });

      // Direct file download
      const safeFileName = `${title}_${currentUnit}`
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .replace(/^_|_$/g, '');
      pdf.save(`${safeFileName}.pdf`);
    } catch (err) {
      console.error('Failed to generate direct PDF:', err);
      alert('Failed to generate PDF file. Please try again.');
    } finally {
      setExportingPdfId(null);
    }
  };

  // Top Performing Highlights
  const topPillar = useMemo(() => {
    let topName = 'N/A';
    let topCount = 0;
    Object.entries(pillarsMatrix.rowTotals).forEach(([p, count]) => {
      if (count > topCount) {
        topCount = count;
        topName = p;
      }
    });
    return { name: topName, count: topCount };
  }, [pillarsMatrix]);

  const topPlatform = useMemo(() => {
    let topName = 'N/A';
    let topCount = 0;
    Object.entries(platformsMatrix.rowTotals).forEach(([pl, count]) => {
      if (count > topCount) {
        topCount = count;
        topName = pl;
      }
    });
    return { name: topName, count: topCount };
  }, [platformsMatrix]);

  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      {/* Top Banner & Control Bar */}
      <div className="bg-white rounded-3xl p-6 md:p-8 border border-slate-100 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-100/80 text-indigo-700 text-xs font-black uppercase tracking-wider mb-2">
            {isSocMed ? <Share2 className="w-3.5 h-3.5" /> : <Building2 className="w-3.5 h-3.5" />}
            <span>{currentUnit} Intelligence & Reporting Hub</span>
          </div>
          <h2 className="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">
            {isSocMed ? 'Content Analytics & Performance Matrix' : `${currentUnit} Performance & Staff KPI Matrix`}
          </h2>
          <p className="text-xs text-slate-500 font-medium mt-1">
            {isSocMed
              ? 'Data aggregated from internal job intake forms, dynamic client specifications, and publishing completions.'
              : 'Data aggregated from assigned tickets, specialist workload allocations, and job completions.'}
          </p>
        </div>

        {/* Action Controls: Year Selector & Export Buttons */}
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {/* Year Selector */}
          <div className="flex items-center gap-1.5 bg-slate-50 px-3 py-2 rounded-2xl border border-slate-200">
            <Calendar className="w-4 h-4 text-slate-400" />
            <span className="text-xs font-bold text-slate-500">Year:</span>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="bg-transparent font-black text-slate-900 text-xs focus:outline-none cursor-pointer"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          {/* Export to CSV */}
          <button
            type="button"
            onClick={handleExportCSV}
            className="btn btn-sm bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl font-bold text-xs h-10 px-3.5 shadow-xs flex items-center gap-1.5"
            title="Download formatted CSV spreadsheet"
          >
            <Download className="w-4 h-4 text-slate-500" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* KPI Overview Metric Cards */}
      {isSocMed ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Publications ({selectedYear})</p>
              <h3 className="text-2xl font-black text-slate-900 mt-1">{pillarsMatrix.grandTotal}</h3>
              <span className="text-[11px] font-bold text-slate-500">All Active & Completed Posts</span>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold shadow-inner">
              <Layers className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Top Strategic Pillar</p>
              <h3 className="text-lg font-black text-slate-900 mt-1 truncate max-w-[160px]" title={topPillar.name}>
                {topPillar.name}
              </h3>
              <span className="text-[11px] font-bold text-indigo-600">{topPillar.count} published posts</span>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold shadow-inner">
              <Award className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Top Publishing Channel</p>
              <h3 className="text-lg font-black text-slate-900 mt-1 truncate max-w-[160px]" title={topPlatform.name}>
                {topPlatform.name}
              </h3>
              <span className="text-[11px] font-bold text-emerald-600">{topPlatform.count} total distributions</span>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold shadow-inner">
              <TrendingUp className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Active Staff Specialists</p>
              <h3 className="text-2xl font-black text-slate-900 mt-1">{staffKpiData.length}</h3>
              <span className="text-[11px] font-bold text-slate-500">Unit contributors in {selectedYear}</span>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold shadow-inner">
              <User className="w-6 h-6" />
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Requests ({selectedYear})</p>
              <h3 className="text-2xl font-black text-slate-900 mt-1">{yearlyUnitStats.total}</h3>
              <span className="text-[11px] font-bold text-slate-500">All Active & Completed</span>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold shadow-inner">
              <Layers className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-emerald-600">Completed Requests</p>
              <h3 className="text-2xl font-black text-emerald-600 mt-1">{yearlyUnitStats.completed}</h3>
              <span className="text-[11px] font-bold text-slate-500">Finalized deliverables</span>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold shadow-inner">
              <CheckCircle2 className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-indigo-600">Completion Rate</p>
              <h3 className="text-2xl font-black text-indigo-600 mt-1">{yearlyUnitStats.rate}%</h3>
              <span className="text-[11px] font-bold text-slate-500">{yearlyUnitStats.inProgress} currently in progress</span>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold shadow-inner">
              <TrendingUp className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-purple-600">Active Staff Specialists</p>
              <h3 className="text-2xl font-black text-purple-700 mt-1">{staffKpiData.length}</h3>
              <span className="text-[11px] font-bold text-slate-500">Unit contributors in {selectedYear}</span>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold shadow-inner">
              <User className="w-6 h-6" />
            </div>
          </div>
        </div>
      )}

      {/* Sub-Tab Navigation Switcher */}
      <div className="flex flex-wrap items-center gap-2 bg-slate-100 p-1.5 rounded-2xl border border-slate-200/80 w-fit">
        {isSocMed && (
          <button
            type="button"
            onClick={() => setReportView('general')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider transition-all ${
              reportView === 'general'
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>General Report (Pillars & Platforms)</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setReportView('individual')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider transition-all ${
            reportView === 'individual'
              ? 'bg-white text-indigo-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <User className="w-4 h-4" />
          <span>Individual Staff KPI</span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700">
            {staffKpiData.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setReportView('weekly')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider transition-all ${
            reportView === 'weekly'
              ? 'bg-white text-indigo-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Calendar className="w-4 h-4" />
          <span>Weekly Activity Log</span>
        </button>
      </div>

      {/* ============================================================== */}
      {/* VIEW 1: GENERAL REPORT (EXACT REPLICA OF IMAGE 2 SPREADSHEET) */}
      {/* ============================================================== */}
      {reportView === 'general' && (
        <div className="space-y-10">
          {/* 1. TABLE 1: PILLARS BY MONTH */}
          <div id="table-pillars" className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="p-5 md:p-6 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                  <span>Content Pillars by Month ({selectedYear})</span>
                </h3>
                <p className="text-xs text-slate-400 font-medium mt-0.5">
                  Monthly distribution of content strategy pillars published across the year.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black bg-blue-50 text-blue-800 px-3 py-1 rounded-full border border-blue-100">
                  Total: {pillarsMatrix.grandTotal} Posts
                </span>
                <button
                  type="button"
                  data-pdf-ignore="true"
                  disabled={exportingPdfId === 'table-pillars'}
                  onClick={() => handlePrintSection('table-pillars', `Content Pillars by Month (${selectedYear})`)}
                  className="btn btn-xs bg-white hover:bg-slate-100 text-slate-700 font-extrabold rounded-xl border border-slate-200 shadow-2xs flex items-center gap-1 transition-all h-8 px-2.5 disabled:opacity-60"
                  title="Download this table directly as PDF"
                >
                  {exportingPdfId === 'table-pillars' ? (
                    <span className="loading loading-spinner loading-xs text-indigo-600" />
                  ) : (
                    <Download className="w-3 h-3 text-slate-500" />
                  )}
                  <span>{exportingPdfId === 'table-pillars' ? 'Exporting...' : 'Export PDF'}</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="table table-sm w-full text-xs">
                <thead>
                  <tr className="bg-blue-900 text-white font-black text-[11px] uppercase tracking-wider border-b border-blue-950">
                    <th className="py-3 px-4 min-w-[200px]">Pillars</th>
                    {MONTH_SHORT.map((m) => (
                      <th key={m} className="text-center py-3 px-2.5 min-w-[50px]">{m}</th>
                    ))}
                    <th className="text-center py-3 px-4 min-w-[70px] bg-blue-950 text-amber-300 font-black">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {allPillars.map((p, idx) => {
                    const counts = pillarsMatrix.matrix[p] || new Array(12).fill(0);
                    const rowTotal = pillarsMatrix.rowTotals[p] || 0;
                    const colorStyle = PILLAR_COLORS[p.toLowerCase()] || COLOR_PALETTE[idx % COLOR_PALETTE.length];

                    return (
                      <tr key={p} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                        <td className="py-2.5 px-4 font-bold text-slate-800 flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full ${colorStyle.bg}`} />
                          <span>{p}</span>
                        </td>
                        {counts.map((c, mIdx) => (
                          <td
                            key={mIdx}
                            className={`text-center py-2.5 px-2 font-semibold ${
                              c > 0 ? 'text-slate-900 font-extrabold' : 'text-slate-300'
                            }`}
                          >
                            {c}
                          </td>
                        ))}
                        <td className="text-center py-2.5 px-4 font-black text-indigo-700 bg-slate-100/70">
                          {rowTotal}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 font-black text-slate-900 border-t-2 border-slate-300 text-xs uppercase">
                    <td className="py-3 px-4 font-black">Total</td>
                    {pillarsMatrix.monthlyTotals.map((tot, idx) => (
                      <td key={idx} className="text-center py-3 px-2 font-black text-blue-900">
                        {tot}
                      </td>
                    ))}
                    <td className="text-center py-3 px-4 font-black text-white bg-blue-900 text-sm">
                      {pillarsMatrix.grandTotal}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* 2. TABLE 2: PLATFORM BY MONTH */}
          <div id="table-platforms" className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="p-5 md:p-6 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                  <span>Publishing Platforms by Month ({selectedYear})</span>
                </h3>
                <p className="text-xs text-slate-400 font-medium mt-0.5">
                  Monthly distribution of content deployed per social media platform.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black bg-emerald-50 text-emerald-800 px-3 py-1 rounded-full border border-emerald-100">
                  Total: {platformsMatrix.grandTotal} Deliverables
                </span>
                <button
                  type="button"
                  data-pdf-ignore="true"
                  disabled={exportingPdfId === 'table-platforms'}
                  onClick={() => handlePrintSection('table-platforms', `Publishing Platforms by Month (${selectedYear})`)}
                  className="btn btn-xs bg-white hover:bg-slate-100 text-slate-700 font-extrabold rounded-xl border border-slate-200 shadow-2xs flex items-center gap-1 transition-all h-8 px-2.5 disabled:opacity-60"
                  title="Download this table directly as PDF"
                >
                  {exportingPdfId === 'table-platforms' ? (
                    <span className="loading loading-spinner loading-xs text-indigo-600" />
                  ) : (
                    <Download className="w-3 h-3 text-slate-500" />
                  )}
                  <span>{exportingPdfId === 'table-platforms' ? 'Exporting...' : 'Export PDF'}</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="table table-sm w-full text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white font-black text-[11px] uppercase tracking-wider border-b border-slate-950">
                    <th className="py-3 px-4 min-w-[200px]">Social Media Platform</th>
                    {MONTH_SHORT.map((m) => (
                      <th key={m} className="text-center py-3 px-2.5 min-w-[50px]">{m}</th>
                    ))}
                    <th className="text-center py-3 px-4 min-w-[70px] bg-slate-950 text-amber-300 font-black">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {allPlatforms.map((pl, idx) => {
                    const counts = platformsMatrix.matrix[pl] || new Array(12).fill(0);
                    const rowTotal = platformsMatrix.rowTotals[pl] || 0;

                    return (
                      <tr key={pl} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                        <td className="py-2.5 px-4 font-bold text-slate-800">
                          {pl}
                        </td>
                        {counts.map((c, mIdx) => (
                          <td
                            key={mIdx}
                            className={`text-center py-2.5 px-2 font-semibold ${
                              c > 0 ? 'text-slate-900 font-extrabold' : 'text-slate-300'
                            }`}
                          >
                            {c}
                          </td>
                        ))}
                        <td className="text-center py-2.5 px-4 font-black text-indigo-700 bg-slate-100/70">
                          {rowTotal}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 font-black text-slate-900 border-t-2 border-slate-300 text-xs uppercase">
                    <td className="py-3 px-4 font-black">Total</td>
                    {platformsMatrix.monthlyTotals.map((tot, idx) => (
                      <td key={idx} className="text-center py-3 px-2 font-black text-slate-900">
                        {tot}
                      </td>
                    ))}
                    <td className="text-center py-3 px-4 font-black text-white bg-slate-900 text-sm">
                      {platformsMatrix.grandTotal}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* 3. GROUPED BAR CHART: PILLARS BY MONTH (EXECUTIVE EXCEL REPLICA) */}
          <div id="chart-pillars" className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 md:p-8 space-y-6">
            {/* Top Bar: Title, Chart Mode Switcher, and Export Action */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-5">
              <div>
                <div className="flex items-center gap-3">
                  <h3 className="text-xl font-black text-slate-900 tracking-tight italic">
                    Pillars by Month ({selectedYear})
                  </h3>
                  <span className="badge badge-sm font-bold bg-slate-100 text-slate-700 border-slate-200">
                    {pillarsMatrix.grandTotal} Total Publications
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-medium mt-1">
                  Standard grouped column distribution of strategic content pillars across 12 calendar months.
                </p>
              </div>

              <div data-pdf-ignore="true" className="flex flex-wrap items-center gap-2">
                {/* Switcher: Clustered vs Stacked */}
                <div className="bg-slate-100 p-1 rounded-xl flex items-center gap-1 border border-slate-200/60">
                  <button
                    type="button"
                    onClick={() => setChartStyle('clustered')}
                    className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                      chartStyle === 'clustered'
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span>📊</span>
                    <span>Clustered</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartStyle('stacked')}
                    className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                      chartStyle === 'stacked'
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span>📈</span>
                    <span>Stacked</span>
                  </button>
                </div>

                {/* Export PDF Button */}
                <button
                  type="button"
                  data-pdf-ignore="true"
                  disabled={exportingPdfId === 'chart-pillars'}
                  onClick={() => handlePrintSection('chart-pillars', `Pillars by Month Chart (${selectedYear})`)}
                  className="btn btn-sm bg-white hover:bg-slate-50 text-slate-700 font-extrabold rounded-xl border border-slate-200 shadow-2xs flex items-center gap-1.5 transition-all disabled:opacity-60"
                  title="Download this chart directly as PDF"
                >
                  {exportingPdfId === 'chart-pillars' ? (
                    <span className="loading loading-spinner loading-xs text-indigo-600" />
                  ) : (
                    <Download className="w-3.5 h-3.5 text-slate-500" />
                  )}
                  <span>{exportingPdfId === 'chart-pillars' ? 'Exporting...' : 'Export PDF'}</span>
                </button>
              </div>
            </div>

            {/* SVG Chart Canvas */}
            <div className="w-full overflow-x-auto relative pt-2">
              <div className="min-w-[850px] w-full">
                {(() => {
                  // Coordinate specifications for 1000 x 410 viewBox
                  const svgWidth = 1000;
                  const svgHeight = 410;
                  const plotX = 60;
                  const plotRight = 740;
                  const plotWidth = plotRight - plotX; // 680px
                  const plotTop = 35;
                  const plotBottom = 370;
                  const plotHeight = plotBottom - plotTop; // 335px
                  const monthSlotWidth = plotWidth / 12; // ~56.67px per month
                  const svgFontFamily = "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";

                  const { yMax, ticks } = yAxisConfig;

                  return (
                    <svg
                      viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                      className="w-full h-auto select-none font-sans"
                      style={{ maxHeight: '460px' }}
                    >
                      {/* 1. Horizontal Grid Lines & Y-Axis Labels */}
                      {ticks.map((tickVal) => {
                        const yPos = plotBottom - (tickVal / yMax) * plotHeight;
                        const isZero = tickVal === 0;

                        return (
                          <g key={`tick-${tickVal}`}>
                            {/* Horizontal Line */}
                            <line
                              x1={plotX}
                              y1={yPos}
                              x2={plotRight}
                              y2={yPos}
                              stroke={isZero ? '#94a3b8' : '#e2e8f0'}
                              strokeWidth={isZero ? 1.5 : 1}
                              strokeDasharray={isZero ? 'none' : '3,3'}
                            />
                            {/* Tick Label */}
                            <text
                              x={plotX - 12}
                              y={yPos + 4}
                              textAnchor="end"
                              fontFamily={svgFontFamily}
                              fontSize="11"
                              fontWeight="600"
                              fill="#64748b"
                            >
                              {tickVal}
                            </text>
                          </g>
                        );
                      })}

                      {/* 2. Left Y-Axis Vertical Line */}
                      <line
                        x1={plotX}
                        y1={plotTop - 5}
                        x2={plotX}
                        y2={plotBottom}
                        stroke="#94a3b8"
                        strokeWidth={1.5}
                      />

                      {/* 3. Monthly Columns & Bars */}
                      {MONTH_NAMES.map((mName, mIdx) => {
                        const slotCenterX = plotX + mIdx * monthSlotWidth + monthSlotWidth / 2;
                        const shortMonth = MONTH_SHORT[mIdx].toUpperCase();

                        // Ticks on baseline
                        const tickX = plotX + (mIdx + 1) * monthSlotWidth;

                        return (
                          <g key={mName}>
                            {/* Baseline month separator tick */}
                            {mIdx < 11 && (
                              <line
                                x1={tickX}
                                y1={plotBottom}
                                x2={tickX}
                                y2={plotBottom + 4}
                                stroke="#cbd5e1"
                                strokeWidth={1}
                              />
                            )}

                            {/* Single Month Label below baseline */}
                            <text
                              x={slotCenterX}
                              y={plotBottom + 20}
                              textAnchor="middle"
                              fontFamily={svgFontFamily}
                              fontSize="10"
                              fontWeight="800"
                              fill="#334155"
                              letterSpacing="0.05em"
                            >
                              {shortMonth}
                            </text>

                            {/* --- BARS RENDERING: CLUSTERED MODE --- */}
                            {chartStyle === 'clustered' && (() => {
                              const numPillars = allPillars.length;
                              const clusterWidth = Math.min(monthSlotWidth * 0.88, 48);
                              const barWidth = Math.max(clusterWidth / numPillars, 5);
                              const groupStartX = slotCenterX - (numPillars * barWidth) / 2;

                              return allPillars.map((p, pIdx) => {
                                const val = (pillarsMatrix.matrix[p] || [])[mIdx] || 0;
                                const color = PILLAR_COLORS[p.toLowerCase()] || COLOR_PALETTE[pIdx % COLOR_PALETTE.length];
                                const barX = groupStartX + pIdx * barWidth;
                                const barHeight = val > 0 ? (val / yMax) * plotHeight : 0;
                                const barY = plotBottom - barHeight;

                                if (val === 0) return null;

                                return (
                                  <g
                                    key={p}
                                    className="cursor-pointer transition-opacity hover:opacity-85"
                                    onMouseEnter={() => {
                                      setHoveredChartPoint({
                                        pillar: p,
                                        month: mName,
                                        val,
                                        x: barX + barWidth / 2,
                                        y: barY,
                                      });
                                    }}
                                    onMouseLeave={() => setHoveredChartPoint(null)}
                                  >
                                    {/* Bar Rectangle with rounded top */}
                                    <rect
                                      x={barX + 0.5}
                                      y={barY}
                                      width={Math.max(barWidth - 1, 3)}
                                      height={barHeight}
                                      fill={color.fill}
                                      rx={2}
                                      className="transition-all"
                                    />

                                    {/* Value Number above bar */}
                                    <text
                                      x={barX + (barWidth - 1) / 2}
                                      y={barY - 4}
                                      textAnchor="middle"
                                      fontFamily={svgFontFamily}
                                      fontSize="9"
                                      fontWeight="800"
                                      fill="#1e293b"
                                    >
                                      {val}
                                    </text>
                                  </g>
                                );
                              });
                            })()}

                            {/* --- BARS RENDERING: STACKED MODE --- */}
                            {chartStyle === 'stacked' && (() => {
                              const stackColWidth = 28;
                              const stackColX = slotCenterX - stackColWidth / 2;
                              let accumY = plotBottom;
                              const monthTotal = pillarsMatrix.monthlyTotals[mIdx] || 0;

                              return (
                                <g key={`stacked-${mIdx}`}>
                                  {allPillars.map((p, pIdx) => {
                                    const val = (pillarsMatrix.matrix[p] || [])[mIdx] || 0;
                                    if (val === 0) return null;

                                    const color = PILLAR_COLORS[p.toLowerCase()] || COLOR_PALETTE[pIdx % COLOR_PALETTE.length];
                                    const segHeight = (val / yMax) * plotHeight;
                                    const segY = accumY - segHeight;
                                    accumY = segY;

                                    return (
                                      <g
                                        key={p}
                                        className="cursor-pointer transition-opacity hover:opacity-85"
                                        onMouseEnter={() => {
                                          setHoveredChartPoint({
                                            pillar: p,
                                            month: mName,
                                            val,
                                            x: slotCenterX,
                                            y: segY,
                                          });
                                        }}
                                        onMouseLeave={() => setHoveredChartPoint(null)}
                                      >
                                        <rect
                                          x={stackColX}
                                          y={segY}
                                          width={stackColWidth}
                                          height={segHeight}
                                          fill={color.fill}
                                          rx={segY === plotBottom - segHeight ? 2 : 0}
                                        />
                                        {segHeight >= 14 && (
                                          <text
                                            x={slotCenterX}
                                            y={segY + segHeight / 2 + 3}
                                            textAnchor="middle"
                                            fontFamily={svgFontFamily}
                                            fontSize="9"
                                            fontWeight="800"
                                            fill="#ffffff"
                                            className="pointer-events-none"
                                          >
                                            {val}
                                          </text>
                                        )}
                                      </g>
                                    );
                                  })}

                                  {/* Total on top of stacked bar */}
                                  {monthTotal > 0 && (
                                    <text
                                      x={slotCenterX}
                                      y={accumY - 5}
                                      textAnchor="middle"
                                      fontFamily={svgFontFamily}
                                      fontSize="10"
                                      fontWeight="800"
                                      fill="#1e293b"
                                    >
                                      {monthTotal}
                                    </text>
                                  )}
                                </g>
                              );
                            })()}
                          </g>
                        );
                      })}

                      {/* 4. Bottom Baseline Axis */}
                      <line
                        x1={plotX}
                        y1={plotBottom}
                        x2={plotRight}
                        y2={plotBottom}
                        stroke="#94a3b8"
                        strokeWidth={1.5}
                      />

                      {/* 5. Right-Side Vertical Legend (Spacious layout with explicit SVG typography for crisp PDF export) */}
                      <g transform={`translate(${plotRight + 22}, ${plotTop})`}>
                        {/* Legend Background Box */}
                        <rect
                          x={0}
                          y={-10}
                          width={230}
                          height={Math.max(allPillars.length * 28 + 38, 148)}
                          fill="#f8fafc"
                          stroke="#e2e8f0"
                          strokeWidth={1}
                          rx={10}
                        />

                        {/* Legend Header */}
                        <text
                          x={14}
                          y={14}
                          fontFamily={svgFontFamily}
                          fontSize="10"
                          fontWeight="800"
                          fill="#64748b"
                          letterSpacing="0.06em"
                        >
                          STRATEGIC PILLARS
                        </text>

                        {/* Subtle Divider */}
                        <line
                          x1={14}
                          y1={22}
                          x2={216}
                          y2={22}
                          stroke="#e2e8f0"
                          strokeWidth={1}
                        />

                        {/* Legend Items */}
                        {allPillars.map((p, pIdx) => {
                          const color = PILLAR_COLORS[p.toLowerCase()] || COLOR_PALETTE[pIdx % COLOR_PALETTE.length];
                          const itemY = 42 + pIdx * 28;
                          const totalForPillar = pillarsMatrix.rowTotals[p] || 0;

                          return (
                            <g key={p} className="select-none cursor-default">
                              {/* Color Box */}
                              <rect
                                x={14}
                                y={itemY - 9}
                                width={11}
                                height={11}
                                rx={2.5}
                                fill={color.fill}
                              />
                              {/* Pillar Label (explicit fontSize/fill so PDF never overflows or overlaps count) */}
                              <text
                                x={33}
                                y={itemY}
                                fontFamily={svgFontFamily}
                                fontSize="11"
                                fontWeight="600"
                                fill="#334155"
                              >
                                {p.length > 23 ? `${p.slice(0, 22)}…` : p}
                              </text>
                              {/* Pillar Total Count */}
                              <text
                                x={216}
                                y={itemY}
                                textAnchor="end"
                                fontFamily={svgFontFamily}
                                fontSize="11"
                                fontWeight="800"
                                fill="#475569"
                              >
                                {totalForPillar}
                              </text>
                            </g>
                          );
                        })}
                      </g>

                      {/* 6. Hover Tooltip Overlay */}
                      {hoveredChartPoint && (
                        <g
                          transform={`translate(${Math.min(
                            Math.max(hoveredChartPoint.x, 80),
                            plotRight - 70
                          )}, ${Math.max(hoveredChartPoint.y - 45, 15)})`}
                          className="pointer-events-none"
                        >
                          <rect
                            x={-75}
                            y={0}
                            width={150}
                            height={38}
                            rx={6}
                            fill="#0f172a"
                            className="shadow-xl"
                          />
                          <text
                            x={0}
                            y={15}
                            textAnchor="middle"
                            className="text-[9.5px] font-bold fill-slate-300"
                          >
                            {hoveredChartPoint.month} • {hoveredChartPoint.pillar}
                          </text>
                          <text
                            x={0}
                            y={29}
                            textAnchor="middle"
                            className="text-[11px] font-black fill-emerald-400"
                          >
                            {hoveredChartPoint.val} {hoveredChartPoint.val === 1 ? 'publication' : 'publications'}
                          </text>
                        </g>
                      )}
                    </svg>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* VIEW 2: INDIVIDUAL STAFF KPI REPORT                            */}
      {/* ============================================================== */}
      {reportView === 'individual' && (
        <div className="space-y-6">
          {/* Header & Filter */}
          <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-black text-slate-900">
                Staff KPI Performance & Deliverables ({selectedYear})
              </h3>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                Detailed workload distribution, monthly output, and content delivery metrics per specialist.
              </p>
            </div>

            {/* Filter by staff (for Manager / Head Unit / Admin) */}
            {!isRegularStaff && staffKpiData.length > 1 && (
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Filter Staff:</span>
                <select
                  value={selectedStaffId}
                  onChange={(e) => setSelectedStaffId(e.target.value)}
                  className="select select-sm select-bordered rounded-xl text-xs font-bold bg-white"
                >
                  <option value="all">All Staff Members ({staffKpiData.length})</option>
                  {staffKpiData.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Staff KPI Cards */}
          {staffKpiData.length === 0 ? (
            <div className="bg-white rounded-3xl p-12 border border-slate-100 text-center space-y-2">
              <User className="w-10 h-10 text-slate-300 mx-auto" />
              <h4 className="text-sm font-extrabold text-slate-700">No Staff Activity Found in {selectedYear}</h4>
              <p className="text-xs text-slate-400">
                No tickets or publications were assigned to unit staff members in this calendar year.
              </p>
            </div>
          ) : (
            staffKpiData
              .filter((s) => selectedStaffId === 'all' || String(s.id) === selectedStaffId)
              .map((staff) => {
                const isExpanded = Boolean(expandedStaffList[staff.id]);
                const compRate = staff.totalAssigned > 0 ? Math.round((staff.completed / staff.totalAssigned) * 100) : 0;

                return (
                  <div
                    key={staff.id}
                    className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden transition-all"
                  >
                    {/* Staff Summary Card Header */}
                    <div className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-slate-100">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white font-black text-base flex items-center justify-center shadow-md shadow-indigo-600/20">
                          {staff.name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-base font-black text-slate-900">{staff.name}</h4>
                            <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-100">
                              {staff.unit}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 font-medium">{staff.email}</p>
                        </div>
                      </div>

                      {/* KPI Summary Metrics */}
                      <div className="flex items-center gap-4 sm:gap-6 shrink-0 flex-wrap">
                        <div className="text-center sm:text-right">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Assigned</span>
                          <span className="text-lg font-black text-slate-900">{staff.totalAssigned}</span>
                        </div>

                        <div className="text-center sm:text-right">
                          <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider block">Completed</span>
                          <span className="text-lg font-black text-emerald-600">{staff.completed}</span>
                        </div>

                        <div className="text-center sm:text-right">
                          <span className="text-[10px] font-bold text-amber-600 uppercase tracking-wider block">In Progress</span>
                          <span className="text-lg font-black text-amber-600">{staff.inProgress}</span>
                        </div>

                        <div className="text-center sm:text-right pl-3 border-l border-slate-100">
                          <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider block">Completion</span>
                          <span className="text-lg font-black text-indigo-600">{compRate}%</span>
                        </div>

                        <button
                          type="button"
                          onClick={() => setExpandedStaffList({ ...expandedStaffList, [staff.id]: !isExpanded })}
                          className="btn btn-sm btn-ghost rounded-xl text-slate-600 font-bold text-xs flex items-center gap-1"
                        >
                          <span>{isExpanded ? 'Hide Details' : 'View Breakdown'}</span>
                          {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {/* Expandable Breakdown Body */}
                    {isExpanded && (
                      <div className="p-6 md:p-8 bg-slate-50/50 space-y-6">
                        {/* Monthly Output Distribution (Interactive Month Filter) */}
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <h5 className="text-xs font-black uppercase tracking-wider text-slate-500">
                              Monthly Output Distribution ({selectedYear})
                            </h5>
                            {(staffMonthFilter[staff.id] !== undefined && staffMonthFilter[staff.id] !== 'all') && (
                              <button
                                type="button"
                                onClick={() => setStaffMonthFilter({ ...staffMonthFilter, [staff.id]: 'all' })}
                                className="text-[10px] font-black text-indigo-600 hover:text-indigo-800 underline uppercase"
                              >
                                Showing {MONTH_NAMES[staffMonthFilter[staff.id] as number]} • Clear Filter
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-6 sm:grid-cols-12 gap-2 text-center">
                            {MONTH_SHORT.map((m, idx) => {
                              const count = staff.monthlyCounts[idx] || 0;
                              const isSelected = staffMonthFilter[staff.id] === idx;
                              return (
                                <button
                                  type="button"
                                  key={m}
                                  onClick={() => {
                                    setStaffMonthFilter({
                                      ...staffMonthFilter,
                                      [staff.id]: isSelected ? 'all' : idx,
                                    });
                                  }}
                                  className={`p-2.5 rounded-xl border text-xs transition-all flex flex-col items-center justify-center ${
                                    isSelected
                                      ? 'bg-indigo-600 border-indigo-600 text-white shadow-md ring-2 ring-indigo-500/30'
                                      : count > 0
                                      ? 'bg-white border-indigo-200 text-indigo-900 font-black hover:border-indigo-400 hover:bg-indigo-50/40 shadow-2xs cursor-pointer'
                                      : 'bg-slate-100/60 border-slate-200/60 text-slate-400 font-medium hover:bg-slate-100 cursor-pointer'
                                  }`}
                                  title={`Click to filter assigned requests for ${MONTH_NAMES[idx]}`}
                                >
                                  <span className={`text-[9px] uppercase tracking-wider block ${isSelected ? 'text-indigo-100' : 'text-slate-400'}`}>
                                    {m}
                                  </span>
                                  <span className="text-sm font-black mt-0.5 block">{count}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Breakdown: Pillars & Platforms (for SocMed) vs Service Deliverables (for Other Units) */}
                        {isSocMed ? (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-2xs space-y-2">
                              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                                Pillar Contribution
                              </span>
                              <div className="space-y-1.5">
                                {Object.entries(staff.pillarsCount).length === 0 ? (
                                  <span className="text-xs text-slate-400 italic">No pillars recorded</span>
                                ) : (
                                  Object.entries(staff.pillarsCount).map(([pName, count]) => (
                                    <div key={pName} className="flex items-center justify-between text-xs">
                                      <span className="font-bold text-slate-700">{pName}</span>
                                      <span className="font-extrabold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md">
                                        {count}
                                      </span>
                                    </div>
                                  ))
                                )}
                              </div>
                            </div>

                            <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-2xs space-y-2">
                              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                                Platform Distribution
                              </span>
                              <div className="space-y-1.5">
                                {Object.entries(staff.platformsCount).length === 0 ? (
                                  <span className="text-xs text-slate-400 italic">No platforms recorded</span>
                                ) : (
                                  Object.entries(staff.platformsCount).map(([plName, count]) => (
                                    <div key={plName} className="flex items-center justify-between text-xs">
                                      <span className="font-bold text-slate-700">{plName}</span>
                                      <span className="font-extrabold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md">
                                        {count}
                                      </span>
                                    </div>
                                  ))
                                )}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-2xs space-y-2">
                            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                              Deliverable & Service Category Contribution
                            </span>
                            {Object.keys(staff.servicesCount).length === 0 ? (
                              <span className="text-xs text-slate-400 italic">No specific service categories recorded</span>
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                                {Object.entries(staff.servicesCount)
                                  .sort((a, b) => b[1] - a[1])
                                  .map(([sName, count]) => (
                                    <div
                                      key={sName}
                                      className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50/80 hover:bg-slate-100/70 border border-slate-200/60 text-xs transition-colors"
                                    >
                                      <span className="font-bold text-slate-800 truncate pr-2" title={sName}>
                                        {sName}
                                      </span>
                                      <span className="font-black text-indigo-700 bg-white border border-indigo-200 px-2 py-0.5 rounded-md shadow-2xs shrink-0">
                                        {count}
                                      </span>
                                    </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Assigned Requests Handled in Selected Year (Interactive Month & Status Filter) */}
                        {(() => {
                          const activeMonthIdx = staffMonthFilter[staff.id] ?? 'all';
                          const activeStatus = staffStatusFilter[staff.id] ?? 'all';

                          // Active months that have assigned jobs for this staff
                          const activeMonthsWithJobs = MONTH_SHORT.map((m, idx) => ({
                            name: m,
                            fullName: MONTH_NAMES[idx],
                            idx,
                            count: staff.monthlyCounts[idx] || 0,
                          })).filter((item) => item.count > 0);

                          let monthScoped = staff.jobsList;
                          if (activeMonthIdx !== 'all') {
                            monthScoped = monthScoped.filter((j: any) => getJobDate(j).getMonth() === activeMonthIdx);
                          }

                          const isJobDoneForStaff = (j: any) => Boolean(j._staff_is_done || j.status === 'completed' || j.is_done);
                          const totalInScope = monthScoped.length;
                          const inProgressInScope = monthScoped.filter((j: any) => !isJobDoneForStaff(j)).length;
                          const completedInScope = monthScoped.filter((j: any) => isJobDoneForStaff(j)).length;

                          let filtered = monthScoped;
                          if (activeStatus === 'in_progress') {
                            filtered = filtered.filter((j: any) => !isJobDoneForStaff(j));
                          } else if (activeStatus === 'completed') {
                            filtered = filtered.filter((j: any) => isJobDoneForStaff(j));
                          }

                          return (
                            <div className="space-y-3 pt-2">
                              {/* Header & Filter Controls Bar */}
                              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-200/80 pb-3">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs font-black uppercase tracking-wider text-slate-800">
                                    Assigned Requests {activeMonthIdx !== 'all' ? `in ${MONTH_NAMES[activeMonthIdx as number]}` : `in ${selectedYear}`}
                                  </span>
                                  <span className="badge badge-sm font-black bg-indigo-50 text-indigo-700 border-indigo-200">
                                    {filtered.length} {filtered.length === 1 ? 'Job' : 'Jobs'}
                                  </span>
                                  {activeMonthIdx !== 'all' && (
                                    <button
                                      type="button"
                                      onClick={() => setStaffMonthFilter({ ...staffMonthFilter, [staff.id]: 'all' })}
                                      className="text-[10px] font-extrabold text-slate-500 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 px-2 py-0.5 rounded-md transition-colors"
                                      title="Reset to all months"
                                    >
                                      ✕ Reset Month
                                    </button>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  {/* 1. Explicit Month Tabs (All Months, Jul, Oct, Nov...) */}
                                  <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/60 overflow-x-auto">
                                    <span className="text-[10px] font-black uppercase text-slate-500 px-2 flex items-center gap-1">
                                      <Calendar className="w-3 h-3 text-indigo-600" />
                                      <span>Month:</span>
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => setStaffMonthFilter({ ...staffMonthFilter, [staff.id]: 'all' })}
                                      className={`px-2.5 py-1 text-[10px] font-black rounded-lg transition-all ${
                                        activeMonthIdx === 'all'
                                          ? 'bg-indigo-600 text-white shadow-2xs'
                                          : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                                      }`}
                                    >
                                      All
                                    </button>
                                    {activeMonthsWithJobs.map((mObj) => (
                                      <button
                                        key={mObj.idx}
                                        type="button"
                                        onClick={() => setStaffMonthFilter({ ...staffMonthFilter, [staff.id]: mObj.idx })}
                                        className={`px-2.5 py-1 text-[10px] font-black rounded-lg transition-all ${
                                          activeMonthIdx === mObj.idx
                                            ? 'bg-indigo-600 text-white shadow-2xs'
                                            : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                                        }`}
                                      >
                                        {mObj.name} ({mObj.count})
                                      </button>
                                    ))}
                                  </div>

                                  {/* 2. Status Filter Tabs: All, In Progress, Completed */}
                                  <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/60">
                                    <button
                                      type="button"
                                      onClick={() => setStaffStatusFilter({ ...staffStatusFilter, [staff.id]: 'all' })}
                                      className={`px-2.5 py-1 text-[10px] font-black rounded-lg transition-all ${
                                        activeStatus === 'all'
                                          ? 'bg-slate-900 text-white shadow-2xs'
                                          : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                                      }`}
                                    >
                                      All ({totalInScope})
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setStaffStatusFilter({ ...staffStatusFilter, [staff.id]: 'in_progress' })}
                                      className={`px-2.5 py-1 text-[10px] font-black rounded-lg transition-all ${
                                        activeStatus === 'in_progress'
                                          ? 'bg-amber-600 text-white shadow-2xs'
                                          : 'text-amber-700 hover:text-amber-900 hover:bg-white/60'
                                      }`}
                                    >
                                      In Progress ({inProgressInScope})
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setStaffStatusFilter({ ...staffStatusFilter, [staff.id]: 'completed' })}
                                      className={`px-2.5 py-1 text-[10px] font-black rounded-lg transition-all ${
                                        activeStatus === 'completed'
                                          ? 'bg-emerald-600 text-white shadow-2xs'
                                          : 'text-emerald-700 hover:text-emerald-900 hover:bg-white/60'
                                      }`}
                                    >
                                      Completed ({completedInScope})
                                    </button>
                                  </div>
                                </div>
                              </div>

                              {/* Requests List Container */}
                              {filtered.length === 0 ? (
                                <div className="p-6 text-center bg-white rounded-2xl border border-slate-100 text-slate-400 text-xs font-semibold">
                                  No requests found matching this month & status filter.
                                </div>
                              ) : (
                                <div className="max-h-80 overflow-y-auto space-y-1.5 pr-1">
                                  {filtered.map((job: any) => (
                                    <div
                                      key={job.id}
                                      className="bg-white p-3 rounded-xl border border-slate-100 flex items-center justify-between text-xs hover:border-indigo-100 transition-colors shadow-2xs"
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        <span className="font-black text-indigo-700 shrink-0">#{job.ticket_no || job.id}</span>
                                        <span className="font-bold text-slate-800 truncate" title={job.title}>
                                          {job.title}
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-2 shrink-0">
                                        <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md ${
                                          isJobDoneForStaff(job)
                                            ? 'bg-emerald-100 text-emerald-800'
                                            : 'bg-amber-100 text-amber-800'
                                        }`}>
                                          {isJobDoneForStaff(job) ? 'Done' : 'Processing'}
                                        </span>
                                        <Link
                                          to={`/portal/job-requests/${job.id}`}
                                          className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-indigo-600 transition-colors"
                                          title="Open ticket details"
                                        >
                                          <ExternalLink className="w-3.5 h-3.5" />
                                        </Link>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                );
              })
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* VIEW 3: WEEKLY ACTIVITY LOG                                   */}
      {/* ============================================================== */}
      {reportView === 'weekly' && (
        <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-4 md:p-6">
          <ReportsPage embedded={true} overrideUnit={currentUnit} />
        </div>
      )}
    </div>
  );
};
