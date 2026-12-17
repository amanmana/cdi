import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  HardDrive,
  RefreshCw,
  Trash2,
  Image as ImageIcon,
  FileText,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldCheck,
  ExternalLink,
  Clock,
} from 'lucide-react';
import { formatFileSize } from '../utils/imageCompressor';

interface StorageManagerPanelProps {
  token: string | null;
}

interface CleanableBucket {
  files: number;
  bytes: number;
  projects: number;
}

interface StorageSummary {
  quota_bytes: number;
  totals: {
    total_files: number;
    total_bytes: number;
    image_count: number;
    image_bytes: number;
    doc_count: number;
    doc_bytes: number;
  };
  cleanable: {
    all_completed: CleanableBucket;
    older_90_days: CleanableBucket;
    older_180_days: CleanableBucket;
    older_365_days: CleanableBucket;
  };
  top_projects: Array<{
    job_request_id: number;
    ticket_no: string;
    title: string;
    status: string;
    unit: string;
    last_updated: string;
    file_count: number;
    total_bytes: number;
  }>;
}

export const StorageManagerPanel: React.FC<StorageManagerPanelProps> = ({ token }) => {
  const [summary, setSummary] = useState<StorageSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [cleaningKey, setCleaningKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fetchSummary = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch('/api/admin/storage-summary', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setSummary(data);
      } else {
        setFeedback({ type: 'error', text: data.error || 'Failed to load storage summary.' });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Error loading storage summary.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSummary();
  }, [token]);

  const runCleanup = async (
    key: string,
    payload: { mode: 'completed_older_than' | 'project'; days?: number; job_request_id?: number },
    confirmLabel: string
  ) => {
    if (!token) return;
    if (!window.confirm(confirmLabel)) return;

    setCleaningKey(key);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/storage-cleanup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setFeedback({
          type: 'success',
          text: `${data.message} Freed ${formatFileSize(data.freed_bytes || 0)}.`,
        });
        await fetchSummary();
      } else {
        setFeedback({ type: 'error', text: data.error || 'Cleanup failed.' });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Error running cleanup.' });
    } finally {
      setCleaningKey(null);
    }
  };

  if (loading && !summary) {
    return (
      <div className="bg-white rounded-3xl border border-slate-100 shadow-xl shadow-slate-200/40 p-10 flex items-center justify-center gap-2 text-sm font-semibold text-slate-500">
        <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
        <span>Loading Cloudflare R2 storage analytics...</span>
      </div>
    );
  }

  const quotaBytes = summary?.quota_bytes || 10 * 1024 * 1024 * 1024;
  const usedBytes = summary?.totals.total_bytes || 0;
  const pct = Math.min(100, (usedBytes / quotaBytes) * 100);
  const barColor = pct >= 85 ? 'bg-rose-500' : pct >= 60 ? 'bg-amber-500' : 'bg-emerald-500';

  const cleanupOptions = [
    {
      key: 'days_365',
      days: 365,
      title: 'Completed > 1 Year',
      subtitle: 'Archived projects finished over 365 days ago',
      stats: summary?.cleanable.older_365_days,
    },
    {
      key: 'days_180',
      days: 180,
      title: 'Completed > 6 Months',
      subtitle: 'Archived projects finished over 180 days ago',
      stats: summary?.cleanable.older_180_days,
    },
    {
      key: 'days_90',
      days: 90,
      title: 'Completed > 3 Months',
      subtitle: 'Archived projects finished over 90 days ago',
      stats: summary?.cleanable.older_90_days,
    },
    {
      key: 'days_0',
      days: 0,
      title: 'All Completed / Cancelled',
      subtitle: 'Clear all finished & cancelled project attachments',
      stats: summary?.cleanable.all_completed,
    },
  ];

  return (
    <div className="bg-white rounded-3xl border border-slate-100 shadow-xl shadow-slate-200/40 p-6 md:p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <HardDrive className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
              R2 Attachment Storage Manager
            </h3>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              Monitor Cloudflare R2 (<code className="font-mono text-indigo-600">cdi-media</code>) usage and safely clear archived attachments while preserving project records.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchSummary}
          disabled={loading}
          className="btn btn-sm bg-slate-100 hover:bg-slate-200 text-slate-700 border-none rounded-xl font-bold text-xs gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Feedback Alert */}
      {feedback && (
        <div
          className={`flex items-center gap-2.5 px-4 py-3 rounded-2xl text-xs font-bold border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Usage Meter */}
      <div className="p-5 rounded-2xl bg-slate-50/90 border border-slate-200/70 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 block">
              Project Attachments Storage Used
            </span>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-2xl font-black text-slate-900">{formatFileSize(usedBytes)}</span>
              <span className="text-xs font-bold text-slate-400">/ 10 GB Free Tier ({pct.toFixed(2)}%)</span>
            </div>
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200/70 text-[11px] font-extrabold text-emerald-700">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Zero Egress Fees · Auto-Compressed WebP</span>
          </div>
        </div>

        <div className="w-full h-3 bg-slate-200/80 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${barColor}`}
            style={{ width: `${Math.max(usedBytes > 0 ? 1.5 : 0, pct)}%` }}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <div className="bg-white p-3.5 rounded-xl border border-slate-200/60 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <HardDrive className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] font-extrabold uppercase text-slate-400 block">Total Files</span>
              <span className="text-sm font-black text-slate-900">{summary?.totals.total_files || 0} files</span>
            </div>
          </div>

          <div className="bg-white p-3.5 rounded-xl border border-slate-200/60 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <ImageIcon className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] font-extrabold uppercase text-slate-400 block">Images (WebP)</span>
              <span className="text-sm font-black text-slate-900">
                {summary?.totals.image_count || 0}{' '}
                <span className="text-xs font-semibold text-slate-400">
                  ({formatFileSize(summary?.totals.image_bytes || 0)})
                </span>
              </span>
            </div>
          </div>

          <div className="bg-white p-3.5 rounded-xl border border-slate-200/60 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] font-extrabold uppercase text-slate-400 block">Documents</span>
              <span className="text-sm font-black text-slate-900">
                {summary?.totals.doc_count || 0}{' '}
                <span className="text-xs font-semibold text-slate-400">
                  ({formatFileSize(summary?.totals.doc_bytes || 0)})
                </span>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Safe Cleanup Section */}
      <div className="space-y-3">
        <div>
          <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-indigo-600" />
            <span>Safe Bulk Cleanup (Completed & Cancelled Projects Only)</span>
          </h4>
          <p className="text-xs text-slate-500 mt-0.5">
            Deletes only physical R2 files from finished projects. All project records, KPIs, and Activity History remain intact.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {cleanupOptions.map((opt) => {
            const files = opt.stats?.files || 0;
            const bytes = opt.stats?.bytes || 0;
            const projects = opt.stats?.projects || 0;
            const isBusy = cleaningKey === opt.key;
            return (
              <div
                key={opt.key}
                className="p-4 rounded-2xl border border-slate-200/80 hover:border-indigo-200 bg-white flex items-center justify-between gap-3 transition-all"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-slate-900">{opt.title}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">{opt.subtitle}</p>
                  <p className="text-[11px] font-bold text-indigo-600 mt-1.5">
                    {files} file{files === 1 ? '' : 's'} · {formatFileSize(bytes)} ({projects} project{projects === 1 ? '' : 's'})
                  </p>
                </div>

                <button
                  type="button"
                  disabled={files === 0 || Boolean(cleaningKey)}
                  onClick={() =>
                    runCleanup(
                      opt.key,
                      { mode: 'completed_older_than', days: opt.days },
                      `Clear ${files} attachment(s) (${formatFileSize(bytes)}) across ${projects} finished project(s)?\n\nProject records and Activity History will NOT be deleted.`
                    )
                  }
                  className="btn btn-xs bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white disabled:bg-slate-100 disabled:text-slate-300 border border-rose-200/70 hover:border-rose-600 rounded-xl font-bold gap-1 shrink-0"
                >
                  {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                  <span>Clear</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Top Projects by Attachment Storage */}
      <div className="space-y-2.5">
        <h4 className="text-xs font-black uppercase tracking-wider text-slate-700">
          Projects Using Attachment Storage
        </h4>

        {!summary?.top_projects?.length ? (
          <div className="p-6 rounded-2xl bg-slate-50 border border-slate-100 text-center text-xs font-semibold text-slate-400">
            No project attachments stored yet.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80">
            <table className="table table-xs w-full">
              <thead className="bg-slate-50 text-slate-500 text-[10px] uppercase">
                <tr>
                  <th>Project</th>
                  <th>Status</th>
                  <th className="text-right">Files</th>
                  <th className="text-right">Size</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {summary.top_projects.map((p) => {
                  const rowKey = `proj_${p.job_request_id}`;
                  const isBusy = cleaningKey === rowKey;
                  return (
                    <tr key={p.job_request_id} className="hover:bg-slate-50/70">
                      <td className="max-w-[240px]">
                        <Link
                          to={`/portal/job-requests/${p.job_request_id}`}
                          className="font-bold text-slate-800 hover:text-indigo-600 inline-flex items-center gap-1 truncate max-w-full"
                        >
                          <span className="text-indigo-600 font-extrabold">#{p.ticket_no}</span>
                          <span className="truncate">{p.title}</span>
                          <ExternalLink className="w-3 h-3 shrink-0 opacity-50" />
                        </Link>
                      </td>
                      <td>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${
                            p.status === 'completed'
                              ? 'bg-emerald-100 text-emerald-700'
                              : p.status === 'cancelled' || p.status === 'rejected'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-indigo-100 text-indigo-700'
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="text-right font-bold text-slate-700">{p.file_count}</td>
                      <td className="text-right font-extrabold text-slate-900">{formatFileSize(p.total_bytes)}</td>
                      <td className="text-right">
                        <button
                          type="button"
                          disabled={Boolean(cleaningKey)}
                          onClick={() =>
                            runCleanup(
                              rowKey,
                              { mode: 'project', job_request_id: p.job_request_id },
                              `Clear all ${p.file_count} attachment(s) (${formatFileSize(p.total_bytes)}) from #${p.ticket_no} - ${p.title}?`
                            )
                          }
                          className="btn btn-ghost btn-xs text-rose-600 hover:bg-rose-50 rounded-lg font-bold gap-1"
                        >
                          {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                          <span>Clear</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
