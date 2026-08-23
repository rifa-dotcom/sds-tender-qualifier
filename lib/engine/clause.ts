import type { Modality, ResponsibleParty } from '@/lib/types';
import type { RulesConfig } from '@/lib/config/rules';

// ---------------------------------------------------------------------------
// The linguistic core. Given one sentence, work out:
//   WHO is obliged, WHAT they must do, HOW BINDING it is, and whether the work
//   would actually put supplier personnel at a customer location.
//
// This is deliberately conservative: where the sentence genuinely does not say
// who is responsible, it returns UNKNOWN and asks for a human, rather than
// guessing and producing a false NON-FIT.
// ---------------------------------------------------------------------------

export type ActivityKind =
  | 'PHYSICAL_WORK'   // installing, visiting, inventorying — needs a body on site
  | 'ACCESS'          // users reaching the system; no travel implied
  | 'HOSTING'         // where the software runs
  | 'SERVICE'         // work that can be done remotely
  | 'NONE';

export interface ClauseAnalysis {
  text: string;
  responsibleParty: ResponsibleParty;
  partyConfidence: number;
  partyEvidence: string | null;
  modality: Modality;
  modalityEvidence: string | null;
  activityKind: ActivityKind;
  activityTerms: string[];
  onSiteMarkers: string[];
  remoteNegators: string[];
  isPassiveWithoutAgent: boolean;
  /** True only when the supplier would have to be physically present. */
  physicalPresenceRequired: boolean;
  /** True when the software must run on customer-controlled infrastructure. */
  customerHostingRequired: boolean;
  notes: string[];
}

const OBLIGATION_MARKERS = [
  'shall', 'must', 'will be responsible', 'is responsible', 'are responsible',
  'will provide', 'will perform', 'is required to', 'are required to',
  'is to be', 'are to be', 'should', 'may', 'can', 'skal', 'må', 'doit',
];

const PASSIVE_RE = /\b(shall|must|will|is|are|to)\s+be\s+(\w+ed|conducted|provided|performed|carried out|undertaken|delivered|installed|held|given|made)\b/i;
const AGENT_RE = /\bby\s+(the\s+)?([a-z\u00C0-\u017F'\- ]{3,40})/gi;

function lc(s: string) { return s.toLowerCase(); }

function findTerms(haystack: string, terms: string[]): string[] {
  const h = lc(haystack);
  const found: string[] = [];
  for (const t of terms) {
    const term = lc(t);
    // Word-boundary match, tolerating hyphen/space variants and possessives so
    // "customer facility" also matches "customer's facility".
    const pattern = term
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/[-\s]/g, "(?:'s|\u2019s)?[-\\s]+");
    if (new RegExp(`(^|[^a-z0-9])${pattern}([^a-z0-9]|$)`, 'i').test(h)) found.push(t);
  }
  return found;
}

/** "at the customer facility" is a place, not the party doing the work. */
function isLocativeMention(text: string, term: string): boolean {
  const re = new RegExp(
    `\\b(at|on|to|from|within|across|inside|each|every|per|the)\\s+(the\\s+)?(\\w+\\s+){0,1}${term.replace(/[-\s]/g, '[-\\s]')}\\b|` +
    `\\b${term.replace(/[-\s]/g, '[-\\s]')}(?:'s)?\\s+(site|sites|facility|facilities|premises|location|locations|building|buildings|office|offices)\\b`,
    'i',
  );
  return re.test(text);
}

function firstObligationIndex(text: string): number {
  const l = lc(text);
  let best = -1;
  for (const m of OBLIGATION_MARKERS) {
    const i = l.indexOf(` ${m} `);
    if (i >= 0 && (best === -1 || i < best)) best = i;
  }
  return best;
}

/** Resolve who carries the obligation, preferring the grammatical subject. */
function resolveParty(
  text: string,
  cfg: RulesConfig,
): { party: ResponsibleParty; confidence: number; evidence: string | null; passiveNoAgent: boolean; notes: string[] } {
  const notes: string[] = [];
  const oblIdx = firstObligationIndex(text);
  const subjectZone = oblIdx > 0 ? text.slice(0, oblIdx) : '';

  const check = (zone: string) => {
    const sup = findTerms(zone, cfg.supplierTerms);
    const cus = findTerms(zone, cfg.customerTerms).filter((t) => !isLocativeMention(zone, t));
    const sys = findTerms(zone, cfg.systemTerms);
    const tp = findTerms(zone, cfg.thirdPartyTerms);
    return { sup, cus, sys, tp };
  };

  // 1. Grammatical subject — the strongest signal available.
  if (subjectZone.trim()) {
    const { sup, cus, sys, tp } = check(subjectZone);
    if (tp.length) return { party: 'THIRD_PARTY', confidence: 0.85, evidence: tp[0], passiveNoAgent: false, notes };
    if (sup.length && !cus.length) return { party: 'SUPPLIER', confidence: 0.92, evidence: sup[0], passiveNoAgent: false, notes };
    if (cus.length && !sup.length) return { party: 'CUSTOMER', confidence: 0.92, evidence: cus[0], passiveNoAgent: false, notes };
    if (sys.length && !sup.length && !cus.length) return { party: 'SYSTEM', confidence: 0.9, evidence: sys[0], passiveNoAgent: false, notes };
    if (sup.length && cus.length) {
      notes.push('Both supplier and customer appear in the subject of the clause.');
      return { party: 'UNKNOWN', confidence: 0.4, evidence: `${sup[0]} / ${cus[0]}`, passiveNoAgent: false, notes };
    }
  }

  // 2. Passive voice with an explicit "by X" agent.
  const isPassive = PASSIVE_RE.test(text);
  const agents = Array.from(text.matchAll(AGENT_RE)).map((m) => m[0]);
  if (agents.length) {
    const agentText = agents.join(' ');
    const { sup, cus, tp } = check(agentText);
    if (sup.length) return { party: 'SUPPLIER', confidence: 0.88, evidence: agents[0].trim(), passiveNoAgent: false, notes };
    if (cus.length) return { party: 'CUSTOMER', confidence: 0.88, evidence: agents[0].trim(), passiveNoAgent: false, notes };
    if (tp.length) return { party: 'THIRD_PARTY', confidence: 0.8, evidence: agents[0].trim(), passiveNoAgent: false, notes };
  }

  // 3. Passive with no agent — in a tender, an unattributed deliverable
  //    conventionally falls to the supplier, but we say so at low confidence
  //    and hand it to a reviewer rather than treating it as settled.
  if (isPassive) {
    notes.push('Passive clause with no named agent. Supplier responsibility assumed by procurement convention only — confirm against the responsibility matrix.');
    return { party: 'SUPPLIER', confidence: 0.55, evidence: null, passiveNoAgent: true, notes };
  }

  // 4. Last resort: anyone named anywhere, excluding locative mentions.
  const whole = check(text);
  if (whole.sup.length && !whole.cus.length) return { party: 'SUPPLIER', confidence: 0.6, evidence: whole.sup[0], passiveNoAgent: false, notes };
  if (whole.cus.length && !whole.sup.length) return { party: 'CUSTOMER', confidence: 0.6, evidence: whole.cus[0], passiveNoAgent: false, notes };
  if (whole.sys.length) return { party: 'SYSTEM', confidence: 0.6, evidence: whole.sys[0], passiveNoAgent: false, notes };

  notes.push('No responsible party named in this clause.');
  return { party: 'UNKNOWN', confidence: 0.3, evidence: null, passiveNoAgent: false, notes };
}

function resolveModality(text: string, cfg: RulesConfig): { modality: Modality; evidence: string | null } {
  const opt = findTerms(text, cfg.optionalTerms);
  const man = findTerms(text, cfg.mandatoryTerms);

  // An explicit alternative ("or remote", "may be replaced by") softens a
  // "shall" — the obligation exists but the on-site form of it does not.
  const hasAlternative = /\b(or|alternatively|may be replaced|either)\b/i.test(text) &&
    /\b(remote|remotely|virtual|online|web)\b/i.test(text);

  if (opt.length && !man.length) return { modality: 'OPTIONAL', evidence: opt[0] };
  if (man.length && !opt.length) return { modality: 'MANDATORY', evidence: man[0] };
  if (man.length && opt.length) {
    if (hasAlternative) return { modality: 'OPTIONAL', evidence: `${man[0]} + stated remote alternative` };
    return { modality: 'AMBIGUOUS', evidence: `${man[0]} / ${opt[0]}` };
  }
  return { modality: 'AMBIGUOUS', evidence: null };
}

function resolveActivity(
  text: string,
  cfg: RulesConfig,
): { kind: ActivityKind; terms: string[] } {
  const physical = findTerms(text, cfg.physicalActivities);
  const access = findTerms(text, cfg.accessPhrases);
  const hosting = /\b(host|hosted|hosting|deployed on|installed on|reside on|run on)\b/i.test(text);

  // Access framing wins when the sentence is about reaching information and
  // the only "activity" verb is a providing/enabling one.
  const physicalCore = physical.filter((p) =>
    !/^(set up|setup|roll ?out)$/i.test(p));

  if (access.length && physicalCore.length === 0) return { kind: 'ACCESS', terms: access };
  if (hosting && /\b(server|infrastructure|data cent|premise|on-prem)\b/i.test(text)) {
    return { kind: 'HOSTING', terms: physical.concat('hosting') };
  }
  if (physicalCore.length) return { kind: 'PHYSICAL_WORK', terms: physicalCore };
  if (access.length) return { kind: 'ACCESS', terms: access };
  return { kind: 'NONE', terms: [] };
}

export function analyzeClause(text: string, cfg: RulesConfig): ClauseAnalysis {
  const notes: string[] = [];
  const { party, confidence, evidence, passiveNoAgent, notes: partyNotes } = resolveParty(text, cfg);
  const { modality, evidence: modEvidence } = resolveModality(text, cfg);
  const { kind, terms } = resolveActivity(text, cfg);
  const onSiteMarkers = findTerms(text, cfg.onSiteMarkers);
  const remoteNegators = findTerms(text, cfg.remoteNegators);
  notes.push(...partyNotes);

  const supplierSide = party === 'SUPPLIER' || party === 'THIRD_PARTY';

  // --- The central judgement -------------------------------------------
  // Physical presence is only required when ALL of these hold:
  //   the supplier is the one doing it, the work is physical rather than
  //   access-shaped, a location marker ties it to customer premises, and no
  //   remote alternative is offered.
  let physicalPresenceRequired =
    supplierSide &&
    kind === 'PHYSICAL_WORK' &&
    onSiteMarkers.length > 0 &&
    remoteNegators.length === 0;

  // "visit"/"be present"/"attend" carries location in the verb itself, so it
  // does not need a separate on-site marker.
  // "Physical installation" and "walk-down" already say where the work happens.
  const selfLocating =
    /\b(visit|visits|visiting|attend|attends|attending|be present|travel|walk[- ]?down|in person|in-person|face[- ]to[- ]face)\b/i.test(text) ||
    /\bphysical(?:ly)?\s+(installation|install|deployment|deploy|commissioning|commission|inventory|survey|attendance|presence|delivery|audit|count)\b/i.test(text);
  if (supplierSide && selfLocating && remoteNegators.length === 0) {
    physicalPresenceRequired = true;
  }

  if (kind === 'ACCESS' && onSiteMarkers.length) {
    notes.push('Location wording refers to where users consume the information, not to supplier attendance.');
  }
  if (remoteNegators.length && onSiteMarkers.length) {
    notes.push('An on-site expectation is stated alongside a remote alternative — treat as negotiable, not as a blocker.');
  }
  if (party === 'CUSTOMER' && onSiteMarkers.length && kind === 'PHYSICAL_WORK') {
    notes.push('The physical activity is assigned to the customer. This is compatible with the SDS Manager delivery model.');
  }

  const customerHostingRequired =
    (kind === 'HOSTING' || /\binstall(ed|ation)?\b/i.test(text)) &&
    /\b(on[-\s]?premise|on[-\s]?premises|customer'?s? (own )?(server|infrastructure|data ?cent(er|re)|environment)|internal server|our (own )?server|client infrastructure|buyer[-\s]hosted|within (the|our) (authority|organisation|organization|network))\b/i.test(text);

  return {
    text,
    responsibleParty: party,
    partyConfidence: confidence,
    partyEvidence: evidence,
    modality,
    modalityEvidence: modEvidence,
    activityKind: kind,
    activityTerms: terms,
    onSiteMarkers,
    remoteNegators,
    isPassiveWithoutAgent: passiveNoAgent,
    physicalPresenceRequired,
    customerHostingRequired,
    notes,
  };
}

export { findTerms };
