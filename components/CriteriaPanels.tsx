'use client';

import { useState } from 'react';
import clsx from 'clsx';
import { ChevronRight } from 'lucide-react';
import type { Finding, ReviewDecision } from '@/lib/types';
import { Badge, Card, CardHeader, type BadgeTone } from '@/components/ui';

const STATUS_TONE: Record<Finding['status'], BadgeTone> = {
  MATCH: 'fit',
  NON_MATCH: 'nonfit',
  WARNING: 'review',
  UNKNOWN: 'low',
};

const STATUS_LABEL: Record<Finding['status'], string> = {
  MATCH: 'Match',
  NON_MATCH: 'Non-match',
  WARNING: 'Warning',
  UNKNOWN: 'Unknown',
};

const PARTY_LABEL: Record<Finding['responsibleParty'], string> = {
  SUPPLIER: 'Supplier',
  CUSTOMER: 'Customer',
  THIRD_PARTY: 'Third party',
  SYSTEM: 'The software',
  UNKNOWN: 'Not stated',
};

function Row({
  finding,
  decision,
  onOpen,
}: {
  finding: Finding;
  decision?: ReviewDecision;
  onOpen: (f: Finding) => void;
}) {
  return (
    <button
      onClick={() => onOpen(finding)}
      className="group grid w-full grid-cols-[minmax(0,1fr)_auto] items-start gap-3 border-b border-surface-edge px-5 py-3.5 text-left transition-colors last:border-0 hover:bg-surface-sunk"
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[13.5px] font-medium">{finding.criterion}</span>
          <Badge tone={STATUS_TONE[finding.status]}>{STATUS_LABEL[finding.status]}</Badge>
          {finding.blocking && <Badge tone="nonfit">Blocking</Badge>}
          {finding.modality !== 'MANDATORY' && (
            <Badge tone={finding.modality === 'OPTIONAL' ? 'neutral' : 'review'}>
              {finding.modality === 'OPTIONAL' ? 'Optional' : 'Ambiguous'}
            </Badge>
          )}
          {decision && (
            <Badge tone={decision.decision === 'FIT' ? 'fit' : decision.decision === 'NON_FIT' ? 'nonfit' : 'review'}>
              Reviewed: {decision.decision === 'FIT' ? 'fit' : decision.decision === 'NON_FIT' ? 'non-fit' : 'open'}
            </Badge>
          )}
        </div>

        <p className="evidence mt-2 line-clamp-2 border-l-2 border-surface-edge pl-2.5 text-ink/70">
          {finding.evidence.quote}
        </p>

        <p className="mt-2 font-mono text-[11px] text-ink/45">
          {finding.evidence.page ? `p.${finding.evidence.page}` : finding.evidence.pageNote ?? 'page not reliably identified'}
          {finding.evidence.section && ` · ${finding.evidence.section}`}
          {' · '}responsible: {PARTY_LABEL[finding.responsibleParty]}
          {' · '}confidence {Math.round(finding.confidence * 100)}%
        </p>
      </div>

      <div className="flex items-center gap-2 pt-0.5">
        {finding.points !== 0 && (
          <span
            className={clsx(
              'font-mono text-[13px] font-medium tabular-nums',
              finding.points > 0 ? 'text-verdict-fit' : 'text-verdict-nonfit',
            )}
          >
            {finding.points > 0 ? '+' : ''}{finding.points}
          </span>
        )}
        <ChevronRight className="h-4 w-4 text-ink/25 transition-transform group-hover:translate-x-0.5 group-hover:text-ink/50" />
      </div>
    </button>
  );
}

function Panel({
  title,
  hint,
  findings,
  decisions,
  onOpen,
  empty,
}: {
  title: string;
  hint: string;
  findings: Finding[];
  decisions: ReviewDecision[];
  onOpen: (f: Finding) => void;
  empty: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? findings : findings.slice(0, 6);

  return (
    <Card>
      <CardHeader
        title={title}
        hint={hint}
        action={<span className="font-mono text-[12px] text-ink/45">{findings.length}</span>}
      />
      {findings.length === 0 ? (
        <p className="px-5 py-6 text-[13px] italic text-ink/45">{empty}</p>
      ) : (
        <>
          {shown.map((f) => (
            <Row key={f.id} finding={f} decision={decisions.find((d) => d.findingId === f.id)} onOpen={onOpen} />
          ))}
          {findings.length > 6 && (
            <button
              onClick={() => setExpanded((v) => !v)}
              className="w-full border-t border-surface-edge px-5 py-2.5 text-[12.5px] font-medium text-ink/60 transition-colors hover:bg-surface-sunk hover:text-ink"
            >
              {expanded ? 'Show fewer' : `Show all ${findings.length}`}
            </button>
          )}
        </>
      )}
    </Card>
  );
}

export function CriteriaPanels({
  findings,
  decisions,
  onOpen,
}: {
  findings: Finding[];
  decisions: ReviewDecision[];
  onOpen: (f: Finding) => void;
}) {
  const risks = findings.filter((f) => f.status === 'NON_MATCH' || (f.status === 'WARNING' && f.points < 0));
  const review = findings.filter((f) => f.needsHumanReview && !risks.includes(f));
  const matches = findings.filter((f) => f.status === 'MATCH' && f.points > 0);
  const ruledOut = findings.filter((f) => f.status === 'MATCH' && f.points === 0);
  const unknown = findings.filter((f) => f.status === 'UNKNOWN');

  return (
    <div className="space-y-4">
      <Panel
        title="Non-matching and risk criteria"
        hint="Requirements that count against the bid, strongest first"
        findings={risks}
        decisions={decisions}
        onOpen={onOpen}
        empty="Nothing in this tender counts against SDS Manager."
      />

      {review.length > 0 && (
        <Panel
          title="Human review required"
          hint="The engine could not settle these on its own"
          findings={review}
          decisions={decisions}
          onOpen={onOpen}
          empty=""
        />
      )}

      {unknown.length > 0 && (
        <Panel
          title="Unknown — requires verification"
          hint="Asked for by the tender, not established in the SDS Manager reference material"
          findings={unknown}
          decisions={decisions}
          onOpen={onOpen}
          empty=""
        />
      )}

      <Panel
        title="Matching criteria"
        hint="Requirements met by an evidenced SDS Manager capability"
        findings={matches}
        decisions={decisions}
        onOpen={onOpen}
        empty="No requirement matched a known capability."
      />

      {ruledOut.length > 0 && (
        <Panel
          title="Triggers ruled out"
          hint="Phrases that look like blockers but are not, once responsibility is read"
          findings={ruledOut}
          decisions={decisions}
          onOpen={onOpen}
          empty=""
        />
      )}
    </div>
  );
}
