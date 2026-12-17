import React, { useState } from 'react';
import { Sparkles, RotateCcw, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface AiRewriteButtonProps {
  value: string;
  onChange: (newValue: string) => void;
  field: 'title' | 'summary';
  context?: {
    title?: string;
    workNature?: string;
  };
  accent?: 'purple' | 'blue';
  disabled?: boolean;
}

export const AiRewriteButton: React.FC<AiRewriteButtonProps> = ({
  value,
  onChange,
  field,
  context,
  accent = 'purple',
  disabled = false,
}) => {
  const { token } = useAuth();
  const [polishing, setPolishing] = useState(false);
  const [previousText, setPreviousText] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const trimmed = value.trim();
  const isDisabled = disabled || polishing || trimmed.length < 2;

  const handlePolish = async () => {
    if (isDisabled || !token) return;
    setPolishing(true);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/ai/rewrite', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          text: value,
          field,
          context,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.rewritten) {
        setErrorMsg(data.error || 'Failed to polish text.');
        return;
      }

      setPreviousText(value);
      onChange(data.rewritten);
    } catch {
      setErrorMsg('Network error while contacting AI.');
    } finally {
      setPolishing(false);
    }
  };

  const handleUndo = () => {
    if (previousText !== null) {
      onChange(previousText);
      setPreviousText(null);
      setErrorMsg(null);
    }
  };

  const accentClasses =
    accent === 'blue'
      ? 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100 hover:border-blue-300'
      : 'bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100 hover:border-purple-300';

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-1.5">
        {previousText !== null && !polishing && (
          <button
            type="button"
            onClick={handleUndo}
            title="Restore original text"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-800 hover:bg-slate-50 text-[10px] font-bold transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Undo</span>
          </button>
        )}

        <button
          type="button"
          onClick={handlePolish}
          disabled={isDisabled}
          title={
            trimmed.length < 2
              ? 'Type draft text first (Malay or English) to polish with AI'
              : 'Rewrite into formal, official corporate English using Cloudflare AI'
          }
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[10px] font-extrabold tracking-wide transition-all ${
            isDisabled
              ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
              : `${accentClasses} shadow-xs cursor-pointer`
          }`}
        >
          {polishing ? (
            <>
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>Polishing...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-3 h-3" />
              <span>AI Polish</span>
            </>
          )}
        </button>
      </div>

      {errorMsg && (
        <span className="text-[10px] font-semibold text-rose-600">{errorMsg}</span>
      )}
    </div>
  );
};
