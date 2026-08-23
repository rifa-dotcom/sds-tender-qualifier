import type { CategoryKey, CategoryScore, Finding, Verdict } from '@/lib/types';
import type { RulesConfig } from '@/lib/config/rules';

// ---------------------------------------------------------------------------
// Layer 5. Every point in the final score is attributable to a finding, and
// every finding to a quote. The breakdown array is what the UI renders, so the
// number on screen can always be taken apart.
// ---------------------------------------------------------------------------

export interface ScoreResult {
  score: number;
  verdict: Verdict;
  confidence: number;
  primaryReason: string;
  categories: CategoryScore[];
  breakdown: Array<{ label: string; points: number; findingId?: string }>;
  flags: {
    physicalOnSiteRequirement: boolean;
    onPremiseRequirement: boolean;
    humanReviewRequired: boolean;
  };
}

const CATEGORY_LABELS: Record<CategoryKey, string> = {
  SDS_RELEVANCE: 'SDS / chemical management relevance',
  SAAS_CLOUD: 'SaaS / cloud compatibility',
  PHYSICAL_ONSITE: 'Physical / on-site vendor requirement',
  ON_PREMISE: 'On-premise / customer infrastructure',
  FUNCTIONAL_FIT: 'SDS Manager functional fit',
  COMMERCIAL: 'Commercial',
  OTHER: 'Other',
};

function relevanceBand(points: number): { score: number; classification: string } {
  if (points >= 35) return { score: 3, classification: 'HIGH — core SDS requirement' };
  if (points >= 20) return { score: 2, classification: 'RELEVANT' };
  if (points > 0) return { score: 1, classification: 'WEAK' };
  return { score: 0, classification: 'NOT RELEVANT' };
}

function riskBand(findings: Finding[]): { score: number; classification: string } {
  if (findings.some((f) => f.blocking)) return { score: 3, classification: 'BLOCKING' };
  if (findings.some((f) => f.status === 'NON_MATCH')) return { score: 2, classification: 'SIGNIFICANT' };
  if (findings.some((f) => f.needsHumanReview)) return { score: 1, classification: 'NEEDS REVIEW' };
  return { score: 0, classification: 'NONE DETECTED' };
}

export function scoreAnalysis(findings: Finding[], cfg: RulesConfig): ScoreResult {
  const breakdown: Array<{ label: string; points: number; findingId?: string }> = [];

  if (cfg.scoring.baseScore) {
    breakdown.push({ label: 'Base score', points: cfg.scoring.baseScore });
  }

  for (const f of findings) {
    if (f.points !== 0) {
      breakdown.push({
        label: `${f.criterion}${f.modality !== 'MANDATORY' && f.points < 0 ? ` (${f.modality.toLowerCase()})` : ''}`,
        points: f.points,
        findingId: f.id,
      });
    }
  }

  const raw = breakdown.reduce((sum, b) => sum + b.points, 0);
  const score = Math.max(0, Math.min(100, raw));

  // Category rollup ------------------------------------------------------
  const byCategory = new Map<CategoryKey, Finding[]>();
  for (const f of findings) {
    const list = byCategory.get(f.category) ?? [];
    list.push(f);
    byCategory.set(f.category, list);
  }

  const categories: CategoryScore[] = (Object.keys(CATEGORY_LABELS) as CategoryKey[]).map((key) => {
    const list = byCategory.get(key) ?? [];
    const positive = list.filter((f) => f.points > 0).reduce((s, f) => s + f.points, 0);
    const band = key === 'PHYSICAL_ONSITE' || key === 'ON_PREMISE' ? riskBand(list) : relevanceBand(positive);
    return {
      key,
      label: CATEGORY_LABELS[key],
      score: band.score,
      classification: band.classification,
      findingIds: list.map((f) => f.id),
    };
  }).filter((c) => c.findingIds.length > 0 || c.key === 'SDS_RELEVANCE' || c.key === 'PHYSICAL_ONSITE');

  // Flags ----------------------------------------------------------------
  const blockers = findings.filter((f) => f.blocking);
  const physicalFindings = findings.filter((f) => f.category === 'PHYSICAL_ONSITE' && f.status === 'NON_MATCH');
  const onPremFindings = findings.filter((f) => f.category === 'ON_PREMISE' && f.status === 'NON_MATCH');
  const reviewItems = findings.filter((f) => f.needsHumanReview);

  const relevancePoints = findings
    .filter((f) => (f.category === 'SDS_RELEVANCE' || f.category === 'FUNCTIONAL_FIT') && f.points > 0)
    .reduce((s, f) => s + f.points, 0);
  const relevance = relevanceBand(relevancePoints);

  // Verdict --------------------------------------------------------------
  let verdict: Verdict;
  let primaryReason: string;

  if (relevance.score < cfg.scoring.minRelevanceScore) {
    verdict = 'LOW_RELEVANCE';
    primaryReason = 'No SDS, chemical management or hazard communication requirement was found in this document.';
  } else if (blockers.length) {
    verdict = 'NON_FIT';
    const b = blockers[0];
    primaryReason = `Mandatory requirement SDS Manager cannot meet: ${b.criterion.toLowerCase()} (${b.evidence.page ? `page ${b.evidence.page}` : 'page not reliably identified'}).`;
  } else if (score >= cfg.scoring.verdictThresholds.strongMatch && !reviewItems.length && !physicalFindings.length) {
    verdict = 'STRONG_MATCH';
    primaryReason = 'Relevant SDS management requirement with no mandatory supplier on-site or on-premise obligation identified.';
  } else if (score >= cfg.scoring.verdictThresholds.partialMatch) {
    verdict = 'PARTIAL_MATCH';
    primaryReason = reviewItems.length
      ? `Relevant tender with ${reviewItems.length} item${reviewItems.length === 1 ? '' : 's'} needing a human decision before bidding.`
      : 'Relevant tender with requirements that are unclear or only partly supported.';
  } else if (score >= cfg.scoring.verdictThresholds.strongMatch) {
    verdict = 'STRONG_MATCH';
    primaryReason = 'Relevant SDS management requirement with no mandatory blocker identified.';
  } else {
    verdict = physicalFindings.length || onPremFindings.length ? 'NON_FIT' : 'PARTIAL_MATCH';
    primaryReason = physicalFindings.length || onPremFindings.length
      ? 'Negative requirements outweigh the relevant scope of this tender.'
      : 'The tender is relevant but too little of it maps to evidenced SDS Manager capability.';
  }

  // Confidence -----------------------------------------------------------
  const decisive = blockers.length ? blockers : findings.filter((f) => Math.abs(f.points) >= 10);
  const avgConfidence = decisive.length
    ? decisive.reduce((s, f) => s + f.confidence, 0) / decisive.length
    : findings.length
      ? findings.reduce((s, f) => s + f.confidence, 0) / findings.length
      : 0.4;
  const reviewPenalty = Math.min(0.25, reviewItems.length * 0.04);
  const confidence = Number(Math.max(0.3, Math.min(0.98, avgConfidence - reviewPenalty)).toFixed(2));

  return {
    score,
    verdict,
    confidence,
    primaryReason,
    categories,
    breakdown,
    flags: {
      physicalOnSiteRequirement: physicalFindings.length > 0,
      onPremiseRequirement: onPremFindings.length > 0,
      humanReviewRequired: reviewItems.length > 0,
    },
  };
}

export function verdictLabel(v: Verdict): string {
  return v === 'STRONG_MATCH' ? 'Strong match'
    : v === 'PARTIAL_MATCH' ? 'Partial match — review'
      : v === 'NON_FIT' ? 'Non-fit'
        : 'Low relevance';
}
