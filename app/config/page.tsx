'use client';

import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { Plus, X } from 'lucide-react';
import type { Capability, CapabilitySupport } from '@/lib/types';
import { DEFAULT_RULES, type RulesConfig } from '@/lib/config/rules';
import { DEFAULT_CAPABILITIES, REFERENCE_DATA_NOTES } from '@/lib/config/capabilities';
import {
  clearFeedback, listFeedback, loadCapabilities, loadRules,
  resetCapabilities, resetRules, saveCapabilities, saveRules, type FeedbackEntry,
} from '@/lib/store/local';
import { Badge, Button, Card, CardHeader, Field, inputClass } from '@/components/ui';

type Tab = 'scoring' | 'criteria' | 'language' | 'capabilities' | 'feedback';

const TABS: Array<[Tab, string]> = [
  ['scoring', 'Scoring'],
  ['criteria', 'Criteria'],
  ['language', 'Mandatory language'],
  ['capabilities', 'Capability matrix'],
  ['feedback', 'Reviewer feedback'],
];

const SUPPORT_OPTIONS: CapabilitySupport[] = ['YES', 'PARTIAL', 'NO', 'UNKNOWN', 'CONFLICTED'];

const SUPPORT_TONE: Record<CapabilitySupport, 'fit' | 'review' | 'nonfit' | 'low'> = {
  YES: 'fit', PARTIAL: 'review', NO: 'nonfit', UNKNOWN: 'low', CONFLICTED: 'review',
};

function TermList({ terms, onChange }: { terms: string[]; onChange: (t: string[]) => void }) {
  const [draft, setDraft] = useState('');
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {terms.map((t) => (
          <span key={t} className="inline-flex items-center gap-1 rounded border border-surface-edge bg-surface-sunk px-1.5 py-0.5 font-mono text-[11px]">
            {t}
            <button
              onClick={() => onChange(terms.filter((x) => x !== t))}
              className="text-ink/35 hover:text-verdict-nonfit"
              aria-label={`Remove ${t}`}
            >
              <X className="h-2.5 w-2.5" />
            </button>
          </span>
        ))}
        {terms.length === 0 && <span className="text-[12px] italic text-ink/40">No terms — this rule will never fire on keywords.</span>}
      </div>
      <div className="mt-2 flex gap-1.5">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && draft.trim()) {
              onChange([...terms, draft.trim().toLowerCase()]);
              setDraft('');
            }
          }}
          placeholder="Add a phrase, then press Enter"
          className={clsx(inputClass, 'h-8 py-1 font-mono text-[12px]')}
        />
        <Button
          size="sm"
          variant="secondary"
          onClick={() => { if (draft.trim()) { onChange([...terms, draft.trim().toLowerCase()]); setDraft(''); } }}
        >
          <Plus className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

export default function ConfigPage() {
  const [tab, setTab] = useState<Tab>('scoring');
  const [rules, setRules] = useState<RulesConfig>(DEFAULT_RULES);
  const [caps, setCaps] = useState<Capability[]>(DEFAULT_CAPABILITIES);
  const [feedback, setFeedback] = useState<FeedbackEntry[]>([]);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    setRules(loadRules() ?? DEFAULT_RULES);
    setCaps(loadCapabilities() ?? DEFAULT_CAPABILITIES);
    setFeedback(listFeedback());
  }, []);

  const persist = (nextRules = rules, nextCaps = caps) => {
    const okA = saveRules(nextRules);
    const okB = saveCapabilities(nextCaps);
    setStatus(okA && okB
      ? 'Saved. The next analysis will use these settings.'
      : 'Could not save — this browser is blocking storage. Settings apply to this session only.');
    setTimeout(() => setStatus(null), 4000);
  };

  const resetAll = () => {
    resetRules(); resetCapabilities();
    setRules(DEFAULT_RULES); setCaps(DEFAULT_CAPABILITIES);
    setStatus('Reset to the defaults shipped with the app.');
    setTimeout(() => setStatus(null), 4000);
  };

  return (
    <div className="space-y-4 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow text-ink/45">Rules version {rules.version}</p>
          <h1 className="display text-[22px]">Configuration</h1>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={resetAll}>Reset to defaults</Button>
          <Button size="sm" onClick={() => persist()}>Save changes</Button>
        </div>
      </div>

      {status && (
        <p className="rounded-md border border-surface-edge bg-white px-3.5 py-2 text-[12.5px] text-ink/70">{status}</p>
      )}

      <div className="flex flex-wrap gap-1 border-b border-surface-edge">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={clsx(
              'relative px-3 py-2 text-[13px] font-medium transition-colors',
              tab === key ? 'text-ink' : 'text-ink/50 hover:text-ink/75',
            )}
          >
            {label}
            {tab === key && <span className="absolute inset-x-2 -bottom-px h-0.5 bg-amber-brand" />}
          </button>
        ))}
      </div>

      {/* Scoring ---------------------------------------------------------- */}
      {tab === 'scoring' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="Verdict thresholds" hint="Where one verdict becomes the next" />
            <div className="space-y-4 px-5 py-4">
              <Field label="Strong match at or above" hint="A score this high with no blockers and no open review items">
                <input
                  type="number" min={0} max={100} className={inputClass}
                  value={rules.scoring.verdictThresholds.strongMatch}
                  onChange={(e) => setRules({ ...rules, scoring: { ...rules.scoring, verdictThresholds: { ...rules.scoring.verdictThresholds, strongMatch: Number(e.target.value) } } })}
                />
              </Field>
              <Field label="Partial match at or above" hint="Below this, negative findings decide the verdict">
                <input
                  type="number" min={0} max={100} className={inputClass}
                  value={rules.scoring.verdictThresholds.partialMatch}
                  onChange={(e) => setRules({ ...rules, scoring: { ...rules.scoring, verdictThresholds: { ...rules.scoring.verdictThresholds, partialMatch: Number(e.target.value) } } })}
                />
              </Field>
              <Field label="Maximum points per rule" hint="Stops a long tender inflating its score by repeating itself">
                <input
                  type="number" min={5} max={200} className={inputClass}
                  value={rules.scoring.maxPointsPerRule}
                  onChange={(e) => setRules({ ...rules, scoring: { ...rules.scoring, maxPointsPerRule: Number(e.target.value) } })}
                />
              </Field>
              <Field label="Minimum relevance to score at all" hint="0–3. Below this the tender is marked low relevance whatever else it says">
                <input
                  type="number" min={0} max={3} className={inputClass}
                  value={rules.scoring.minRelevanceScore}
                  onChange={(e) => setRules({ ...rules, scoring: { ...rules.scoring, minRelevanceScore: Number(e.target.value) } })}
                />
              </Field>
            </div>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader title="Positive criteria" hint="Points added when the tender asks for something we do" />
              <div className="max-h-80 divide-y divide-surface-edge overflow-y-auto scrollbar-slim">
                {rules.positive.map((r, i) => (
                  <div key={r.id} className="flex items-center gap-3 px-5 py-2">
                    <span className="min-w-0 flex-1 truncate text-[13px]">{r.label}</span>
                    <input
                      type="number" className="w-16 rounded border border-surface-edge px-2 py-1 text-right font-mono text-[12px]"
                      value={r.points}
                      onChange={(e) => {
                        const next = [...rules.positive];
                        next[i] = { ...r, points: Number(e.target.value) };
                        setRules({ ...rules, positive: next });
                      }}
                    />
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <CardHeader title="Negative criteria" hint="Points removed, and whether the rule can block a bid on its own" />
              <div className="max-h-80 divide-y divide-surface-edge overflow-y-auto scrollbar-slim">
                {rules.negative.map((r, i) => (
                  <div key={r.id} className="flex items-center gap-3 px-5 py-2">
                    <span className="min-w-0 flex-1 truncate text-[13px]">{r.label}</span>
                    <label className="flex shrink-0 items-center gap-1.5 text-[11.5px] text-ink/60">
                      <input
                        type="checkbox" checked={r.blocking}
                        onChange={(e) => {
                          const next = [...rules.negative];
                          next[i] = { ...r, blocking: e.target.checked };
                          setRules({ ...rules, negative: next });
                        }}
                      />
                      blocks
                    </label>
                    <input
                      type="number" className="w-16 rounded border border-surface-edge px-2 py-1 text-right font-mono text-[12px]"
                      value={r.points}
                      onChange={(e) => {
                        const next = [...rules.negative];
                        next[i] = { ...r, points: Number(e.target.value) };
                        setRules({ ...rules, negative: next });
                      }}
                    />
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* Criteria phrases -------------------------------------------------- */}
      {tab === 'criteria' && (
        <div className="space-y-4">
          <Card>
            <CardHeader title="Negative criteria phrases" hint="What has to appear for each rule to be considered. Fallback rules fire on clause structure instead and have no phrases." />
            <div className="divide-y divide-surface-edge">
              {rules.negative.map((r, i) => (
                <div key={r.id} className="px-5 py-3.5">
                  <div className="mb-2 flex items-center gap-2">
                    <span className="text-[13px] font-medium">{r.label}</span>
                    {r.fallback && <Badge tone="neutral">structural</Badge>}
                    {r.blocking && <Badge tone="nonfit">can block</Badge>}
                  </div>
                  <TermList
                    terms={r.triggers}
                    onChange={(t) => {
                      const next = [...rules.negative];
                      next[i] = { ...r, triggers: t };
                      setRules({ ...rules, negative: next });
                    }}
                  />
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="Positive criteria phrases" hint="Concepts that mark a tender as relevant to what we sell" />
            <div className="divide-y divide-surface-edge">
              {rules.positive.map((r, i) => (
                <div key={r.id} className="px-5 py-3.5">
                  <p className="mb-2 text-[13px] font-medium">{r.label}</p>
                  <TermList
                    terms={r.triggers}
                    onChange={(t) => {
                      const next = [...rules.positive];
                      next[i] = { ...r, triggers: t };
                      setRules({ ...rules, positive: next });
                    }}
                  />
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* Language ---------------------------------------------------------- */}
      {tab === 'language' && (
        <div className="grid gap-4 lg:grid-cols-2">
          {([
            ['Mandatory language', 'mandatoryTerms', 'Wording that makes a requirement binding'],
            ['Optional language', 'optionalTerms', 'Wording that makes a requirement negotiable'],
            ['Supplier terms', 'supplierTerms', 'Words that mean us, when they appear as the subject'],
            ['Customer terms', 'customerTerms', 'Words that mean the buyer doing the work themselves'],
            ['System terms', 'systemTerms', 'Subjects that mean the software, not a person who travels'],
            ['On-site markers', 'onSiteMarkers', 'Wording that ties an activity to a physical location'],
            ['Remote alternatives', 'remoteNegators', 'Wording that removes the need to be there in person'],
            ['Physical activities', 'physicalActivities', 'Work that needs a body on site if the supplier does it'],
            ['Access phrases', 'accessPhrases', 'Wording that means reading information, not attending'],
          ] as Array<[string, keyof RulesConfig, string]>).map(([label, key, hint]) => (
            <Card key={key as string}>
              <CardHeader title={label} hint={hint} />
              <div className="px-5 py-4">
                <TermList
                  terms={rules[key] as string[]}
                  onChange={(t) => setRules({ ...rules, [key]: t } as RulesConfig)}
                />
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Capabilities ------------------------------------------------------ */}
      {tab === 'capabilities' && (
        <div className="space-y-4">
          <div className="rounded-lg border border-verdict-review/30 bg-verdict-reviewbg px-4 py-3">
            <p className="eyebrow text-verdict-review">Read before editing</p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-ink/75">
              A capability is only set to <strong>Supported</strong> where one of the supplied reference documents says so.
              Where the files are silent it stays <strong>Unknown</strong>, and the engine reports
              &ldquo;requires verification&rdquo; rather than claiming we can do it. Marking something supported without a
              source is how an unbacked claim ends up in a bid.
            </p>
          </div>

          <Card>
            <CardHeader
              title="Inconsistencies found in the reference material"
              hint="Resolve these before quoting any of these figures into a submission"
            />
            <ul className="divide-y divide-surface-edge">
              {REFERENCE_DATA_NOTES.map((n, i) => (
                <li key={i} className="flex gap-2.5 px-5 py-2.5 text-[12.5px] leading-relaxed text-ink/75">
                  <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rotate-45 bg-amber-deep" />
                  {n}
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <CardHeader title="Capability matrix" hint={`${caps.length} capabilities · each carries its source`} />
            <div className="scrollbar-slim overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-[13px]">
                <thead className="border-b border-surface-edge bg-surface-sunk">
                  <tr>
                    <th className="px-4 py-2.5 text-left"><span className="eyebrow text-ink/45">Capability</span></th>
                    <th className="px-4 py-2.5 text-left"><span className="eyebrow text-ink/45">Support</span></th>
                    <th className="px-4 py-2.5 text-left"><span className="eyebrow text-ink/45">Evidence source</span></th>
                  </tr>
                </thead>
                <tbody>
                  {caps.map((c, i) => (
                    <tr key={c.key} className="border-b border-surface-edge align-top last:border-0">
                      <td className="px-4 py-2.5">
                        <p className="font-medium">{c.label}</p>
                        {c.note && <p className="mt-0.5 max-w-md text-[11.5px] leading-relaxed text-ink/55">{c.note}</p>}
                      </td>
                      <td className="px-4 py-2.5">
                        <select
                          value={c.support}
                          onChange={(e) => {
                            const next = [...caps];
                            next[i] = { ...c, support: e.target.value as CapabilitySupport };
                            setCaps(next);
                          }}
                          className="rounded border border-surface-edge bg-white px-2 py-1 text-[12px]"
                        >
                          {SUPPORT_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                        <div className="mt-1"><Badge tone={SUPPORT_TONE[c.support]}>{c.support.toLowerCase()}</Badge></div>
                      </td>
                      <td className="max-w-xs px-4 py-2.5 font-mono text-[11px] leading-relaxed text-ink/60">
                        {c.evidenceSource}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* Feedback ---------------------------------------------------------- */}
      {tab === 'feedback' && (
        <Card>
          <CardHeader
            title="Reviewer feedback log"
            hint="What the engine said, against what a person decided. Nothing here changes the rules automatically."
            action={
              feedback.length > 0 ? (
                <Button size="sm" variant="ghost" onClick={() => { clearFeedback(); setFeedback([]); }}>Clear log</Button>
              ) : undefined
            }
          />
          {feedback.length === 0 ? (
            <p className="px-5 py-8 text-center text-[13px] italic text-ink/45">
              No decisions recorded yet. Open any finding&rsquo;s evidence and mark it fit or non-fit.
            </p>
          ) : (
            <div className="divide-y divide-surface-edge">
              {feedback.map((f, i) => (
                <div key={i} className={clsx('px-5 py-3', f.disagreed && 'bg-verdict-reviewbg/50')}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13px] font-medium">{f.criterion}</span>
                    <Badge tone="neutral">engine: {f.engineSaid.toLowerCase()}</Badge>
                    <Badge tone={f.humanSaid === 'FIT' ? 'fit' : f.humanSaid === 'NON_FIT' ? 'nonfit' : 'review'}>
                      reviewer: {f.humanSaid.replace('_', '-').toLowerCase()}
                    </Badge>
                    {f.disagreed && <Badge tone="review">disagreement — candidate rule change</Badge>}
                  </div>
                  <p className="evidence mt-1.5 line-clamp-2 border-l-2 border-surface-edge pl-2.5 text-ink/60">{f.quote}</p>
                  {f.note && <p className="mt-1.5 text-[12.5px] text-ink/70">Note: {f.note}</p>}
                  <p className="mt-1 font-mono text-[11px] text-ink/40">
                    {f.docName} · rule {f.ruleId} · {new Date(f.at).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
