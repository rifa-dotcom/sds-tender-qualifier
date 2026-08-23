'use client';

import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { X } from 'lucide-react';
import type { Finding, ReviewDecision } from '@/lib/types';
import { Badge, Button, inputClass } from '@/components/ui';

// ---------------------------------------------------------------------------
// Evidence viewer. Shows the matched sentence highlighted inside the paragraph
// it came from, so a reviewer can see whether the reading survives its context.
// ---------------------------------------------------------------------------

function HighlightedContext({ context, quote }: { context: string; quote: string }) {
  const idx = context.indexOf(quote);
  if (idx === -1) {
    return (
      <p className="evidence whitespace-pre-wrap text-ink/70">
        <mark className="bg-amber-brand/40 px-0.5">{quote}</mark>
      </p>
    );
  }
  return (
    <p className="evidence whitespace-pre-wrap text-ink/60">
      {context.slice(0, idx)}
      <mark className="bg-amber-brand/40 px-0.5 text-ink">{quote}</mark>
      {context.slice(idx + quote.length)}
    </p>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-b border-surface-edge py-2 last:border-0">
      <p className="eyebrow text-ink/45">{label}</p>
      <p className="mt-0.5 text-[13px] text-ink/85">{value}</p>
    </div>
  );
}

const PARTY_LABEL: Record<Finding['responsibleParty'], string> = {
  SUPPLIER: 'Supplier / vendor / contractor',
  CUSTOMER: 'Customer',
  THIRD_PARTY: 'Third party',
  SYSTEM: 'The software itself',
  UNKNOWN: 'Not stated in the clause',
};

const SUPPORT_LABEL: Record<string, string> = {
  YES: 'Supported',
  NO: 'Not supported',
  PARTIAL: 'Partly supported',
  UNKNOWN: 'Unknown — requires verification',
  CONFLICTED: 'Reference material conflicts — decide internally',
};

export function EvidenceDrawer({
  finding,
  decision,
  onClose,
  onDecide,
}: {
  finding: Finding | null;
  decision?: ReviewDecision;
  onClose: () => void;
  onDecide: (d: ReviewDecision) => void;
}) {
  const [note, setNote] = useState('');
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setNote(decision?.note ?? '');
  }, [finding, decision]);

  useEffect(() => {
    if (!finding) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [finding, onClose]);

  if (!finding) return null;

  const decide = (d: ReviewDecision['decision']) =>
    onDecide({ findingId: finding.id, decision: d, note, decidedAt: new Date().toISOString() });

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Evidence">
      <div className="absolute inset-0 bg-ink/40" onClick={onClose} />
      <div className="scrollbar-slim relative flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-surface-edge bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-surface-edge bg-white px-5 py-4">
          <div>
            <p className="eyebrow text-ink/45">Evidence · {finding.id}</p>
            <h2 className="display mt-0.5 text-[16px]">{finding.criterion}</h2>
          </div>
          <button
            ref={closeRef}
            onClick={onClose}
            className="rounded p-1.5 text-ink/45 transition-colors hover:bg-surface-sunk hover:text-ink"
            aria-label="Close evidence"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="space-y-5 px-5 py-5">
          <div className="flex flex-wrap gap-1.5">
            <Badge tone={finding.status === 'MATCH' ? 'fit' : finding.status === 'NON_MATCH' ? 'nonfit' : finding.status === 'WARNING' ? 'review' : 'low'}>
              {finding.status.replace('_', ' ').toLowerCase()}
            </Badge>
            {finding.blocking && <Badge tone="nonfit">Blocking</Badge>}
            <Badge tone="neutral">{finding.modality.toLowerCase()}</Badge>
            <Badge tone="neutral">{Math.round(finding.confidence * 100)}% confidence</Badge>
            {finding.points !== 0 && (
              <Badge tone={finding.points > 0 ? 'fit' : 'nonfit'}>
                {finding.points > 0 ? '+' : ''}{finding.points} points
              </Badge>
            )}
          </div>

          <div>
            <p className="eyebrow mb-2 text-ink/45">Quoted clause</p>
            <blockquote className="evidence rounded-md border-l-[3px] border-amber-brand bg-surface-sunk px-3.5 py-3 text-ink">
              {finding.evidence.quote}
            </blockquote>
            <p className="mt-2 font-mono text-[11px] text-ink/45">
              {finding.evidence.docName} ·{' '}
              {finding.evidence.page ? `page ${finding.evidence.page}` : finding.evidence.pageNote ?? 'page not reliably identified'}
              {finding.evidence.section && ` · ${finding.evidence.section}`}
            </p>
          </div>

          <div>
            <p className="eyebrow mb-2 text-ink/45">In context</p>
            <div className="max-h-64 overflow-y-auto rounded-md border border-surface-edge bg-white px-3.5 py-3">
              <HighlightedContext context={finding.evidence.context} quote={finding.evidence.quote} />
            </div>
          </div>

          <div>
            <p className="eyebrow mb-1 text-ink/45">Why this reading</p>
            <p className="text-[13px] leading-relaxed text-ink/80">{finding.reason}</p>
          </div>

          <div className="rounded-md border border-surface-edge">
            <div className="px-3.5">
              <Detail label="Responsible party" value={PARTY_LABEL[finding.responsibleParty]} />
              <Detail label="Activity" value={finding.activity || 'Not determined'} />
              <Detail label="Obligation strength" value={finding.modality.toLowerCase()} />
              <Detail label="Detected by" value={finding.sources.join(' + ').toLowerCase()} />
              {finding.capability && (
                <Detail
                  label="SDS Manager capability"
                  value={`${SUPPORT_LABEL[finding.capability.support] ?? finding.capability.support}${finding.capability.note ? ` — ${finding.capability.note}` : ''}`}
                />
              )}
            </div>
          </div>

          {finding.needsHumanReview && (
            <div className="rounded-md border border-verdict-review/30 bg-verdict-reviewbg px-3.5 py-3">
              <p className="eyebrow text-verdict-review">Human review required</p>
              <p className="mt-1 text-[13px] leading-relaxed text-ink/80">{finding.humanReviewReason}</p>
            </div>
          )}

          <div className="border-t border-surface-edge pt-4">
            <p className="eyebrow mb-2 text-ink/45">Your decision</p>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Add a note — what did you check, and what did you conclude?"
              rows={3}
              className={clsx(inputClass, 'resize-y text-[13px]')}
            />
            <div className="mt-2.5 flex flex-wrap gap-2">
              <Button size="sm" variant={decision?.decision === 'FIT' ? 'primary' : 'secondary'} onClick={() => decide('FIT')}>
                Mark as fit
              </Button>
              <Button size="sm" variant={decision?.decision === 'NON_FIT' ? 'danger' : 'secondary'} onClick={() => decide('NON_FIT')}>
                Mark as non-fit
              </Button>
              <Button size="sm" variant={decision?.decision === 'NEEDS_REVIEW' ? 'primary' : 'secondary'} onClick={() => decide('NEEDS_REVIEW')}>
                Still needs review
              </Button>
            </div>
            {decision && (
              <p className="mt-2 font-mono text-[11px] text-ink/45">
                Recorded {new Date(decision.decidedAt).toLocaleString()}. Decisions are stored in this browser and
                feed the feedback log on the Configuration page — they do not change the rules by themselves.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
