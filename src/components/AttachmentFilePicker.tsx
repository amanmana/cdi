import React, { useRef, useState } from 'react';
import { Paperclip, Upload, X, FileText, Image as ImageIcon, Link2, Plus } from 'lucide-react';
import {
  ALLOWED_ATTACHMENT_ACCEPT,
  MAX_ATTACHMENTS_PER_JOB,
  formatFileSize,
  isImageFile,
} from '../utils/imageCompressor';

export interface PendingShareLink {
  url: string;
  title: string;
}

interface AttachmentFilePickerProps {
  files: File[];
  onChange: (files: File[]) => void;
  links?: PendingShareLink[];
  onLinksChange?: (links: PendingShareLink[]) => void;
  maxFiles?: number;
  maxLinks?: number;
  disabled?: boolean;
}

export const AttachmentFilePicker: React.FC<AttachmentFilePickerProps> = ({
  files,
  onChange,
  links = [],
  onLinksChange,
  maxFiles = MAX_ATTACHMENTS_PER_JOB,
  maxLinks = 10,
  disabled = false,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [draftUrl, setDraftUrl] = useState('');
  const [draftTitle, setDraftTitle] = useState('');

  const handleAdd = (incoming: FileList | null) => {
    if (!incoming || incoming.length === 0) return;
    const merged = [...files, ...Array.from(incoming)].slice(0, maxFiles);
    onChange(merged);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleRemove = (index: number) => {
    onChange(files.filter((_, i) => i !== index));
  };

  const handleAddLink = () => {
    if (!onLinksChange || !draftUrl.trim() || links.length >= maxLinks) return;
    let normalized = draftUrl.trim();
    if (!/^https?:\/\//i.test(normalized)) {
      normalized = `https://${normalized}`;
    }
    try {
      const parsed = new URL(normalized);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return;
      const label = draftTitle.trim() || parsed.hostname.replace(/^www\./, '');
      onLinksChange([...links, { url: parsed.toString(), title: label }]);
      setDraftUrl('');
      setDraftTitle('');
      setShowLinkInput(false);
    } catch {
      // Ignore malformed URL
    }
  };

  const handleRemoveLink = (index: number) => {
    if (!onLinksChange) return;
    onLinksChange(links.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-extrabold text-slate-700 flex items-center gap-1.5">
          <Paperclip className="w-3.5 h-3.5 text-indigo-600" />
          <span>Reference Attachments & Links (Optional)</span>
        </label>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-semibold text-slate-400">
            {files.length}/{maxFiles} files{onLinksChange ? ` · ${links.length}/${maxLinks} links` : ''}
          </span>
          {onLinksChange && (
            <button
              type="button"
              disabled={disabled || links.length >= maxLinks}
              onClick={() => setShowLinkInput((prev) => !prev)}
              className="btn btn-xs bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-lg font-bold normal-case gap-1 px-2"
            >
              <Link2 className="w-3 h-3" />
              <span>Add Link</span>
            </button>
          )}
        </div>
      </div>

      <div
        onClick={() => !disabled && files.length < maxFiles && inputRef.current?.click()}
        className={`flex items-center justify-center gap-2 px-3 py-3 rounded-xl border-2 border-dashed transition-all ${
          disabled || files.length >= maxFiles
            ? 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
            : 'border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/40 text-slate-600 cursor-pointer'
        }`}
      >
        <Upload className="w-4 h-4 text-indigo-500 shrink-0" />
        <span className="text-xs font-bold">
          {files.length >= maxFiles
            ? `Maximum ${maxFiles} files selected`
            : 'Click to attach images (≤2MB) or documents (≤5MB)'}
        </span>
      </div>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ALLOWED_ATTACHMENT_ACCEPT}
        className="hidden"
        disabled={disabled}
        onChange={(e) => handleAdd(e.target.files)}
      />

      {showLinkInput && onLinksChange && (
        <div className="p-3 rounded-xl bg-slate-50 border border-indigo-200/80 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              placeholder="Paste URL (Google Drive, Video, Figma...)"
              value={draftUrl}
              onChange={(e) => setDraftUrl(e.target.value)}
              className="input input-bordered input-xs h-9 rounded-lg bg-white border-slate-200 text-xs w-full"
            />
            <input
              type="text"
              placeholder="Label (optional, e.g. Raw Video Folder)"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              className="input input-bordered input-xs h-9 rounded-lg bg-white border-slate-200 text-xs w-full"
            />
          </div>
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setShowLinkInput(false)}
              className="btn btn-ghost btn-xs rounded-lg text-slate-500 normal-case"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!draftUrl.trim()}
              onClick={handleAddLink}
              className="btn btn-xs bg-indigo-600 hover:bg-indigo-700 text-white border-none rounded-lg font-bold normal-case gap-1"
            >
              <Plus className="w-3 h-3" /> Add Link
            </button>
          </div>
        </div>
      )}

      {(files.length > 0 || links.length > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto pr-0.5">
          {files.map((f, idx) => {
            const isImg = isImageFile(f);
            return (
              <div
                key={`file-${f.name}-${idx}`}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs"
              >
                <div
                  className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                    isImg ? 'bg-indigo-100 text-indigo-600' : 'bg-amber-100 text-amber-700'
                  }`}
                >
                  {isImg ? <ImageIcon className="w-3.5 h-3.5" /> : <FileText className="w-3.5 h-3.5" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-slate-700 truncate text-[11px]">{f.name}</p>
                  <p className="text-[10px] text-slate-400">{formatFileSize(f.size)}</p>
                </div>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => handleRemove(idx)}
                  className="text-slate-400 hover:text-rose-600 p-0.5 rounded-md transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}

          {links.map((lnk, idx) => (
            <div
              key={`link-${lnk.url}-${idx}`}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-emerald-50/60 border border-emerald-200/80 text-xs"
            >
              <div className="w-6 h-6 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <Link2 className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-slate-700 truncate text-[11px]">{lnk.title}</p>
                <p className="text-[10px] text-slate-400 truncate">{lnk.url}</p>
              </div>
              <button
                type="button"
                disabled={disabled}
                onClick={() => handleRemoveLink(idx)}
                className="text-slate-400 hover:text-rose-600 p-0.5 rounded-md transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
