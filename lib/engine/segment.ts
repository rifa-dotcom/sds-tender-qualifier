import type { Segment } from '@/lib/types';

export interface ExtractedDoc {
  docName: string;
  /** One entry per page. Null when the format carries no page structure. */
  pages: string[] | null;
  text: string;
}

const SECTION_PATTERNS: RegExp[] = [
  // "6.2 Implementation Requirements" / "6.2. Implementation"
  /^\s*(\d{1,2}(?:\.\d{1,2}){0,3})[.)]?\s+([A-Z\u00C0-\u017F][^\n]{2,90})$/,
  // "SECTION 4 — SCOPE OF WORK"
  /^\s*(SECTION|PART|SCHEDULE|APPENDIX|ANNEX|CHAPTER)\s+([A-Z0-9]{1,4})\s*[—:\-.]?\s*([^\n]{0,80})$/i,
  // All-caps headings of reasonable length
  /^\s*([A-Z][A-Z\s&/,'()\-]{6,70})\s*$/,
];

/** Headings that matter most — used to weight clauses found beneath them. */
export const HIGH_VALUE_SECTIONS = [
  'scope of work', 'statement of work', 'technical requirement', 'specification',
  'implementation', 'installation', 'training', 'data migration', 'transition',
  'vendor responsibilit', 'contractor responsibilit', 'supplier responsibilit',
  'service requirement', 'mandatory requirement', 'evaluation criteria',
  'pricing', 'deliverable', 'appendix', 'schedule', 'terms and conditions',
  'hosting', 'deployment', 'support', 'sla', 'requirements',
];

function detectHeading(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 100) return null;
  // A heading rarely ends in a sentence-terminating period followed by nothing.
  if (/[.;,]$/.test(trimmed) && !/^\d/.test(trimmed)) return null;
  for (const re of SECTION_PATTERNS) {
    const m = trimmed.match(re);
    if (m) return trimmed.replace(/\s+/g, ' ');
  }
  return null;
}

/**
 * Split into sentences without breaking on the abbreviations and numbering
 * that tender documents are full of ("No.", "e.g.", "Section 6.2.1").
 */
export function splitSentences(paragraph: string): string[] {
  const protectedText = paragraph
    .replace(/\b(No|Nos|e\.g|i\.e|etc|vs|Mr|Mrs|Ms|Dr|Inc|Ltd|Co|Art|Ref|Fig|Sec|approx|cf)\./gi, (m) => m.replace('.', '\u0001'))
    .replace(/(\d)\.(\d)/g, '$1\u0001$2');

  return protectedText
    .split(/(?<=[.!?:])\s+(?=[A-Z\u00C0-\u017F"'(\u2022\-\d])|\n(?=\s*[\u2022\-\*\u25AA]\s)/)
    .map((s) => s.replace(/\u0001/g, '.').trim())
    .filter((s) => s.length > 0);
}

/**
 * Turn an extracted document into located sentences. Page numbers come from the
 * extractor when the format supports them; section headings are inferred by
 * carrying the most recent heading forward.
 */
export function segmentDocument(doc: ExtractedDoc): Segment[] {
  const segments: Segment[] = [];
  const pages = doc.pages ?? [doc.text];
  const hasPages = doc.pages !== null;
  let charCursor = 0;
  let currentSection: string | null = null;
  let counter = 0;

  pages.forEach((pageText, pageIdx) => {
    const pageNo = hasPages ? pageIdx + 1 : null;
    // Blank-line separated blocks, with single newlines preserved for headings.
    const lines = pageText.split(/\n/);
    let buffer: string[] = [];

    const flush = () => {
      if (!buffer.length) return;
      const paragraph = buffer.join(' ').replace(/\s+/g, ' ').trim();
      buffer = [];
      if (paragraph.length < 3) return;
      for (const sentence of splitSentences(paragraph)) {
        if (sentence.length < 12) continue; // drop page furniture and stubs
        segments.push({
          id: `S${String(++counter).padStart(4, '0')}`,
          text: sentence,
          context: paragraph.length > 1200 ? paragraph.slice(0, 1200) + '…' : paragraph,
          page: pageNo,
          section: currentSection,
          docName: doc.docName,
          charStart: charCursor,
        });
        charCursor += sentence.length;
      }
    };

    for (const line of lines) {
      const heading = detectHeading(line);
      if (heading) {
        flush();
        currentSection = heading;
        continue;
      }
      if (!line.trim()) {
        flush();
        continue;
      }
      buffer.push(line.trim());
    }
    flush();
  });

  return segments;
}

/** Weight applied to findings under requirement-bearing headings. */
export function sectionWeight(section: string | null): number {
  if (!section) return 1;
  const lower = section.toLowerCase();
  return HIGH_VALUE_SECTIONS.some((h) => lower.includes(h)) ? 1.15 : 1;
}
