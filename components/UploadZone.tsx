'use client';

import { useCallback, useRef, useState } from 'react';
import clsx from 'clsx';
import { FileText, Upload, X } from 'lucide-react';
import { Button, Spinner } from '@/components/ui';

const ACCEPT = '.pdf,.docx,.txt,.md,.rtf';
const MAX_BYTES = 25 * 1024 * 1024;

const STAGES = [
  'Reading the document',
  'Locating clauses and sections',
  'Working out who is responsible for what',
  'Scoring against SDS Manager capability',
];

export function UploadZone({
  onAnalyze,
  busy,
  disabled,
}: {
  onAnalyze: (file: File) => void;
  busy: boolean;
  disabled?: boolean;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [stage, setStage] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const accept = useCallback((f: File) => {
    const ext = '.' + (f.name.split('.').pop() ?? '').toLowerCase();
    if (!ACCEPT.split(',').includes(ext)) {
      setLocalError(`${ext || 'That file'} cannot be read. Upload a PDF, DOCX or TXT.`);
      return;
    }
    if (f.size > MAX_BYTES) {
      setLocalError(`That file is ${(f.size / 1e6).toFixed(1)} MB. The limit is 25 MB — try splitting the tender from its appendices.`);
      return;
    }
    setLocalError(null);
    setFile(f);
  }, []);

  const start = () => {
    if (!file) return;
    setStage(0);
    if (timer.current) clearInterval(timer.current);
    timer.current = setInterval(() => setStage((s) => Math.min(s + 1, STAGES.length - 1)), 4000);
    onAnalyze(file);
  };

  if (busy) {
    return (
      <div className="rounded-lg border border-surface-edge bg-white px-6 py-10 text-center shadow-panel">
        <div className="hazard-mark mx-auto mb-5 flex h-8 w-8 items-center justify-center bg-amber-brand/25">
          <Spinner className="text-amber-deep" />
        </div>
        <p className="display text-[15px]">{STAGES[stage]}…</p>
        <p className="mt-1.5 font-mono text-[12px] text-ink/50">{file?.name}</p>
        <div className="mx-auto mt-5 h-1 w-56 overflow-hidden rounded-full bg-surface-sunk">
          <div
            className="h-full bg-amber-brand transition-all duration-700"
            style={{ width: `${((stage + 1) / STAGES.length) * 100}%` }}
          />
        </div>
        <p className="mt-4 text-[12.5px] text-ink/50">Large tenders take a minute or two. Leave this tab open.</p>
      </div>
    );
  }

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f) accept(f);
        }}
        className={clsx(
          'rounded-lg border-2 border-dashed bg-white px-6 py-10 text-center transition-colors',
          dragging ? 'border-amber-brand bg-amber-brand/5' : 'border-surface-edge',
        )}
      >
        <div className="hazard-mark mx-auto mb-5 flex h-8 w-8 items-center justify-center bg-ink">
          <Upload className="h-3.5 w-3.5 text-amber-brand" strokeWidth={2.5} />
        </div>
        <h2 className="display text-[16px]">Upload tender or RFP</h2>
        <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-ink/55">
          Drop the file here, or choose one. PDF keeps page numbers on every piece of evidence; DOCX and TXT
          do not carry pages, so evidence is reported by section instead.
        </p>

        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          className="sr-only"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) accept(f); }}
        />

        <div className="mt-5 flex items-center justify-center gap-2">
          <Button variant="secondary" onClick={() => inputRef.current?.click()} disabled={disabled}>
            Choose file
          </Button>
          <Button onClick={start} disabled={!file || disabled}>
            Analyse tender
          </Button>
        </div>

        <p className="eyebrow mt-4 text-ink/35">PDF · DOCX · TXT · up to 25 MB</p>
      </div>

      {file && (
        <div className="mt-3 flex items-center gap-3 rounded-md border border-surface-edge bg-white px-3.5 py-2.5">
          <FileText className="h-4 w-4 shrink-0 text-ink/45" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-mono text-[12.5px]">{file.name}</p>
            <p className="text-[11.5px] text-ink/50">{(file.size / 1024).toFixed(0)} KB</p>
          </div>
          <button
            onClick={() => setFile(null)}
            className="rounded p-1 text-ink/40 transition-colors hover:bg-surface-sunk hover:text-ink"
            aria-label={`Remove ${file.name}`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {localError && (
        <p className="mt-3 rounded-md border border-verdict-nonfit/30 bg-verdict-nonfitbg px-3.5 py-2.5 text-[13px] text-verdict-nonfit">
          {localError}
        </p>
      )}
    </div>
  );
}
