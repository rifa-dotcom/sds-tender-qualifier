'use client';

import clsx from 'clsx';
import type { AnalysisResult } from '@/lib/types';
import { Card, CardHeader } from '@/components/ui';

const FIELD_ORDER: Array<[keyof AnalysisResult['overview'], string]> = [
  ['buyer', 'Buyer'],
  ['title', 'Tender title'],
  ['reference', 'Reference'],
  ['country', 'Country'],
  ['deadline', 'Deadline'],
  ['estimatedValue', 'Estimated value'],
  ['contractDuration', 'Contract duration'],
  ['procurementType', 'Procurement type'],
  ['category', 'Category'],
  ['submissionMethod', 'Submission method'],
];

export function TenderOverviewPanel({ result }: { result: AnalysisResult }) {
  return (
    <Card>
      <CardHeader
        title="Tender overview"
        hint="Taken from the document. Blank fields mean the document did not state it."
      />
      <dl className="grid grid-cols-2 gap-px bg-surface-edge md:grid-cols-5">
        {FIELD_ORDER.map(([key, label]) => {
          const value = result.overview[key];
          const missing = value === 'Not identified';
          return (
            <div key={key} className="bg-white px-4 py-3">
              <dt className="eyebrow text-ink/45">{label}</dt>
              <dd className={clsx('mt-1 text-[13px] leading-snug', missing ? 'italic text-ink/35' : 'text-ink/85')}>
                {value}
              </dd>
            </div>
          );
        })}
      </dl>
    </Card>
  );
}

export function CategoryPanel({ result }: { result: AnalysisResult }) {
  return (
    <Card>
      <CardHeader title="Category scores" hint="Relevance categories score 0–3; risk categories score severity 0–3" />
      <div className="divide-y divide-surface-edge">
        {result.categories.map((c) => {
          const isRisk = c.key === 'PHYSICAL_ONSITE' || c.key === 'ON_PREMISE';
          return (
            <div key={c.key} className="flex items-center gap-4 px-5 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium">{c.label}</p>
                <p className="mt-0.5 font-mono text-[11px] text-ink/50">{c.classification}</p>
              </div>
              <div className="flex gap-1" aria-label={`Score ${c.score} of 3`}>
                {[0, 1, 2, 3].map((i) => (
                  <span
                    key={i}
                    className={clsx(
                      'h-4 w-1.5 rounded-sm',
                      i <= c.score
                        ? isRisk
                          ? c.score >= 2 ? 'bg-verdict-nonfit' : 'bg-verdict-review'
                          : 'bg-verdict-fit'
                        : 'bg-surface-edge',
                    )}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

export function ScoreBreakdownPanel({ result }: { result: AnalysisResult }) {
  const total = result.scoreBreakdown.reduce((s, b) => s + b.points, 0);
  return (
    <Card>
      <CardHeader title="How the score was reached" hint="Every point traces to one clause" />
      {result.scoreBreakdown.length === 0 ? (
        <p className="px-5 py-6 text-[13px] italic text-ink/45">Nothing scored.</p>
      ) : (
        <div className="divide-y divide-surface-edge">
          {result.scoreBreakdown.map((b, i) => (
            <div key={i} className="flex items-center justify-between gap-4 px-5 py-2">
              <span className="text-[13px] text-ink/75">{b.label}</span>
              <span
                className={clsx(
                  'font-mono text-[13px] tabular-nums',
                  b.points > 0 ? 'text-verdict-fit' : b.points < 0 ? 'text-verdict-nonfit' : 'text-ink/40',
                )}
              >
                {b.points > 0 ? '+' : ''}{b.points}
              </span>
            </div>
          ))}
          <div className="flex items-center justify-between gap-4 bg-surface-sunk px-5 py-2.5">
            <span className="text-[13px] font-semibold">
              Total{total !== result.score && <span className="ml-1.5 font-normal text-ink/50">(clamped to 0–100)</span>}
            </span>
            <span className="font-mono text-[14px] font-medium tabular-nums">{result.score}</span>
          </div>
        </div>
      )}
    </Card>
  );
}

export function WarningsPanel({ warnings, modeNote }: { warnings: string[]; modeNote: string }) {
  if (!warnings.length) return null;
  return (
    <div className="rounded-lg border border-verdict-review/30 bg-verdict-reviewbg px-4 py-3">
      <p className="eyebrow text-verdict-review">Worth knowing about this run</p>
      <ul className="mt-1.5 space-y-1">
        {warnings.map((w, i) => (
          <li key={i} className="flex gap-2 text-[12.5px] leading-relaxed text-ink/75">
            <span className="mt-[7px] h-1 w-1 shrink-0 rotate-45 bg-verdict-review" />
            {w}
          </li>
        ))}
      </ul>
      <p className="mt-2 font-mono text-[11px] text-ink/45">{modeNote}</p>
    </div>
  );
}
