'use client';

import clsx from 'clsx';
import { AlertTriangle, Check, CircleHelp, X } from 'lucide-react';
import type { AnalysisResult, Finding, Verdict } from '@/lib/types';
import { Badge } from '@/components/ui';

// ---------------------------------------------------------------------------
// The signature element: the verdict is set inside a rotated square, the shape
// every GHS hazard pictogram uses. It is the one place this tool is allowed to
// be loud — everything below it stays quiet and tabular.
// ---------------------------------------------------------------------------

const VERDICT_STYLE: Record<Verdict, { label: string; fill: string; text: string; ring: string; mark: JSX.Element }> = {
  STRONG_MATCH: {
    label: 'Strong match', fill: 'bg-verdict-fitbg', text: 'text-verdict-fit', ring: 'border-verdict-fit',
    mark: <Check className="h-6 w-6" strokeWidth={3} />,
  },
  PARTIAL_MATCH: {
    label: 'Partial match', fill: 'bg-verdict-reviewbg', text: 'text-verdict-review', ring: 'border-verdict-review',
    mark: <AlertTriangle className="h-5 w-5" strokeWidth={2.6} />,
  },
  NON_FIT: {
    label: 'Non-fit', fill: 'bg-verdict-nonfitbg', text: 'text-verdict-nonfit', ring: 'border-verdict-nonfit',
    mark: <X className="h-6 w-6" strokeWidth={3} />,
  },
  LOW_RELEVANCE: {
    label: 'Low relevance', fill: 'bg-verdict-lowbg', text: 'text-verdict-low', ring: 'border-verdict-low',
    mark: <CircleHelp className="h-5 w-5" strokeWidth={2.4} />,
  },
};

function Flag({ label, on, invert }: { label: string; on: boolean; invert?: boolean }) {
  // invert: for these flags "yes" is the bad answer.
  const bad = invert ? on : !on;
  return (
    <div className="flex items-center justify-between gap-3 border-b border-surface-edge py-2 last:border-0">
      <span className="text-[12.5px] text-ink/65">{label}</span>
      <span
        className={clsx(
          'font-mono text-[11px] font-medium uppercase tracking-wider',
          bad ? 'text-verdict-nonfit' : 'text-verdict-fit',
        )}
      >
        {on ? 'Yes' : 'No'}
      </span>
    </div>
  );
}

function MiniList({ title, findings, tone, empty }: { title: string; findings: Finding[]; tone: 'fit' | 'nonfit'; empty: string }) {
  return (
    <div>
      <p className="eyebrow mb-2 text-ink/45">{title}</p>
      {findings.length === 0 ? (
        <p className="text-[12.5px] italic text-ink/40">{empty}</p>
      ) : (
        <ul className="space-y-1.5">
          {findings.map((f) => (
            <li key={f.id} className="flex items-start gap-2 text-[12.5px] leading-snug">
              <span
                className={clsx(
                  'mt-[5px] h-1.5 w-1.5 shrink-0 rotate-45',
                  tone === 'fit' ? 'bg-verdict-fit' : 'bg-verdict-nonfit',
                )}
              />
              <span className="text-ink/75">
                {f.criterion}
                <span className="ml-1.5 font-mono text-[11px] text-ink/40">
                  {f.evidence.page ? `p.${f.evidence.page}` : '—'}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function VerdictHeader({ result }: { result: AnalysisResult }) {
  const style = VERDICT_STYLE[result.verdict];
  const topMatches = result.findings.filter((f) => f.points > 0).slice(0, 3);
  const topRisks = result.findings
    .filter((f) => f.status === 'NON_MATCH' || (f.status === 'WARNING' && f.points < 0))
    .slice(0, 3);

  return (
    <section className="rise overflow-hidden rounded-lg border border-surface-edge bg-white shadow-panel">
      <div className="grid gap-px bg-surface-edge lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,1fr)]">
        {/* Verdict ------------------------------------------------------- */}
        <div className={clsx('flex gap-5 bg-white p-5', style.fill)}>
          <div
            className={clsx(
              'hazard-mark flex h-16 w-16 shrink-0 items-center justify-center border-[3px] bg-white',
              style.ring, style.text,
            )}
            aria-hidden
          >
            {style.mark}
          </div>
          <div className="min-w-0">
            <p className="eyebrow text-ink/45">Recommendation</p>
            <h1 className={clsx('display mt-0.5 text-[26px] leading-none', style.text)}>{style.label}</h1>
            <div className="mt-2.5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <span className="font-mono text-[19px] font-medium tabular-nums">
                {result.score}
                <span className="text-[13px] text-ink/40">/100</span>
              </span>
              <span className="font-mono text-[12px] text-ink/55">
                confidence {Math.round(result.confidence * 100)}%
              </span>
              <Badge tone={result.mode === 'FULL' ? 'neutral' : 'review'}>
                {result.mode === 'FULL' ? 'Full analysis' : 'Rules only'}
              </Badge>
            </div>
            <p className="mt-3 text-[13px] leading-relaxed text-ink/75">{result.primaryReason}</p>
          </div>
        </div>

        {/* Hard flags ---------------------------------------------------- */}
        <div className="bg-white p-5">
          <p className="eyebrow mb-1 text-ink/45">Blocking checks</p>
          <Flag label="Supplier must attend site" on={result.flags.physicalOnSiteRequirement} invert />
          <Flag label="Must run on customer infrastructure" on={result.flags.onPremiseRequirement} invert />
          <Flag label="Needs a human decision" on={result.flags.humanReviewRequired} invert />
          <div className="mt-3 border-t border-surface-edge pt-3">
            <p className="font-mono text-[11px] leading-relaxed text-ink/45">
              {result.stats.pages ? `${result.stats.pages} pages` : 'no page structure'} ·{' '}
              {result.stats.segments} clauses read · {result.stats.candidateClauses} examined
              {result.stats.llmClausesAnalyzed > 0 && ` · ${result.stats.llmClausesAnalyzed} read in context`}
            </p>
          </div>
        </div>

        {/* Top three each way -------------------------------------------- */}
        <div className="space-y-4 bg-white p-5">
          <MiniList title="Strongest matches" findings={topMatches} tone="fit" empty="No matched requirements." />
          <MiniList title="Biggest risks" findings={topRisks} tone="nonfit" empty="No risk criteria triggered." />
        </div>
      </div>

      <div className="border-t border-surface-edge bg-surface-sunk px-5 py-4">
        <p className="eyebrow mb-1.5 text-ink/45">Bid note</p>
        <p className="max-w-4xl text-[13.5px] leading-relaxed text-ink/85">{result.recommendation}</p>
      </div>
    </section>
  );
}
