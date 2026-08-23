import type { ConceptGroup } from '@/lib/config/rules';

// ---------------------------------------------------------------------------
// Layer 2. Catches requirements that mean the right thing without using the
// expected words — "hazard communication documentation management" should reach
// the SDS concept even though it never says SDS.
//
// This runs entirely offline so the app stays useful without an API key. It is
// a bag-of-stems similarity over expanded concept vocabularies, not an
// embedding model. Swap in embeddings by implementing SemanticMatcher and
// passing it to the pipeline — nothing else needs to change.
// ---------------------------------------------------------------------------

export interface SemanticHit {
  conceptId: string;
  conceptLabel: string;
  score: number;
  matchedTokens: string[];
}

export interface SemanticMatcher {
  match(text: string, concepts: ConceptGroup[]): SemanticHit[];
}

const STOPWORDS = new Set([
  'the', 'a', 'an', 'of', 'and', 'or', 'for', 'to', 'in', 'on', 'at', 'by',
  'with', 'shall', 'must', 'be', 'is', 'are', 'will', 'all', 'any', 'from',
  'that', 'this', 'as', 'its', 'their', 'our', 'we', 'it', 'each', 'per',
]);

/** Crude but predictable suffix stripper — enough to align plurals and -ing. */
export function stem(token: string): string {
  let t = token.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (t.length <= 3) return t;
  for (const suf of ['ational', 'ization', 'isation', 'ements', 'ement', 'ings', 'ing', 'ies', 'ied', 'ers', 'er', 'ed', 'es', 's']) {
    if (t.endsWith(suf) && t.length - suf.length >= 3) {
      t = t.slice(0, -suf.length);
      break;
    }
  }
  return t;
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t))
    .map(stem);
}

/**
 * Extra vocabulary that points at a concept without naming it. Kept next to the
 * matcher rather than in the rules file because it is matcher implementation
 * detail, not a business rule.
 */
const CONCEPT_EXPANSION: Record<string, string[]> = {
  sds_core: [
    'hazard communication documentation', 'substance data sheet', 'product safety sheet',
    'chemical documentation', 'safety documentation', 'datasheet management',
    'hazard information sheet', 'material safety documentation', 'coshh sheet',
  ],
  chemical_mgmt: [
    'substance register', 'hazardous goods register', 'chemical register',
    'controlled substance list', 'chemical approval', 'substance tracking',
    'hazard classification', 'chemical usage records', 'dangerous substance',
  ],
  ehs_software: [
    'environmental health and safety platform', 'workplace safety system',
    'compliance management software', 'occupational hygiene system',
  ],
};

export class LexicalSemanticMatcher implements SemanticMatcher {
  private threshold: number;

  constructor(threshold = 0.34) {
    this.threshold = threshold;
  }

  match(text: string, concepts: ConceptGroup[]): SemanticHit[] {
    const textTokens = new Set(tokenize(text));
    if (!textTokens.size) return [];
    const hits: SemanticHit[] = [];

    for (const concept of concepts) {
      const phrases = [
        ...concept.terms,
        ...(concept.related ?? []),
        ...(CONCEPT_EXPANSION[concept.id] ?? []),
      ];

      let best = 0;
      let bestTokens: string[] = [];

      for (const phrase of phrases) {
        const pTokens = tokenize(phrase);
        if (!pTokens.length) continue;
        const overlap = pTokens.filter((t) => textTokens.has(t));
        if (!overlap.length) continue;
        // Coverage of the concept phrase, mildly rewarded for longer phrases.
        const coverage = overlap.length / pTokens.length;
        const lengthBonus = Math.min(pTokens.length, 4) / 8;
        const score = Math.min(1, coverage * (0.8 + lengthBonus));
        if (score > best) {
          best = score;
          bestTokens = overlap;
        }
      }

      if (best >= this.threshold) {
        hits.push({
          conceptId: concept.id,
          conceptLabel: concept.label,
          score: Number(best.toFixed(3)),
          matchedTokens: bestTokens,
        });
      }
    }

    return hits.sort((a, b) => b.score - a.score);
  }
}
