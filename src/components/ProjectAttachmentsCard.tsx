import React, { useEffect, useRef, useState } from 'react';
import {
  Paperclip,
  Plus,
  Upload,
  Trash2,
  Download,
  FileText,
  FileSpreadsheet,
  Presentation,
  File as FileIcon,
  X,
  ZoomIn,
  ChevronLeft,
  ChevronRight,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Link2,
  Video,
  Cloud,
} from 'lucide-react';
import {
  ALLOWED_ATTACHMENT_ACCEPT,
  MAX_ATTACHMENTS_PER_JOB,
  formatFileSize,
  prepareAttachmentForUpload,
} from '../utils/imageCompressor';

export interface JobAttachment {
  id: number;
  job_request_id: number;
  r2_key: string;
  file_name: string;
  file_type: 'image' | 'document' | 'link';
  mime_type: string;
  file_size: number;
  external_url?: string | null;
  uploaded_by_user_id: number | null;
  uploaded_by_name: string | null;
  created_at: string;
  url: string;
  download_url: string;
}

function getLinkBadgeStyle(urlStr: string) {
  let host = '';
  try {
    host = new URL(urlStr).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    host = '';
  }
  if (host.includes('drive.google.com') || host.includes('docs.google.com')) {
    return { label: 'DRIVE', host, bg: 'bg-emerald-50 text-emerald-700 border-emerald-200/70', Icon: Cloud };
  }
  if (host.includes('onedrive') || host.includes('sharepoint') || host.includes('1drv.ms')) {
    return { label: 'CLOUD', host, bg: 'bg-sky-50 text-sky-700 border-sky-200/70', Icon: Cloud };
  }
  if (host.includes('youtube.com') || host.includes('youtu.be') || host.includes('vimeo.com') || host.includes('loom.com')) {
    return { label: 'VIDEO', host, bg: 'bg-rose-50 text-rose-600 border-rose-200/70', Icon: Video };
  }
  if (host.includes('figma.com') || host.includes('canva.com')) {
    return { label: 'DESIGN', host, bg: 'bg-purple-50 text-purple-700 border-purple-200/70', Icon: Link2 };
  }
  if (host.includes('dropbox.com') || host.includes('wetransfer.com') || host.includes('we.tl')) {
    return { label: 'SHARE', host, bg: 'bg-indigo-50 text-indigo-700 border-indigo-200/70', Icon: Cloud };
  }
  return { label: 'LINK', host: host || 'External URL', bg: 'bg-slate-100 text-slate-700 border-slate-200/70', Icon: Link2 };
}

interface ProjectAttachmentsCardProps {
  jobId: number | string;
  token: string | null;
  user: any;
  onChanged?: () => void;
}

function getDocBadgeStyle(fileName: string, mimeType: string) {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  if (ext === 'pdf' || mimeType === 'application/pdf') {
    return {
      label: 'PDF',
      bg: 'bg-rose-50 text-rose-600 border-rose-200/70',
      Icon: FileText,
    };
  }
  if (ext === 'doc' || ext === 'docx' || mimeType.includes('word')) {
    return {
      label: ext.toUpperCase() || 'DOC',
      bg: 'bg-blue-50 text-blue-600 border-blue-200/70',
      Icon: FileText,
    };
  }
  if (ext === 'xls' || ext === 'xlsx' || ext === 'csv' || mimeType.includes('excel') || mimeType.includes('spreadsheet')) {
    return {
      label: ext.toUpperCase() || 'XLS',
      bg: 'bg-emerald-50 text-emerald-600 border-emerald-200/70',
      Icon: FileSpreadsheet,
    };
  }
  if (ext === 'ppt' || ext === 'pptx' || mimeType.includes('powerpoint') || mimeType.includes('presentation')) {
    return {
      label: ext.toUpperCase() || 'PPT',
      bg: 'bg-amber-50 text-amber-600 border-amber-200/70',
      Icon: Presentation,
    };
  }
  return {
    label: ext ? ext.toUpperCase().slice(0, 4) : 'FILE',
    bg: 'bg-slate-100 text-slate-600 border-slate-200/70',
    Icon: FileIcon,
  };
}

export const ProjectAttachmentsCard: React.FC<ProjectAttachmentsCardProps> = ({
  jobId,
  token,
  user,
  onChanged,
}) => {
  const [attachments, setAttachments] = useState<JobAttachment[]>([]);
  const [limit, setLimit] = useState<number>(MAX_ATTACHMENTS_PER_JOB);
  const [linkLimit, setLinkLimit] = useState<number>(10);
  const [loading, setLoading] = useState<boolean>(true);
  const [uploading, setUploading] = useState<boolean>(false);
  const [uploadStatus, setUploadStatus] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [confirmDeleteAtt, setConfirmDeleteAtt] = useState<JobAttachment | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [showLinkForm, setShowLinkForm] = useState<boolean>(false);
  const [linkUrl, setLinkUrl] = useState<string>('');
  const [linkTitle, setLinkTitle] = useState<string>('');
  const [savingLink, setSavingLink] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchAttachments = async () => {
    if (!token || !jobId) return;
    try {
      const res = await fetch(`/api/job-requests/${jobId}/attachments`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setAttachments(data.attachments || []);
        if (data.limit) setLimit(data.limit);
        if (data.link_limit) setLinkLimit(data.link_limit);
      }
    } catch (err) {
      console.error('Failed to fetch attachments:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAttachments();
  }, [jobId, token]);

  const canDeleteAttachment = (att: JobAttachment) => {
    if (!user) return false;
    return (
      att.uploaded_by_user_id === user.id ||
      ['admin', 'director', 'manager'].includes(user.role) ||
      Boolean(user.is_acting_manager) ||
      Boolean(user.is_unit_head)
    );
  };

  const handleFilesSelected = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList || []);
    if (files.length === 0 || !token) return;

    setErrorMsg('');
    setSuccessMsg('');

    const currentFileCount = attachments.filter((a) => a.file_type !== 'link').length;
    const remainingSlots = limit - currentFileCount;
    if (remainingSlots <= 0) {
      setErrorMsg(`Maximum limit of ${limit} files per project reached.`);
      return;
    }

    const filesToProcess = files.slice(0, remainingSlots);
    if (files.length > remainingSlots) {
      setErrorMsg(`Only ${remainingSlots} slot(s) remaining. Uploading first ${remainingSlots} file(s).`);
    }

    setUploading(true);
    let uploadedCount = 0;
    const errors: string[] = [];

    for (let i = 0; i < filesToProcess.length; i++) {
      const rawFile = filesToProcess[i];
      try {
        setUploadStatus(`Processing ${i + 1}/${filesToProcess.length}: ${rawFile.name}...`);
        const prepared = await prepareAttachmentForUpload(rawFile);

        setUploadStatus(`Uploading ${i + 1}/${filesToProcess.length}: ${prepared.file.name}...`);
        const formData = new FormData();
        formData.append('file', prepared.file, prepared.file.name);

        const res = await fetch(`/api/job-requests/${jobId}/attachments`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: formData,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          errors.push(data.error || `Failed to upload ${rawFile.name}`);
        } else {
          uploadedCount++;
        }
      } catch (err: any) {
        errors.push(err?.message || `Failed to process ${rawFile.name}`);
      }
    }

    setUploading(false);
    setUploadStatus('');
    if (fileInputRef.current) fileInputRef.current.value = '';

    if (errors.length > 0) {
      setErrorMsg(errors.join(' '));
    }
    if (uploadedCount > 0) {
      setSuccessMsg(`Uploaded ${uploadedCount} file${uploadedCount > 1 ? 's' : ''} successfully.`);
      setTimeout(() => setSuccessMsg(''), 3500);
      await fetchAttachments();
      onChanged?.();
    }
  };

  const handleDelete = (att: JobAttachment) => {
    if (!token) return;
    setConfirmDeleteAtt(att);
  };

  const executeDelete = async (att: JobAttachment) => {
    if (!token) return;

    setDeletingId(att.id);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/job-requests/${jobId}/attachments/${att.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setAttachments((prev) => prev.filter((item) => item.id !== att.id));
        setConfirmDeleteAtt(null);
        if (lightboxIndex !== null) setLightboxIndex(null);
        onChanged?.();
      } else {
        setErrorMsg(data.error || 'Failed to delete attachment.');
        setConfirmDeleteAtt(null);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error deleting attachment.');
      setConfirmDeleteAtt(null);
    } finally {
      setDeletingId(null);
    }
  };

  const handleSaveLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !linkUrl.trim()) return;

    setSavingLink(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await fetch(`/api/job-requests/${jobId}/attachments/link`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          url: linkUrl.trim(),
          title: linkTitle.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setLinkUrl('');
        setLinkTitle('');
        setShowLinkForm(false);
        setSuccessMsg('Shared link added successfully.');
        setTimeout(() => setSuccessMsg(''), 3500);
        await fetchAttachments();
        onChanged?.();
      } else {
        setErrorMsg(data.error || 'Failed to save shared link.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error saving shared link.');
    } finally {
      setSavingLink(false);
    }
  };

  const images = attachments.filter((a) => a.file_type === 'image');
  const documents = attachments.filter((a) => a.file_type === 'document');
  const links = attachments.filter((a) => a.file_type === 'link');
  const r2FileCount = images.length + documents.length;
  const atLimit = r2FileCount >= limit;
  const atLinkLimit = links.length >= linkLimit;

  const activeLightboxImage = lightboxIndex !== null ? images[lightboxIndex] : null;

  return (
    <>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!atLimit && !uploading) setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setIsDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (!atLimit && !uploading && e.dataTransfer.files?.length) {
            handleFilesSelected(e.dataTransfer.files);
          }
        }}
        className={`bg-white rounded-3xl border shadow-xl shadow-slate-200/50 p-6 space-y-4 transition-all ${
          isDragging ? 'border-indigo-400 ring-2 ring-indigo-200 bg-indigo-50/20' : 'border-slate-100'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Paperclip className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-slate-900 leading-tight truncate">
                Project Attachments
              </h3>
              <p className="text-[10px] font-semibold text-slate-400">
                {r2FileCount}/{limit} files · {links.length}/{linkLimit} links
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={uploading || atLimit}
              onClick={() => fileInputRef.current?.click()}
              className="btn btn-xs bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-xl font-bold gap-1 normal-case px-2.5 border-none"
              title={atLimit ? `Limit of ${limit} files reached` : 'Attach reference images or documents'}
            >
              {uploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
              <span>File</span>
            </button>
            <button
              type="button"
              disabled={savingLink || atLinkLimit}
              onClick={() => {
                setShowLinkForm((prev) => !prev);
                setErrorMsg('');
              }}
              className={`btn btn-xs rounded-xl font-bold gap-1 normal-case px-2.5 border ${
                showLinkForm
                  ? 'bg-slate-800 text-white border-slate-800 hover:bg-slate-700'
                  : 'bg-white hover:bg-indigo-50 text-indigo-700 border-indigo-200'
              } disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200`}
              title={atLinkLimit ? `Limit of ${linkLimit} links reached` : 'Share external cloud or video link'}
            >
              <Link2 className="w-3 h-3" />
              <span>Link</span>
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ALLOWED_ATTACHMENT_ACCEPT}
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) handleFilesSelected(e.target.files);
            }}
          />
        </div>

        {/* Inline Share Link Form */}
        {showLinkForm && (
          <form
            onSubmit={handleSaveLink}
            className="p-3.5 rounded-2xl bg-slate-50 border border-indigo-200/80 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold text-indigo-700 flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5" />
                <span>Share Cloud / Video Link</span>
              </span>
              <button
                type="button"
                onClick={() => setShowLinkForm(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <input
              type="text"
              required
              placeholder="Paste URL (Google Drive, OneDrive, Figma, Video...)"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              className="input input-bordered input-xs w-full h-9 rounded-xl bg-white border-slate-200 text-xs font-medium focus:border-indigo-500"
            />
            <input
              type="text"
              placeholder="Label / Title (optional, e.g. Raw Video Footage)"
              value={linkTitle}
              onChange={(e) => setLinkTitle(e.target.value)}
              className="input input-bordered input-xs w-full h-9 rounded-xl bg-white border-slate-200 text-xs font-medium focus:border-indigo-500"
            />

            <div className="flex items-center justify-end gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => setShowLinkForm(false)}
                className="btn btn-ghost btn-xs rounded-lg text-slate-500 normal-case"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingLink || !linkUrl.trim()}
                className="btn btn-xs bg-indigo-600 hover:bg-indigo-700 text-white border-none rounded-lg font-bold normal-case px-3 gap-1"
              >
                {savingLink ? <Loader2 className="w-3 h-3 animate-spin" /> : <Link2 className="w-3 h-3" />}
                <span>Save Link</span>
              </button>
            </div>
          </form>
        )}

        {/* Status / Feedback Banners */}
        {uploading && uploadStatus && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-indigo-50 border border-indigo-100 text-xs font-semibold text-indigo-700">
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            <span className="truncate">{uploadStatus}</span>
          </div>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
            <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            <span className="flex-1">{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg('')} className="text-rose-400 hover:text-rose-700">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {successMsg && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Loading State */}
        {loading ? (
          <div className="py-6 flex items-center justify-center text-xs text-slate-400 gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading attachments...
          </div>
        ) : attachments.length === 0 ? (
          /* Empty State Dropzone */
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-6 px-4 rounded-2xl border-2 border-dashed border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/30 transition-all flex flex-col items-center justify-center text-center gap-1.5 group cursor-pointer"
          >
            <div className="w-10 h-10 rounded-2xl bg-slate-100 group-hover:bg-indigo-100 text-slate-400 group-hover:text-indigo-600 flex items-center justify-center transition-colors">
              <Upload className="w-4 h-4" />
            </div>
            <span className="text-xs font-bold text-slate-600 group-hover:text-indigo-700">
              Drop reference files or click to upload
            </span>
            <span className="text-[10px] font-medium text-slate-400">
              Images ≤2MB (auto-compressed) · Docs ≤5MB · Or click "+ Link" for cloud/video URLs
            </span>
          </button>
        ) : (
          <div className="space-y-4">
            {/* Image Thumbnails Grid */}
            {images.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                    Images ({images.length})
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {images.map((img, idx) => (
                    <div
                      key={img.id}
                      className="group relative aspect-square rounded-xl overflow-hidden border border-slate-200/80 bg-slate-100 shadow-2xs cursor-pointer"
                      onClick={() => setLightboxIndex(idx)}
                      title={`${img.file_name} (${formatFileSize(img.file_size)}) — by ${img.uploaded_by_name || 'Member'}`}
                    >
                      <img
                        src={img.url}
                        alt={img.file_name}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                      <div className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/45 transition-colors flex items-center justify-center">
                        <ZoomIn className="w-5 h-5 text-white opacity-0 group-hover:opacity-100 transition-opacity drop-shadow" />
                      </div>
                      {canDeleteAttachment(img) && (
                        <button
                          type="button"
                          disabled={deletingId === img.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(img);
                          }}
                          className="absolute top-1.5 right-1.5 w-6 h-6 rounded-lg bg-slate-900/70 hover:bg-rose-600 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all shadow-xs"
                          title="Delete image"
                        >
                          {deletingId === img.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Trash2 className="w-3 h-3" />
                          )}
                        </button>
                      )}
                      <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/65 to-transparent px-1.5 py-1">
                        <span className="text-[9px] font-semibold text-white/95 block truncate">
                          {formatFileSize(img.file_size)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Documents List */}
            {documents.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                    Documents ({documents.length})
                  </span>
                </div>
                <div className="space-y-1.5">
                  {documents.map((doc) => {
                    const { label, bg, Icon } = getDocBadgeStyle(doc.file_name, doc.mime_type);
                    const isPreviewable = doc.mime_type === 'application/pdf' || doc.mime_type === 'text/plain';
                    return (
                      <div
                        key={doc.id}
                        className="group flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-100 hover:border-indigo-200 hover:bg-slate-50/80 transition-all"
                      >
                        <div className={`w-9 h-9 rounded-xl border flex flex-col items-center justify-center shrink-0 ${bg}`}>
                          <Icon className="w-3.5 h-3.5" />
                          <span className="text-[8px] font-black leading-none mt-0.5">{label}</span>
                        </div>

                        <div className="min-w-0 flex-1">
                          <a
                            href={isPreviewable ? doc.url : doc.download_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-bold text-slate-800 hover:text-indigo-600 block truncate transition-colors"
                            title={doc.file_name}
                          >
                            {doc.file_name}
                          </a>
                          <span className="text-[10px] font-medium text-slate-400 block truncate">
                            {formatFileSize(doc.file_size)} · {doc.uploaded_by_name || 'Member'}
                          </span>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <a
                            href={doc.download_url}
                            download={doc.file_name}
                            className="w-7 h-7 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 flex items-center justify-center transition-colors"
                            title="Download document"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                          {canDeleteAttachment(doc) && (
                            <button
                              type="button"
                              disabled={deletingId === doc.id}
                              onClick={() => handleDelete(doc)}
                              className="w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition-colors"
                              title="Delete document"
                            >
                              {deletingId === doc.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Shared External Links */}
            {links.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                    Shared Links ({links.length})
                  </span>
                </div>
                <div className="space-y-1.5">
                  {links.map((lnk) => {
                    const { label, host, bg, Icon } = getLinkBadgeStyle(lnk.url);
                    return (
                      <div
                        key={lnk.id}
                        className="group flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-100 hover:border-indigo-200 hover:bg-slate-50/80 transition-all"
                      >
                        <div className={`w-9 h-9 rounded-xl border flex flex-col items-center justify-center shrink-0 ${bg}`}>
                          <Icon className="w-3.5 h-3.5" />
                          <span className="text-[8px] font-black leading-none mt-0.5">{label}</span>
                        </div>

                        <div className="min-w-0 flex-1">
                          <a
                            href={lnk.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-bold text-slate-800 hover:text-indigo-600 block truncate transition-colors"
                            title={`${lnk.file_name}\n${lnk.url}`}
                          >
                            {lnk.file_name}
                          </a>
                          <span className="text-[10px] font-medium text-slate-400 block truncate">
                            {host} · {lnk.uploaded_by_name || 'Member'}
                          </span>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <a
                            href={lnk.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-7 h-7 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 flex items-center justify-center transition-colors"
                            title="Open shared link"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                          {canDeleteAttachment(lnk) && (
                            <button
                              type="button"
                              disabled={deletingId === lnk.id}
                              onClick={() => handleDelete(lnk)}
                              className="w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition-colors"
                              title="Delete shared link"
                            >
                              {deletingId === lnk.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Image Lightbox Modal */}
      {activeLightboxImage && lightboxIndex !== null && (
        <div
          className="fixed inset-0 z-[100] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxIndex(null)}
        >
          <div
            className="relative max-w-4xl w-full bg-slate-900 rounded-3xl overflow-hidden border border-white/10 shadow-2xl flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Bar */}
            <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-white/10 bg-slate-900/90">
              <div className="min-w-0">
                <p className="text-sm font-bold text-white truncate">{activeLightboxImage.file_name}</p>
                <p className="text-[11px] text-slate-400">
                  {formatFileSize(activeLightboxImage.file_size)} · Uploaded by{' '}
                  <span className="text-slate-200 font-semibold">{activeLightboxImage.uploaded_by_name || 'Member'}</span>
                  {images.length > 1 ? ` · ${lightboxIndex + 1} / ${images.length}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={activeLightboxImage.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-xs bg-white/10 hover:bg-white/20 text-white border-none rounded-xl gap-1 normal-case"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open
                </a>
                <a
                  href={activeLightboxImage.download_url}
                  download={activeLightboxImage.file_name}
                  className="btn btn-xs bg-indigo-600 hover:bg-indigo-500 text-white border-none rounded-xl gap-1 normal-case"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxIndex(null)}
                  className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Image Stage */}
            <div className="relative flex-1 bg-black/50 flex items-center justify-center p-4 overflow-auto min-h-[300px]">
              <img
                src={activeLightboxImage.url}
                alt={activeLightboxImage.file_name}
                className="max-h-[70vh] max-w-full object-contain rounded-xl shadow-lg"
              />
              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => setLightboxIndex((lightboxIndex - 1 + images.length) % images.length)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-slate-900/80 hover:bg-indigo-600 text-white flex items-center justify-center transition-colors shadow-lg"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setLightboxIndex((lightboxIndex + 1) % images.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-slate-900/80 hover:bg-indigo-600 text-white flex items-center justify-center transition-colors shadow-lg"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Executive Delete Confirmation Modal */}
      {confirmDeleteAtt && (() => {
        const isDeleting = deletingId === confirmDeleteAtt.id;
        const isImg = confirmDeleteAtt.file_type === 'image';
        const isLnk = confirmDeleteAtt.file_type === 'link';
        const docBadge = !isImg && !isLnk ? getDocBadgeStyle(confirmDeleteAtt.file_name, confirmDeleteAtt.mime_type) : null;
        const linkBadge = isLnk ? getLinkBadgeStyle(confirmDeleteAtt.url) : null;

        return (
          <div
            className="fixed inset-0 z-[110] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => !isDeleting && setConfirmDeleteAtt(null)}
          >
            <div
              className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-100"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="h-1.5 w-full bg-gradient-to-r from-rose-500 via-red-500 to-amber-500" />
              <div className="p-6 space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-rose-50 text-rose-600 border border-rose-200/70 flex items-center justify-center shrink-0">
                      <Trash2 className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-extrabold text-slate-900 leading-snug">
                        Delete {isImg ? 'Image' : isLnk ? 'Shared Link' : 'Document'}?
                      </h3>
                      <p className="text-xs text-slate-500 font-medium mt-0.5">
                        This action cannot be undone and will be logged in Activity History.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={() => setConfirmDeleteAtt(null)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Item Preview Box */}
                <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
                  {isImg ? (
                    <img
                      src={confirmDeleteAtt.url}
                      alt={confirmDeleteAtt.file_name}
                      className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0 bg-white"
                    />
                  ) : isLnk && linkBadge ? (
                    <div className={`w-12 h-12 rounded-xl border flex flex-col items-center justify-center shrink-0 ${linkBadge.bg}`}>
                      <linkBadge.Icon className="w-4 h-4" />
                      <span className="text-[8px] font-black leading-none mt-0.5">{linkBadge.label}</span>
                    </div>
                  ) : docBadge ? (
                    <div className={`w-12 h-12 rounded-xl border flex flex-col items-center justify-center shrink-0 ${docBadge.bg}`}>
                      <docBadge.Icon className="w-4 h-4" />
                      <span className="text-[8px] font-black leading-none mt-0.5">{docBadge.label}</span>
                    </div>
                  ) : null}

                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold text-slate-900 break-all line-clamp-2">
                      {confirmDeleteAtt.file_name}
                    </p>
                    <p className="text-[11px] font-medium text-slate-400 mt-0.5 truncate">
                      {isLnk ? confirmDeleteAtt.url : formatFileSize(confirmDeleteAtt.file_size)}
                      {confirmDeleteAtt.uploaded_by_name ? ` · Uploaded by ${confirmDeleteAtt.uploaded_by_name}` : ''}
                    </p>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={() => setConfirmDeleteAtt(null)}
                    className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={() => executeDelete(confirmDeleteAtt)}
                    className="btn btn-sm h-10 px-5 rounded-xl border-none bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold gap-1.5 shadow-md shadow-rose-500/25"
                  >
                    {isDeleting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Deleting...</span>
                      </>
                    ) : (
                      <>
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Permanently</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
};
