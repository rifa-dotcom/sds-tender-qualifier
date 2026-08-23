'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { ArrowUpDown, Trash2 } from 'lucide-react';
import type { StoredAnalysis, Verdict } from '@/lib/types';
import { Badge, Button, Card, CardHeader, EmptyState, type BadgeTone } from '@/components/ui';
import { clearAnalyses, deleteAnalysis, listAnalyses } from '@/lib/store/local';

type SortKey = 'score' | 'deadline' | 'buyer' | 'country' | 'risk' | 'relevance' | 'date';

const VERDICT_TONE: Record<Verdict, BadgeTone> = {
  STRONG_MATCH: 'fit',
  PARTIAL_MATCH: 'review',
  NON_FIT: 'nonfit',
  LOW_RELEVANCE: 'low',
};

const VERDICT_TEXT: Record<Verdict, string> = {
  STRONG_MATCH: 'Strong match',
  PARTIAL_MATCH: 'Review',
  NON_FIT: 'Non-fit',
  LOW_RELEVANCE: 'Low relevance',
};

function band(n: number): string {
  return n >= 3 ? 'High' : n === 2 ? 'Medium' : n === 1 ? 'Low' : 'None';
}

export default function ComparePage() {
  const [rows, setRows] = useState<StoredAnalysis[]>([]);
  const [sort, setSort] = useState<SortKey>('score');
  const [asc, setAsc] = useState(false);

  useEffect(() => { setRows(listAnalyses()); }, []);

  const sorted = useMemo(() => {
    const relevance = (s: StoredAnalysis) => s.result.categories.find((c) => c.key === 'SDS_RELEVANCE')?.score ?? 0;
    const risk = (s: StoredAnalysis) => s.result.categories.find((c) => c.key === 'PHYSICAL_ONSITE')?.score ?? 0;

    const value = (s: StoredAnalysis): string | number => {
      switch (sort) {
        case 'score': return s.result.score;
        case 'deadline': return s.result.overview.deadline;
        case 'buyer': return s.result.overview.buyer;
        case 'country': return s.result.overview.country;
        case 'risk': return risk(s);
        case 'relevance': return relevance(s);
        case 'date': return s.result.analyzedAt;
      }
    };

    return [...rows].sort((a, b) => {
      const va = value(a); const vb = value(b);
      const cmp = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb));
      return asc ? cmp : -cmp;
    });
  }, [rows, sort, asc]);

  const toggle = (key: SortKey) => {
    if (sort === key) setAsc((v) => !v);
    else { setSort(key); setAsc(key === 'buyer' || key === 'country' || key === 'deadline'); }
  };

  const Th = ({ k, label, align = 'left' }: { k: SortKey; label: string; align?: 'left' | 'right' }) => (
    <th className={clsx('px-4 py-2.5', align === 'right' && 'text-right')}>
      <button
        onClick={() => toggle(k)}
        className={clsx(
          'eyebrow inline-flex items-center gap-1 transition-colors hover:text-ink',
          sort === k ? 'text-ink' : 'text-ink/45',
        )}
      >
        {label}
        <ArrowUpDown className="h-2.5 w-2.5" />
      </button>
    </th>
  );

  if (!rows.length) {
    return (
      <Card className="mx-auto max-w-2xl">
        <EmptyState
          title="No tenders to compare yet"
          body="Analyse a few tenders and they will line up here, so you can see which is worth the bid team's week."
          action={<Link href="/"><Button size="sm">Analyse a tender</Button></Link>}
        />
      </Card>
    );
  }

  return (
    <div className="space-y-4 pb-16">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-ink/45">Pipeline</p>
          <h1 className="display text-[22px]">Tender comparison</h1>
        </div>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => { if (confirm('Remove all stored analyses from this browser?')) { clearAnalyses(); setRows([]); } }}
        >
          Clear all
        </Button>
      </div>

      <Card className="overflow-hidden">
        <CardHeader title={`${rows.length} analysed`} hint="Click any column to sort" />
        <div className="scrollbar-slim overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-[13px]">
            <thead className="border-b border-surface-edge bg-surface-sunk">
              <tr>
                <th className="px-4 py-2.5 text-left"><span className="eyebrow text-ink/45">Tender</span></th>
                <Th k="buyer" label="Buyer" />
                <Th k="country" label="Country" />
                <Th k="deadline" label="Deadline" />
                <Th k="relevance" label="SDS relevance" />
                <Th k="risk" label="On-site risk" />
                <th className="px-4 py-2.5 text-left"><span className="eyebrow text-ink/45">On-prem</span></th>
                <Th k="score" label="Score" align="right" />
                <th className="px-4 py-2.5 text-left"><span className="eyebrow text-ink/45">Verdict</span></th>
                <th className="px-2 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {sorted.map((s) => {
                const r = s.result;
                const relevance = r.categories.find((c) => c.key === 'SDS_RELEVANCE')?.score ?? 0;
                const risk = r.categories.find((c) => c.key === 'PHYSICAL_ONSITE')?.score ?? 0;
                return (
                  <tr key={r.id} className="border-b border-surface-edge last:border-0 hover:bg-surface-sunk">
                    <td className="max-w-[220px] truncate px-4 py-2.5 font-mono text-[12px]">{r.docName}</td>
                    <td className="max-w-[160px] truncate px-4 py-2.5 text-ink/75">{r.overview.buyer}</td>
                    <td className="px-4 py-2.5 text-ink/75">{r.overview.country}</td>
                    <td className="max-w-[140px] truncate px-4 py-2.5 text-ink/75">{r.overview.deadline}</td>
                    <td className="px-4 py-2.5">
                      <span className={clsx('font-mono text-[12px]', relevance >= 2 ? 'text-verdict-fit' : 'text-ink/55')}>
                        {band(relevance)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <span className={clsx('font-mono text-[12px]', risk >= 2 ? 'text-verdict-nonfit' : risk === 1 ? 'text-verdict-review' : 'text-verdict-fit')}>
                        {band(risk)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <span className={clsx('font-mono text-[12px]', r.flags.onPremiseRequirement ? 'text-verdict-nonfit' : 'text-verdict-fit')}>
                        {r.flags.onPremiseRequirement ? 'Yes' : 'No'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[13px] font-medium tabular-nums">{r.score}</td>
                    <td className="px-4 py-2.5"><Badge tone={VERDICT_TONE[r.verdict]}>{VERDICT_TEXT[r.verdict]}</Badge></td>
                    <td className="px-2 py-2.5">
                      <button
                        onClick={() => setRows(deleteAnalysis(r.id))}
                        className="rounded p-1 text-ink/30 transition-colors hover:bg-white hover:text-verdict-nonfit"
                        aria-label={`Remove ${r.docName}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
