/* eslint-disable no-console */
import { analyzeClause } from '../lib/engine/clause';
import { DEFAULT_RULES } from '../lib/config/rules';
import { DEFAULT_CAPABILITIES } from '../lib/config/capabilities';
import { runPipeline } from '../lib/engine/pipeline';

// ---------------------------------------------------------------------------
// Run with: npm test
// All of these run without an API key — they exercise layers 1, 2, 4 and 5.
// The model layer can only raise confidence or send an item to review; it can
// never turn a pass here into a fail, which is why the suite is deterministic.
// ---------------------------------------------------------------------------

const cfg = DEFAULT_RULES;
let passed = 0;
let failed = 0;

function check(name: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) { passed++; console.log(`  \x1b[32m✓\x1b[0m ${name}`); }
  else { failed++; console.log(`  \x1b[31m✗\x1b[0m ${name}\n      expected: ${JSON.stringify(expected)}\n      actual:   ${JSON.stringify(actual)}`); }
}

interface ClauseCase {
  n: number;
  clause: string;
  expect: {
    party: string;
    modality: string;
    physicalPresence: boolean;
    customerHosting?: boolean;
  };
  why: string;
}

const CLAUSE_CASES: ClauseCase[] = [
  {
    n: 1,
    clause: 'The supplier shall provide on-site installation and configuration at each customer facility.',
    expect: { party: 'SUPPLIER', modality: 'MANDATORY', physicalPresence: true },
    why: 'NON-FIT — mandatory supplier physical presence',
  },
  {
    n: 2,
    clause: 'The system shall provide on-site access to SDSs.',
    expect: { party: 'SYSTEM', modality: 'MANDATORY', physicalPresence: false },
    why: 'Not a physical-presence conflict — on-site describes user access',
  },
  {
    n: 3,
    clause: 'Customer personnel shall conduct the chemical inventory and upload the results into the SDS management platform.',
    expect: { party: 'CUSTOMER', modality: 'MANDATORY', physicalPresence: false },
    why: 'Potentially FIT — the customer performs the physical work',
  },
  {
    n: 4,
    clause: 'The contractor shall visit each facility and conduct a chemical inventory.',
    expect: { party: 'SUPPLIER', modality: 'MANDATORY', physicalPresence: true },
    why: 'NON-FIT — contractor performs physical site activity',
  },
  {
    n: 5,
    clause: 'The supplier shall provide a cloud-based SDS management system accessible through a web browser.',
    expect: { party: 'SUPPLIER', modality: 'MANDATORY', physicalPresence: false },
    why: 'STRONG MATCH — cloud delivery, no attendance',
  },
  {
    n: 6,
    clause: "The supplier shall install the application on the customer's internal server.",
    expect: { party: 'SUPPLIER', modality: 'MANDATORY', physicalPresence: false, customerHosting: true },
    why: 'NON-FIT — mandatory customer-server deployment',
  },
  {
    n: 7,
    clause: 'On-site training is preferred but may be replaced by remote training.',
    expect: { party: 'UNKNOWN', modality: 'OPTIONAL', physicalPresence: false },
    why: 'REVIEW — on-site training is not mandatory',
  },
  {
    n: 8,
    clause: 'The supplier shall provide remote implementation and virtual training.',
    expect: { party: 'SUPPLIER', modality: 'MANDATORY', physicalPresence: false },
    why: 'Potentially FIT — no physical attendance required',
  },
];

// Clauses that must NOT be read as vendor attendance. These are the
// false-positive traps the brief calls out explicitly.
const NO_FLAG_CASES: Array<[string, string]> = [
  ['on-site access to SDSs', 'The solution shall offer on-site access to SDSs for all staff.'],
  ['employees access on site', 'Employees must be able to access SDSs on site without a login.'],
  ['on-site chemical storage', 'SDSs shall be available at every on-site chemical storage area.'],
  ['on-site chemical inventory (customer-run)', 'The platform shall support on-site chemical inventory management by our own staff.'],
  ['site users', 'Site users shall be able to search by CAS number.'],
  ['users working on site', 'Users working on site require offline access via the mobile app.'],
  ['training materials on site', 'Training materials shall be available on site in printed form.'],
  ['customer facility as a location', 'SDS records shall be organised by customer facility and building.'],
];

// Clauses that MUST be read as vendor attendance.
const FLAG_CASES: Array<[string, string]> = [
  ['supplier performs site inventory', 'The supplier shall visit each customer facility and conduct an inventory of all chemicals.'],
  ['vendor personnel present', 'Vendor personnel shall be present on site during implementation.'],
  ['supplier on-site data migration', 'The supplier shall perform data migration on site at each depot.'],
  ['contractor on-site implementation', 'The contractor shall provide on-site implementation and support.'],
  ['physical commissioning', 'Physical installation and commissioning shall be performed by the supplier.'],
  ['contractor scans containers', "The contractor shall scan all chemical containers at the customer's facility."],
];

async function main() {
  console.log('\n\x1b[1mClause classification — the eight required cases\x1b[0m\n');
  for (const tc of CLAUSE_CASES) {
    const a = analyzeClause(tc.clause, cfg);
    console.log(`\x1b[2mTest ${tc.n}: ${tc.why}\x1b[0m`);
    check(`  party = ${tc.expect.party}`, a.responsibleParty, tc.expect.party);
    check(`  modality = ${tc.expect.modality}`, a.modality, tc.expect.modality);
    check(`  physicalPresenceRequired = ${tc.expect.physicalPresence}`, a.physicalPresenceRequired, tc.expect.physicalPresence);
    if (tc.expect.customerHosting !== undefined) {
      check(`  customerHostingRequired = ${tc.expect.customerHosting}`, a.customerHostingRequired, tc.expect.customerHosting);
    }
  }

  console.log('\n\x1b[1mFalse-positive guards — must NOT flag vendor attendance\x1b[0m\n');
  for (const [label, clause] of NO_FLAG_CASES) {
    const a = analyzeClause(clause, cfg);
    check(label, a.physicalPresenceRequired, false);
  }

  console.log('\n\x1b[1mTrue positives — must flag vendor attendance\x1b[0m\n');
  for (const [label, clause] of FLAG_CASES) {
    const a = analyzeClause(clause, cfg);
    check(label, a.physicalPresenceRequired, true);
  }

  console.log('\n\x1b[1mDocument-level verdicts\x1b[0m\n');

  const nonFitDoc = `INVITATION TO TENDER
Reference: ITT-2026-0455
Contracting authority: Northgate Metropolitan Council

4. SCOPE OF WORK
The authority requires a Safety Data Sheet management system covering chemical inventory across all depots.
The system shall provide hazard communication information to all employees.

6.2 IMPLEMENTATION
The supplier shall provide on-site installation and configuration at each customer facility.
The contractor shall visit each site and conduct a chemical inventory of all stored substances.
On-site training shall be delivered by the supplier at every depot.`;

  const nonFit = await runPipeline({ docName: 'nonfit.txt', pages: null, text: nonFitDoc }, { forceDeterministic: true });
  check('non-fit tender → NON_FIT', nonFit.verdict, 'NON_FIT');
  check('non-fit tender → on-site flag raised', nonFit.flags.physicalOnSiteRequirement, true);
  check('non-fit tender → every blocker carries a quote', nonFit.findings.filter(f => f.blocking).every(f => f.evidence.quote.length > 10), true);

  const strongDoc = `REQUEST FOR PROPOSAL
Reference: RFP-2026-SDS-11
Contracting authority: Riverbend Health Trust
Response due: 14 September 2026

3. REQUIREMENTS
The supplier shall provide a cloud-based SDS management system accessible through a web browser.
The system shall maintain a chemical inventory searchable by CAS number.
The solution shall provide QR code access to safety data sheets at every on-site chemical storage location.
Employees shall be able to access SDSs on site from mobile devices.
Hazard communication reporting and audit trails shall be included.
The supplier shall provide remote implementation and virtual training.
Integration with the trust's Active Directory via SSO is required.`;

  const strong = await runPipeline({ docName: 'strong.txt', pages: null, text: strongDoc }, { forceDeterministic: true });
  check('strong tender → not NON_FIT', strong.verdict === 'NON_FIT', false);
  check('strong tender → no on-site flag', strong.flags.physicalOnSiteRequirement, false);
  check('strong tender → no on-premise flag', strong.flags.onPremiseRequirement, false);
  check('strong tender → scores above the partial threshold', strong.score >= 40, true);

  const irrelevantDoc = `INVITATION TO TENDER
Supply of office furniture to regional offices.
The supplier shall deliver and install desks at each site.
Delivery shall be completed within 30 days.`;
  const low = await runPipeline({ docName: 'low.txt', pages: null, text: irrelevantDoc }, { forceDeterministic: true });
  check('irrelevant tender → LOW_RELEVANCE', low.verdict, 'LOW_RELEVANCE');

  const onPremDoc = `TECHNICAL SPECIFICATION
The authority requires an SDS management and chemical inventory platform.
The supplier shall install the application on the customer's internal server within the authority network.
No cloud hosting will be accepted.`;
  const onPrem = await runPipeline({ docName: 'onprem.txt', pages: null, text: onPremDoc }, { forceDeterministic: true });
  check('on-premise tender → NON_FIT', onPrem.verdict, 'NON_FIT');
  check('on-premise tender → on-premise flag raised', onPrem.flags.onPremiseRequirement, true);

  const ambiguousDoc = `SPECIFICATION
The authority requires a safety data sheet management system with chemical inventory.
Training shall be conducted at the customer's site.
The system shall provide on-site access to SDSs for all staff.`;
  const ambiguous = await runPipeline({ docName: 'ambiguous.txt', pages: null, text: ambiguousDoc }, { forceDeterministic: true });
  check('passive on-site training → human review requested', ambiguous.flags.humanReviewRequired, true);
  check('passive on-site training → not auto-blocked', ambiguous.findings.some(f => f.blocking), false);

  console.log(`\n\x1b[1m${passed} passed, ${failed} failed\x1b[0m\n`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
