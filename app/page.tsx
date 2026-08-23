'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Download, FileJson, FileSpreadsheet, RotateCcw } from 'lucide-react';
import type { AnalysisResult, Finding, ReviewDecision, StoredAnalysis } from '@/lib/types';
import { UploadZone } from '@/components/UploadZone';
import { VerdictHeader } from '@/components/VerdictHeader';
import { CriteriaPanels } from '@/components/CriteriaPanels';
import { EvidenceDrawer } from '@/components/EvidenceDrawer';
import { CategoryPanel, ScoreBreakdownPanel, TenderOverviewPanel, WarningsPanel } from '@/components/OverviewPanels';
import { Button, Card, CardHeader, EmptyState, ErrorState } from '@/components/ui';
import { listAnalyses, loadCapabilities, loadRules, recordDecision, saveAnalysis } from '@/lib/store/local';
import { exportCsv, exportJson, exportPdf } from '@/lib/export';

export default function AnalysePage() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ title: string; body?: string } | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [stored, setStored] = useState<StoredAnalysis[]>([]);
  const [open, setOpen] = useState<Finding | null>(null);

  useEffect(() => { setStored(listAnalyses()); }, []);

  const decisions = stored.find((s) => s.result.id === result?.id)?.decisions ?? [];

  const analyze = useCallback(async (file: File) => {
    setBusy(true);
    setError(null);
    setResult(null);

    const form = new FormData();
    form.append('file', file);
    const rules = loadRules();
    const caps = loadCapabilities();
    if (rules) form.append('rules', JSON.stringify(rules));
    if (caps) form.append('capabilities', JSON.stringify(caps));

    try {
      const res = await fetch('/api/analyze', { method: 'POST', body: form });
      const data = await res.json();
      if (!res.ok) {
        setError({ title: data.error ?? 'The analysis did not complete.', body: data.hint });
        return;
      }
      setResult(data as AnalysisResult);
      setStored(saveAnalysis(data as AnalysisResult));
    } catch {
      setError({
        title: 'Could not reach the analysis service.',
        body: 'Check that the dev server is running, then try the upload again.',
      });
    } finally {
      setBusy(false);
    }
  }, []);

  const decide = (d: ReviewDecision) => {
    if (!result) return;
    setStored(recordDecision(result.id, d));
  };

  return (
    <div className="space-y-5 pb-16">
      {!result && (
        <div className="mx-auto max-w-2xl pt-4">
          <p className="eyebrow mb-2 text-center text-ink/45">Go / no-go in one pass</p>
          <h1 className="display mb-1.5 text-center text-[27px] leading-tight">
            Is this tender worth bidding?
          </h1>
          <p className="mx-auto mb-6 max-w-lg text-center text-[13.5px] leading-relaxed text-ink/60">
            Upload the document. The engine finds every clause that touches SDS or chemical management,
            works out who has to do what, and tells you whether anything in it would put an SDS Manager
            engineer on a customer site.
          </p>
          <UploadZone onAnalyze={analyze} busy={busy} />
          {error && (
            <div className="mt-4">
              <ErrorState title={error.title} body={error.body} />
            </div>
          )}
        </div>
      )}

      {!result && !busy && stored.length > 0 && (
        <div className="mx-auto max-w-2xl">
          <Card>
            <CardHeader
              title="Recent analyses"
              hint="Stored in this browser"
              action={
                <Link href="/compare" className="text-[12.5px] font-medium text-ink/60 hover:text-ink">
                  Compare all →
                </Link>
              }
            />
            <div className="divide-y divide-surface-edge">
              {stored.slice(0, 5).map((s) => (
                <button
                  key={s.result.id}
                  onClick={() => setResult(s.result)}
                  className="flex w-full items-center gap-3 px-5 py-2.5 text-left transition-colors hover:bg-surface-sunk"
                >
                  <span className="min-w-0 flex-1 truncate font-mono text-[12.5px]">{s.result.docName}</span>
                  <span className="font-mono text-[12px] tabular-nums text-ink/50">{s.result.score}</span>
                  <span
                    className="h-2 w-2 rotate-45"
                    style={{
                      background:
                        s.result.verdict === 'STRONG_MATCH' ? '#0E7C66'
                          : s.result.verdict === 'NON_FIT' ? '#C0271F'
                            : s.result.verdict === 'PARTIAL_MATCH' ? '#B8730B' : '#5B6472',
                    }}
                  />
                </button>
              ))}
            </div>
          </Card>
        </div>
      )}

      {result && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="eyebrow text-ink/45">Analysed document</p>
              <p className="truncate font-mono text-[13px]">{result.docName}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => exportPdf(result, decisions)}>
                <Download className="h-3.5 w-3.5" /> PDF
              </Button>
              <Button size="sm" variant="secondary" onClick={() => exportCsv(result, decisions)}>
                <FileSpreadsheet className="h-3.5 w-3.5" /> CSV
              </Button>
              <Button size="sm" variant="secondary" onClick={() => exportJson(result, decisions)}>
                <FileJson className="h-3.5 w-3.5" /> JSON
              </Button>
              <Button size="sm" onClick={() => { setResult(null); setError(null); }}>
                <RotateCcw className="h-3.5 w-3.5" /> New analysis
              </Button>
            </div>
          </div>

          <VerdictHeader result={result} />
          <WarningsPanel warnings={result.warnings} modeNote={result.modeNote} />
          <TenderOverviewPanel result={result} />

          <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <div className="order-2 lg:order-1">
              {result.findings.length === 0 ? (
                <Card>
                  <EmptyState
                    title="Nothing to qualify"
                    body="No clause in this document touched SDS management, chemical inventory, hosting or on-site delivery. If that seems wrong, the file may be a scan — run it through OCR and try again."
                  />
                </Card>
              ) : (
                <CriteriaPanels findings={result.findings} decisions={decisions} onOpen={setOpen} />
              )}
            </div>
            <div className="order-1 space-y-4 lg:order-2">
              <CategoryPanel result={result} />
              <ScoreBreakdownPanel result={result} />
            </div>
          </div>
        </>
      )}

      <EvidenceDrawer
        finding={open}
        decision={decisions.find((d) => d.findingId === open?.id)}
        onClose={() => setOpen(null)}
        onDecide={decide}
      />
    </div>
  );
}
