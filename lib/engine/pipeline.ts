import type { AnalysisResult, Capability, Finding } from '@/lib/types';
import { DEFAULT_RULES, type RulesConfig } from '@/lib/config/rules';
import { DEFAULT_CAPABILITIES } from '@/lib/config/capabilities';
import { segmentDocument, type ExtractedDoc } from '@/lib/engine/segment';
import { findCandidates, buildFindings, type CandidateClause } from '@/lib/engine/rules-engine';
import { scoreAnalysis, verdictLabel } from '@/lib/engine/scoring';
import { extractOverview, mergeOverview } from '@/lib/engine/overview';
import { LlmAnalyzer, llmAvailable, type LlmClauseVerdict } from '@/lib/engine/llm';
import { LexicalSemanticMatcher } from '@/lib/engine/semantic';

export interface PipelineOptions {
  rules?: RulesConfig;
  capabilities?: Capability[];
  maxLlmClauses?: number;
  forceDeterministic?: boolean;
}

/**
 * Fold the model's reading into the deterministic findings.
 *
 * Agreement raises confidence. Disagreement never silently flips a verdict —
 * it downgrades the blocker and routes the item to a human, because the two
 * layers disagreeing is exactly the signal that a person should look.
 */
function reconcile(
  findings: Finding[],
  candidates: CandidateClause[],
  verdicts: LlmClauseVerdict[],
): Finding[] {
  const bySegment = new Map(verdicts.map((v) => [v.segmentId, v]));
  const candidateBySegment = new Map(candidates.map((c) => [c.segment.id, c]));

  return findings.map((f) => {
    const v = bySegment.get(f.evidence.segmentId);
    if (!v) return f;
    const c = candidateBySegment.get(f.evidence.segmentId);
    if (!c) return f;

    const next: Finding = { ...f, sources: [...f.sources, 'LLM'] };
    const isRisk = f.category === 'PHYSICAL_ONSITE' || f.category === 'ON_PREMISE';
    if (!isRisk) {
      next.confidence = Number(Math.min(0.98, (f.confidence + v.confidence) / 2 + 0.05).toFixed(2));
      return next;
    }

    const modelSaysConflict = f.category === 'ON_PREMISE' ? v.customerHostingRequired : v.physicalPresenceRequired;
    const rulesSayConflict = f.status === 'NON_MATCH';
    const partyAgrees = v.responsibleParty === f.responsibleParty;
    const modalityAgrees = v.mandatory === f.modality;

    if (modelSaysConflict === rulesSayConflict && partyAgrees && modalityAgrees) {
      next.confidence = Number(Math.min(0.98, (f.confidence + v.confidence) / 2 + 0.08).toFixed(2));
      next.reason = `${f.reason} Model agrees: ${v.reason}`;
      return next;
    }

    // Disagreement.
    const disagreements: string[] = [];
    if (modelSaysConflict !== rulesSayConflict) {
      disagreements.push(
        modelSaysConflict
          ? 'the model reads this as requiring supplier attendance while the rules did not'
          : 'the model reads this as not requiring supplier attendance while the rules flagged it',
      );
    }
    if (!partyAgrees) disagreements.push(`responsible party (rules: ${f.responsibleParty}, model: ${v.responsibleParty})`);
    if (!modalityAgrees) disagreements.push(`obligation strength (rules: ${f.modality}, model: ${v.mandatory})`);

    next.needsHumanReview = true;
    next.humanReviewReason = `Layers disagree on ${disagreements.join('; ')}.`;
    next.reason = `${f.reason} Model reading: ${v.reason}`;
    next.confidence = Number(Math.max(0.35, Math.min(f.confidence, v.confidence) - 0.1).toFixed(2));

    // A contested blocker stops being automatic, but the points stay so the
    // score still reflects the risk.
    if (next.blocking && !modelSaysConflict) {
      next.blocking = false;
      next.reason += ' Blocking status withdrawn pending human confirmation.';
    }
    // The model finding a conflict the rules missed adds a warning, not a
    // silent rejection — the rules engine is the system of record for blocking.
    if (!rulesSayConflict && modelSaysConflict) {
      next.status = 'WARNING';
    }

    return next;
  });
}

export async function runPipeline(
  doc: ExtractedDoc,
  options: PipelineOptions = {},
): Promise<AnalysisResult> {
  const rules = options.rules ?? DEFAULT_RULES;
  const caps = options.capabilities ?? DEFAULT_CAPABILITIES;
  const warnings: string[] = [];
  const hasPages = doc.pages !== null && doc.pages.length > 0;

  // Layer 0 — locate every sentence.
  const segments = segmentDocument(doc);
  if (!segments.length) {
    warnings.push('No readable text was extracted. If this is a scanned PDF it needs OCR before it can be analysed.');
  }
  if (!hasPages) {
    warnings.push('This format carries no page structure, so evidence is reported without page numbers.');
  }

  // Layers 1 + 2 — narrow to clauses worth reasoning about.
  const candidates = findCandidates(segments, rules, new LexicalSemanticMatcher());

  // Layer 4 — deterministic rules produce the first set of findings.
  let findings = buildFindings(candidates, rules, caps, hasPages);

  // Layer 3 — the model reads the highest-priority candidates in context.
  const useLlm = llmAvailable() && !options.forceDeterministic;
  let llmAnalyzed = 0;
  let overview = extractOverview(doc.text, doc.docName);

  if (useLlm) {
    const budget = options.maxLlmClauses ?? Number(process.env.MAX_LLM_CLAUSES ?? 90);
    const forLlm = candidates.slice(0, budget);
    const analyzer = new LlmAnalyzer(process.env.ANTHROPIC_API_KEY!);

    const [verdicts, llmOverview] = await Promise.all([
      analyzer.analyzeClauses(forLlm),
      analyzer.extractOverview(doc.pages ? doc.pages.slice(0, 4).join('\n') : doc.text, doc.docName),
    ]);

    llmAnalyzed = verdicts.length;
    findings = reconcile(findings, candidates, verdicts);
    overview = mergeOverview(overview, llmOverview);

    if (candidates.length > forLlm.length) {
      warnings.push(`${candidates.length - forLlm.length} lower-priority clauses were scored by rules only, to stay within the analysis budget. Raise MAX_LLM_CLAUSES to include them.`);
    }
    if (!verdicts.length && forLlm.length) {
      warnings.push('The model layer returned nothing usable. This analysis is rules-only — treat the confidence figure with caution.');
    }
  } else {
    warnings.push('Running without the model layer. Responsibility and obligation strength are inferred from clause structure alone, so ambiguous wording is more likely to need a human.');
  }

  // Layer 5 — score and decide.
  const scored = scoreAnalysis(findings, rules);

  let recommendation = buildRecommendation(scored.verdict, scored.score, findings, overview.buyer);
  if (useLlm) {
    const analyzer = new LlmAnalyzer(process.env.ANTHROPIC_API_KEY!);
    const written = await analyzer.writeRecommendation(
      [
        `Verdict: ${verdictLabel(scored.verdict)} (score ${scored.score}/100)`,
        `Buyer: ${overview.buyer}`,
        `Blockers: ${findings.filter((f) => f.blocking).map((f) => `${f.criterion} — "${f.evidence.quote.slice(0, 160)}"`).join(' | ') || 'none'}`,
        `Top matches: ${findings.filter((f) => f.points > 0).slice(0, 4).map((f) => f.criterion).join(', ') || 'none'}`,
        `Human review items: ${findings.filter((f) => f.needsHumanReview).map((f) => f.humanReviewReason).slice(0, 4).join(' | ') || 'none'}`,
      ].join('\n'),
    );
    if (written) recommendation = written;
  }

  return {
    id: `A-${Date.now().toString(36).toUpperCase()}`,
    docName: doc.docName,
    analyzedAt: new Date().toISOString(),
    mode: useLlm && llmAnalyzed > 0 ? 'FULL' : 'DETERMINISTIC',
    modeNote: useLlm && llmAnalyzed > 0
      ? `Keyword, semantic, model and rule layers all ran. ${llmAnalyzed} clauses read in context.`
      : 'Keyword, semantic and rule layers ran. No model layer.',
    verdict: scored.verdict,
    score: scored.score,
    confidence: scored.confidence,
    primaryReason: scored.primaryReason,
    recommendation,
    overview,
    categories: scored.categories,
    findings,
    flags: scored.flags,
    stats: {
      pages: doc.pages ? doc.pages.length : null,
      characters: doc.text.length,
      segments: segments.length,
      candidateClauses: candidates.length,
      llmClausesAnalyzed: llmAnalyzed,
    },
    scoreBreakdown: scored.breakdown,
    warnings,
  };
}

function buildRecommendation(
  verdict: AnalysisResult['verdict'],
  score: number,
  findings: Finding[],
  buyer: string,
): string {
  const uniqueBy = <T,>(items: T[], key: (t: T) => string): T[] => {
    const seen = new Set<string>();
    return items.filter((i) => (seen.has(key(i)) ? false : (seen.add(key(i)), true)));
  };

  const blockers = uniqueBy(findings.filter((f) => f.blocking), (f) => f.ruleId);
  const reviews = uniqueBy(findings.filter((f) => f.needsHumanReview), (f) => f.ruleId);
  const matches = uniqueBy(findings.filter((f) => f.points > 0), (f) => f.ruleId);
  const who = buyer && buyer !== 'Not identified' ? buyer : 'this buyer';

  if (verdict === 'NON_FIT') {
    return blockers.length
      ? `Do not bid. The tender is relevant to SDS management, but ${blockers.map((b) => b.criterion.toLowerCase()).join(' and ')} ${blockers.length === 1 ? 'is' : 'are'} written as a mandatory supplier obligation. That conflicts with the remote-only delivery model. If ${who} will accept remote delivery, the position changes — worth one clarification question before dropping it.`
      : `Do not bid without clarification. Negative requirements outweigh the parts of this tender SDS Manager can serve.`;
  }
  if (verdict === 'LOW_RELEVANCE') {
    return `Skip. Nothing in this document asks for SDS, chemical inventory or hazard communication capability.`;
  }
  if (verdict === 'STRONG_MATCH') {
    return `Bid. Scored ${score}/100 on ${matches.length} matched requirement${matches.length === 1 ? '' : 's'}${matches.length ? ` including ${matches.slice(0, 3).map((f) => f.criterion.toLowerCase()).join(', ')}` : ''}. No mandatory supplier on-site attendance or customer-hosted deployment was found.`;
  }
  return `Review before deciding. Scored ${score}/100 with ${reviews.length} item${reviews.length === 1 ? '' : 's'} a person needs to settle${reviews.length ? `: ${reviews.slice(0, 2).map((r) => r.criterion.toLowerCase()).join('; ')}` : ''}. The underlying scope is relevant, so the question is whether the unclear requirements can be met remotely.`;
}
