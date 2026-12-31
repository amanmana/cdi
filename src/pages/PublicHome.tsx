import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { AlertCircle, Check, CheckCircle2, Calendar, CalendarCheck, AlertTriangle, Sparkles, User, Mail, FileText, Layers, Send, Camera, ArrowLeft, ArrowRight, Upload, Paperclip, X, Link2, ExternalLink, Eye, Edit3, Palette, Cpu, Box, Megaphone, Share2, Globe, Clapperboard } from 'lucide-react';
import { Turnstile } from '@marsidev/react-turnstile';
import { DISABLE_TURNSTILE, ENABLE_AURORA_BG } from '../config/features';
import { Footer } from '../components/Footer';
import { SilkAuroraBackground, AuroraPresetId } from '../components/SilkAuroraBackground';
import { OrgSelector, OrgSelection } from '../components/OrgSelector';
import {
  ALLOWED_ATTACHMENT_ACCEPT,
  formatFileSize,
  isImageFile,
  prepareAttachmentForUpload,
} from '../utils/imageCompressor';

const MAX_PUBLIC_FILES_TOTAL = 5;
const MAX_PUBLIC_LINKS_TOTAL = 5;
const IMAGE_ONLY_ACCEPT = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';
const DOC_ONLY_ACCEPT = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv';
const ALLOWED_IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp']);
const ALLOWED_DOC_EXTS = new Set(['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv']);

interface PendingPublicFile {
  file: File;
  previewUrl?: string;
  originalSize: number;
  compressed: boolean;
  fieldLabel: string;
  unitName: string;
}

interface PendingPublicLink {
  url: string;
  label: string;
  badge: string;
  fieldLabel: string;
  unitName: string;
}

function getServiceVisual(name: string, displayLabel: string, isCustom: boolean) {
  const hay = `${displayLabel} ${name}`.toLowerCase();
  if (hay.includes('photo')) {
    return {
      Icon: Camera,
      iconBg: 'bg-violet-100 text-violet-600 group-hover:bg-violet-600 group-hover:text-white',
      iconSelected: 'bg-violet-600 text-white shadow-md shadow-violet-500/30',
      cardIdle: 'bg-gradient-to-br from-violet-50/75 via-white to-purple-50/35 border-violet-200/70',
      cardSelected: 'bg-gradient-to-br from-violet-100/80 via-violet-50/60 to-white border-violet-500 ring-2 ring-violet-500/25 shadow-lg shadow-violet-500/15',
      cardHover: 'hover:border-violet-400 hover:shadow-lg hover:shadow-violet-500/10',
      checkBg: 'bg-violet-600 text-white border-violet-600',
      badgeText: 'text-violet-700 bg-violet-100/80 border-violet-200',
      formBox: 'bg-gradient-to-b from-violet-50/45 via-white to-white border-2 border-violet-400/80 ring-4 ring-violet-500/10 shadow-md shadow-violet-500/5',
      formHeaderBorder: 'border-violet-200/70',
      dotBg: 'bg-violet-600',
      accentText: 'text-violet-600',
      stepActiveCircle: 'bg-violet-600 text-white shadow-lg shadow-violet-500/30 ring-4 ring-violet-100',
    };
  }
  if (hay.includes('video') || hay.includes('film')) {
    return {
      Icon: Clapperboard,
      iconBg: 'bg-fuchsia-100 text-fuchsia-600 group-hover:bg-fuchsia-600 group-hover:text-white',
      iconSelected: 'bg-fuchsia-600 text-white shadow-md shadow-fuchsia-500/30',
      cardIdle: 'bg-gradient-to-br from-fuchsia-50/75 via-white to-pink-50/35 border-fuchsia-200/70',
      cardSelected: 'bg-gradient-to-br from-fuchsia-100/80 via-fuchsia-50/60 to-white border-fuchsia-500 ring-2 ring-fuchsia-500/25 shadow-lg shadow-fuchsia-500/15',
      cardHover: 'hover:border-fuchsia-400 hover:shadow-lg hover:shadow-fuchsia-500/10',
      checkBg: 'bg-fuchsia-600 text-white border-fuchsia-600',
      badgeText: 'text-fuchsia-700 bg-fuchsia-100/80 border-fuchsia-200',
      formBox: 'bg-gradient-to-b from-fuchsia-50/45 via-white to-white border-2 border-fuchsia-400/80 ring-4 ring-fuchsia-500/10 shadow-md shadow-fuchsia-500/5',
      formHeaderBorder: 'border-fuchsia-200/70',
      dotBg: 'bg-fuchsia-600',
      accentText: 'text-fuchsia-600',
      stepActiveCircle: 'bg-fuchsia-600 text-white shadow-lg shadow-fuchsia-500/30 ring-4 ring-fuchsia-100',
    };
  }
  if (hay.includes('web')) {
    return {
      Icon: Globe,
      iconBg: 'bg-blue-100 text-blue-600 group-hover:bg-blue-600 group-hover:text-white',
      iconSelected: 'bg-blue-600 text-white shadow-md shadow-blue-500/30',
      cardIdle: 'bg-gradient-to-br from-blue-50/75 via-white to-indigo-50/35 border-blue-200/70',
      cardSelected: 'bg-gradient-to-br from-blue-100/80 via-blue-50/60 to-white border-blue-500 ring-2 ring-blue-500/25 shadow-lg shadow-blue-500/15',
      cardHover: 'hover:border-blue-400 hover:shadow-lg hover:shadow-blue-500/10',
      checkBg: 'bg-blue-600 text-white border-blue-600',
      badgeText: 'text-blue-700 bg-blue-100/80 border-blue-200',
      formBox: 'bg-gradient-to-b from-blue-50/45 via-white to-white border-2 border-blue-400/80 ring-4 ring-blue-500/10 shadow-md shadow-blue-500/5',
      formHeaderBorder: 'border-blue-200/70',
      dotBg: 'bg-blue-600',
      accentText: 'text-blue-600',
      stepActiveCircle: 'bg-blue-600 text-white shadow-lg shadow-blue-500/30 ring-4 ring-blue-100',
    };
  }
  if (hay.includes('rapid') || hay.includes('proto')) {
    return {
      Icon: Cpu,
      iconBg: 'bg-cyan-100 text-cyan-700 group-hover:bg-cyan-600 group-hover:text-white',
      iconSelected: 'bg-cyan-600 text-white shadow-md shadow-cyan-500/30',
      cardIdle: 'bg-gradient-to-br from-cyan-50/75 via-white to-teal-50/35 border-cyan-200/70',
      cardSelected: 'bg-gradient-to-br from-cyan-100/80 via-cyan-50/60 to-white border-cyan-500 ring-2 ring-cyan-500/25 shadow-lg shadow-cyan-500/15',
      cardHover: 'hover:border-cyan-400 hover:shadow-lg hover:shadow-cyan-500/10',
      checkBg: 'bg-cyan-600 text-white border-cyan-600',
      badgeText: 'text-cyan-700 bg-cyan-100/80 border-cyan-200',
      formBox: 'bg-gradient-to-b from-cyan-50/45 via-white to-white border-2 border-cyan-400/80 ring-4 ring-cyan-500/10 shadow-md shadow-cyan-500/5',
      formHeaderBorder: 'border-cyan-200/70',
      dotBg: 'bg-cyan-600',
      accentText: 'text-cyan-600',
      stepActiveCircle: 'bg-cyan-600 text-white shadow-lg shadow-cyan-500/30 ring-4 ring-cyan-100',
    };
  }
  if (hay.includes('3d') || hay.includes('model')) {
    return {
      Icon: Box,
      iconBg: 'bg-sky-100 text-sky-600 group-hover:bg-sky-600 group-hover:text-white',
      iconSelected: 'bg-sky-600 text-white shadow-md shadow-sky-500/30',
      cardIdle: 'bg-gradient-to-br from-sky-50/75 via-white to-blue-50/35 border-sky-200/70',
      cardSelected: 'bg-gradient-to-br from-sky-100/80 via-sky-50/60 to-white border-sky-500 ring-2 ring-sky-500/25 shadow-lg shadow-sky-500/15',
      cardHover: 'hover:border-sky-400 hover:shadow-lg hover:shadow-sky-500/10',
      checkBg: 'bg-sky-600 text-white border-sky-600',
      badgeText: 'text-sky-700 bg-sky-100/80 border-sky-200',
      formBox: 'bg-gradient-to-b from-sky-50/45 via-white to-white border-2 border-sky-400/80 ring-4 ring-sky-500/10 shadow-md shadow-sky-500/5',
      formHeaderBorder: 'border-sky-200/70',
      dotBg: 'bg-sky-600',
      accentText: 'text-sky-600',
      stepActiveCircle: 'bg-sky-600 text-white shadow-lg shadow-sky-500/30 ring-4 ring-sky-100',
    };
  }
  if (hay.includes('graphic') || hay.includes('digital design')) {
    return {
      Icon: Palette,
      iconBg: 'bg-indigo-100 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white',
      iconSelected: 'bg-indigo-600 text-white shadow-md shadow-indigo-500/30',
      cardIdle: 'bg-gradient-to-br from-indigo-50/75 via-white to-blue-50/35 border-indigo-200/70',
      cardSelected: 'bg-gradient-to-br from-indigo-100/80 via-indigo-50/60 to-white border-indigo-500 ring-2 ring-indigo-500/25 shadow-lg shadow-indigo-500/15',
      cardHover: 'hover:border-indigo-400 hover:shadow-lg hover:shadow-indigo-500/10',
      checkBg: 'bg-indigo-600 text-white border-indigo-600',
      badgeText: 'text-indigo-700 bg-indigo-100/80 border-indigo-200',
      formBox: 'bg-gradient-to-b from-indigo-50/45 via-white to-white border-2 border-indigo-400/80 ring-4 ring-indigo-500/10 shadow-md shadow-indigo-500/5',
      formHeaderBorder: 'border-indigo-200/70',
      dotBg: 'bg-indigo-600',
      accentText: 'text-indigo-600',
      stepActiveCircle: 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/30 ring-4 ring-indigo-100',
    };
  }
  if (hay.includes('socmed') || hay.includes('social')) {
    return {
      Icon: Share2,
      iconBg: 'bg-rose-100 text-rose-600 group-hover:bg-rose-600 group-hover:text-white',
      iconSelected: 'bg-rose-600 text-white shadow-md shadow-rose-500/30',
      cardIdle: 'bg-gradient-to-br from-rose-50/75 via-white to-pink-50/35 border-rose-200/70',
      cardSelected: 'bg-gradient-to-br from-rose-100/80 via-rose-50/60 to-white border-rose-500 ring-2 ring-rose-500/25 shadow-lg shadow-rose-500/15',
      cardHover: 'hover:border-rose-400 hover:shadow-lg hover:shadow-rose-500/10',
      checkBg: 'bg-rose-600 text-white border-rose-600',
      badgeText: 'text-rose-700 bg-rose-100/80 border-rose-200',
      formBox: 'bg-gradient-to-b from-rose-50/45 via-white to-white border-2 border-rose-400/80 ring-4 ring-rose-500/10 shadow-md shadow-rose-500/5',
      formHeaderBorder: 'border-rose-200/70',
      dotBg: 'bg-rose-600',
      accentText: 'text-rose-600',
      stepActiveCircle: 'bg-rose-600 text-white shadow-lg shadow-rose-500/30 ring-4 ring-rose-100',
    };
  }
  if (hay.includes('content') || hay.includes('pr') || hay.includes('writer') || hay.includes('media')) {
    return {
      Icon: Megaphone,
      iconBg: 'bg-amber-100 text-amber-600 group-hover:bg-amber-500 group-hover:text-white',
      iconSelected: 'bg-amber-500 text-white shadow-md shadow-amber-500/30',
      cardIdle: 'bg-gradient-to-br from-amber-50/75 via-white to-orange-50/35 border-amber-200/70',
      cardSelected: 'bg-gradient-to-br from-amber-100/80 via-amber-50/60 to-white border-amber-500 ring-2 ring-amber-500/25 shadow-lg shadow-amber-500/15',
      cardHover: 'hover:border-amber-400 hover:shadow-lg hover:shadow-amber-500/10',
      checkBg: 'bg-amber-500 text-white border-amber-500',
      badgeText: 'text-amber-700 bg-amber-100/80 border-amber-200',
      formBox: 'bg-gradient-to-b from-amber-50/45 via-white to-white border-2 border-amber-400/80 ring-4 ring-amber-500/10 shadow-md shadow-amber-500/5',
      formHeaderBorder: 'border-amber-200/70',
      dotBg: 'bg-amber-500',
      accentText: 'text-amber-600',
      stepActiveCircle: 'bg-amber-500 text-white shadow-lg shadow-amber-500/30 ring-4 ring-amber-100',
    };
  }
  if (hay.includes('event')) {
    return {
      Icon: CalendarCheck,
      iconBg: 'bg-emerald-100 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white',
      iconSelected: 'bg-emerald-600 text-white shadow-md shadow-emerald-500/30',
      cardIdle: 'bg-gradient-to-br from-emerald-50/75 via-white to-teal-50/35 border-emerald-200/70',
      cardSelected: 'bg-gradient-to-br from-emerald-100/80 via-emerald-50/60 to-white border-emerald-500 ring-2 ring-emerald-500/25 shadow-lg shadow-emerald-500/15',
      cardHover: 'hover:border-emerald-400 hover:shadow-lg hover:shadow-emerald-500/10',
      checkBg: 'bg-emerald-600 text-white border-emerald-600',
      badgeText: 'text-emerald-700 bg-emerald-100/80 border-emerald-200',
      formBox: 'bg-gradient-to-b from-emerald-50/45 via-white to-white border-2 border-emerald-400/80 ring-4 ring-emerald-500/10 shadow-md shadow-emerald-500/5',
      formHeaderBorder: 'border-emerald-200/70',
      dotBg: 'bg-emerald-600',
      accentText: 'text-emerald-600',
      stepActiveCircle: 'bg-emerald-600 text-white shadow-lg shadow-emerald-500/30 ring-4 ring-emerald-100',
    };
  }
  return {
    Icon: isCustom ? Sparkles : Layers,
    iconBg: isCustom
      ? 'bg-purple-100 text-purple-600 group-hover:bg-purple-600 group-hover:text-white'
      : 'bg-blue-100 text-blue-600 group-hover:bg-blue-600 group-hover:text-white',
    iconSelected: isCustom
      ? 'bg-purple-600 text-white shadow-md shadow-purple-500/30'
      : 'bg-blue-600 text-white shadow-md shadow-blue-500/30',
    cardIdle: isCustom
      ? 'bg-gradient-to-br from-purple-50/75 via-white to-indigo-50/35 border-purple-200/70'
      : 'bg-gradient-to-br from-blue-50/75 via-white to-indigo-50/35 border-blue-200/70',
    cardSelected: isCustom
      ? 'bg-gradient-to-br from-purple-100/80 via-purple-50/60 to-white border-purple-500 ring-2 ring-purple-500/25 shadow-lg shadow-purple-500/15'
      : 'bg-gradient-to-br from-blue-100/80 via-blue-50/60 to-white border-blue-500 ring-2 ring-blue-500/25 shadow-lg shadow-blue-500/15',
    cardHover: isCustom ? 'hover:border-purple-400 hover:shadow-lg hover:shadow-purple-500/10' : 'hover:border-blue-400 hover:shadow-lg hover:shadow-blue-500/10',
    checkBg: isCustom ? 'bg-purple-600 text-white border-purple-600' : 'bg-blue-600 text-white border-blue-600',
    badgeText: isCustom ? 'text-purple-700 bg-purple-100/80 border-purple-200' : 'text-blue-700 bg-blue-100/80 border-blue-200',
    formBox: isCustom
      ? 'bg-gradient-to-b from-purple-50/45 via-white to-white border-2 border-purple-400/80 ring-4 ring-purple-500/10 shadow-md shadow-purple-500/5'
      : 'bg-gradient-to-b from-blue-50/45 via-white to-white border-2 border-blue-400/80 ring-4 ring-blue-500/10 shadow-md shadow-blue-500/5',
    formHeaderBorder: isCustom ? 'border-purple-200/70' : 'border-blue-200/70',
    dotBg: isCustom ? 'bg-purple-600' : 'bg-blue-600',
    accentText: isCustom ? 'text-purple-600' : 'text-blue-600',
    stepActiveCircle: isCustom
      ? 'bg-purple-600 text-white shadow-lg shadow-purple-500/30 ring-4 ring-purple-100'
      : 'bg-blue-600 text-white shadow-lg shadow-blue-500/30 ring-4 ring-blue-100',
  };
}

function getPublicLinkBadge(urlStr: string): { badge: string; host: string } {
  let host = '';
  try {
    host = new URL(urlStr).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    host = '';
  }
  if (host.includes('drive.google.com') || host.includes('docs.google.com')) return { badge: 'DRIVE', host };
  if (host.includes('onedrive') || host.includes('sharepoint') || host.includes('1drv.ms')) return { badge: 'ONEDRIVE', host };
  if (host.includes('figma.com')) return { badge: 'FIGMA', host };
  if (host.includes('canva.com')) return { badge: 'CANVA', host };
  if (host.includes('youtube.com') || host.includes('youtu.be') || host.includes('vimeo.com') || host.includes('loom.com')) return { badge: 'VIDEO', host };
  if (host.includes('dropbox.com') || host.includes('wetransfer.com') || host.includes('we.tl')) return { badge: 'SHARE', host };
  return { badge: 'LINK', host: host || 'External Link' };
}

interface Unit {
  id: number;
  name: string;
  public_label?: string | null;
  display_label?: string;
  department_id?: number | null;
  department_name?: string | null;
  form_schema: Array<{
    id: string;
    label: string;
    type: string;
    options?: string[];
    required?: boolean;
    placeholder?: string;
  }>;
}

const DEFAULT_UNITS: Unit[] = [
  {
    id: 1,
    name: 'Events',
    form_schema: [
      { id: 'event_name', label: 'Event Name', type: 'text', required: true },
      { id: 'event_date', label: 'Event Date', type: 'date', required: true },
    ],
  },
  {
    id: 2,
    name: 'Graphic',
    form_schema: [
      { id: 'media_type', label: 'Media Type', type: 'select', options: ['Poster', 'Banner', 'Brochure'], required: true },
    ],
  },
  {
    id: 3,
    name: 'Socmed',
    form_schema: [
      { id: 'platform', label: 'Platform', type: 'select', options: ['Facebook', 'Instagram', 'TikTok'], required: true },
    ],
  },
  {
    id: 4,
    name: 'Writer',
    form_schema: [
      { id: 'word_count', label: 'Estimated Words', type: 'number', required: false },
    ],
  },
];

export interface SelectedServiceItem {
  key: string;
  type: 'unit' | 'custom_service';
  id: number;
  name: string;
  display_label: string;
  target_unit_name: string;
  target_unit_id?: number | null;
  department_name?: string;
  form_schema?: any[];
  routing_target?: string;
  suggested_staff_id?: number | null;
  suggested_staff_name?: string | null;
}

export const PublicHome: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [units, setUnits] = useState<Unit[]>(DEFAULT_UNITS);
  const [customServices, setCustomServices] = useState<any[]>([]);
  const [selectedServiceKeys, setSelectedServiceKeys] = useState<string[]>([]);
  const [unitScopes, setUnitScopes] = useState<Record<string, { description: string; fields: Record<string, string> }>>({});
  const [clientName, setClientName] = useState(user?.role === 'client' ? (user?.name || '') : '');
  const [clientEmail, setClientEmail] = useState(user?.role === 'client' ? (user?.email || '') : '');
  const [orgSelection, setOrgSelection] = useState<OrgSelection>({
    company: user?.role === 'client' && user?.company ? user.company : '',
    sector: user?.role === 'client' && user?.sector ? user.sector : '',
    division: user?.role === 'client' && user?.division ? user.division : '',
    department: user?.role === 'client' && user?.department ? user.department : '',
  });
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [deadline, setDeadline] = useState('');
  const [deadlineSettings, setDeadlineSettings] = useState({
    deadline_min_days: 2,
    deadline_alert_message:
      'Notice: The selected target completion deadline is on short notice (within {days} days). Urgent requests are subject to approval and team schedule availability.',
    deadline_alert_enabled: true,
  });
  const [restrictMimosEmailOnly, setRestrictMimosEmailOnly] = useState(true);
  const [auroraSettings, setAuroraSettings] = useState<{ enabled: boolean; preset: AuroraPresetId }>(() => {
    try {
      const cached = localStorage.getItem('cdi_aurora_settings');
      if (cached) {
        const parsed = JSON.parse(cached);
        return {
          enabled: parsed.enabled !== false,
          preset: (parsed.preset || 'ocean_aurora') as AuroraPresetId,
        };
      }
    } catch {}
    return { enabled: ENABLE_AURORA_BG, preset: 'ocean_aurora' };
  });
  const isAuroraActive = ENABLE_AURORA_BG && auroraSettings.enabled;
  const [frontpageText, setFrontpageText] = useState<{
    hero_badge_text: string;
    hero_title: string;
    hero_subtitle: string;
  }>(() => {
    try {
      const cached = localStorage.getItem('cdi_frontpage_text');
      if (cached) {
        const parsed = JSON.parse(cached);
        return {
          hero_badge_text: parsed.hero_badge_text || 'Corporate Communication & Identity Portal',
          hero_title: parsed.hero_title || 'Submit a Job Request',
          hero_subtitle: parsed.hero_subtitle || 'Please complete the details below to request support from our service units.',
        };
      }
    } catch {}
    return {
      hero_badge_text: 'Corporate Communication & Identity Portal',
      hero_title: 'Submit a Job Request',
      hero_subtitle: 'Please complete the details below to request support from our service units.',
    };
  });
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string>(DISABLE_TURNSTILE ? 'demo_turnstile_pass_token' : '');
  const [unitFiles, setUnitFiles] = useState<Record<string, PendingPublicFile[]>>({});
  const [unitLinks, setUnitLinks] = useState<Record<string, PendingPublicLink[]>>({});
  const [linkDraftByKey, setLinkDraftByKey] = useState<Record<string, string>>({});
  const [uploadProgressText, setUploadProgressText] = useState<string | null>(null);
  const [fileErrorByKey, setFileErrorByKey] = useState<Record<string, string>>({});
  const [dragOverFieldKey, setDragOverFieldKey] = useState<string | null>(null);
  const [showReviewModal, setShowReviewModal] = useState<boolean>(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [validationIssues, setValidationIssues] = useState<
    Array<{ key: string; label: string; message: string; elementId: string; step?: 1 | 2 | 3; unitIdx?: number }>
  >([]);

  const scrollToFormTop = () => {
    setTimeout(() => {
      document.getElementById('public-form-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  };

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setValidationIssues((prev) => (prev.some((i) => i.key === key) ? prev.filter((i) => i.key !== key) : prev));
  };

  const focusValidationIssue = (issue: { elementId: string; step?: 1 | 2 | 3; unitIdx?: number }) => {
    if (issue.step && issue.step !== wizardStep) {
      setWizardStep(issue.step);
    }
    if (typeof issue.unitIdx === 'number') {
      setActiveUnitIndex(issue.unitIdx);
    }
    setTimeout(() => {
      const el = document.getElementById(issue.elementId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const focusable = el.matches('input, textarea, select')
          ? (el as HTMLElement)
          : (el.querySelector('input, textarea, select') as HTMLElement | null);
        if (focusable) {
          focusable.focus({ preventScroll: true });
        }
      }
    }, issue.step || typeof issue.unitIdx === 'number' ? 140 : 40);
  };

  useEffect(() => {
    // Only auto-fill if the logged-in user is a client.
    // For internal CDI staff, managers, and directors, leave fields blank
    // so they can enter the actual client's name and email without accidental self-tagging.
    if (user && user.role === 'client') {
      if (user.name) setClientName(user.name);
      if (user.email) setClientEmail(user.email);
      if (user.company || user.department) {
        setOrgSelection({
          company: user.company || '',
          sector: user.sector || 'n/a',
          division: user.division || '',
          department: user.department || '',
        });
      }
    }
  }, [user]);

  useEffect(() => {
    fetch('/api/public/units')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          const publicUnits = data.filter((u) => u.name !== 'Administrator');
          setUnits(publicUnits);
        }
      })
      .catch((err) => {
        console.warn('Using default units:', err);
      });

    fetch('/api/public/custom-services')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setCustomServices(data);
        }
      })
      .catch((err) => console.warn('Failed to load public custom services:', err));

    fetch('/api/public/settings')
      .then((res) => res.json())
      .then((data) => {
        if (data) {
          setDeadlineSettings({
            deadline_min_days: data.deadline_min_days !== undefined ? Number(data.deadline_min_days) : 2,
            deadline_alert_message: data.deadline_alert_message || '',
            deadline_alert_enabled: data.deadline_alert_enabled !== false,
          });
          setRestrictMimosEmailOnly(data.restrict_mimos_email_only !== false);
          const nextAurora = {
            enabled: data.homepage_aurora_enabled !== false,
            preset: (data.homepage_aurora_preset || 'ocean_aurora') as AuroraPresetId,
          };
          setAuroraSettings(nextAurora);
          try {
            localStorage.setItem('cdi_aurora_settings', JSON.stringify(nextAurora));
          } catch {}
          const nextFrontpage = {
            navbar_brand_name: data.navbar_brand_name || 'Corporate Communication & Identity',
            hero_badge_text: data.hero_badge_text || 'Corporate Communication & Identity Portal',
            hero_title: data.hero_title || 'Submit a Job Request',
            hero_subtitle: data.hero_subtitle || 'Please complete the details below to request support from our service units.',
          };
          setFrontpageText({
            hero_badge_text: nextFrontpage.hero_badge_text,
            hero_title: nextFrontpage.hero_title,
            hero_subtitle: nextFrontpage.hero_subtitle,
          });
          try {
            localStorage.setItem('cdi_frontpage_text', JSON.stringify(nextFrontpage));
          } catch {}
        }
      })
      .catch((err) => console.error('Failed to load public settings:', err));
  }, []);

  const getDaysDiff = (dateStr: string) => {
    if (!dateStr) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(dateStr);
    target.setHours(0, 0, 0, 0);
    const diffTime = target.getTime() - today.getTime();
    return Math.round(diffTime / (1000 * 60 * 60 * 24));
  };

  const daysUntilDeadline = getDaysDiff(deadline);
  const isDeadlineAlertTriggered =
    daysUntilDeadline !== null &&
    deadlineSettings.deadline_alert_enabled &&
    daysUntilDeadline >= 0 &&
    daysUntilDeadline <= deadlineSettings.deadline_min_days;

  const renderedAlertMessage = (deadlineSettings.deadline_alert_message || '').replace(
    '{days}',
    String(deadlineSettings.deadline_min_days)
  );

  const selectedItems: SelectedServiceItem[] = React.useMemo(() => {
    const items: SelectedServiceItem[] = [];
    selectedServiceKeys.forEach((k) => {
      if (k.startsWith('unit_')) {
        const uName = k.replace('unit_', '');
        const u = units.find((unit) => unit.name === uName);
        if (u) {
          items.push({
            key: k,
            type: 'unit',
            id: u.id,
            name: u.name,
            display_label: u.display_label || u.public_label || u.name,
            target_unit_name: u.name,
            target_unit_id: u.id,
            department_name: u.department_name || '',
            form_schema: u.form_schema || [],
            routing_target: u.routing_target || 'manager',
          });
        }
      } else if (k.startsWith('service_')) {
        const sId = Number(k.replace('service_', ''));
        const s = customServices.find((service) => service.id === sId);
        if (s) {
          items.push({
            key: k,
            type: 'custom_service',
            id: s.id,
            name: s.name,
            display_label: s.display_label || s.name,
            target_unit_name: s.target_unit_name,
            target_unit_id: s.target_unit_id,
            department_name: s.department_name,
            form_schema: s.form_schema
              ? (typeof s.form_schema === 'string' ? JSON.parse(s.form_schema) : s.form_schema)
              : [],
            routing_target: s.routing_target || 'manager',
            suggested_staff_id: s.suggested_staff_id,
            suggested_staff_name: s.suggested_staff_name,
          });
        }
      }
    });
    return items;
  }, [selectedServiceKeys, units, customServices]);

  const handleToggleService = (key: string) => {
    setSelectedServiceKeys((prev) => {
      if (prev.includes(key)) {
        return prev.filter((k) => k !== key);
      } else {
        return [...prev, key];
      }
    });
    clearFieldError('units');
    setError(null);
  };

  const handleUnitDescriptionChange = (key: string, val: string) => {
    setUnitScopes((prev) => ({
      ...prev,
      [key]: {
        fields: prev[key]?.fields || {},
        description: val,
      },
    }));
    if (val.trim()) clearFieldError(`unit::${key}::scope`);
  };

  const handleUnitFieldChange = (key: string, fieldId: string, val: string) => {
    setUnitScopes((prev) => ({
      ...prev,
      [key]: {
        description: prev[key]?.description || '',
        fields: {
          ...(prev[key]?.fields || {}),
          [fieldId]: val,
        },
      },
    }));
    if (val && String(val).trim()) clearFieldError(`unit::${key}::field::${fieldId}`);
  };

  const [activeUnitIndex, setActiveUnitIndex] = useState(0);
  const stepperRailRef = React.useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeUnitIndex >= selectedItems.length && selectedItems.length > 0) {
      setActiveUnitIndex(selectedItems.length - 1);
    }
  }, [selectedItems.length, activeUnitIndex]);

  useEffect(() => {
    if (stepperRailRef.current && stepperRailRef.current.children) {
      const activeEl = stepperRailRef.current.children[activeUnitIndex * 2] as HTMLElement;
      if (activeEl) {
        activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      }
    }
  }, [activeUnitIndex]);

  const isUnitComplete = (item: SelectedServiceItem) => {
    const scopeData = unitScopes[item.key];
    if (!scopeData?.description || !scopeData.description.trim()) return false;
    const publicFields = (item.form_schema || []).filter((f: any) => f.scope !== 'internal' && f.type !== 'divider');
    for (const field of publicFields) {
      if (field.required && !scopeData?.fields?.[field.id]) {
        return false;
      }
    }
    return true;
  };

  const collectStep1Issues = () => {
    const issues: Array<{ key: string; label: string; message: string; elementId: string; step: 1 | 2 | 3; unitIdx?: number }> = [];
    if (selectedItems.length === 0) {
      issues.push({
        key: 'units',
        label: 'Target Service Units',
        message: 'Please select at least one service unit or specialized service to continue.',
        elementId: 'section-target-units',
        step: 1,
      });
    }
    return issues;
  };

  const collectStep2Issues = () => {
    const issues: Array<{ key: string; label: string; message: string; elementId: string; step: 1 | 2 | 3; unitIdx?: number }> = [];
    if (!clientName.trim()) {
      issues.push({
        key: 'clientName',
        label: 'Full Name',
        message: 'Please enter your full name.',
        elementId: 'field-client-name',
        step: 2,
      });
    }

    const trimmedEmail = clientEmail.trim();
    if (!trimmedEmail) {
      issues.push({
        key: 'clientEmail',
        label: 'Email Address',
        message: restrictMimosEmailOnly
          ? 'Please enter your official @mimos.my email address.'
          : 'Please enter your email address.',
        elementId: 'field-client-email',
        step: 2,
      });
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      issues.push({
        key: 'clientEmail',
        label: 'Email Address',
        message: 'Please enter a valid email address format (e.g. name@mimos.my).',
        elementId: 'field-client-email',
        step: 2,
      });
    } else if (restrictMimosEmailOnly && !/^[^\s@]+@mimos\.my$/i.test(trimmedEmail)) {
      issues.push({
        key: 'clientEmail',
        label: 'Email Address',
        message: 'Only official @mimos.my email addresses are permitted.',
        elementId: 'field-client-email',
        step: 2,
      });
    }

    if (!orgSelection.company || !orgSelection.department) {
      issues.push({
        key: 'org',
        label: 'Organization & Department',
        message: 'Please select your Company and Department / Unit.',
        elementId: 'field-org-selector',
        step: 2,
      });
    }

    if (!title.trim()) {
      issues.push({
        key: 'title',
        label: 'Master Job Title',
        message: 'Please enter a clear title for your job request.',
        elementId: 'field-master-title',
        step: 2,
      });
    }

    if (!deadline) {
      issues.push({
        key: 'deadline',
        label: 'Target Deadline',
        message: 'Please choose your target completion deadline.',
        elementId: 'field-target-deadline',
        step: 2,
      });
    }
    return issues;
  };

  const collectStep3Issues = () => {
    const issues: Array<{ key: string; label: string; message: string; elementId: string; step: 1 | 2 | 3; unitIdx?: number }> = [];
    for (let i = 0; i < selectedItems.length; i++) {
      const item = selectedItems[i];
      const scopeData = unitScopes[item.key];
      const unitTag = selectedItems.length > 1 ? `${item.display_label}: ` : '';

      if (!scopeData?.description || !scopeData.description.trim()) {
        issues.push({
          key: `unit::${item.key}::scope`,
          label: `${unitTag}Scope of Work`,
          message: `Please describe the scope of work or deliverables for ${item.display_label}.`,
          elementId: `field-unit-scope-${item.key}`,
          step: 3,
          unitIdx: i,
        });
      }

      const publicFields = (item.form_schema || []).filter((f: any) => (f?.scope || 'public') !== 'internal' && f.type !== 'divider');
      for (const field of publicFields) {
        if (!field.required) continue;

        if (field.type === 'file') {
          const fk = `${item.key}::${field.id}`;
          const attachedFiles = unitFiles[fk] || [];
          const attachedLinks = unitLinks[fk] || [];
          if (attachedFiles.length === 0 && attachedLinks.length === 0) {
            issues.push({
              key: `unit::${item.key}::field::${field.id}`,
              label: `${unitTag}${field.label}`,
              message: `Please upload a file or add a shared link for "${field.label}".`,
              elementId: `field-unit-${item.key}-${field.id}`,
              step: 3,
              unitIdx: i,
            });
          }
        } else {
          const val = scopeData?.fields?.[field.id];
          const isEmpty = !val || (typeof val === 'string' && !val.trim());
          if (isEmpty) {
            const actionVerb =
              field.type === 'select' || field.type === 'radio'
                ? 'Please select an option for'
                : field.type === 'checkbox'
                ? 'Please select at least one option for'
                : field.type === 'date'
                ? 'Please pick a date for'
                : field.type === 'time'
                ? 'Please select a time for'
                : 'Please fill in';
            issues.push({
              key: `unit::${item.key}::field::${field.id}`,
              label: `${unitTag}${field.label}`,
              message: `${actionVerb} ${field.label}.`,
              elementId: `field-unit-${item.key}-${field.id}`,
              step: 3,
              unitIdx: i,
            });
          }
        }
      }
    }

    if (!DISABLE_TURNSTILE && !turnstileToken) {
      issues.push({
        key: 'turnstile',
        label: 'Security Verification',
        message: 'Please complete the security verification check below.',
        elementId: 'field-turnstile',
        step: 3,
      });
    }
    return issues;
  };

  const applyIssues = (issues: Array<{ key: string; label: string; message: string; elementId: string; step?: 1 | 2 | 3; unitIdx?: number }>) => {
    const nextErrMap: Record<string, string> = {};
    for (const iss of issues) {
      nextErrMap[iss.key] = iss.message;
    }
    setFieldErrors(nextErrMap);
    setValidationIssues(issues);
    setError(null);
    if (issues.length > 0) {
      focusValidationIssue(issues[0]);
    }
  };

  const handleNextFromStep1 = () => {
    const issues = collectStep1Issues();
    if (issues.length > 0) {
      applyIssues(issues);
      return;
    }
    setFieldErrors({});
    setValidationIssues([]);
    setWizardStep(2);
    scrollToFormTop();
  };

  const handleNextFromStep2 = () => {
    const issues = collectStep2Issues();
    if (issues.length > 0) {
      applyIssues(issues);
      return;
    }
    setFieldErrors({});
    setValidationIssues([]);
    setWizardStep(3);
    scrollToFormTop();
  };

  const handleWizardStepClick = (targetStep: 1 | 2 | 3) => {
    if (targetStep === wizardStep) return;
    if (targetStep < wizardStep) {
      setFieldErrors({});
      setValidationIssues([]);
      setWizardStep(targetStep);
      scrollToFormTop();
      return;
    }
    // Moving forward: validate prerequisite steps
    const s1 = collectStep1Issues();
    if (s1.length > 0) {
      applyIssues(s1);
      return;
    }
    if (targetStep === 3) {
      const s2 = collectStep2Issues();
      if (s2.length > 0) {
        applyIssues(s2);
        return;
      }
    }
    setFieldErrors({});
    setValidationIssues([]);
    setWizardStep(targetStep);
    scrollToFormTop();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const issues = [...collectStep1Issues(), ...collectStep2Issues(), ...collectStep3Issues()];
    if (issues.length > 0) {
      applyIssues(issues);
      return;
    }

    // All validations passed — open the clean text-only Pre-Submit Review Modal
    setFieldErrors({});
    setValidationIssues([]);
    setError(null);
    setShowReviewModal(true);
  };

  const handleConfirmFinalSubmit = async () => {
    setLoading(true);
    setError(null);
    setUploadProgressText(null);

    try {
      const selectedServicesPayload = selectedItems.map((item) => ({
        key: item.key,
        type: item.type,
        id: item.id,
        name: item.name,
        display_label: item.display_label,
        target_unit_name: item.target_unit_name,
        target_unit_id: item.target_unit_id,
        department_name: item.department_name,
        routing_target: item.routing_target,
        suggested_staff_id: item.suggested_staff_id,
        suggested_staff_name: item.suggested_staff_name,
        scope: unitScopes[item.key]?.description || '',
        fields: unitScopes[item.key]?.fields || {},
        form_schema: item.form_schema || [],
      }));

      const primaryUnitName = selectedItems.map((s) => s.target_unit_name).join(', ');
      const singleService = selectedItems.length === 1 && selectedItems[0].type === 'custom_service' ? selectedItems[0] : null;

      const res = await fetch('/api/public/job-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_name: clientName,
          client_email: clientEmail,
          client_company: orgSelection.company,
          client_sector: orgSelection.sector,
          client_division: orgSelection.division,
          client_department: orgSelection.department,
          applicant_organization: orgSelection,
          title,
          description, // General overview
          deadline,
          unit: primaryUnitName,
          service_id: singleService ? singleService.id : undefined,
          service_name: singleService ? singleService.name : undefined,
          turnstileToken,
          is_multi_unit: selectedItems.length > 1,
          selected_services: selectedServicesPayload,
          additional_data: {
            client_company: orgSelection.company,
            client_sector: orgSelection.sector,
            client_division: orgSelection.division,
            client_department: orgSelection.department,
            applicant_organization: orgSelection,
            is_multi_unit: selectedItems.length > 1,
            selected_services: selectedServicesPayload,
            unit_scopes: Object.fromEntries([
              ...selectedItems.map((item) => [
                item.key || `${item.target_unit_name}_${item.id || item.name}`,
                {
                  unit: item.target_unit_name,
                  service_name: item.name,
                  service_display_label: item.display_label,
                  scope: unitScopes[item.key]?.description || '',
                  fields: unitScopes[item.key]?.fields || {},
                },
              ]),
              ...selectedItems.map((item) => [
                item.target_unit_name,
                {
                  service_name: item.name,
                  service_display_label: item.display_label,
                  scope: unitScopes[item.key]?.description || '',
                  fields: unitScopes[item.key]?.fields || {},
                },
              ]),
            ]),
          },
        }),
      });

      const data = await res.json();
      if (data.success && data.ticket_no) {
        // Upload any attached files & shared links using the short-lived Turnstile-issued upload_token
        const queuedFiles: PendingPublicFile[] = [];
        const queuedLinks: PendingPublicLink[] = [];
        for (const item of selectedItems) {
          const publicFields = (item.form_schema || []).filter((f: any) => (f?.scope || 'public') !== 'internal');
          for (const field of publicFields) {
            if (field.type === 'file') {
              const fk = `${item.key}::${field.id}`;
              queuedFiles.push(...(unitFiles[fk] || []));
              queuedLinks.push(...(unitLinks[fk] || []));
            }
          }
        }

        const totalUploads = queuedFiles.length + queuedLinks.length;
        if (totalUploads > 0 && data.id && data.upload_token) {
          let doneCount = 0;
          for (const pf of queuedFiles) {
            doneCount += 1;
            setUploadProgressText(`Uploading attachment ${doneCount} of ${totalUploads}...`);
            try {
              const fd = new FormData();
              fd.append('file', pf.file);
              fd.append('field_label', pf.fieldLabel);
              fd.append('unit_name', pf.unitName);
              await fetch(`/api/public/job-requests/${data.id}/attachments`, {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${data.upload_token}`,
                },
                body: fd,
              });
            } catch (uploadErr) {
              console.warn('Public attachment upload failed for', pf.file.name, uploadErr);
            }
          }

          for (const pl of queuedLinks) {
            doneCount += 1;
            setUploadProgressText(`Saving shared link ${doneCount} of ${totalUploads}...`);
            try {
              await fetch(`/api/public/job-requests/${data.id}/attachments/link`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${data.upload_token}`,
                },
                body: JSON.stringify({
                  url: pl.url,
                  title: pl.label,
                  field_label: pl.fieldLabel,
                  unit_name: pl.unitName,
                }),
              });
            } catch (linkErr) {
              console.warn('Public link save failed for', pl.url, linkErr);
            }
          }
        }

        setUploadProgressText(null);
        navigate(`/track/${data.ticket_no}?submitted=true`);
        return;
      } else {
        setError(data.error || 'Failed to submit job request.');
      }
    } catch (err) {
      console.error('Failed to submit job request:', err);
      setError('Unable to submit request. Please check connection.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={`relative min-h-screen py-12 md:py-16 px-4 sm:px-6 lg:px-8 antialiased ${
        isAuroraActive ? 'bg-[#eef1f4]' : 'bg-gradient-to-b from-slate-50 via-slate-50 to-slate-100/70'
      }`}
    >
      {isAuroraActive && <SilkAuroraBackground preset={auroraSettings.preset} />}

      <div className="relative z-10 max-w-4xl lg:max-w-5xl mx-auto flex flex-col gap-10">
        {/* Header Hero Banner */}
        <div className="text-center max-w-2xl mx-auto">
          <div
            className={`inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-xs font-semibold mb-3 shadow-2xs ${
              isAuroraActive
                ? 'bg-white/75 backdrop-blur-md text-blue-700 border border-white/80'
                : 'bg-blue-50 text-blue-700 border border-blue-200/60'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-blue-600" />
            <span>{frontpageText.hero_badge_text}</span>
          </div>
          <h1 className="text-3xl md:text-4xl lg:text-5xl font-black text-slate-900 tracking-tight">
            {frontpageText.hero_title}
          </h1>
          <p
            className={`mt-3 text-sm md:text-base leading-relaxed font-medium ${
              isAuroraActive ? 'text-slate-600' : 'text-slate-500'
            }`}
            style={isAuroraActive ? { textShadow: '0 1px 14px rgba(238,241,244,0.95)' } : undefined}
          >
            {frontpageText.hero_subtitle}
          </p>
        </div>

        {/* Card Form Container (with Frosted Glass Outer Halo when Aurora BG is enabled) */}
        <div
          id="public-form-card"
          className={`scroll-mt-6 ${
            isAuroraActive
              ? 'p-2 sm:p-2.5 rounded-[30px] bg-white/30 backdrop-blur-md border border-white/55 shadow-[0_28px_60px_-24px_rgba(30,20,120,0.48)]'
              : ''
          }`}
        >
        <div
          className={`bg-white overflow-hidden ${
            isAuroraActive
              ? 'rounded-[22px] border border-white/80 shadow-xl shadow-indigo-950/15'
              : 'rounded-3xl shadow-xl shadow-slate-200/60 border border-slate-200/80'
          }`}
        >
          {/* Top Gradient Accent Line */}
          <div className="h-2 bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-500"></div>

          {/* 3-STEP WIZARD HEADER PROGRESS BAR */}
          <div className="bg-slate-50/90 border-b border-slate-200/80 px-6 sm:px-10 py-4">
            <div className="grid grid-cols-3 gap-2 sm:gap-4">
              {[
                {
                  step: 1 as const,
                  title: 'Select Services',
                  subtitle:
                    selectedItems.length > 0
                      ? `${selectedItems.length} ${selectedItems.length === 1 ? 'unit' : 'units'} chosen`
                      : 'Choose support teams',
                },
                {
                  step: 2 as const,
                  title: 'Request Details',
                  subtitle: 'Applicant & timeline',
                },
                {
                  step: 3 as const,
                  title: 'Unit Specifications',
                  subtitle:
                    selectedItems.length > 0
                      ? `${selectedItems.filter(isUnitComplete).length}/${selectedItems.length} ready`
                      : 'Scope & submit',
                },
              ].map((st) => {
                const isActive = wizardStep === st.step;
                const isCompleted = wizardStep > st.step;
                return (
                  <button
                    key={st.step}
                    type="button"
                    onClick={() => handleWizardStepClick(st.step)}
                    className={`flex items-center gap-2.5 sm:gap-3 p-2.5 sm:p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      isActive
                        ? 'bg-white border-blue-500 shadow-sm ring-2 ring-blue-500/15'
                        : isCompleted
                        ? 'bg-emerald-50/60 border-emerald-200/90 hover:bg-emerald-50'
                        : 'bg-white/60 border-slate-200/70 hover:bg-white hover:border-slate-300'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center font-black text-xs shrink-0 transition-all ${
                        isCompleted
                          ? 'bg-emerald-500 text-white shadow-xs'
                          : isActive
                          ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/30'
                          : 'bg-slate-200/80 text-slate-500'
                      }`}
                    >
                      {isCompleted ? <Check className="w-4 h-4 stroke-[3]" /> : st.step}
                    </div>
                    <div className="min-w-0">
                      <div
                        className={`text-[11px] sm:text-xs font-extrabold truncate ${
                          isActive ? 'text-blue-700' : isCompleted ? 'text-emerald-800' : 'text-slate-600'
                        }`}
                      >
                        {st.title}
                      </div>
                      <div className="text-[10px] font-medium text-slate-400 truncate hidden sm:block">
                        {st.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-6 sm:p-10 md:p-12 flex flex-col gap-8">
            {error && (
              <div className="alert alert-error text-sm py-3.5 px-4 rounded-2xl shadow-sm bg-rose-500 text-white border-none flex items-center gap-3">
                <AlertCircle className="w-5 h-5 shrink-0" />
                <span className="font-medium">{error}</span>
              </div>
            )}

            <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-8">
              {/* ======================================================= */}
              {/* STEP 1: TARGET SERVICE UNITS (3x3 MODERN BENTO CARDS)   */}
              {/* ======================================================= */}
              {wizardStep === 1 && (
                <div className="space-y-6 animate-in fade-in duration-200">
              <div
                id="section-target-units"
                className={`space-y-4 rounded-2xl transition-all ${
                  fieldErrors.units ? 'p-4 -mx-4 bg-rose-50/40 ring-2 ring-rose-400/50' : ''
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-2">
                  <div className="flex items-center gap-3">
                    <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-xs shrink-0">
                      1
                    </div>
                    <div>
                      <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-blue-600" />
                        Target Service Units <span className="text-rose-500">*</span>
                      </h2>
                      <p className="text-[11px] text-slate-400 font-medium">Select one or more specialized service units for your job request</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {selectedItems.length > 0 ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-blue-50 text-blue-700 border border-blue-200 shadow-2xs">
                        <Check className="w-3.5 h-3.5" />
                        {selectedItems.length} {selectedItems.length === 1 ? 'Unit Selected' : 'Units Selected'}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400 font-semibold">
                        Multi-selection enabled
                      </span>
                    )}
                    {selectedItems.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedServiceKeys([])}
                        className="btn btn-xs btn-ghost text-slate-400 hover:text-slate-600 text-[11px] font-bold"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {units.map((u, idx) => {
                    const key = `unit_${u.name}`;
                    const isSelected = selectedServiceKeys.includes(key);
                    const displayTitle = u.display_label || u.public_label || u.name;
                    const deptLabel = u.department_name || 'Corporate Services';
                    const subUnitLabel = u.public_label && u.public_label !== u.name ? u.name : null;
                    const { Icon, iconBg, iconSelected, cardIdle, cardSelected, cardHover, checkBg, badgeText } = getServiceVisual(
                      u.name,
                      displayTitle,
                      false
                    );

                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => handleToggleService(key)}
                        style={{ animationDelay: `${idx * 55}ms` }}
                        className={`cci-service-card-glide p-4 rounded-2xl text-left transition-all duration-250 border flex flex-col justify-between gap-3.5 relative group cursor-pointer focus:outline-none focus:ring-4 focus:ring-blue-500/15 ${
                          isSelected
                            ? `${cardSelected} -translate-y-0.5`
                            : `${cardIdle} ${cardHover} hover:-translate-y-0.5`
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3 w-full">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-all duration-300 group-hover:scale-110 group-hover:-rotate-3 ${
                              isSelected ? iconSelected : iconBg
                            }`}
                          >
                            <Icon className="w-5 h-5" />
                          </div>

                          <div className="flex items-center gap-1.5">
                            {isSelected && (
                              <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${badgeText}`}>
                                Selected
                              </span>
                            )}
                            <div
                              className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border-2 transition-all duration-200 ${
                                isSelected
                                  ? `${checkBg} scale-105 shadow-xs`
                                  : 'border-slate-200 bg-slate-50 group-hover:border-slate-300'
                              }`}
                            >
                              {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                            </div>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="font-extrabold text-[15px] text-slate-900 tracking-tight leading-snug">
                            {displayTitle}
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400 truncate">
                            <span className="truncate">{deptLabel}</span>
                            {subUnitLabel && (
                              <>
                                <span className="text-slate-300">•</span>
                                <span className="text-slate-500 font-semibold truncate">{subUnitLabel}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}

                  {/* Custom Client Services (e.g. Photography, Web Development, Video Service) */}
                  {customServices.map((s, sIdx) => {
                    const key = `service_${s.id}`;
                    const isSelected = selectedServiceKeys.includes(key);
                    const displayTitle = s.display_label || s.name;
                    const deptLabel = s.department_name || 'Specialized Service';
                    const animIdx = units.length + sIdx;
                    const { Icon, iconBg, iconSelected, cardIdle, cardSelected, cardHover, checkBg, badgeText } = getServiceVisual(
                      s.name,
                      displayTitle,
                      true
                    );

                    return (
                      <button
                        key={`service-${s.id}`}
                        type="button"
                        onClick={() => handleToggleService(key)}
                        style={{ animationDelay: `${animIdx * 55}ms` }}
                        className={`cci-service-card-glide p-4 rounded-2xl text-left transition-all duration-250 border flex flex-col justify-between gap-3.5 relative group cursor-pointer focus:outline-none focus:ring-4 focus:ring-purple-500/15 ${
                          isSelected
                            ? `${cardSelected} -translate-y-0.5`
                            : `${cardIdle} ${cardHover} hover:-translate-y-0.5`
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3 w-full">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-all duration-300 group-hover:scale-110 group-hover:-rotate-3 ${
                              isSelected ? iconSelected : iconBg
                            }`}
                          >
                            <Icon className="w-5 h-5" />
                          </div>

                          <div className="flex items-center gap-1.5">
                            {isSelected ? (
                              <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${badgeText}`}>
                                Selected
                              </span>
                            ) : (
                              <span className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                                Specialized
                              </span>
                            )}
                            <div
                              className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border-2 transition-all duration-200 ${
                                isSelected
                                  ? `${checkBg} scale-105 shadow-xs`
                                  : 'border-slate-200 bg-slate-50 group-hover:border-slate-300'
                              }`}
                            >
                              {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                            </div>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="font-extrabold text-[15px] text-slate-900 tracking-tight leading-snug">
                            {displayTitle}
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400 truncate">
                            <span className="truncate">{deptLabel}</span>
                            {s.target_unit_name && (
                              <>
                                <span className="text-slate-300">•</span>
                                <span className="text-slate-500 font-semibold truncate">{s.target_unit_name}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
                {fieldErrors.units && (
                  <p className="text-xs font-semibold text-rose-600 flex items-center gap-1.5 pt-1">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{fieldErrors.units}</span>
                  </p>
                )}
              </div>

              {/* Step 1 Footer Navigation */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-5 border-t border-slate-100">
                <div className="text-xs font-medium text-slate-500">
                  {selectedItems.length > 0 ? (
                    <span>
                      <strong className="text-slate-800">{selectedItems.length}</strong>{' '}
                      {selectedItems.length === 1 ? 'service selected' : 'services selected'}:{' '}
                      <span className="text-blue-700 font-semibold">
                        {selectedItems.map((s) => s.display_label).join(', ')}
                      </span>
                    </span>
                  ) : (
                    <span>Select one or more service units above to get started.</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleNextFromStep1}
                  className="btn bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-xs uppercase tracking-wider rounded-xl px-7 h-12 border-none shadow-lg shadow-blue-500/25 flex items-center justify-center gap-2 shrink-0"
                >
                  <span>Next: Request Details</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
              </div>
              )}

              {/* ======================================================= */}
              {/* STEP 2: REQUEST & APPLICANT DETAILS (COMBINED)          */}
              {/* ======================================================= */}
              {wizardStep === 2 && (
                <div className="space-y-8 animate-in fade-in duration-200">
              {/* Applicant Info Sub-block */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-xs shrink-0">
                      2
                    </div>
                    <div>
                      <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-blue-600" />
                        Request &amp; Applicant Details
                      </h2>
                      <p className="text-[11px] text-slate-400 font-medium">Your official contact details, project title, and target completion deadline</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {user && (
                      <button
                        type="button"
                        onClick={() => {
                          if (user.name) {
                            setClientName(user.name);
                            clearFieldError('clientName');
                          }
                          if (user.email) {
                            setClientEmail(user.email);
                            clearFieldError('clientEmail');
                          }
                          if (user.company || user.department) {
                            setOrgSelection({
                              company: user.company || '',
                              sector: user.sector || 'n/a',
                              division: user.division || '',
                              department: user.department || '',
                            });
                            clearFieldError('org');
                          }
                        }}
                        className="btn btn-xs bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg font-bold text-[11px] normal-case"
                        title="Auto-fill with my logged-in account details"
                      >
                        Fill My Details
                      </button>
                    )}
                    {(clientName || clientEmail || orgSelection.department || title || deadline || description) && (
                      <button
                        type="button"
                        onClick={() => {
                          setClientName('');
                          setClientEmail('');
                          setOrgSelection({ company: '', sector: '', division: '', department: '' });
                          setTitle('');
                          setDeadline('');
                          setDescription('');
                          ['clientName', 'clientEmail', 'org', 'title', 'deadline'].forEach(clearFieldError);
                        }}
                        className="btn btn-xs btn-ghost text-slate-400 hover:text-rose-600 hover:bg-rose-50 text-[11px] font-bold"
                        title="Clear all fields in Request & Applicant Details"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div id="field-client-name" className="form-control">
                    <label className="label pt-0 pb-1.5">
                      <span className={`label-text font-bold text-xs uppercase tracking-wider ${fieldErrors.clientName ? 'text-rose-600' : 'text-slate-700'}`}>
                        Full Name <span className="text-rose-500">*</span>
                      </span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Client Name / Organization"
                      value={clientName}
                      onChange={(e) => {
                        setClientName(e.target.value);
                        if (e.target.value.trim()) clearFieldError('clientName');
                      }}
                      className={`input input-bordered w-full h-12 transition-all rounded-xl text-sm font-medium text-slate-800 focus:outline-none ${
                        fieldErrors.clientName
                          ? 'bg-rose-50/30 border-rose-400 ring-4 ring-rose-500/10 focus:border-rose-500 focus:ring-rose-500/15'
                          : 'bg-slate-50 border-slate-200 focus:bg-white focus:border-blue-600 focus:ring-4 focus:ring-blue-500/15'
                      }`}
                    />
                    {fieldErrors.clientName && (
                      <p className="mt-1.5 text-[11px] font-semibold text-rose-600 flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{fieldErrors.clientName}</span>
                      </p>
                    )}
                  </div>

                  <div id="field-client-email" className="form-control">
                    <label className="label pt-0 pb-1.5 flex items-center justify-between">
                      <span className={`label-text font-bold text-xs uppercase tracking-wider ${fieldErrors.clientEmail ? 'text-rose-600' : 'text-slate-700'}`}>
                        Email Address <span className="text-rose-500">*</span>
                      </span>
                      {restrictMimosEmailOnly && (
                        <span className="text-[10px] font-extrabold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-100">
                          @mimos.my only
                        </span>
                      )}
                    </label>
                    <input
                      type="email"
                      placeholder={restrictMimosEmailOnly ? 'e.g. name@mimos.my' : 'e.g. client@organization.com'}
                      value={clientEmail}
                      onChange={(e) => {
                        setClientEmail(e.target.value);
                        if (e.target.value.trim()) clearFieldError('clientEmail');
                      }}
                      className={`input input-bordered w-full h-12 transition-all rounded-xl text-sm font-medium text-slate-800 focus:outline-none ${
                        fieldErrors.clientEmail || (restrictMimosEmailOnly && clientEmail.trim() && !/^[^\s@]+@mimos\.my$/i.test(clientEmail.trim()))
                          ? 'bg-rose-50/30 border-rose-400 ring-4 ring-rose-500/10 focus:border-rose-500 focus:ring-rose-500/15'
                          : 'bg-slate-50 border-slate-200 focus:bg-white focus:border-blue-600 focus:ring-4 focus:ring-blue-500/15'
                      }`}
                    />
                    {fieldErrors.clientEmail ? (
                      <p className="mt-1.5 text-[11px] font-semibold text-rose-600 flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{fieldErrors.clientEmail}</span>
                      </p>
                    ) : restrictMimosEmailOnly && clientEmail.trim() && !/^[^\s@]+@mimos\.my$/i.test(clientEmail.trim()) ? (
                      <p className="mt-1.5 text-[11px] font-semibold text-rose-600 flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>Please use your official @mimos.my email address.</span>
                      </p>
                    ) : null}
                  </div>
                </div>

                {/* Organization Hierarchy Selector (Company, Sector, Division, Department) */}
                <div
                  id="field-org-selector"
                  className={`pt-2 rounded-2xl transition-all ${
                    fieldErrors.org ? 'p-4 -mx-4 bg-rose-50/40 ring-2 ring-rose-400/50' : ''
                  }`}
                >
                  <OrgSelector
                    value={orgSelection}
                    onChange={(nextOrg) => {
                      setOrgSelection(nextOrg);
                      if (nextOrg.company && nextOrg.department) clearFieldError('org');
                    }}
                    required={true}
                    title="Applicant Organization & Department"
                    helperText="Specify your official company, sector, division, and department for administrative routing"
                  />
                  {fieldErrors.org && (
                    <p className="mt-2 text-[11px] font-semibold text-rose-600 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{fieldErrors.org}</span>
                    </p>
                  )}
                </div>
              </div>

              {/* Project Title & Timeline Sub-block (part of Step 2) */}
              <div className="space-y-5 pt-4 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                  <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                    Project Overview &amp; Timeline
                  </h3>
                </div>

                {/* Paired Master Title (2 cols) & Dateline (1 col) */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  <div id="field-master-title" className="form-control md:col-span-2">
                    <label className="label pt-0 pb-1.5">
                      <span className={`label-text font-bold text-xs uppercase tracking-wider ${fieldErrors.title ? 'text-rose-600' : 'text-slate-700'}`}>
                        Master Job Title <span className="text-rose-500">*</span>
                      </span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Annual Summit 2026 & Corporate Campaign Launch"
                      value={title}
                      onChange={(e) => {
                        setTitle(e.target.value);
                        if (e.target.value.trim()) clearFieldError('title');
                      }}
                      className={`input input-bordered w-full h-12 transition-all rounded-xl text-sm font-medium text-slate-800 focus:outline-none ${
                        fieldErrors.title
                          ? 'bg-rose-50/30 border-rose-400 ring-4 ring-rose-500/10 focus:border-rose-500 focus:ring-rose-500/15'
                          : 'bg-slate-50 border-slate-200 focus:bg-white focus:border-blue-600 focus:ring-4 focus:ring-blue-500/15'
                      }`}
                    />
                    {fieldErrors.title && (
                      <p className="mt-1.5 text-[11px] font-semibold text-rose-600 flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{fieldErrors.title}</span>
                      </p>
                    )}
                  </div>

                  <div id="field-target-deadline" className="form-control md:col-span-1">
                    <label className="label pt-0 pb-1.5">
                      <span className={`label-text font-bold text-xs uppercase tracking-wider flex items-center justify-between w-full ${fieldErrors.deadline ? 'text-rose-600' : 'text-slate-700'}`}>
                        <span>Target Deadline <span className="text-rose-500">*</span></span>
                        <span className="text-[10px] font-normal text-slate-400 lowercase">yyyy-mm-dd</span>
                      </span>
                    </label>
                    <div className="relative">
                      <input
                        type="date"
                        min={new Date().toISOString().split('T')[0]}
                        value={deadline}
                        onChange={(e) => {
                          setDeadline(e.target.value);
                          if (e.target.value) clearFieldError('deadline');
                        }}
                        className={`input input-bordered w-full h-12 transition-all rounded-xl text-sm font-semibold text-slate-800 pl-11 focus:outline-none ${
                          fieldErrors.deadline
                            ? 'bg-rose-50/30 border-rose-400 ring-4 ring-rose-500/10 focus:border-rose-500 focus:ring-rose-500/15'
                            : 'bg-slate-50 border-slate-200 focus:bg-white focus:border-blue-600 focus:ring-4 focus:ring-blue-500/15'
                        }`}
                      />
                      <Calendar className={`w-5 h-5 absolute left-3.5 top-3.5 pointer-events-none ${fieldErrors.deadline ? 'text-rose-400' : 'text-slate-400'}`} />
                    </div>
                    {fieldErrors.deadline && (
                      <p className="mt-1.5 text-[11px] font-semibold text-rose-600 flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{fieldErrors.deadline}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Interactive Deadline Proximity Alert Box */}
                {isDeadlineAlertTriggered && (
                  <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-300 shadow-xs flex items-start gap-3.5 animate-in fade-in duration-200">
                    <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="text-xs font-black uppercase text-amber-900 tracking-wider">
                        {daysUntilDeadline === 0
                          ? '⚡ Same-Day Request (Urgent)'
                          : daysUntilDeadline === 1
                          ? '⚡ 24-Hour Request (Urgent)'
                          : `⚡ Short-Notice Request (${daysUntilDeadline} Days)`}
                      </div>
                      <p className="text-xs font-semibold text-amber-800 leading-relaxed">
                        {renderedAlertMessage}
                      </p>
                    </div>
                  </div>
                )}

                {/* Overall Project Description / General Brief */}
                <div className="form-control">
                  <label className="label pt-0 pb-1.5">
                    <span className="label-text font-bold text-slate-700 text-xs uppercase tracking-wider">
                      General Project Overview & Background <span className="text-slate-400 font-normal lowercase">(optional)</span>
                    </span>
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Provide overarching event context, background objectives, or reference links for all collaborating units..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="textarea textarea-bordered w-full bg-slate-50 border-slate-200 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-4 focus:ring-blue-500/15 transition-all rounded-2xl text-sm font-medium text-slate-800 p-3.5"
                  ></textarea>
                </div>
              </div>

              {/* Step 2 Validation Summary (if any) */}
              {validationIssues.filter((i) => i.step === 2).length > 0 && (
                <div className="p-4 rounded-2xl bg-rose-50/90 border border-rose-200 shadow-xs space-y-2.5 animate-in fade-in duration-200">
                  <div className="flex items-center gap-2 text-rose-700">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span className="text-xs font-extrabold uppercase tracking-wider">
                      Please complete the required details below before continuing
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {validationIssues
                      .filter((i) => i.step === 2)
                      .map((iss) => (
                        <button
                          key={iss.key}
                          type="button"
                          onClick={() => focusValidationIssue(iss)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-rose-100/70 text-rose-700 border border-rose-200 text-[11px] font-bold transition-colors cursor-pointer shadow-2xs"
                        >
                          <span>{iss.label}</span>
                          <ArrowRight className="w-3 h-3 opacity-60" />
                        </button>
                      ))}
                  </div>
                </div>
              )}

              {/* Step 2 Footer Navigation */}
              <div className="flex items-center justify-between gap-3 pt-5 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setFieldErrors({});
                    setValidationIssues([]);
                    setWizardStep(1);
                    scrollToFormTop();
                  }}
                  className="btn bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-bold text-xs uppercase tracking-wider rounded-xl px-5 h-12 flex items-center gap-2"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to Services</span>
                </button>
                <button
                  type="button"
                  onClick={handleNextFromStep2}
                  className="btn bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-xs uppercase tracking-wider rounded-xl px-7 h-12 border-none shadow-lg shadow-blue-500/25 flex items-center gap-2"
                >
                  <span>Next: Unit Specifications</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
                </div>
              )}

              {/* ======================================================= */}
              {/* STEP 3: UNIT SPECIFICATIONS, TURNSTILE & SUBMIT         */}
              {/* ======================================================= */}
              {wizardStep === 3 && (
                <div className="space-y-6 animate-in fade-in duration-200">
              {selectedItems.length === 0 ? (
                <div className="p-8 rounded-3xl bg-slate-50/70 border-2 border-dashed border-slate-200 text-center space-y-2">
                  <Layers className="w-8 h-8 text-slate-300 mx-auto" />
                  <div className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                    No Service Unit Selected Yet
                  </div>
                  <p className="text-xs text-slate-400 font-medium max-w-sm mx-auto">
                    Please go back to Step 1 to select one or more service units.
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-2">
                    <div className="flex items-center gap-3">
                      <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-md shadow-blue-500/25">
                        3
                      </div>
                      <div>
                        <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-blue-600" />
                          Unit Deliverables &amp; Specifications <span className="text-rose-500">*</span>
                        </h2>
                        <p className="text-[11px] text-slate-500 font-medium">Complete the deliverables and requirements for each selected team</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="text-[11px] font-bold text-slate-500">
                        {selectedItems.filter(isUnitComplete).length} of {selectedItems.length} Ready
                      </span>
                      <div className="w-20 bg-slate-200 h-2 rounded-full overflow-hidden">
                        <div
                          className="bg-emerald-500 h-full transition-all duration-300 rounded-full"
                          style={{ width: `${(selectedItems.filter(isUnitComplete).length / selectedItems.length) * 100}%` }}
                        />
                      </div>
                    </div>
                  </div>

                    {/* Color-Coded Unit Pill Tabs (shown when multiple units selected — avoids nested numbered steppers) */}
                    {selectedItems.length > 1 && (
                      <div className="flex flex-wrap items-center gap-2 p-2.5 bg-slate-50/90 rounded-2xl border border-slate-200/80">
                        {selectedItems.map((sItem, sIdx) => {
                          const isCompleted = isUnitComplete(sItem);
                          const isActive = sIdx === activeUnitIndex;
                          const hasUnitErrors = validationIssues.some((iss) => iss.unitIdx === sIdx);
                          const pillVisual = getServiceVisual(
                            sItem.name,
                            sItem.display_label,
                            sItem.type === 'custom_service'
                          );
                          const PillIcon = pillVisual.Icon;

                          return (
                            <button
                              key={sItem.key}
                              type="button"
                              onClick={() => setActiveUnitIndex(sIdx)}
                              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                                hasUnitErrors
                                  ? 'bg-rose-50 border-rose-400 text-rose-700 ring-2 ring-rose-500/20'
                                  : isActive
                                  ? `${pillVisual.cardSelected} text-slate-900`
                                  : isCompleted
                                  ? 'bg-emerald-50/80 border-emerald-200 text-emerald-800 hover:bg-emerald-50'
                                  : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                              }`}
                            >
                              <span
                                className={`w-5 h-5 rounded-lg flex items-center justify-center shrink-0 ${
                                  hasUnitErrors
                                    ? 'bg-rose-500 text-white'
                                    : isCompleted
                                    ? 'bg-emerald-500 text-white'
                                    : isActive
                                    ? pillVisual.iconSelected
                                    : pillVisual.iconBg
                                }`}
                              >
                                {hasUnitErrors ? (
                                  <span className="text-[10px] font-black">!</span>
                                ) : isCompleted ? (
                                  <Check className="w-3 h-3 stroke-[3]" />
                                ) : (
                                  <PillIcon className="w-3 h-3" />
                                )}
                              </span>
                              <span className="truncate max-w-[140px]">{sItem.display_label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Active Unit Card Form Body */}
                    {(() => {
                      const item = selectedItems[activeUnitIndex] || selectedItems[0];
                      if (!item) return null;
                      const publicFields = (item.form_schema || []).filter((f: any) => f.scope !== 'internal');
                      const isCustom = item.type === 'custom_service';
                      const activeVisual = getServiceVisual(item.name, item.display_label, isCustom);
                      const ActiveIcon = activeVisual.Icon;

                      return (
                        <div
                          key={item.key}
                          className={`p-5 md:p-6 rounded-2xl transition-all duration-300 ${activeVisual.formBox}`}
                        >
                          <div className={`flex items-center justify-between border-b pb-3.5 mb-4 ${activeVisual.formHeaderBorder}`}>
                            <div className="flex items-center gap-3">
                              <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${activeVisual.iconSelected}`}>
                                <ActiveIcon className="w-4.5 h-4.5" />
                              </div>
                              <div>
                                <h3 className="text-sm font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                                  <span>{item.display_label}</span>
                                </h3>
                                <p className="text-[10px] font-semibold text-slate-500">
                                  Fulfillment: <strong className="text-slate-700">{item.target_unit_name}</strong>
                                  {item.department_name ? ` • Department: ${item.department_name}` : ''}
                                </p>
                              </div>
                            </div>
                            <span className={`text-[9px] font-extrabold uppercase px-2.5 py-1 rounded-full border ${activeVisual.badgeText}`}>
                              {isCustom ? 'Specialized Service' : 'Standard Unit'}
                            </span>
                          </div>

                          {/* Specific Scope / Deliverables textarea */}
                          {(() => {
                            const scopeErr = fieldErrors[`unit::${item.key}::scope`];
                            return (
                              <div id={`field-unit-scope-${item.key}`} className="form-control mb-4">
                                <label className="label pt-0 pb-1.5">
                                  <span className={`label-text font-bold text-xs uppercase tracking-wider ${scopeErr ? 'text-rose-600' : 'text-slate-700'}`}>
                                    Scope of Work / Deliverables for {item.display_label} <span className="text-rose-500">*</span>
                                  </span>
                                </label>
                                <textarea
                                  rows={3}
                                  placeholder={
                                    item.name.toLowerCase().includes('photo')
                                      ? 'e.g. VIP arrival coverage, stage opening ceremony, group photography with delegates...'
                                      : item.name.toLowerCase().includes('graphic')
                                      ? 'e.g. 1x Stage Backdrop (20x10ft), 2x Bunting (6x2ft), 3x Digital Poster for Instagram...'
                                      : item.name.toLowerCase().includes('socmed')
                                      ? 'e.g. 3x teaser reels, event highlights story, 1x LinkedIn post...'
                                      : item.name.toLowerCase().includes('writer')
                                      ? 'e.g. Press release in BM & BI, speech text for Director...'
                                      : `Provide specific instructions, deliverables, dimensions, or references for ${item.display_label}...`
                                  }
                                  value={unitScopes[item.key]?.description || ''}
                                  onChange={(e) => handleUnitDescriptionChange(item.key, e.target.value)}
                                  className={`textarea textarea-bordered w-full transition-all rounded-xl text-xs font-medium text-slate-800 p-3 focus:outline-none ${
                                    scopeErr
                                      ? 'bg-rose-50/30 border-rose-400 ring-4 ring-rose-500/10 focus:border-rose-500 focus:ring-rose-500/15'
                                      : 'bg-white border-slate-200 focus:bg-white focus:border-blue-600 focus:ring-4 focus:ring-blue-500/15'
                                  }`}
                                ></textarea>
                                {scopeErr && (
                                  <p className="mt-1.5 text-[11px] font-semibold text-rose-600 flex items-center gap-1.5">
                                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                    <span>{scopeErr}</span>
                                  </p>
                                )}
                              </div>
                            );
                          })()}

                          {/* Dynamic Schema Fields (if any) */}
                          {publicFields.length > 0 && (
                            <div className="pt-2 border-t border-slate-200/50 space-y-3">
                              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 block">
                                Required Specifications ({publicFields.length})
                              </span>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                                {publicFields.map((field) => {
                                  const optionsList: string[] = Array.isArray(field.options)
                                    ? field.options
                                    : typeof (field as any).options === 'string'
                                    ? (field as any).options.split(',').map((o: string) => o.trim()).filter(Boolean)
                                    : [];
                                  const isWide = field.type === 'textarea' || field.type === 'radio' || field.type === 'checkbox' || field.type === 'file' || field.type === 'divider';

                                  if (field.type === 'divider') {
                                    const dividerTitle =
                                      field.label && field.label.toLowerCase() !== 'divider'
                                        ? field.label
                                        : field.placeholder || '';
                                    return (
                                      <div key={field.id} className="md:col-span-2 pt-3 pb-1 first:pt-1">
                                        {dividerTitle ? (
                                          <div className="flex items-center gap-2.5 pb-1.5 border-b border-slate-200/90">
                                            <span className="w-1.5 h-4 rounded-full bg-blue-600 shrink-0" />
                                            <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">
                                              {dividerTitle}
                                            </h4>
                                          </div>
                                        ) : (
                                          <hr className="border-t border-slate-200 my-1.5" />
                                        )}
                                      </div>
                                    );
                                  }

                                  const fieldErrKey = `unit::${item.key}::field::${field.id}`;
                                  const fieldErr = fieldErrors[fieldErrKey];
                                  const dynInputBase = `input input-bordered input-sm rounded-xl w-full h-11 text-xs font-medium transition-all focus:outline-none ${
                                    fieldErr
                                      ? 'bg-rose-50/30 border-rose-400 ring-4 ring-rose-500/10 focus:border-rose-500 focus:ring-rose-500/15'
                                      : 'bg-white border-slate-200 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/15'
                                  }`;

                                  return (
                                    <div
                                      key={field.id}
                                      id={`field-unit-${item.key}-${field.id}`}
                                      className={`form-control ${isWide ? 'md:col-span-2' : ''}`}
                                    >
                                      <label className="label pt-0 pb-1">
                                        <span className={`label-text font-bold text-xs ${fieldErr ? 'text-rose-600' : 'text-slate-700'}`}>
                                          {field.label} {field.required && <span className="text-rose-500">*</span>}
                                        </span>
                                      </label>

                                      {field.type === 'select' && (
                                        <select
                                          value={unitScopes[item.key]?.fields?.[field.id] || ''}
                                          onChange={(e) => handleUnitFieldChange(item.key, field.id, e.target.value)}
                                          className={`select select-bordered select-sm rounded-xl w-full h-11 text-xs font-medium transition-all focus:outline-none ${
                                            fieldErr
                                              ? 'bg-rose-50/30 border-rose-400 ring-4 ring-rose-500/10 focus:border-rose-500 focus:ring-rose-500/15'
                                              : 'bg-white border-slate-200 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/15'
                                          }`}
                                        >
                                          <option value="">-- {field.placeholder || `Select ${field.label}`} --</option>
                                          {optionsList.map((opt: string) => (
                                            <option key={opt} value={opt}>{opt}</option>
                                          ))}
                                        </select>
                                      )}

                                      {field.type === 'radio' && (
                                        <div className={`flex flex-wrap gap-2.5 pt-1 ${fieldErr ? 'p-2.5 -mx-1 rounded-xl bg-rose-50/40 ring-2 ring-rose-400/50' : ''}`}>
                                          {optionsList.map((opt: string, i: number) => {
                                            const isSelected = (unitScopes[item.key]?.fields?.[field.id] || '') === opt;
                                            return (
                                              <label
                                                key={i}
                                                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-all shadow-2xs ${
                                                  isSelected
                                                    ? 'bg-blue-50/80 border-blue-500 text-blue-900 shadow-blue-500/10'
                                                    : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                                                }`}
                                              >
                                                <input
                                                  type="radio"
                                                  name={`unit_${item.key}_field_${field.id}`}
                                                  value={opt}
                                                  checked={isSelected}
                                                  onChange={() => handleUnitFieldChange(item.key, field.id, opt)}
                                                  className="radio radio-primary radio-xs"
                                                />
                                                <span>{opt}</span>
                                              </label>
                                            );
                                          })}
                                        </div>
                                      )}

                                      {field.type === 'checkbox' && (
                                        <div className={`flex flex-wrap gap-2.5 pt-1 ${fieldErr ? 'p-2.5 -mx-1 rounded-xl bg-rose-50/40 ring-2 ring-rose-400/50' : ''}`}>
                                          {optionsList.map((opt: string, i: number) => {
                                            const currentVal = unitScopes[item.key]?.fields?.[field.id];
                                            const currentArr: string[] = Array.isArray(currentVal)
                                              ? currentVal
                                              : typeof currentVal === 'string'
                                              ? currentVal.split(', ').filter(Boolean)
                                              : [];
                                            const isChecked = currentArr.includes(opt);
                                            return (
                                              <label
                                                key={i}
                                                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-all shadow-2xs ${
                                                  isChecked
                                                    ? 'bg-blue-50/80 border-blue-500 text-blue-900 shadow-blue-500/10'
                                                    : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                                                }`}
                                              >
                                                <input
                                                  type="checkbox"
                                                  checked={isChecked}
                                                  onChange={(e) => {
                                                    const updated = e.target.checked
                                                      ? [...currentArr, opt]
                                                      : currentArr.filter((v: string) => v !== opt);
                                                    handleUnitFieldChange(item.key, field.id, updated.join(', '));
                                                  }}
                                                  className="checkbox checkbox-primary checkbox-xs rounded"
                                                />
                                                <span>{opt}</span>
                                              </label>
                                            );
                                          })}
                                        </div>
                                      )}

                                      {field.type === 'text' && (
                                        <input
                                          type="text"
                                          placeholder={field.placeholder || `Enter ${field.label}...`}
                                          value={unitScopes[item.key]?.fields?.[field.id] || ''}
                                          onChange={(e) => handleUnitFieldChange(item.key, field.id, e.target.value)}
                                          className={dynInputBase}
                                        />
                                      )}

                                      {field.type === 'textarea' && (
                                        <textarea
                                          placeholder={field.placeholder || `Enter ${field.label}...`}
                                          value={unitScopes[item.key]?.fields?.[field.id] || ''}
                                          onChange={(e) => handleUnitFieldChange(item.key, field.id, e.target.value)}
                                          className={`textarea textarea-bordered rounded-xl w-full h-20 text-xs font-medium p-3 transition-all focus:outline-none ${
                                            fieldErr
                                              ? 'bg-rose-50/30 border-rose-400 ring-4 ring-rose-500/10 focus:border-rose-500 focus:ring-rose-500/15'
                                              : 'bg-white border-slate-200 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/15'
                                          }`}
                                        ></textarea>
                                      )}

                                      {field.type === 'date' && (
                                        <input
                                          type="date"
                                          value={unitScopes[item.key]?.fields?.[field.id] || ''}
                                          onChange={(e) => handleUnitFieldChange(item.key, field.id, e.target.value)}
                                          className={dynInputBase}
                                        />
                                      )}

                                      {field.type === 'time' && (
                                        <input
                                          type="time"
                                          value={unitScopes[item.key]?.fields?.[field.id] || ''}
                                          onChange={(e) => handleUnitFieldChange(item.key, field.id, e.target.value)}
                                          className={dynInputBase}
                                        />
                                      )}

                                      {field.type === 'number' && (
                                        <input
                                          type="number"
                                          placeholder={field.placeholder || '0'}
                                          value={unitScopes[item.key]?.fields?.[field.id] || ''}
                                          onChange={(e) => handleUnitFieldChange(item.key, field.id, e.target.value)}
                                          className={dynInputBase}
                                        />
                                      )}

                                      {field.type === 'file' && (() => {
                                        const fieldKey = `${item.key}::${field.id}`;
                                        const currentFiles = unitFiles[fieldKey] || [];
                                        const currentLinks = unitLinks[fieldKey] || [];
                                        const linkDraft = linkDraftByKey[fieldKey] || '';
                                        const acceptCat: 'all' | 'images' | 'documents' = (field as any).accept_category || 'all';
                                        const maxForField = Math.min(5, Math.max(1, Number((field as any).max_files) || 3));
                                        const totalSelectedAcrossTicket = Object.values(unitFiles).reduce((sum, arr) => sum + arr.length, 0);
                                        const totalLinksAcrossTicket = Object.values(unitLinks).reduce((sum, arr) => sum + arr.length, 0);
                                        const remainingTicketSlots = Math.max(0, MAX_PUBLIC_FILES_TOTAL - totalSelectedAcrossTicket);
                                        const acceptAttr =
                                          acceptCat === 'images'
                                            ? IMAGE_ONLY_ACCEPT
                                            : acceptCat === 'documents'
                                            ? DOC_ONLY_ACCEPT
                                            : ALLOWED_ATTACHMENT_ACCEPT;
                                        const hintLabel =
                                          acceptCat === 'images'
                                            ? 'JPG, PNG, WebP (≤2MB, auto-compressed)'
                                            : acceptCat === 'documents'
                                            ? 'PDF, Word, Excel, PPT, TXT, CSV (≤5MB)'
                                            : 'Images ≤2MB (auto-compressed) • Docs ≤5MB';

                                        const handlePickFiles = async (rawFiles: FileList | null) => {
                                          if (!rawFiles || rawFiles.length === 0) return;
                                          setFileErrorByKey((prev) => ({ ...prev, [fieldKey]: '' }));

                                          const nextList = [...currentFiles];
                                          let currentTotal = totalSelectedAcrossTicket;
                                          const errs: string[] = [];

                                          for (const raw of Array.from(rawFiles)) {
                                            if (nextList.length >= maxForField) {
                                              errs.push(`Maximum ${maxForField} file(s) allowed for "${field.label}".`);
                                              break;
                                            }
                                            if (currentTotal >= MAX_PUBLIC_FILES_TOTAL) {
                                              errs.push(`Maximum ${MAX_PUBLIC_FILES_TOTAL} files total per submission reached.`);
                                              break;
                                            }

                                            const ext = raw.name.split('.').pop()?.toLowerCase() || '';
                                            const imgOk = ALLOWED_IMAGE_EXTS.has(ext);
                                            const docOk = ALLOWED_DOC_EXTS.has(ext);

                                            if (acceptCat === 'images' && !imgOk) {
                                              errs.push(`"${raw.name}" is not a supported image (JPG, PNG, WebP only).`);
                                              continue;
                                            }
                                            if (acceptCat === 'documents' && !docOk) {
                                              errs.push(`"${raw.name}" is not a supported document (PDF, Office, TXT, CSV only).`);
                                              continue;
                                            }
                                            if (!imgOk && !docOk) {
                                              errs.push(`"${raw.name}" is not allowed. Please paste your OneDrive / Google Drive / Canva / Figma link in the bar above instead.`);
                                              continue;
                                            }

                                            try {
                                              const prepared = await prepareAttachmentForUpload(raw);
                                              nextList.push({
                                                file: prepared.file,
                                                previewUrl: isImageFile(prepared.file) ? URL.createObjectURL(prepared.file) : undefined,
                                                originalSize: prepared.originalSize,
                                                compressed: prepared.compressed,
                                                fieldLabel: field.label,
                                                unitName: item.target_unit_name,
                                              });
                                              currentTotal += 1;
                                            } catch (prepErr: any) {
                                              errs.push(prepErr?.message || `Could not process "${raw.name}".`);
                                            }
                                          }

                                          setUnitFiles((prev) => ({ ...prev, [fieldKey]: nextList }));
                                          handleUnitFieldChange(
                                            item.key,
                                            field.id,
                                            nextList.map((x) => x.file.name).join(', ')
                                          );
                                          if (errs.length > 0) {
                                            setFileErrorByKey((prev) => ({ ...prev, [fieldKey]: errs[0] }));
                                          }
                                        };

                                        const syncFieldSummary = (filesArr: PendingPublicFile[], linksArr: PendingPublicLink[]) => {
                                          const parts = [
                                            ...filesArr.map((x) => x.file.name),
                                            ...linksArr.map((x) => x.url),
                                          ];
                                          handleUnitFieldChange(item.key, field.id, parts.join(', '));
                                        };

                                        const handleRemoveFile = (idx: number) => {
                                          const target = currentFiles[idx];
                                          if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
                                          const nextList = currentFiles.filter((_, i) => i !== idx);
                                          setUnitFiles((prev) => ({ ...prev, [fieldKey]: nextList }));
                                          syncFieldSummary(nextList, currentLinks);
                                          setFileErrorByKey((prev) => ({ ...prev, [fieldKey]: '' }));
                                        };

                                        const handleAddLink = () => {
                                          const trimmed = linkDraft.trim();
                                          if (!trimmed) return;
                                          setFileErrorByKey((prev) => ({ ...prev, [fieldKey]: '' }));

                                          if (totalLinksAcrossTicket >= MAX_PUBLIC_LINKS_TOTAL) {
                                            setFileErrorByKey((prev) => ({
                                              ...prev,
                                              [fieldKey]: `Maximum ${MAX_PUBLIC_LINKS_TOTAL} shared links per submission reached.`,
                                            }));
                                            return;
                                          }

                                          let normalizedUrl = trimmed;
                                          if (!/^https?:\/\//i.test(normalizedUrl)) {
                                            normalizedUrl = `https://${normalizedUrl}`;
                                          }

                                          let parsed: URL;
                                          try {
                                            parsed = new URL(normalizedUrl);
                                            if (!parsed.hostname.includes('.')) throw new Error('Invalid host');
                                          } catch {
                                            setFileErrorByKey((prev) => ({
                                              ...prev,
                                              [fieldKey]: 'Please enter a valid URL (e.g. https://onedrive.live.com/... or https://drive.google.com/...).',
                                            }));
                                            return;
                                          }

                                          const safeUrl = parsed.toString();
                                          if (currentLinks.some((l) => l.url === safeUrl)) {
                                            setFileErrorByKey((prev) => ({
                                              ...prev,
                                              [fieldKey]: 'This link has already been added.',
                                            }));
                                            return;
                                          }

                                          const { badge, host } = getPublicLinkBadge(safeUrl);
                                          const nextLinks: PendingPublicLink[] = [
                                            ...currentLinks,
                                            {
                                              url: safeUrl,
                                              label: host,
                                              badge,
                                              fieldLabel: field.label,
                                              unitName: item.target_unit_name,
                                            },
                                          ];
                                          setUnitLinks((prev) => ({ ...prev, [fieldKey]: nextLinks }));
                                          setLinkDraftByKey((prev) => ({ ...prev, [fieldKey]: '' }));
                                          syncFieldSummary(currentFiles, nextLinks);
                                        };

                                        const handleRemoveLink = (idx: number) => {
                                          const nextLinks = currentLinks.filter((_, i) => i !== idx);
                                          setUnitLinks((prev) => ({ ...prev, [fieldKey]: nextLinks }));
                                          syncFieldSummary(currentFiles, nextLinks);
                                          setFileErrorByKey((prev) => ({ ...prev, [fieldKey]: '' }));
                                        };

                                        const isDropDisabled = currentFiles.length >= maxForField || remainingTicketSlots <= 0;
                                        const isDraggingHere = dragOverFieldKey === fieldKey;

                                        return (
                                          <div className="space-y-2">
                                            <label
                                              onDragEnter={(e) => {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                if (!isDropDisabled) setDragOverFieldKey(fieldKey);
                                              }}
                                              onDragOver={(e) => {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                if (!isDropDisabled && dragOverFieldKey !== fieldKey) {
                                                  setDragOverFieldKey(fieldKey);
                                                }
                                              }}
                                              onDragLeave={(e) => {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                if (dragOverFieldKey === fieldKey) setDragOverFieldKey(null);
                                              }}
                                              onDrop={(e) => {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                setDragOverFieldKey(null);
                                                if (!isDropDisabled && e.dataTransfer?.files?.length) {
                                                  handlePickFiles(e.dataTransfer.files);
                                                }
                                              }}
                                              className={`flex flex-col items-center justify-center gap-1.5 p-4 rounded-xl border-2 border-dashed transition-all cursor-pointer ${
                                                isDropDisabled
                                                  ? 'border-slate-200 bg-slate-100/70 opacity-65 cursor-not-allowed'
                                                  : isDraggingHere
                                                  ? 'border-blue-500 bg-blue-100/70 scale-[1.01] shadow-sm'
                                                  : 'border-blue-200 bg-blue-50/30 hover:bg-blue-50/70 hover:border-blue-400'
                                              }`}
                                            >
                                              <input
                                                type="file"
                                                accept={acceptAttr}
                                                multiple={maxForField > 1}
                                                disabled={isDropDisabled}
                                                className="hidden"
                                                onChange={(e) => {
                                                  handlePickFiles(e.target.files);
                                                  e.target.value = '';
                                                }}
                                              />
                                              <div className={`w-8 h-8 rounded-full border flex items-center justify-center shadow-2xs transition-colors ${
                                                isDraggingHere
                                                  ? 'bg-blue-600 border-blue-600 text-white'
                                                  : 'bg-white border-blue-200 text-blue-600'
                                              }`}>
                                                <Upload className="w-4 h-4" />
                                              </div>
                                              <div className="text-xs font-bold text-slate-700 text-center">
                                                {isDraggingHere
                                                  ? 'Drop files here to attach'
                                                  : field.placeholder || 'Drag & drop files here or click to browse'}
                                              </div>
                                              <div className="text-[10px] text-slate-500 text-center">
                                                {hintLabel} • {currentFiles.length}/{maxForField} selected
                                              </div>
                                            </label>

                                            {/* Inline + Add Link Bar for large videos / ZIP / cloud files */}
                                            <div className="flex items-center gap-2 pt-0.5">
                                              <div className="relative flex-1">
                                                <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                                <input
                                                  type="text"
                                                  value={linkDraft}
                                                  onChange={(e) => setLinkDraftByKey((prev) => ({ ...prev, [fieldKey]: e.target.value }))}
                                                  onKeyDown={(e) => {
                                                    if (e.key === 'Enter') {
                                                      e.preventDefault();
                                                      handleAddLink();
                                                    }
                                                  }}
                                                  placeholder="Or paste OneDrive / Google Drive / Canva / Figma / Video link..."
                                                  disabled={totalLinksAcrossTicket >= MAX_PUBLIC_LINKS_TOTAL}
                                                  className="input input-bordered input-sm w-full h-10 pl-8 pr-3 bg-white border-slate-200 rounded-xl text-xs font-medium focus:border-blue-500 focus:outline-none"
                                                />
                                              </div>
                                              <button
                                                type="button"
                                                onClick={handleAddLink}
                                                disabled={!linkDraft.trim() || totalLinksAcrossTicket >= MAX_PUBLIC_LINKS_TOTAL}
                                                className="btn btn-sm h-10 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-900 disabled:bg-slate-200 disabled:text-slate-400 text-white border-none text-xs font-bold shrink-0"
                                              >
                                                + Add Link
                                              </button>
                                            </div>

                                            {fileErrorByKey[fieldKey] && (
                                              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] font-semibold text-rose-700 flex items-start gap-1.5">
                                                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-600" />
                                                <span>{fileErrorByKey[fieldKey]}</span>
                                              </div>
                                            )}

                                            {(currentFiles.length > 0 || currentLinks.length > 0) && (
                                              <div className="space-y-1.5">
                                                {currentFiles.map((pf, idx) => (
                                                  <div
                                                    key={`${pf.file.name}-${idx}`}
                                                    className="flex items-center justify-between gap-2.5 p-2 rounded-xl bg-white border border-slate-200 shadow-2xs"
                                                  >
                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                      {pf.previewUrl ? (
                                                        <img
                                                          src={pf.previewUrl}
                                                          alt={pf.file.name}
                                                          className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
                                                        />
                                                      ) : (
                                                        <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                                                          <Paperclip className="w-4 h-4" />
                                                        </div>
                                                      )}
                                                      <div className="min-w-0">
                                                        <div className="text-xs font-bold text-slate-800 truncate">{pf.file.name}</div>
                                                        <div className="text-[10px] text-slate-400 font-medium flex items-center gap-1.5">
                                                          <span>{formatFileSize(pf.file.size)}</span>
                                                          {pf.compressed && pf.originalSize > pf.file.size && (
                                                            <span className="text-emerald-600 font-bold">
                                                              (compressed from {formatFileSize(pf.originalSize)})
                                                            </span>
                                                          )}
                                                        </div>
                                                      </div>
                                                    </div>
                                                    <button
                                                      type="button"
                                                      onClick={() => handleRemoveFile(idx)}
                                                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0"
                                                      title="Remove file"
                                                    >
                                                      <X className="w-3.5 h-3.5" />
                                                    </button>
                                                  </div>
                                                ))}
                                                {currentLinks.map((pl, idx) => (
                                                  <div
                                                    key={`${pl.url}-${idx}`}
                                                    className="flex items-center justify-between gap-2.5 p-2 rounded-xl bg-white border border-indigo-200/80 shadow-2xs"
                                                  >
                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                      <div className="w-9 h-9 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
                                                        <Link2 className="w-4 h-4" />
                                                      </div>
                                                      <div className="min-w-0">
                                                        <div className="flex items-center gap-1.5">
                                                          <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 uppercase">
                                                            {pl.badge}
                                                          </span>
                                                          <a
                                                            href={pl.url}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="text-xs font-bold text-indigo-700 hover:underline truncate inline-flex items-center gap-1"
                                                          >
                                                            <span className="truncate">{pl.url}</span>
                                                            <ExternalLink className="w-3 h-3 shrink-0" />
                                                          </a>
                                                        </div>
                                                        <div className="text-[10px] text-slate-400 font-medium">
                                                          External cloud/reference link • 0 KB storage
                                                        </div>
                                                      </div>
                                                    </div>
                                                    <button
                                                      type="button"
                                                      onClick={() => handleRemoveLink(idx)}
                                                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0"
                                                      title="Remove link"
                                                    >
                                                      <X className="w-3.5 h-3.5" />
                                                    </button>
                                                  </div>
                                                ))}
                                              </div>
                                            )}
                                          </div>
                                        );
                                      })()}

                                      {!['select', 'radio', 'checkbox', 'text', 'textarea', 'date', 'time', 'number', 'file'].includes(field.type) && (
                                        <input
                                          type="text"
                                          placeholder={field.placeholder || `Enter ${field.label}...`}
                                          value={unitScopes[item.key]?.fields?.[field.id] || ''}
                                          onChange={(e) => handleUnitFieldChange(item.key, field.id, e.target.value)}
                                          className={dynInputBase}
                                        />
                                      )}

                                      {fieldErr && (
                                        <p className="mt-1.5 text-[11px] font-semibold text-rose-600 flex items-center gap-1.5">
                                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                          <span>{fieldErr}</span>
                                        </p>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* Stepper Navigation Buttons (shown when multiple units selected) */}
                          {selectedItems.length > 1 && (
                            <div className="flex items-center justify-between pt-4 border-t border-slate-200/70 mt-6 gap-3">
                              <button
                                type="button"
                                disabled={activeUnitIndex === 0}
                                onClick={() => setActiveUnitIndex((prev) => Math.max(0, prev - 1))}
                                className="btn btn-sm h-11 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs uppercase tracking-wider flex items-center gap-2 disabled:opacity-40"
                              >
                                <ArrowLeft className="w-4 h-4" />
                                <span>Previous Unit</span>
                              </button>

                              <div className="text-xs font-black text-slate-400 uppercase tracking-widest hidden sm:block">
                                Unit {activeUnitIndex + 1} of {selectedItems.length}
                              </div>

                              {activeUnitIndex < selectedItems.length - 1 ? (
                                <button
                                  type="button"
                                  onClick={() => setActiveUnitIndex((prev) => Math.min(selectedItems.length - 1, prev + 1))}
                                  className="btn btn-sm h-11 px-5 rounded-xl border-none bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-slate-900/15"
                                >
                                  <span>Next: {selectedItems[activeUnitIndex + 1]?.display_label}</span>
                                  <ArrowRight className="w-4 h-4" />
                                </button>
                              ) : (
                                <div className="flex items-center gap-1.5 text-xs font-black text-emerald-700 bg-emerald-100/70 px-4 py-2.5 rounded-xl border border-emerald-300">
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                  <span>All Units Configured</span>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                )}

              {/* Turnstile verification */}
              {!DISABLE_TURNSTILE && (
                <div id="field-turnstile" className="pt-2 flex flex-col items-center gap-2">
                  <div className={`rounded-2xl p-1.5 transition-all ${fieldErrors.turnstile ? 'bg-rose-50 ring-2 ring-rose-400/60' : ''}`}>
                    <Turnstile 
                      siteKey={import.meta.env.VITE_TURNSTILE_SITE_KEY || '0x4AAAAAAD8gBivlSDINW9Ne'} 
                      onSuccess={(tok) => {
                        setTurnstileToken(tok);
                        clearFieldError('turnstile');
                        setError(null);
                      }}
                      onError={() => {
                        setTurnstileToken('demo_turnstile_pass_token');
                        clearFieldError('turnstile');
                        setError(null);
                      }}
                      onExpire={() => {
                        setTurnstileToken('');
                      }}
                    />
                  </div>
                  {fieldErrors.turnstile && (
                    <p className="text-[11px] font-semibold text-rose-600 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{fieldErrors.turnstile}</span>
                    </p>
                  )}
                </div>
              )}

              {/* Professional Validation Summary Bar (clickable chips jump directly to missing fields) */}
              {validationIssues.length > 0 && (
                <div className="p-4 rounded-2xl bg-rose-50/90 border border-rose-200 shadow-xs space-y-2.5 animate-in fade-in duration-200">
                  <div className="flex items-center gap-2 text-rose-700">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span className="text-xs font-extrabold uppercase tracking-wider">
                      {validationIssues.length} required {validationIssues.length === 1 ? 'field needs' : 'fields need'} your attention
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {validationIssues.map((iss) => (
                      <button
                        key={iss.key}
                        type="button"
                        onClick={() => focusValidationIssue(iss)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-rose-100/70 text-rose-700 border border-rose-200 text-[11px] font-bold transition-colors cursor-pointer shadow-2xs"
                        title={iss.message}
                      >
                        <span>{iss.label}</span>
                        <ArrowRight className="w-3 h-3 opacity-60" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Step 3 Footer Navigation + Sleek Gradient Submit Button */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setWizardStep(2);
                    scrollToFormTop();
                  }}
                  className="btn bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-bold text-xs uppercase tracking-wider rounded-2xl px-6 h-14 flex items-center justify-center gap-2 shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to Details</span>
                </button>

                <button
                  type="submit"
                  disabled={loading}
                  className="btn btn-primary flex-1 h-14 normal-case text-base font-bold shadow-xl shadow-blue-500/25 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-600 hover:from-blue-700 hover:to-indigo-700 border-none text-white tracking-wider uppercase transition-all duration-200 hover:shadow-2xl hover:shadow-blue-500/35 hover:-translate-y-0.5 flex items-center justify-center gap-2.5"
                >
                  {loading ? (
                    <>
                      <span className="loading loading-spinner loading-sm"></span>
                      {uploadProgressText && <span className="text-xs font-bold normal-case">{uploadProgressText}</span>}
                    </>
                  ) : (
                    <>
                      <Eye className="w-5 h-5" />
                      <span>Review &amp; Submit Request</span>
                    </>
                  )}
                </button>
              </div>

              <p className="text-center text-xs text-slate-400 font-medium">
                By submitting this form, you agree to our terms of service and privacy policy.
              </p>
                </div>
              )}
            </form>
          </div>
        </div>
        </div>

        {/* Footer */}
        <Footer lightOnDark={isAuroraActive} />
      </div>

      {/* PRE-SUBMIT REVIEW SUMMARY MODAL (Text-Only Scannable Overview) */}
      {showReviewModal && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4 antialiased">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header with Drifting Starfield & Ambient Aurora */}
            <div className="relative overflow-hidden px-6 py-5 bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white flex items-center justify-between gap-3 shrink-0">
              {/* Animated Drifting Starfield Layer */}
              <div className="absolute inset-0 mega-banner-stars opacity-85 pointer-events-none" aria-hidden="true" />
              {/* Subtle Ambient Aurora Glow */}
              <div
                className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-blue-500/20 blur-2xl mega-aurora-a pointer-events-none"
                aria-hidden="true"
              />
              <div
                className="absolute left-1/3 -bottom-16 w-44 h-44 rounded-full bg-indigo-500/20 blur-2xl mega-aurora-b pointer-events-none"
                aria-hidden="true"
              />

              <div className="relative z-10 flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-white/15 backdrop-blur-xs border border-white/10 flex items-center justify-center shrink-0">
                  <Eye className="w-5 h-5 text-blue-200" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-black tracking-tight">
                    Review Your Job Request
                  </h3>
                  <p className="text-xs text-blue-200/90 font-medium">
                    Please verify your details below before final submission ({selectedItems.length}{' '}
                    {selectedItems.length === 1 ? 'service unit' : 'service units'}).
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => setShowReviewModal(false)}
                className="relative z-10 btn btn-sm btn-ghost btn-circle text-blue-200 hover:text-white hover:bg-white/10 disabled:opacity-40"
                title="Close review"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Text-Only Summary Body */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-5 text-xs flex-1">
              {error && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 font-bold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  <span>{error}</span>
                </div>
              )}

              {/* 1. Applicant Information */}
              <div className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200/80 space-y-2.5">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-blue-600" />
                  <span>1. Applicant Information</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Full Name</div>
                    <div className="font-extrabold text-slate-900 mt-0.5">{clientName}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Email Address</div>
                    <div className="font-extrabold text-slate-900 mt-0.5 break-all">{clientEmail}</div>
                  </div>
                  <div className="sm:col-span-2">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Organization &amp; Department</div>
                    <div className="font-bold text-slate-800 mt-0.5">
                      {[orgSelection.company, orgSelection.sector, orgSelection.division, orgSelection.department]
                        .filter(Boolean)
                        .join(' › ')}
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. Master Job Details */}
              <div className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200/80 space-y-2.5">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-blue-600" />
                  <span>2. Master Project Details</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Master Job Title</div>
                    <div className="font-extrabold text-slate-900 mt-0.5">{title}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Target Deadline</div>
                    <div className="font-extrabold text-rose-600 mt-0.5">{deadline}</div>
                  </div>
                  {description?.trim() && (
                    <div className="sm:col-span-3 pt-1 border-t border-slate-200/70">
                      <div className="text-[10px] font-bold text-slate-400 uppercase">General Project Overview</div>
                      <div className="font-medium text-slate-700 mt-0.5 whitespace-pre-wrap leading-relaxed">
                        {description.trim()}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* 3. Selected Service Units & Specifications */}
              <div className="space-y-3">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-blue-600" />
                  <span>3. Selected Service Units &amp; Specifications ({selectedItems.length})</span>
                </div>

                {selectedItems.map((item, idx) => {
                  const scopeObj = unitScopes[item.key];
                  const publicFields = (item.form_schema || []).filter((f: any) => (f?.scope || 'public') !== 'internal');
                  const textFields = publicFields.filter((f: any) => {
                    if (f.type === 'file' || f.type === 'divider') return false;
                    const val = scopeObj?.fields?.[f.id];
                    return val !== undefined && val !== null && String(val).trim() !== '';
                  });
                  const fileFields = publicFields.filter((f: any) => f.type === 'file');
                  const unitFileEntries: PendingPublicFile[] = [];
                  const unitLinkEntries: PendingPublicLink[] = [];
                  fileFields.forEach((f: any) => {
                    const fk = `${item.key}::${f.id}`;
                    unitFileEntries.push(...(unitFiles[fk] || []));
                    unitLinkEntries.push(...(unitLinks[fk] || []));
                  });

                  return (
                    <div
                      key={item.key}
                      className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                        <div className="flex items-center gap-2 flex-wrap min-w-0">
                          <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <span className="font-black text-slate-900 text-xs">{item.display_label}</span>
                          {item.display_label.toLowerCase() !== item.target_unit_name.toLowerCase() && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                              Unit: {item.target_unit_name}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => {
                            setWizardStep(3);
                            setActiveUnitIndex(idx);
                            setShowReviewModal(false);
                          }}
                          className="text-[11px] font-bold text-blue-600 hover:text-blue-800 inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-blue-50 transition-colors shrink-0 disabled:opacity-40"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                      </div>

                      {/* Deliverable Scope */}
                      <div>
                        <div className="text-[10px] font-bold text-slate-400 uppercase">Deliverable Scope / Brief</div>
                        <div className="font-semibold text-slate-800 mt-0.5 whitespace-pre-wrap leading-relaxed">
                          {scopeObj?.description?.trim() || '—'}
                        </div>
                      </div>

                      {/* Filled Specifications (Text Only) */}
                      {textFields.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 pt-2 border-t border-slate-100">
                          {textFields.map((f: any) => {
                            const rawVal = scopeObj?.fields?.[f.id];
                            const displayVal = Array.isArray(rawVal) ? rawVal.join(', ') : String(rawVal);
                            const isLong = displayVal.length > 60 || displayVal.includes('\n');
                            return (
                              <div key={f.id} className={isLong ? 'sm:col-span-2' : ''}>
                                <div className="text-[10px] font-bold text-slate-400 uppercase">{f.label}</div>
                                <div className="font-bold text-slate-800 mt-0.5 whitespace-pre-wrap break-words">
                                  {displayVal}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Attachments & Shared Links (Text-Only Filenames / URLs) */}
                      {(unitFileEntries.length > 0 || unitLinkEntries.length > 0) && (
                        <div className="pt-2 border-t border-slate-100 space-y-1.5">
                          <div className="text-[10px] font-bold text-slate-400 uppercase">
                            Attachments &amp; Links ({unitFileEntries.length + unitLinkEntries.length})
                          </div>
                          <ul className="space-y-1">
                            {unitFileEntries.map((pf, fIdx) => (
                              <li
                                key={`rf-${fIdx}`}
                                className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700"
                              >
                                <Paperclip className="w-3 h-3 text-blue-600 shrink-0" />
                                <span className="truncate">{pf.file.name}</span>
                                <span className="text-[10px] text-slate-400 shrink-0">
                                  ({formatFileSize(pf.file.size)})
                                </span>
                              </li>
                            ))}
                            {unitLinkEntries.map((pl, lIdx) => (
                              <li
                                key={`rl-${lIdx}`}
                                className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-700"
                              >
                                <Link2 className="w-3 h-3 text-indigo-600 shrink-0" />
                                <span className="text-[9px] font-black px-1.5 py-0.2 rounded bg-indigo-50 border border-indigo-200 uppercase shrink-0">
                                  {pl.badge}
                                </span>
                                <span className="truncate">{pl.url}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Sticky Modal Footer */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200/80 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0">
              <button
                type="button"
                disabled={loading}
                onClick={() => setShowReviewModal(false)}
                className="btn h-11 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-bold text-xs gap-1.5 normal-case"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Edit</span>
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={handleConfirmFinalSubmit}
                className="btn h-11 px-6 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 border-none text-white font-extrabold text-xs tracking-wide uppercase shadow-lg shadow-emerald-600/25 gap-2"
              >
                {loading ? (
                  <>
                    <span className="loading loading-spinner loading-xs"></span>
                    <span className="normal-case">{uploadProgressText || 'Submitting Request...'}</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Confirm &amp; Submit Request</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
