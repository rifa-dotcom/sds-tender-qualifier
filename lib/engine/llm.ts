import Anthropic from '@anthropic-ai/sdk';
import type { TenderOverview } from '@/lib/types';
import type { CandidateClause } from '@/lib/engine/rules-engine';

// ---------------------------------------------------------------------------
// Layer 3. The rules engine finds candidates and forms a first opinion; the
// model reads each candidate in context and answers the same four questions.
// Where they agree, confidence rises. Where they disagree, the finding goes to
// a human — the model never silently overrules a deterministic blocker.
// ---------------------------------------------------------------------------

export interface LlmClauseVerdict {
  segmentId: string;
  responsibleParty: 'SUPPLIER' | 'CUSTOMER' | 'THIRD_PARTY' | 'SYSTEM' | 'UNKNOWN';
  mandatory: 'MANDATORY' | 'OPTIONAL' | 'AMBIGUOUS';
  activity: string;
  physicalPresenceRequired: boolean;
  customerHostingRequired: boolean;
  confidence: number;
  reason: string;
}

const CLAUSE_SYSTEM = `You analyse procurement clauses for SDS Manager, a cloud-only SaaS provider of Safety Data Sheet management software.

SDS Manager delivers everything remotely. It has no field-services arm and does not install software on customer infrastructure. So for each clause you must decide, precisely:

1. WHO carries the obligation — the supplier/vendor/contractor, the customer/buyer/their staff, a third party, the software system itself, or nobody identifiable.
2. HOW BINDING it is — mandatory ("shall", "must", "is required to"), optional ("may", "preferred", "desirable", "if required"), or genuinely undeterminable from the text.
3. WHAT the activity is, in a few words.
4. Whether SUPPLIER PERSONNEL would have to be physically present at a customer location to satisfy it.
5. Whether the software would have to run on infrastructure the CUSTOMER controls.

Critical distinctions you must get right:
- "The system shall provide on-site access to SDSs" — users reading data at their own workplace. NO supplier presence.
- "Employees can access SDSs on site" / "on-site chemical storage" / "site users" — NO supplier presence.
- "Customer personnel shall conduct the inventory and upload results" — the CUSTOMER does the physical work. NO supplier presence.
- "The contractor shall visit each facility and conduct an inventory" — supplier presence REQUIRED.
- "On-site training is preferred but may be replaced by remote training" — OPTIONAL, and a remote route exists, so NOT a blocker.
- A passive clause with no named agent ("Training shall be conducted at the customer's site") conventionally falls to the supplier, but say so with confidence at or below 0.65 and set responsibleParty to SUPPLIER.
- SDS Manager running its own cloud on its own servers is NOT customer hosting.

Never infer an obligation the words do not carry. If the clause does not say who is responsible, answer UNKNOWN. If it does not say whether the requirement is binding, answer AMBIGUOUS. Being unsure is a correct answer; guessing is not.

Reply with JSON only — no prose, no markdown fences.`;

function buildClausePrompt(batch: CandidateClause[]): string {
  const items = batch.map((c) => ({
    id: c.segment.id,
    page: c.segment.page,
    section: c.segment.section,
    clause: c.segment.text,
    surrounding_context: c.segment.context.slice(0, 700),
  }));

  return `Analyse each clause below.

${JSON.stringify(items, null, 2)}

Return exactly this shape:
{"verdicts":[{"segmentId":"S0001","responsibleParty":"SUPPLIER|CUSTOMER|THIRD_PARTY|SYSTEM|UNKNOWN","mandatory":"MANDATORY|OPTIONAL|AMBIGUOUS","activity":"short phrase","physicalPresenceRequired":true,"customerHostingRequired":false,"confidence":0.0,"reason":"one sentence citing the wording that decided it"}]}`;
}

const OVERVIEW_SYSTEM = `You extract administrative facts from procurement documents.

Return only what the document states. If a field is not present, return exactly "Not identified". Never infer, never estimate, never fill a gap with something plausible. A wrong buyer name or deadline is far more damaging than an empty field.

Reply with JSON only — no prose, no markdown fences.`;

function parseJson<T>(raw: string): T | null {
  const cleaned = raw.replace(/```json/gi, '').replace(/```/g, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}

export class LlmAnalyzer {
  private client: Anthropic;
  private model: string;

  constructor(apiKey: string, model = process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-6') {
    this.client = new Anthropic({ apiKey });
    this.model = model;
  }

  private async complete(system: string, user: string, maxTokens: number): Promise<string> {
    const res = await this.client.messages.create({
      model: this.model,
      max_tokens: maxTokens,
      system,
      messages: [{ role: 'user', content: user }],
    });
    return res.content
      .map((b) => (b.type === 'text' ? b.text : ''))
      .join('\n');
  }

  /** Analyse candidates in batches so one long tender doesn't blow the context. */
  async analyzeClauses(candidates: CandidateClause[], batchSize = 12): Promise<LlmClauseVerdict[]> {
    const out: LlmClauseVerdict[] = [];
    for (let i = 0; i < candidates.length; i += batchSize) {
      const batch = candidates.slice(i, i + batchSize);
      try {
        const raw = await this.complete(CLAUSE_SYSTEM, buildClausePrompt(batch), 4000);
        const parsed = parseJson<{ verdicts: LlmClauseVerdict[] }>(raw);
        if (parsed?.verdicts) out.push(...parsed.verdicts);
      } catch (err) {
        // A failed batch degrades to deterministic-only for those clauses.
        console.error('LLM clause batch failed:', err);
      }
    }
    return out;
  }

  async extractOverview(headText: string, docName: string): Promise<TenderOverview | null> {
    const user = `Document file name: ${docName}

First pages of the document:
---
${headText.slice(0, 12000)}
---

Return:
{"buyer":"","title":"","reference":"","country":"","deadline":"","estimatedValue":"","contractDuration":"","procurementType":"","category":"","submissionMethod":""}

Use "Not identified" for anything the text does not state.`;
    try {
      const raw = await this.complete(OVERVIEW_SYSTEM, user, 1200);
      return parseJson<TenderOverview>(raw);
    } catch (err) {
      console.error('LLM overview extraction failed:', err);
      return null;
    }
  }

  /** One paragraph a bid manager can paste into a go/no-go note. */
  async writeRecommendation(summary: string): Promise<string | null> {
    try {
      const raw = await this.complete(
        `You write go/no-go notes for a bid team at SDS Manager, a cloud-only SDS software vendor. Two or three sentences, plain and specific. State the verdict, the single fact that drove it, and the one thing a human should check. No hedging, no bullet points, no restating the score.`,
        summary,
        400,
      );
      return raw.trim() || null;
    } catch {
      return null;
    }
  }
}

export function llmAvailable(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY) && process.env.DISABLE_LLM !== 'true';
}
