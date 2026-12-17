import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Share2,
  CheckCircle2,
  Clock,
  ExternalLink,
  Send,
  X,
  AlertTriangle,
  Copy,
  Check,
  Calendar,
  MapPin,
  Users,
  Sparkles,
  Paperclip,
  Settings,
  Lock,
  Eye,
} from 'lucide-react';
import {
  buildMiHubPayload,
  combineIsoMalaysiaDateTime,
  DEFAULT_MIHUB_FORM_URL,
  isCorporateEventRequest,
  MIHUB_EVENT_CATEGORIES,
  MiHubEventPayload,
} from '../utils/mihubMapper';

interface MiHubSyncCardProps {
  request: any;
  staffDetails: any[];
  token: string | null;
  user: any;
  onSynced: () => void;
}

interface ConfigStatus {
  enabled: boolean;
  configured: boolean;
  mode: 'webhook' | 'email';
  reason: string | null;
  form_url: string;
}

export const MiHubSyncCard: React.FC<MiHubSyncCardProps> = ({
  request,
  staffDetails,
  token,
  user,
  onSynced,
}) => {
  const [configStatus, setConfigStatus] = useState<ConfigStatus | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [payload, setPayload] = useState<MiHubEventPayload | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [adminUnlockResync, setAdminUnlockResync] = useState(false);

  const isCorpEvent = isCorporateEventRequest(request);

  const userUnitLower = String(user?.unit || '').toLowerCase();
  const isCorpEventMember =
    Number(user?.unit_id) === 15 ||
    userUnitLower.includes('corporate event') ||
    userUnitLower.includes('event');
  const isAssignedStaff = String(request?.assigned_staff_ids || '')
    .split(',')
    .map((s) => s.trim())
    .includes(String(user?.id || ''));

  const canSync =
    user &&
    user.role !== 'client' &&
    (['admin', 'director', 'manager'].includes(user.role) ||
      Boolean(user.is_acting_manager) ||
      isCorpEventMember ||
      isAssignedStaff);

  useEffect(() => {
    if (!isCorpEvent || !canSync || !token) return;
    fetch('/api/job-requests/mihub-config-status', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setConfigStatus(data);
      })
      .catch(() => {});
  }, [isCorpEvent, canSync, token]);

  if (!isCorpEvent || !canSync) {
    return null;
  }

  const syncInfo = request?.additional_data?.mihub_sync || null;
  const isSynced = Boolean(syncInfo?.synced);
  const isAdminOrDirector = user?.role === 'admin' || user?.role === 'director';
  const isLocked = isSynced && !(isAdminOrDirector && adminUnlockResync);
  const formUrl = configStatus?.form_url || DEFAULT_MIHUB_FORM_URL;

  const handleOpenReviewModal = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setAdminUnlockResync(false);

    let attachments: any[] = [];
    if (token && request?.id) {
      try {
        const res = await fetch(`/api/job-requests/${request.id}/attachments`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          attachments = Array.isArray(data?.attachments) ? data.attachments : Array.isArray(data) ? data : [];
        }
      } catch {
        // Proceed even if attachments list fails
      }
    }

    const mapped = buildMiHubPayload(request, staffDetails, attachments);
    setPayload(mapped);
    setShowModal(true);
  };

  const updateField = <K extends keyof MiHubEventPayload>(key: K, val: MiHubEventPayload[K]) => {
    setPayload((prev) => {
      if (!prev) return prev;
      const next = { ...prev, [key]: val };
      if (key === 'start_date' || key === 'start_time') {
        next.start_datetime = combineIsoMalaysiaDateTime(next.start_date, next.start_time);
      }
      if (key === 'end_date' || key === 'end_time') {
        next.end_datetime = combineIsoMalaysiaDateTime(next.end_date, next.end_time);
      }
      return next;
    });
  };

  const handleConfirmSync = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payload || !token || isLocked) return;
    if (!payload.event_title.trim() || !payload.venue.trim() || !payload.description.trim()) {
      setErrorMsg('Event Title, Description, and Venue are required by MI-HUB.');
      return;
    }

    setSyncing(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await fetch(`/api/job-requests/${request.id}/mihub-sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          payload,
          force_resync: isSynced && isAdminOrDirector && adminUnlockResync,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setErrorMsg(data.error || `Sync failed (HTTP ${res.status}).`);
        return;
      }

      setSuccessMsg(data.message || 'Successfully synced to MI-HUB!');
      onSynced();
      setTimeout(() => {
        setShowModal(false);
      }, 1100);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Network error while syncing to MI-HUB.');
    } finally {
      setSyncing(false);
    }
  };

  const handleCopyAllFormatted = () => {
    if (!payload) return;
    const text = [
      `Event Title: ${payload.event_title}`,
      `Description: ${payload.description}`,
      `Venue: ${payload.venue}`,
      `Start Date & Time: ${payload.start_date} ${payload.start_time}`,
      `End Date & Time: ${payload.end_date} ${payload.end_time}`,
      `Event Category: ${payload.event_category}`,
      `Requestor: ${payload.requestor_name} (${payload.requestor_email})`,
      `Person In-Charge: ${payload.pic_name} (${payload.pic_email})`,
      payload.internal_attendees ? `Internal Attendees: ${payload.internal_attendees}` : null,
      `Expected Attendance: ${payload.expected_attendance}`,
      `Photographer: ${payload.photographer ? 'Yes' : 'No'}`,
      `Emcee: ${payload.emcee ? 'Yes' : 'No'}`,
      `Social Media Event Coverage: ${payload.social_media_coverage ? 'Yes' : 'No'}`,
      `Press & Media Release: ${payload.press_media_release ? 'Yes' : 'No'}`,
      payload.artwork ? `Artwork: ${payload.artwork}` : null,
      payload.equipment_logistics ? `Equipment & Logistics:\n${payload.equipment_logistics}` : null,
      `SLT/MEXCO Approved: ${payload.slt_mexco_approved}`,
      payload.additional_remarks ? `Additional Remarks:\n${payload.additional_remarks}` : null,
    ]
      .filter(Boolean)
      .join('\n');

    navigator.clipboard.writeText(text);
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2500);
  };

  const formatSyncDate = (iso?: string) => {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleString('en-MY', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <>
      <div className="bg-white rounded-3xl border border-teal-100 shadow-xl shadow-teal-900/5 p-5 space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
              <Share2 className="w-4.5 h-4.5" />
            </div>
            <div>
              <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                MI-HUB SharePoint Sync
              </h3>
              <p className="text-[11px] text-slate-500 font-medium">
                Corporate Event &rarr; Power Automate
              </p>
            </div>
          </div>

          {isSynced ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-extrabold shrink-0">
              <Lock className="w-3 h-3" /> Synced &amp; Locked
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-extrabold shrink-0">
              <Clock className="w-3 h-3" /> Not Synced
            </span>
          )}
        </div>

        {isSynced && syncInfo && (
          <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 text-[11px] text-emerald-900 space-y-0.5">
            <div className="font-bold">
              Synced by {syncInfo.synced_by_name || 'Staff'}
              {syncInfo.sync_count > 1 ? ` (${syncInfo.sync_count}x)` : ''}
            </div>
            <div className="text-[10px] text-emerald-700 font-medium">
              {formatSyncDate(syncInfo.synced_at)} • Mode:{' '}
              {syncInfo.mode === 'email' ? 'M365 Email Trigger' : 'HTTP Webhook'}
            </div>
          </div>
        )}

        {configStatus && !configStatus.configured && (
          <div className="p-3 rounded-2xl bg-amber-50/80 border border-amber-200/80 text-[11px] text-amber-900 space-y-1.5">
            <div className="font-bold flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>Power Automate belum dikonfigurasi</span>
            </div>
            <p className="text-[10px] text-amber-800 leading-relaxed">
              {configStatus.reason} Anda masih boleh klik butang di bawah untuk semak 19 medan &amp; salin teks pantas.
            </p>
            {(user?.role === 'admin' || user?.role === 'director') && (
              <Link
                to="/portal/settings?tab=mihub"
                className="inline-flex items-center gap-1 text-[10px] font-extrabold text-teal-700 hover:underline pt-0.5"
              >
                <Settings className="w-3 h-3" /> Configure in System Settings &rarr;
              </Link>
            )}
          </div>
        )}

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={handleOpenReviewModal}
            className={`btn w-full font-extrabold text-xs rounded-2xl h-10 gap-2 normal-case ${
              isSynced
                ? 'bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 shadow-none'
                : 'bg-teal-600 hover:bg-teal-700 border-none text-white shadow-md shadow-teal-600/20'
            }`}
          >
            {isSynced ? (
              <>
                <Eye className="w-3.5 h-3.5" />
                <span>View Synced Details</span>
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                <span>Review &amp; Sync to MI-HUB</span>
              </>
            )}
          </button>

          <a
            href={formUrl}
            target="_blank"
            rel="noreferrer"
            className="btn btn-ghost btn-xs w-full text-slate-500 hover:text-teal-700 hover:bg-teal-50/60 rounded-xl font-bold text-[11px] gap-1.5 normal-case"
          >
            <ExternalLink className="w-3 h-3" />
            <span>Open MI-HUB SharePoint Form</span>
          </a>
        </div>
      </div>

      {/* 19-Field Review & Confirm Modal */}
      {showModal && payload && (
        <div className="fixed inset-0 z-50 !mt-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden my-auto">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-teal-700 via-teal-600 to-emerald-600 text-white px-6 py-5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/15 backdrop-blur-sm flex items-center justify-center shrink-0">
                  <Share2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black tracking-tight">
                    Review &amp; Sync to MI-HUB SharePoint
                  </h3>
                  <p className="text-[11px] text-teal-100 font-medium">
                    Ticket #{request.ticket_no} • All 19 MI-HUB fields mapped automatically — verify before sending.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="btn btn-sm btn-ghost btn-circle text-teal-100 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmSync} className="flex flex-col flex-1 min-h-0">
              <div className="p-6 space-y-5 overflow-y-auto flex-1">
                {isSynced && syncInfo && (
                  <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-2">
                    <div className="flex items-start gap-2.5">
                      <Lock className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <strong className="font-extrabold">Already Synced &amp; Locked:</strong> This ticket was synced to MI-HUB by{' '}
                        <strong>{syncInfo.synced_by_name}</strong> on <strong>{formatSyncDate(syncInfo.synced_at)}</strong>. Re-sending is locked to prevent duplicate SharePoint items.
                      </div>
                    </div>

                    {isAdminOrDirector && (
                      <label className="flex items-center gap-2 pt-2 border-t border-emerald-200/80 text-[11px] font-bold text-amber-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={adminUnlockResync}
                          onChange={(e) => setAdminUnlockResync(e.target.checked)}
                          className="checkbox checkbox-xs checkbox-warning rounded"
                        />
                        <span>Admin Override: Unlock &amp; allow Force Re-Sync (only if Power Automate failed)</span>
                      </label>
                    )}
                  </div>
                )}

                {configStatus && !configStatus.configured && (
                  <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <strong>Not Connected Yet:</strong> {configStatus.reason} Please configure Power Automate in{' '}
                      <Link to="/portal/settings?tab=mihub" className="underline font-extrabold">
                        System Settings &rarr; MI-HUB Sync
                      </Link>
                      , or use <strong>Copy All as Text</strong> below.
                    </div>
                  </div>
                )}

                {/* Section 1: Core Event Info */}
                <div className="space-y-3.5">
                  <div className="text-[11px] font-black text-teal-700 uppercase tracking-widest flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" /> Core Event Details
                  </div>

                  <div>
                    <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider mb-1">
                      1. Event Title <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={payload.event_title}
                      onChange={(e) => updateField('event_title', e.target.value)}
                      className="input input-bordered w-full h-10 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-teal-600"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider mb-1">
                      2. Description <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={payload.description}
                      onChange={(e) => updateField('description', e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs font-medium text-slate-800 focus:bg-white focus:border-teal-600 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider mb-1 flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-teal-600" /> 3. Venue <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={payload.venue}
                        onChange={(e) => updateField('venue', e.target.value)}
                        className="input input-bordered w-full h-10 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-teal-600"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider mb-1">
                        6. Event Category
                      </label>
                      <select
                        value={payload.event_category}
                        onChange={(e) => updateField('event_category', e.target.value)}
                        className="select select-bordered w-full h-10 min-h-0 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-teal-600"
                      >
                        {!MIHUB_EVENT_CATEGORIES.includes(payload.event_category) && payload.event_category && (
                          <option value={payload.event_category}>{payload.event_category}</option>
                        )}
                        {MIHUB_EVENT_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Start & End Date + Time */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[10px] font-black text-slate-700 uppercase tracking-wider mb-1">
                        4a. Start Date <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="date"
                        required
                        value={payload.start_date}
                        onChange={(e) => updateField('start_date', e.target.value)}
                        className="input input-bordered w-full h-10 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-teal-600"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black text-slate-700 uppercase tracking-wider mb-1">
                        4b. Start Time (24h) <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        pattern="^([01]\d|2[0-3]):[0-5]\d$"
                        placeholder="09:00"
                        title="24-hour format HH:mm (e.g. 09:00 or 14:30)"
                        value={payload.start_time}
                        onChange={(e) => updateField('start_time', e.target.value)}
                        list="mihub-time-24h-options"
                        className="input input-bordered w-full h-10 bg-slate-50 border-slate-200 rounded-xl text-xs font-mono font-bold focus:bg-white focus:border-teal-600"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black text-slate-700 uppercase tracking-wider mb-1">
                        5a. End Date <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="date"
                        required
                        value={payload.end_date}
                        onChange={(e) => updateField('end_date', e.target.value)}
                        className="input input-bordered w-full h-10 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-teal-600"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black text-slate-700 uppercase tracking-wider mb-1">
                        5b. End Time (24h) <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        pattern="^([01]\d|2[0-3]):[0-5]\d$"
                        placeholder="17:00"
                        title="24-hour format HH:mm (e.g. 14:00 or 17:30)"
                        value={payload.end_time}
                        onChange={(e) => updateField('end_time', e.target.value)}
                        list="mihub-time-24h-options"
                        className="input input-bordered w-full h-10 bg-slate-50 border-slate-200 rounded-xl text-xs font-mono font-bold focus:bg-white focus:border-teal-600"
                      />
                    </div>
                    <datalist id="mihub-time-24h-options">
                      {Array.from({ length: 48 }, (_, i) => {
                        const hh = String(Math.floor(i / 2)).padStart(2, '0');
                        const mm = i % 2 === 0 ? '00' : '30';
                        const t = `${hh}:${mm}`;
                        return <option key={t} value={t} />;
                      })}
                    </datalist>
                  </div>
                </div>

                {/* Section 2: People & Governance */}
                <div className="space-y-3.5 pt-3 border-t border-slate-100">
                  <div className="text-[11px] font-black text-teal-700 uppercase tracking-widest flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" /> People, Attendance &amp; Governance
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-black text-slate-700 uppercase tracking-wider mb-1">
                        8. Requestor Email
                      </label>
                      <input
                        type="email"
                        value={payload.requestor_email}
                        onChange={(e) => updateField('requestor_email', e.target.value)}
                        className="input input-bordered w-full h-10 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-teal-600"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black text-slate-700 uppercase tracking-wider mb-1">
                        9. Person In-Charge Email
                      </label>
                      <input
                        type="email"
                        value={payload.pic_email}
                        onChange={(e) => updateField('pic_email', e.target.value)}
                        className="input input-bordered w-full h-10 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-teal-600"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[10px] font-black text-slate-700 uppercase tracking-wider mb-1">
                        10. Internal Attendees (Optional)
                      </label>
                      <input
                        type="text"
                        placeholder="Email or names..."
                        value={payload.internal_attendees}
                        onChange={(e) => updateField('internal_attendees', e.target.value)}
                        className="input input-bordered w-full h-10 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-teal-600"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black text-slate-700 uppercase tracking-wider mb-1">
                        11. Expected Attendance
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={payload.expected_attendance}
                        onChange={(e) => updateField('expected_attendance', parseInt(e.target.value, 10) || 0)}
                        className="input input-bordered w-full h-10 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-teal-600"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black text-slate-700 uppercase tracking-wider mb-1">
                        19. SLT/MEXCO Approved <span className="text-rose-500">*</span>
                      </label>
                      <select
                        value={payload.slt_mexco_approved}
                        onChange={(e) => updateField('slt_mexco_approved', e.target.value === 'Yes' ? 'Yes' : 'No')}
                        className="select select-bordered w-full h-10 min-h-0 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-teal-600"
                      >
                        <option value="Yes">Yes</option>
                        <option value="No">No</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Section 3: CCI Support Services (Multi-Unit Auto-Detected) */}
                <div className="space-y-3 pt-3 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black text-teal-700 uppercase tracking-widest flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" /> 12–15. CCI Event Support Flags
                    </span>
                    <span className="text-[10px] font-bold text-slate-400">
                      Auto-detected from Multi-Unit &amp; Specs
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {(
                      [
                        { key: 'photographer', label: 'Photographer' },
                        { key: 'emcee', label: 'Emcee' },
                        { key: 'social_media_coverage', label: 'Social Media' },
                        { key: 'press_media_release', label: 'Press & Media' },
                      ] as const
                    ).map((item) => {
                      const checked = Boolean(payload[item.key]);
                      return (
                        <label
                          key={item.key}
                          className={`flex items-center gap-2 p-3 rounded-2xl border cursor-pointer transition-all text-xs font-bold ${
                            checked
                              ? 'bg-teal-50 border-teal-400 text-teal-900'
                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => updateField(item.key, e.target.checked)}
                            className="checkbox checkbox-xs checkbox-success rounded"
                          />
                          <span>{item.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Section 4: Artwork, Equipment, Remarks & Media */}
                <div className="space-y-3.5 pt-3 border-t border-slate-100">
                  <div>
                    <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider mb-1">
                      16. Artwork Requirements
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Graphic design / poster / banner requirements (auto-filled if Graphic unit is included)..."
                      value={payload.artwork}
                      onChange={(e) => updateField('artwork', e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs font-medium text-slate-800 focus:bg-white focus:border-teal-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider mb-1">
                      17. Equipment &amp; Logistics
                    </label>
                    <textarea
                      rows={2}
                      value={payload.equipment_logistics}
                      onChange={(e) => updateField('equipment_logistics', e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs font-medium text-slate-800 focus:bg-white focus:border-teal-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider mb-1">
                      18. Additional Remarks
                    </label>
                    <textarea
                      rows={3}
                      value={payload.additional_remarks}
                      onChange={(e) => updateField('additional_remarks', e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs font-medium text-slate-800 focus:bg-white focus:border-teal-600 focus:outline-none"
                    />
                  </div>

                  {/* Banner & Supporting Docs preview */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="text-[10px] font-black text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                      <Paperclip className="w-3.5 h-3.5 text-teal-600" />
                      7 &amp; 20. Banner Image &amp; Supporting Documents ({payload.supporting_documents.length} attached)
                    </div>
                    <input
                      type="url"
                      placeholder="Banner Image URL (optional — auto-filled if an image is attached to this ticket)"
                      value={payload.banner_image_url}
                      onChange={(e) => updateField('banner_image_url', e.target.value)}
                      className="input input-bordered w-full h-9 bg-white border-slate-200 rounded-xl text-[11px] font-mono focus:border-teal-600"
                    />
                    {payload.supporting_documents.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {payload.supporting_documents.map((doc, idx) => (
                          <a
                            key={idx}
                            href={doc.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[10px] font-bold text-teal-700 hover:underline"
                          >
                            <Paperclip className="w-3 h-3" /> {doc.name}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {errorMsg && (
                  <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {successMsg && (
                  <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{successMsg}</span>
                  </div>
                )}
              </div>

              {/* Sticky Footer */}
              <div className="shrink-0 bg-slate-50 border-t border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleCopyAllFormatted}
                  className="btn btn-sm bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-xl font-bold text-xs gap-1.5 normal-case"
                >
                  {copiedSummary ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedSummary ? 'Copied All Fields!' : 'Copy All as Text'}</span>
                </button>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="btn btn-ghost btn-sm rounded-xl font-bold text-xs text-slate-500 normal-case px-4"
                  >
                    {isLocked ? 'Close' : 'Cancel'}
                  </button>
                  {isLocked ? (
                    <span className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-emerald-100 text-emerald-800 border border-emerald-200 font-extrabold text-xs">
                      <Lock className="w-3.5 h-3.5" /> Already Synced (Locked)
                    </span>
                  ) : (
                    <button
                      type="submit"
                      disabled={syncing || (configStatus !== null && !configStatus.configured)}
                      className={`btn border-none text-white font-extrabold text-xs rounded-xl px-5 h-10 shadow-md gap-2 normal-case disabled:opacity-50 ${
                        isSynced
                          ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-600/25'
                          : 'bg-teal-600 hover:bg-teal-700 shadow-teal-600/25'
                      }`}
                    >
                      {syncing ? (
                        <>
                          <span className="loading loading-spinner loading-xs"></span>
                          <span>Sending to MI-HUB...</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-3.5 h-3.5" />
                          <span>{isSynced ? 'Force Re-Sync (Admin)' : 'Confirm & Send to MI-HUB'}</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
