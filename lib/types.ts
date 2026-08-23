// ---------------------------------------------------------------------------
// Domain model for the SDS Manager tender qualification engine.
// Every conclusion the app renders traces back to a Finding, and every Finding
// carries the clause that produced it. Nothing is asserted without a quote.
// ---------------------------------------------------------------------------

export type ResponsibleParty =
  | 'SUPPLIER'
  | 'CUSTOMER'
  | 'THIRD_PARTY'
  | 'SYSTEM'
  | 'UNKNOWN';

export type Modality = 'MANDATORY' | 'OPTIONAL' | 'AMBIGUOUS';

export type FindingStatus = 'MATCH' | 'NON_MATCH' | 'WARNING' | 'UNKNOWN';

export type Verdict = 'STRONG_MATCH' | 'PARTIAL_MATCH' | 'NON_FIT' | 'LOW_RELEVANCE';

/** A physical sentence lifted out of the document, with its location. */
export interface Segment {
  id: string;
  text: string;
  /** Surrounding paragraph — the context the LLM and rules reason over. */
  context: string;
  page: number | null;
  section: string | null;
  docName: string;
  charStart: number;
}

/** Evidence is always a verbatim span from the source document. */
export interface Evidence {
  quote: string;
  page: number | null;
  /** Set when page numbers could not be recovered (DOCX/TXT). */
  pageNote?: string;
  section: string | null;
  docName: string;
  context: string;
  segmentId: string;
}

export interface Finding {
  id: string;
  /** Rule that produced this finding, e.g. "vendor_onsite_installation". */
  ruleId: string;
  criterion: string;
  category: CategoryKey;
  status: FindingStatus;
  modality: Modality;
  responsibleParty: ResponsibleParty;
  /** What the clause actually asks someone to do. */
  activity: string;
  reason: string;
  /** Points contributed to the total. Negative for blockers. */
  points: number;
  confidence: number;
  evidence: Evidence;
  /** True when this alone can force a NON_FIT verdict. */
  blocking: boolean;
  /** Layers that agreed. Disagreement between layers => human review. */
  sources: Array<'KEYWORD' | 'SEMANTIC' | 'LLM' | 'RULE'>;
  needsHumanReview: boolean;
  humanReviewReason?: string;
  /** Capability lookup result, when this finding maps to a capability. */
  capability?: {
    key: string;
    support: CapabilitySupport;
    note?: string;
  };
}

export type CategoryKey =
  | 'SDS_RELEVANCE'
  | 'SAAS_CLOUD'
  | 'PHYSICAL_ONSITE'
  | 'ON_PREMISE'
  | 'FUNCTIONAL_FIT'
  | 'COMMERCIAL'
  | 'OTHER';

export type CapabilitySupport = 'YES' | 'NO' | 'PARTIAL' | 'UNKNOWN' | 'CONFLICTED';

export interface Capability {
  key: string;
  label: string;
  support: CapabilitySupport;
  /** Which research file establishes this. Business rules say so explicitly. */
  evidenceSource: string;
  note?: string;
  /** Phrases in a tender that indicate this capability is being asked for. */
  triggers: string[];
}

export interface TenderOverview {
  buyer: string;
  title: string;
  reference: string;
  country: string;
  deadline: string;
  estimatedValue: string;
  contractDuration: string;
  procurementType: string;
  category: string;
  submissionMethod: string;
}

export interface CategoryScore {
  key: CategoryKey;
  label: string;
  /** 0–3 for relevance-style categories; risk categories use 0–3 severity. */
  score: number;
  classification: string;
  findingIds: string[];
}

export interface AnalysisResult {
  id: string;
  docName: string;
  analyzedAt: string;
  /** 'FULL' = layers 1-5 including LLM. 'DETERMINISTIC' = no LLM available. */
  mode: 'FULL' | 'DETERMINISTIC';
  modeNote: string;

  verdict: Verdict;
  score: number;
  confidence: number;
  primaryReason: string;
  recommendation: string;

  overview: TenderOverview;
  categories: CategoryScore[];

  findings: Finding[];

  flags: {
    physicalOnSiteRequirement: boolean;
    onPremiseRequirement: boolean;
    humanReviewRequired: boolean;
  };

  stats: {
    pages: number | null;
    characters: number;
    segments: number;
    candidateClauses: number;
    llmClausesAnalyzed: number;
  };

  scoreBreakdown: Array<{ label: string; points: number; findingId?: string }>;
  warnings: string[];
}

/** A reviewer's override, stored alongside the analysis. */
export interface ReviewDecision {
  findingId: string;
  decision: 'FIT' | 'NON_FIT' | 'NEEDS_REVIEW';
  note: string;
  decidedAt: string;
}

export interface StoredAnalysis {
  result: AnalysisResult;
  decisions: ReviewDecision[];
}
