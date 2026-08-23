import type { TenderOverview } from '@/lib/types';

// ---------------------------------------------------------------------------
// Pattern-based overview extraction. Used on its own in deterministic mode, and
// as the floor under the LLM extraction in full mode.
//
// The one rule: if the pattern does not match, the field stays "Not identified".
// ---------------------------------------------------------------------------

export const NOT_IDENTIFIED = 'Not identified';

export function emptyOverview(): TenderOverview {
  return {
    buyer: NOT_IDENTIFIED, title: NOT_IDENTIFIED, reference: NOT_IDENTIFIED,
    country: NOT_IDENTIFIED, deadline: NOT_IDENTIFIED, estimatedValue: NOT_IDENTIFIED,
    contractDuration: NOT_IDENTIFIED, procurementType: NOT_IDENTIFIED,
    category: NOT_IDENTIFIED, submissionMethod: NOT_IDENTIFIED,
  };
}

const COUNTRY_HINTS: Array<[RegExp, string]> = [
  [/\b(united kingdom|england|scotland|wales|hmrc|nhs|\bltd\b|contracts finder|find a tender)\b/i, 'United Kingdom'],
  [/\b(norge|norsk|kommune|doffin|org\.?\s?nr|NOK|eks\.\s?mva)\b/i, 'Norway'],
  [/\b(sverige|kommun|SEK|upphandling)\b/i, 'Sweden'],
  [/\b(danmark|kommune|DKK|udbud)\b/i, 'Denmark'],
  [/\b(france|français|française|marché public|TVA|SIRET)\b/i, 'France'],
  [/\b(deutschland|GmbH|Vergabe|Ausschreibung)\b/i, 'Germany'],
  [/\b(nederland|gemeente|BTW|aanbesteding)\b/i, 'Netherlands'],
  [/\b(state of \w+|department of health|OSHA|EIN|solicitation|RFQ|IDOA|USD)\b/i, 'United States'],
  [/\b(canada|province of|CAD|WHMIS)\b/i, 'Canada'],
  [/\b(australia|austender|ABN|AUD)\b/i, 'Australia'],
];

function firstMatch(text: string, patterns: RegExp[], opts: { needsDigit?: boolean } = {}): string | null {
  for (const re of patterns) {
    const m = text.match(re);
    if (!m) continue;
    const value = (m[1] ?? m[0]).trim().replace(/\s+/g, ' ').replace(/[.,;:]+$/, '');
    if (value.length < 2 || value.length > 160) continue;
    // Dates and money must contain a number, or we have caught a stray label.
    if (opts.needsDigit && !/\d/.test(value)) continue;
    return value;
  }
  return null;
}

export function extractOverview(text: string, docName: string): TenderOverview {
  const head = text.slice(0, 20000);
  const o = emptyOverview();

  o.reference = firstMatch(head, [
    /\b(?:solicitation|tender|contract|reference|ref|event|rfq|rfp|itt)\b\s*(?:no\.?|number|id|#)?\s*[:#]\s*([A-Z0-9][A-Z0-9\-_/.]{3,30})/i,
    /\b(?:solicitation|rfq|rfp|itt)\s+(?:no\.?|number|#)\s*([A-Z0-9][A-Z0-9\-_/.]{3,30})/i,
    /\b(\d{7,12})\b(?=[^\n]{0,40}(?:solicitation|tender|event))/i,
  ]) ?? NOT_IDENTIFIED;

  o.buyer = firstMatch(head, [
    /\b(?:issued by|buyer|contracting authority|on behalf of|submitted to|agency)\s*[:\-]?\s*([A-Z][A-Za-z&.,'’\- ]{4,70})/,
    /\b((?:[A-Z][a-z]+\s){0,3}(?:Department|Ministry|Council|Kommune|Authority|University|Hospital|Trust|Agency|Laboratories|Laboratory)(?:\s(?:of|for)\s[A-Z][a-z]+)?)\b/,
  ]) ?? NOT_IDENTIFIED;

  o.title = firstMatch(head, [
    /\b(?:tender|project|contract|event|consultation)\s+(?:title|name)\s*[:\-]\s*([^\n]{6,110})/i,
    /\bRE\s*[:\-]\s*([^\n]{6,110})/i,
  ]) ?? NOT_IDENTIFIED;

  o.deadline = firstMatch(head, [
    /\b(?:response due|closing date|submission deadline|deadline|due date|tilbudsfrist|frist|date limite)\s*[:\-]?\s*([^\n]{4,60})/i,
    /\b(\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}(?:\s*(?:@|at)\s*[\d:.]+\s*(?:AM|PM)?[A-Z]{0,4})?)/i,
  ], { needsDigit: true }) ?? NOT_IDENTIFIED;

  o.estimatedValue = firstMatch(head, [
    /\b(?:estimated value|contract value|budget|total value|maximum value)\s*[:\-]?\s*([£$€]?\s?[\d,. ]{3,18}\s?(?:GBP|USD|EUR|NOK|SEK|DKK|million|m)?)/i,
  ], { needsDigit: true }) ?? NOT_IDENTIFIED;

  o.contractDuration = firstMatch(head, [
    /\b(?:contract (?:period|duration|term)|kontraktsperiode|initial term)\s*[:\-]?\s*([^\n]{3,60})/i,
    /\b(\d\s*(?:year|år)s?\s*(?:\+|with(?: an)? option(?:s)? (?:to extend|for)?)\s*[\d+ ]{0,10}(?:year|år)?s?)/i,
  ]) ?? NOT_IDENTIFIED;

  o.procurementType = firstMatch(head, [
    /\b(open procedure|restricted procedure|competitive dialogue|framework agreement|request for quotation|request for proposal|request for information|invitation to tender|direct award|mini[- ]competition|konkurranse med forhandling|åpen anbudskonkurranse)\b/i,
  ]) ?? NOT_IDENTIFIED;

  o.submissionMethod = firstMatch(head, [
    /\b(?:submit(?:ted)?(?: your response)? (?:via|through|to)|submission method|responses? (?:must|shall) be (?:submitted|uploaded))\s*[:\-]?\s*([^\n.]{4,80})/i,
    /\b(e-?tendering portal|Jaggaer|Proactis|Delta eSourcing|Mercell|Doffin|Ariba|Bonfire|In-?tend|email)\b/i,
  ]) ?? NOT_IDENTIFIED;

  for (const [re, country] of COUNTRY_HINTS) {
    if (re.test(head)) { o.country = country; break; }
  }

  o.category = /safety data sheet|\bsds\b|stoffkartotek|chemical/i.test(head)
    ? 'SDS / chemical management software'
    : NOT_IDENTIFIED;

  if (o.title === NOT_IDENTIFIED) {
    const cleaned = docName.replace(/\.[a-z]+$/i, '').replace(/[_-]+/g, ' ').trim();
    if (cleaned.length > 3) o.title = `${cleaned} (from file name)`;
  }

  return o;
}

/** Prefer a stated LLM value, but never let it overwrite with an empty answer. */
export function mergeOverview(base: TenderOverview, llm: TenderOverview | null): TenderOverview {
  if (!llm) return base;
  const out = { ...base };
  (Object.keys(out) as Array<keyof TenderOverview>).forEach((k) => {
    const v = (llm[k] ?? '').toString().trim();
    if (v && v.toLowerCase() !== 'not identified' && v.toLowerCase() !== 'unknown' && v !== 'null') {
      out[k] = v;
    }
  });
  return out;
}
