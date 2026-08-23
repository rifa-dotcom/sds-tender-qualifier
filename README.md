# SDS Manager — Tender Qualification & Matching Engine

Upload a tender. Get back a go/no-go, a score, and the exact clause behind every
conclusion.

The question this answers is narrow and specific: **is this tender worth
pursuing for SDS Manager?** The hard part is not finding the word "on-site" —
it is working out whether that on-site wording means an SDS Manager engineer has
to get on a plane, or whether it just means a warehouse operative will read a
safety data sheet on their phone while standing next to a drum.

---

## Quick start

```bash
npm install
cp .env.example .env.local     # optional — see "Running without an API key"
npm run dev                    # http://localhost:3000
```

```bash
npm test        # 51 assertions, no API key required
npm run build   # production build
```

---

## Running without an API key

The app has two modes, and it always tells you which one produced a result.

| | **Full analysis** | **Rules only** |
|---|---|---|
| Trigger | `ANTHROPIC_API_KEY` set | no key, or `DISABLE_LLM=true` |
| Layers | 1, 2, 3, 4, 5 | 1, 2, 4, 5 |
| Paraphrased requirements | caught well | caught by concept expansion only |
| Ambiguous responsibility | model reads it in context | routed to human review |
| Tender overview | model extraction + regex floor | regex only |
| Cost | per-token | zero |

Rules-only mode is not a degraded fallback bolted on afterwards — it is the
system of record. **The model layer can raise confidence or send an item to a
human. It can never silently flip a verdict.** That is why the whole test suite
runs deterministically.

---

## How a document becomes a verdict

```
PDF / DOCX / TXT
  │
  ├─ extract ─────────── per-page text (PDF keeps pages; DOCX/TXT do not)
  │
  ├─ segment ─────────── sentences tagged with page + section heading
  │
  ├─ LAYER 1  keyword ── which clauses mention anything we care about
  ├─ LAYER 2  semantic ─ which clauses mean it without saying it
  │                      ("hazard communication documentation management")
  │
  ├─ LAYER 3  model ──── read the top-priority clauses in context:
  │                      who is obliged, how binding, what activity,
  │                      does anyone have to travel
  │
  ├─ LAYER 4  rules ──── apply business rules, filter false positives,
  │                      reconcile with the model, attach evidence
  │
  └─ LAYER 5  score ──── points → categories → verdict → recommendation
```

### The rule that matters most

Never *keyword found = non-fit*. Always:

> detect the concept → pull the surrounding context → identify the activity →
> identify the responsible party → determine whether it is mandatory → compare
> against evidenced SDS Manager capability → classify → quote the clause

`lib/engine/clause.ts` is where that happens. Physical presence is only required
when **all** of these hold at once:

1. the supplier (or a contractor acting for them) carries the obligation,
2. the activity is physical work rather than access to information,
3. a location marker ties it to customer premises, and
4. no remote alternative is offered anywhere in the clause.

Verbs that carry their own location — *visit*, *attend*, *be present*,
*walk-down*, *physical installation* — satisfy condition 3 on their own.

### Responsibility resolution

Read in this order, stopping at the first answer:

1. **Grammatical subject** before the modal verb. *"The supplier shall…"* →
   supplier, 0.92 confidence.
2. **Passive agent.** *"…shall be performed by the customer"* → customer, 0.88.
3. **Passive with no agent.** *"Training shall be conducted at the customer's
   site"* → supplier at **0.55**, flagged for a human. Procurement convention
   says the supplier; the sentence does not, and the app never pretends it does.
4. **Anyone named anywhere**, at 0.60.
5. Otherwise **UNKNOWN** — and unknown never blocks a bid.

Locative mentions are excluded from actor detection, so *"at each customer
facility"* is read as a place, not as the party doing the work.

A blocker only fires at responsibility confidence ≥ 0.70 **and** mandatory
modality. Everything softer becomes a scored risk plus a review item.

### Fallback rules

Some genuine conflicts match no trigger phrase and name no supplier. *"Training
shall be conducted at the customer's site"* is the canonical example. Two
`fallback: true` rules in the config catch these from clause structure alone.
They never block on their own and always request human review.

---

## Project layout

```
app/
  page.tsx                  analysis workspace
  compare/page.tsx          multi-tender comparison, sortable
  config/page.tsx           scoring, criteria, language, capabilities, feedback
  api/analyze/route.ts      upload → extract → pipeline → JSON
components/
  UploadZone                drag-drop, validation, staged progress
  VerdictHeader             verdict, score, blocking checks, top 3 each way
  CriteriaPanels            matches / risks / review / unknown / ruled-out
  EvidenceDrawer            quote highlighted in its paragraph + review controls
  OverviewPanels            tender overview, categories, score breakdown
  ui/                       local shadcn-shaped primitives, no Radix dependency
lib/
  config/rules.ts           ← every lexicon, rule and weight lives here
  config/capabilities.ts    ← what SDS Manager can actually do, with sources
  engine/segment.ts         sentences + page + section
  engine/clause.ts          actor · modality · activity · on-site judgement
  engine/semantic.ts        Layer 2, swappable for embeddings
  engine/rules-engine.ts    Layer 1+4, candidate selection and findings
  engine/llm.ts             Layer 3
  engine/scoring.ts         Layer 5
  engine/pipeline.ts        orchestration and layer reconciliation
  engine/overview.ts        administrative fields, no guessing
  extract/                  PDF (unpdf) · DOCX (mammoth) · TXT
  export/                   PDF (jsPDF) · CSV · JSON
  store/local.ts            persistence — swap this one file for Supabase
tests/run.ts                51 assertions
```

Nothing about the qualification logic is hardcoded into the UI. Changing what
counts as a blocker means editing `lib/config/rules.ts` or using the
Configuration page — no component changes.

---

## Configuration page

Five tabs, all persisted to the browser and sent with each analysis request:

- **Scoring** — verdict thresholds, per-rule points, which rules may block,
  the per-rule points cap that stops a long tender inflating its own score.
- **Criteria** — the trigger phrases behind every positive and negative rule.
- **Mandatory language** — the nine lexicons: mandatory, optional, supplier,
  customer, system, on-site markers, remote alternatives, physical activities,
  access phrases.
- **Capability matrix** — 36 capabilities, each with the document that
  establishes it.
- **Reviewer feedback** — engine verdict against human decision, with
  disagreements highlighted as candidate rule changes. Nothing here changes a
  rule automatically; that is a deliberate admin step.

### The capability matrix rule

**A capability is `YES` only where a supplied reference document says so.**
Where the files are silent it stays `UNKNOWN`, and a tender asking for it
returns *"Unknown / Requires Verification"* rather than a claim of support.

Sources are abbreviated in the matrix: `IDOH` (Indiana bid package), `RFI`
(Screwfix & B&Q), `TRAENA` (Træna kommune), `MAYOLY`, `PROFILE` (company deck),
and `RULE` for business rules that come from the brief rather than a document.

Two findings worth knowing about, both surfaced in the app:

**`sds_authoring` is UNKNOWN.** The reference files describe sourcing,
extracting, managing and updating third-party SDS. None describes regulatory
authoring of new SDS for a customer's own manufactured products. The scoring
config allocates +15 for an authoring requirement, so the rule exists — but the
capability lookup downgrades it to "requires verification" rather than scoring
it as a match.

**`vendor_onsite_inventory` is CONFLICTED.** Company Profile p.14 lists
*"On-site Inventory — Physical inventory of chemicals — Free"* as a line item.
The qualification brief treats vendor on-site inventory as a non-fit. Rather
than pick a side, the engine refuses to auto-reject on this rule and sends every
instance to a person. Resolve it internally, then set the value to `YES` or `NO`.

The Configuration page also lists six inconsistencies across the reference
files — headcount (350+ vs 250+), SDS database size (16M vs 13M), country
coverage (30+ vs 50+), company age (2010 / 18 years / 20 years / incorporated
2023), the 99.7% uptime ceiling, and the 8am–4pm CST support window. Worth
settling before any of those figures reach a submission.

---

## Evidence guarantees

Every finding carries a verbatim quote, the page (or an explicit *"Page not
reliably identified"*), the section heading, the surrounding paragraph, the
responsible party, the modality, a confidence figure, and the layers that
agreed. The Evidence drawer highlights the matched sentence inside its own
paragraph so a reviewer can check whether the reading survives its context.

The engine will not invent a page number, invent a quote, claim an unevidenced
capability, treat customer-side work as vendor-side, or promote an optional
requirement to mandatory. Where it cannot tell, it says so.

---

## Persistence

Analyses, reviewer decisions, configuration and the feedback log live in browser
storage, so the app deploys to Vercel with no database. Everything goes through
`lib/store/local.ts`.

To move to Postgres/Supabase, reimplement that one module against these shapes:

```sql
analyses  (id pk, doc_name, analyzed_at, mode, verdict, score, confidence, result jsonb)
decisions (id pk, analysis_id fk, finding_id, decision, note, decided_at)
feedback  (id pk, at, doc_name, rule_id, criterion, engine_said, human_said, disagreed bool, quote, note)
rules     (id pk, version, config jsonb, updated_at)
capabilities (key pk, label, support, evidence_source, note, triggers jsonb)
```

No component imports storage directly — they all go through the store module.

---

## Extending the engine

Designed for the additions in §34 of the brief. Each is config, not code:

| Extension | Where it goes |
|---|---|
| New blocking requirement | a `NegativeRule` in `rules.ts` |
| New capability | a `Capability` in `capabilities.ts` |
| Geographic eligibility | positive/negative rule keyed on country terms |
| Contract value threshold | new rule reading `overview.estimatedValue` |
| Data residency, certifications, insurance | capability entries with triggers |
| Real embeddings for Layer 2 | implement `SemanticMatcher`, pass to `findCandidates` |
| Different model | `ANTHROPIC_MODEL` env var |

---

## Notes on the stack

- **Next.js 14 App Router + TypeScript + Tailwind.** Server-side extraction and
  analysis in a route handler; everything else client-side.
- **`unpdf`** for PDF text — built for serverless, and it returns text per page,
  which is what makes real page citations possible. `pdf-parse` was avoided;
  it reads a test fixture at import time and breaks on Vercel.
- **UI primitives are local**, in `components/ui/index.tsx`, with a
  shadcn-shaped API. This keeps `npm install` free of Radix peer-dependency
  churn and means no CLI step. Swap them for real shadcn components later
  without touching call sites.
- **Fonts are linked at runtime**, not fetched by `next/font` at build time, so
  the build works on CI runners with no access to `fonts.googleapis.com`. To
  self-host, drop `.woff2` files in `public/fonts` and replace the two `<link>`
  tags in `app/layout.tsx` with `@font-face` rules.

---

## Test coverage

`npm test` runs without an API key:

- the eight final test cases from the brief, each checked on responsible party,
  modality, physical presence and (where relevant) customer hosting;
- eight false-positive guards — *on-site access to SDSs*, *employees access SDSs
  on site*, *on-site chemical storage*, *customer-run on-site inventory*, *site
  users*, *users working on site*, *training materials on site*, *customer
  facility as a location*;
- six true positives — supplier site inventory, vendor personnel present,
  on-site migration, contractor on-site implementation, physical commissioning,
  contractor scanning containers;
- twelve document-level assertions covering non-fit, strong match, low
  relevance, on-premise, and the passive-clause review path.

Add a case by appending to `CLAUSE_CASES`, `NO_FLAG_CASES` or `FLAG_CASES` in
`tests/run.ts`. The false-positive list is the one to grow first — an incorrect
non-fit costs a bid, while an incorrect review item costs five minutes.
#   s d s - t e n d e r - q u a l i f i e r  
 