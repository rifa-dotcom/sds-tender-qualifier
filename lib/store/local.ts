'use client';

import type { AnalysisResult, Capability, ReviewDecision, StoredAnalysis } from '@/lib/types';
import type { RulesConfig } from '@/lib/config/rules';

// ---------------------------------------------------------------------------
// Persistence layer. Browser storage keeps the app deployable to Vercel with
// zero infrastructure. Every read and write goes through this module, so
// swapping in Supabase means reimplementing these functions and nothing else.
// See README for the table shapes that match.
// ---------------------------------------------------------------------------

const KEYS = {
  analyses: 'sdsq.analyses.v1',
  rules: 'sdsq.rules.v1',
  capabilities: 'sdsq.capabilities.v1',
  feedback: 'sdsq.feedback.v1',
} as const;

const MAX_STORED = 40;

function read<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false; // quota exceeded or storage disabled
  }
}

// -- Analyses ---------------------------------------------------------------

export function listAnalyses(): StoredAnalysis[] {
  return read<StoredAnalysis[]>(KEYS.analyses, []);
}

export function saveAnalysis(result: AnalysisResult): StoredAnalysis[] {
  const all = listAnalyses().filter((a) => a.result.id !== result.id);
  const next = [{ result, decisions: [] }, ...all].slice(0, MAX_STORED);
  write(KEYS.analyses, next);
  return next;
}

export function deleteAnalysis(id: string): StoredAnalysis[] {
  const next = listAnalyses().filter((a) => a.result.id !== id);
  write(KEYS.analyses, next);
  return next;
}

export function clearAnalyses(): void {
  write(KEYS.analyses, []);
}

export function recordDecision(analysisId: string, decision: ReviewDecision): StoredAnalysis[] {
  const all = listAnalyses();
  const next = all.map((a) => {
    if (a.result.id !== analysisId) return a;
    const decisions = a.decisions.filter((d) => d.findingId !== decision.findingId);
    return { ...a, decisions: [...decisions, decision] };
  });
  write(KEYS.analyses, next);

  // Feedback log: what the engine said versus what the person decided.
  const analysis = all.find((a) => a.result.id === analysisId);
  const finding = analysis?.result.findings.find((f) => f.id === decision.findingId);
  if (finding) {
    const disagreed =
      (finding.status === 'NON_MATCH' && decision.decision === 'FIT') ||
      (finding.status === 'MATCH' && decision.decision === 'NON_FIT');
    appendFeedback({
      at: decision.decidedAt,
      docName: analysis!.result.docName,
      ruleId: finding.ruleId,
      criterion: finding.criterion,
      engineSaid: finding.status,
      engineModality: finding.modality,
      engineParty: finding.responsibleParty,
      humanSaid: decision.decision,
      disagreed,
      quote: finding.evidence.quote.slice(0, 300),
      note: decision.note,
    });
  }
  return next;
}

// -- Feedback log -----------------------------------------------------------

export interface FeedbackEntry {
  at: string;
  docName: string;
  ruleId: string;
  criterion: string;
  engineSaid: string;
  engineModality: string;
  engineParty: string;
  humanSaid: string;
  disagreed: boolean;
  quote: string;
  note: string;
}

export function listFeedback(): FeedbackEntry[] {
  return read<FeedbackEntry[]>(KEYS.feedback, []);
}

function appendFeedback(entry: FeedbackEntry) {
  write(KEYS.feedback, [entry, ...listFeedback()].slice(0, 300));
}

export function clearFeedback() {
  write(KEYS.feedback, []);
}

// -- Configuration ----------------------------------------------------------

export function loadRules(): RulesConfig | null {
  return read<RulesConfig | null>(KEYS.rules, null);
}

export function saveRules(rules: RulesConfig): boolean {
  return write(KEYS.rules, rules);
}

export function resetRules() {
  if (typeof window !== 'undefined') window.localStorage.removeItem(KEYS.rules);
}

export function loadCapabilities(): Capability[] | null {
  return read<Capability[] | null>(KEYS.capabilities, null);
}

export function saveCapabilities(caps: Capability[]): boolean {
  return write(KEYS.capabilities, caps);
}

export function resetCapabilities() {
  if (typeof window !== 'undefined') window.localStorage.removeItem(KEYS.capabilities);
}
