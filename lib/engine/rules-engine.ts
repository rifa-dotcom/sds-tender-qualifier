import type { Capability, Evidence, Finding, Segment } from '@/lib/types';
import type { RulesConfig } from '@/lib/config/rules';
import { analyzeClause, findTerms, type ClauseAnalysis } from '@/lib/engine/clause';
import { LexicalSemanticMatcher, type SemanticMatcher } from '@/lib/engine/semantic';
import { sectionWeight } from '@/lib/engine/segment';

export interface CandidateClause {
  segment: Segment;
  analysis: ClauseAnalysis;
  /** Rule ids whose triggers fired on this clause. */
  negativeRuleIds: string[];
  positiveRuleIds: string[];
  relevanceConceptIds: string[];
  semanticScore: number;
  /** Higher = more worth spending an LLM call on. */
  priority: number;
}

function toEvidence(segment: Segment, hasPages: boolean): Evidence {
  return {
    quote: segment.text,
    page: segment.page,
    pageNote: hasPages ? undefined : 'Page not reliably identified',
    section: segment.section,
    docName: segment.docName,
    context: segment.context,
    segmentId: segment.id,
  };
}

/** Layers 1 + 2: find the clauses worth reasoning about. */
export function findCandidates(
  segments: Segment[],
  cfg: RulesConfig,
  matcher: SemanticMatcher = new LexicalSemanticMatcher(),
): CandidateClause[] {
  const candidates: CandidateClause[] = [];

  for (const segment of segments) {
    const text = segment.text;

    const negativeRuleIds = cfg.negative
      .filter((r) => !r.fallback && findTerms(text, r.triggers).length > 0)
      .map((r) => r.id);

    const positiveRuleIds = cfg.positive
      .filter((r) => findTerms(text, r.triggers).length > 0)
      .map((r) => r.id);

    const semanticHits = matcher.match(text, cfg.relevance);
    const relevanceConceptIds = semanticHits.map((h) => h.conceptId);
    const semanticScore = semanticHits.length ? semanticHits[0].score : 0;

    const onSite = findTerms(text, cfg.onSiteMarkers).length > 0;
    const actorish = findTerms(text, cfg.supplierTerms).length > 0;
    const physicalish = findTerms(text, cfg.physicalActivities).length > 0;

    // A location marker plus physical work is worth analysing even when no
    // supplier is named — passive tender drafting hides the actor constantly.
    if (
      !negativeRuleIds.length && !positiveRuleIds.length && !relevanceConceptIds.length &&
      !(onSite && (actorish || physicalish))
    ) {
      continue;
    }

    const analysis = analyzeClause(text, cfg);

    // Priority drives which clauses reach the LLM when the budget is tight.
    let priority = 0;
    priority += negativeRuleIds.length * 30;
    if (analysis.physicalPresenceRequired) priority += 40;
    if (analysis.customerHostingRequired) priority += 40;
    if (analysis.modality === 'AMBIGUOUS' && negativeRuleIds.length) priority += 15;
    if (analysis.responsibleParty === 'UNKNOWN' && negativeRuleIds.length) priority += 20;
    if (analysis.isPassiveWithoutAgent && negativeRuleIds.length) priority += 20;
    priority += positiveRuleIds.length * 6;
    priority += Math.round(semanticScore * 10);
    priority = Math.round(priority * sectionWeight(segment.section));

    candidates.push({
      segment, analysis, negativeRuleIds, positiveRuleIds, relevanceConceptIds, semanticScore, priority,
    });
  }

  return candidates.sort((a, b) => b.priority - a.priority);
}

function capabilityFor(key: string | undefined, caps: Capability[]) {
  if (!key) return undefined;
  const cap = caps.find((c) => c.key === key);
  return cap ? { key: cap.key, support: cap.support, note: cap.note } : undefined;
}

/** Layer 4: apply business rules and produce findings with evidence. */
export function buildFindings(
  candidates: CandidateClause[],
  cfg: RulesConfig,
  caps: Capability[],
  hasPages: boolean,
): Finding[] {
  const findings: Finding[] = [];
  let n = 0;
  const nextId = () => `F${String(++n).padStart(3, '0')}`;

  for (const c of candidates) {
    const { segment, analysis } = c;
    const evidence = toEvidence(segment, hasPages);

    // ---- Negative / blocking rules -------------------------------------
    for (const ruleId of c.negativeRuleIds) {
      const rule = cfg.negative.find((r) => r.id === ruleId)!;

      const isOnPremRule = rule.category === 'ON_PREMISE';
      const relevantConflict = isOnPremRule
        ? analysis.customerHostingRequired
        : analysis.physicalPresenceRequired;

      // The rule's trigger fired, but the clause may not actually assign the
      // work to the supplier. This is where false positives get filtered out.
      if (!relevantConflict) {
        const why =
          analysis.responsibleParty === 'CUSTOMER'
            ? `Trigger matched, but the clause assigns the activity to the customer (${analysis.partyEvidence ?? 'customer'}).`
            : analysis.responsibleParty === 'SYSTEM'
              ? 'Trigger matched, but the subject of the clause is the software, not supplier personnel.'
              : analysis.activityKind === 'ACCESS'
                ? 'Trigger matched, but the clause describes users reaching information on their own site, not supplier attendance.'
                : analysis.remoteNegators.length
                  ? `Trigger matched, but a remote alternative is stated (${analysis.remoteNegators.join(', ')}).`
                  : 'Trigger matched, but no supplier-performed physical activity could be established.';

        // Only surface the dismissal when it was a near miss worth showing.
        if (analysis.responsibleParty === 'UNKNOWN' || analysis.modality === 'AMBIGUOUS') {
          findings.push({
            id: nextId(), ruleId: rule.id, criterion: rule.label, category: rule.category,
            status: 'WARNING', modality: analysis.modality, responsibleParty: analysis.responsibleParty,
            activity: analysis.activityTerms.join(', ') || 'not determined',
            reason: `${why} Responsibility or obligation strength is unclear, so this is not scored as a blocker.`,
            points: 0, confidence: 0.5, evidence, blocking: false,
            sources: ['KEYWORD', 'RULE'], needsHumanReview: true,
            humanReviewReason: 'Trigger phrase present but responsibility or mandatory status could not be established.',
            capability: capabilityFor(rule.category === 'ON_PREMISE' ? 'on_premise_deployment' : undefined, caps),
          });
        } else {
          findings.push({
            id: nextId(), ruleId: rule.id, criterion: `${rule.label} — ruled out`, category: rule.category,
            status: 'MATCH', modality: analysis.modality, responsibleParty: analysis.responsibleParty,
            activity: analysis.activityTerms.join(', ') || 'not determined',
            reason: why, points: 0, confidence: 0.85, evidence, blocking: false,
            sources: ['KEYWORD', 'RULE'], needsHumanReview: false,
          });
        }
        continue;
      }

      // The conflict is real. Weight it by how binding it is.
      const modalityFactor =
        analysis.modality === 'MANDATORY' ? 1 : analysis.modality === 'AMBIGUOUS' ? 0.5 : 0.15;
      const points = Math.round(rule.points * modalityFactor * analysis.partyConfidence);

      const capKey =
        rule.id === 'n_on_premise' ? 'on_premise_deployment'
          : rule.id === 'n_onsite_installation' ? 'vendor_onsite_installation'
            : rule.id === 'n_onsite_implementation' ? 'vendor_onsite_implementation'
              : rule.id === 'n_onsite_training' ? 'vendor_onsite_training'
                : rule.id === 'n_onsite_inventory' ? 'vendor_onsite_inventory'
                  : rule.id === 'n_hardware' ? 'hardware_supply'
                    : rule.id === 'n_onsite_support' ? 'onsite_support_presence'
                      : rule.id === 'n_sds_authoring_scope' ? 'sds_authoring'
                        : undefined;
      const cap = capabilityFor(capKey, caps);

      // A CONFLICTED capability must never auto-reject — the reference material
      // disagrees with itself, so a person decides.
      const capConflicted = cap?.support === 'CONFLICTED';
      const blocking =
        rule.blocking && analysis.modality === 'MANDATORY' && !capConflicted && analysis.partyConfidence >= 0.7;

      const needsReview =
        capConflicted ||
        analysis.modality === 'AMBIGUOUS' ||
        analysis.isPassiveWithoutAgent ||
        analysis.partyConfidence < 0.7;

      findings.push({
        id: nextId(), ruleId: rule.id, criterion: rule.label, category: rule.category,
        status: 'NON_MATCH', modality: analysis.modality, responsibleParty: analysis.responsibleParty,
        activity: analysis.activityTerms.join(', ') || 'physical attendance',
        reason: [
          rule.rationale,
          analysis.partyEvidence ? `Responsibility taken from "${analysis.partyEvidence}".` : null,
          analysis.modalityEvidence ? `Obligation strength taken from "${analysis.modalityEvidence}".` : null,
          ...analysis.notes,
        ].filter(Boolean).join(' '),
        points: -Math.abs(points), confidence: Number((analysis.partyConfidence * (analysis.modality === 'MANDATORY' ? 0.98 : 0.75)).toFixed(2)),
        evidence, blocking,
        sources: ['KEYWORD', 'RULE'],
        needsHumanReview: needsReview,
        humanReviewReason: capConflicted
          ? 'SDS Manager reference material contradicts itself on this capability — see the Configuration page.'
          : analysis.modality === 'AMBIGUOUS' ? 'Mandatory status could not be determined from the clause.'
            : analysis.isPassiveWithoutAgent ? 'Passive clause with no named agent; supplier responsibility is assumed, not stated.'
              : analysis.partyConfidence < 0.7 ? 'Responsible party inferred with low confidence.' : undefined,
        capability: cap,
      });
    }

    // ---- Fallback: a conflict the phrase rules did not anticipate --------
    const emittedPhysical = c.negativeRuleIds.some((id) => cfg.negative.find((r) => r.id === id)?.category === 'PHYSICAL_ONSITE');
    const emittedHosting = c.negativeRuleIds.some((id) => cfg.negative.find((r) => r.id === id)?.category === 'ON_PREMISE');

    const fallbacks: Array<[boolean, 'PHYSICAL_ONSITE' | 'ON_PREMISE', string]> = [
      [analysis.physicalPresenceRequired && !emittedPhysical, 'PHYSICAL_ONSITE', 'vendor_onsite_implementation'],
      [analysis.customerHostingRequired && !emittedHosting, 'ON_PREMISE', 'on_premise_deployment'],
    ];

    for (const [applies, category, capKey] of fallbacks) {
      if (!applies) continue;
      const rule = cfg.negative.find((r) => r.fallback && r.category === category);
      if (!rule) continue;

      const modalityFactor =
        analysis.modality === 'MANDATORY' ? 1 : analysis.modality === 'AMBIGUOUS' ? 0.5 : 0.15;

      findings.push({
        id: nextId(), ruleId: rule.id, criterion: rule.label, category,
        status: 'NON_MATCH', modality: analysis.modality, responsibleParty: analysis.responsibleParty,
        activity: analysis.activityTerms.join(', ') || 'physical attendance',
        reason: [
          rule.rationale,
          analysis.partyEvidence
            ? `Responsibility taken from "${analysis.partyEvidence}".`
            : 'No party is named; supplier responsibility is inferred from the passive construction.',
          ...analysis.notes,
        ].join(' '),
        points: -Math.abs(Math.round(rule.points * modalityFactor * analysis.partyConfidence)),
        confidence: Number((analysis.partyConfidence * 0.8).toFixed(2)),
        evidence, blocking: false,
        sources: ['SEMANTIC', 'RULE'],
        needsHumanReview: true,
        humanReviewReason: analysis.isPassiveWithoutAgent
          ? 'Passive clause with no named agent. Confirm from the responsibility matrix who is expected to do this.'
          : 'Detected by clause structure rather than a known phrase — confirm the reading before acting on it.',
        capability: capabilityFor(capKey, caps),
      });
    }

    // ---- Positive rules --------------------------------------------------
    for (const ruleId of c.positiveRuleIds) {
      const rule = cfg.positive.find((r) => r.id === ruleId)!;
      const cap = capabilityFor(rule.capability, caps);
      const unsupported = cap && (cap.support === 'NO' || cap.support === 'UNKNOWN');

      findings.push({
        id: nextId(), ruleId: rule.id, criterion: rule.label, category: rule.category,
        status: unsupported ? 'UNKNOWN' : 'MATCH',
        modality: analysis.modality, responsibleParty: analysis.responsibleParty,
        activity: rule.label,
        reason: unsupported
          ? cap!.support === 'UNKNOWN'
            ? `The tender asks for this, but no supplied reference document establishes that SDS Manager provides it. Report as Unknown / Requires Verification. ${cap!.note ?? ''}`.trim()
            : `The tender asks for this and it is outside the SDS Manager delivery model. ${cap!.note ?? ''}`.trim()
          : `Requirement matches an SDS Manager capability evidenced in the reference material.`,
        points: unsupported ? 0 : rule.points,
        confidence: 0.85, evidence, blocking: false,
        sources: ['KEYWORD', 'RULE'],
        needsHumanReview: !!unsupported,
        humanReviewReason: unsupported ? 'Capability not established in the reference material.' : undefined,
        capability: cap,
      });
    }
  }

  return dedupe(findings, cfg);
}

/**
 * Long tenders repeat themselves. Keep the strongest instance of each rule and
 * cap the total contribution so repetition cannot dominate the score.
 */
function dedupe(findings: Finding[], cfg: RulesConfig): Finding[] {
  const byRule = new Map<string, Finding[]>();
  for (const f of findings) {
    const list = byRule.get(f.ruleId) ?? [];
    list.push(f);
    byRule.set(f.ruleId, list);
  }

  const out: Finding[] = [];
  for (const [, list] of byRule) {
    list.sort((a, b) => Math.abs(b.points) - Math.abs(a.points) || b.confidence - a.confidence);
    let budget = cfg.scoring.maxPointsPerRule;
    for (const f of list) {
      const magnitude = Math.abs(f.points);
      if (magnitude > budget) {
        const sign = Math.sign(f.points);
        f.points = sign * budget;
      }
      budget = Math.max(0, budget - Math.abs(f.points));
      out.push(f);
    }
  }

  return out.sort((a, b) => {
    const rank = (f: Finding) => (f.blocking ? 0 : f.status === 'NON_MATCH' ? 1 : f.needsHumanReview ? 2 : f.status === 'MATCH' ? 3 : 4);
    return rank(a) - rank(b) || Math.abs(b.points) - Math.abs(a.points);
  });
}
