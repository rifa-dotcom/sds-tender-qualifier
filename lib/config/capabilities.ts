import type { Capability } from '@/lib/types';

// ---------------------------------------------------------------------------
// SDS Manager capability matrix.
//
// RULE OF THIS FILE: a capability is only marked YES if one of the supplied
// reference documents states it. Where the reference material is silent, the
// value is UNKNOWN — the engine will then report "Unknown / Requires
// Verification" instead of claiming support. Do not add capabilities from
// general knowledge of the product.
//
// Sources referenced below:
//   IDOH    — SDS Manager Inc., IDOH Bid Package (Indiana Dept. of Health)
//   RFI     — SDS Manager AS, Mini RFI Response, Screwfix & B&Q
//   TRAENA  — Tilbud, Digitalt stoffkartotek, Træna kommune
//   MAYOLY  — Consultation response, Mayoly Laboratories
//   PROFILE — SDS Manager Company Profile deck
//   RULE    — Business rule supplied in the build brief (not a document claim)
// ---------------------------------------------------------------------------

export const DEFAULT_CAPABILITIES: Capability[] = [
  // -- Core platform -------------------------------------------------------
  {
    key: 'sds_repository', label: 'Centralised SDS repository / library', support: 'YES',
    evidenceSource: 'IDOH §4; RFI §4; MAYOLY §4.1; TRAENA §2.1',
    triggers: ['sds repository', 'sds library', 'central sds', 'sds database', 'sds management', 'stoffkartotek'],
  },
  {
    key: 'saas_cloud', label: 'Cloud-hosted SaaS delivery', support: 'YES',
    evidenceSource: 'IDOH §1; RFI §4 (SaaS checkbox); MAYOLY cover letter; PROFILE p.3',
    note: 'Multi-tenant SaaS. Mayoly response states explicitly that no local installation is required.',
    triggers: ['saas', 'cloud', 'hosted', 'subscription'],
  },
  {
    key: 'web_access', label: 'Browser-based access, no client install', support: 'YES',
    evidenceSource: 'MAYOLY cover letter; TRAENA §2.1',
    triggers: ['web-based', 'browser', 'nettleser'],
  },
  {
    key: 'mobile_offline', label: 'Mobile apps (iOS/Android) with offline access', support: 'YES',
    evidenceSource: 'IDOH §5; TRAENA §2.3; PROFILE p.6',
    triggers: ['mobile app', 'offline', 'ios', 'android'],
  },
  {
    key: 'qr_access', label: 'QR code posters / tokenised SDS access', support: 'YES',
    evidenceSource: 'IDOH §5; MAYOLY §5.3; TRAENA §2.2; PROFILE p.7',
    triggers: ['qr code', 'qr poster'],
  },

  // -- SDS data management -------------------------------------------------
  {
    key: 'auto_updates', label: 'Automatic SDS version monitoring and alerts', support: 'YES',
    evidenceSource: 'IDOH §4; RFI §5 (version control); PROFILE p.8',
    note: 'Crawls supplier sites; side-by-side diff of current vs new revision.',
    triggers: ['version control', 'automatic update', 'new version', 'revision alert'],
  },
  {
    key: 'archiving_30y', label: '30-year archiving of superseded versions', support: 'YES',
    evidenceSource: 'IDOH §4',
    triggers: ['archive', 'retention', '30 year', 'superseded'],
  },
  {
    key: 'structured_extraction', label: 'Structured data extraction across all 16 GHS sections', support: 'YES',
    evidenceSource: 'RFI §4; RFI §5 (AI-based SDS extraction)',
    note: 'Includes Section 14 dangerous-goods fields: UN number, packing group, proper shipping name.',
    triggers: ['structured data', 'un number', 'packing group', 'section 14', 'data extraction'],
  },
  {
    key: 'bulk_import', label: 'Bulk import / migration from existing library', support: 'YES',
    evidenceSource: 'IDOH §9 (free migration); MAYOLY §5.1; RFI §7',
    note: 'Performed remotely by SDS Manager. Free of charge per IDOH response.',
    triggers: ['migration', 'data migration', 'import existing', 'transition'],
  },
  {
    key: 'paper_digitisation', label: 'Digitisation of paper SDS supplied by the customer', support: 'YES',
    evidenceSource: 'IDOH §3 (scanning and indexing of existing paper SDS)',
    note: 'Reference material describes scanning documents provided to SDS Manager. It does not establish that SDS Manager collects paper records on site.',
    triggers: ['scan paper', 'digitise', 'digitize', 'paper records'],
  },

  // -- Inventory & compliance ---------------------------------------------
  {
    key: 'chemical_inventory', label: 'Chemical inventory / stock & quantity tracking', support: 'YES',
    evidenceSource: 'RFI §4 (native stock module: General, Container, Batch); MAYOLY §4.2; IDOH §7',
    note: 'Customer-operated module. Location-based stock, usage and disposal logging.',
    triggers: ['chemical inventory', 'stock', 'quantity tracking'],
  },
  {
    key: 'hazcom_compliance', label: 'OSHA HazCom / GHS / REACH / CLP / COSHH compliance', support: 'YES',
    evidenceSource: 'IDOH §7 (29 CFR 1910.1200); RFI §5; PROFILE p.3 (OSHA, GHS, WHMIS, REACH)',
    triggers: ['osha', 'hazcom', 'ghs', 'reach', 'clp', 'coshh', 'whmis'],
  },
  {
    key: 'risk_assessment', label: 'Chemical risk assessment and Job Hazard Analysis', support: 'YES',
    evidenceSource: 'IDOH §7; RFI §4; TRAENA §2.3',
    triggers: ['risk assessment', 'jha', 'job hazard analysis', 'coshh assessment'],
  },
  {
    key: 'restricted_substances', label: 'Restricted / banned substance notifications', support: 'YES',
    evidenceSource: 'IDOH §7; PROFILE p.10',
    triggers: ['restricted substance', 'banned chemical', 'prohibited substance'],
  },
  {
    key: 'reporting', label: 'Compliance dashboards, reporting and audit trails', support: 'YES',
    evidenceSource: 'IDOH §7; RFI §5; MAYOLY security section (access logs & audit trails)',
    note: 'Tier II / EPCRA reporting support stated in IDOH response. XLS export in Enterprise plan.',
    triggers: ['audit trail', 'reporting', 'dashboard', 'tier ii', 'export'],
  },
  {
    key: 'labels', label: 'Secondary container, NFPA, HMIS, GHS transport and CLP labels', support: 'YES',
    evidenceSource: 'IDOH §8; MAYOLY §5.4; PROFILE p.7',
    triggers: ['label', 'secondary container', 'nfpa', 'hmis', 'clp label'],
  },
  {
    key: 'search', label: 'Advanced search: CAS, synonyms, hazard, ingredient, full text', support: 'YES',
    evidenceSource: 'IDOH §6; MAYOLY §5.5; PROFILE p.9',
    triggers: ['cas search', 'advanced search', 'free text search', 'synonym'],
  },
  {
    key: 'multilanguage', label: 'Multi-language SDS storage and interface', support: 'YES',
    evidenceSource: 'RFI §5 (UK, ROI, France); MAYOLY (French interface); TRAENA (Norwegian)',
    triggers: ['multilingual', 'language', 'french', 'norwegian'],
  },

  // -- Integration & security ---------------------------------------------
  {
    key: 'rest_api', label: 'REST API, webhooks and SFTP/batch integration', support: 'YES',
    evidenceSource: 'RFI §6',
    note: 'PIM and WMS connectors (Stibo STEP, Riversands, JDA/CSNX) described as configured during discovery, not pre-built.',
    triggers: ['api', 'integration', 'webhook', 'sftp', 'interface'],
  },
  {
    key: 'sso_rbac', label: 'SSO / Active Directory, RBAC, IP restriction', support: 'YES',
    evidenceSource: 'IDOH §2 and §5; RFI §5; MAYOLY §5.2',
    triggers: ['sso', 'single sign-on', 'active directory', 'saml', 'role-based'],
  },
  {
    key: 'iso_certs', label: 'ISO/IEC 27001, 27017, 27018 and ISO 9001 certification', support: 'YES',
    evidenceSource: 'IDOH §2; RFI §2; TRAENA §6; PROFILE p.3',
    note: 'TRAENA states certificates valid to 2027.',
    triggers: ['iso 27001', 'iso 9001', 'iso 27017', 'iso 27018', 'certification'],
  },
  {
    key: 'gdpr_dpa', label: 'GDPR compliance and Data Processing Agreement', support: 'YES',
    evidenceSource: 'TRAENA §2.1 and §6; MAYOLY security section',
    triggers: ['gdpr', 'dpa', 'data processing agreement', 'personal data'],
  },
  {
    key: 'eu_data_residency', label: 'EU / Norway data residency', support: 'YES',
    evidenceSource: 'TRAENA §6 (data stored in Norway); MAYOLY (hosting within the EU)',
    note: 'No reference document establishes residency guarantees for other regions — including US-only hosting. Treat non-EU residency demands as requiring verification.',
    triggers: ['data residency', 'data sovereignty', 'hosted in', 'data location'],
  },
  {
    key: 'sla_uptime', label: 'Contractual uptime SLA', support: 'YES',
    evidenceSource: 'TRAENA §4 (99.7% uptime guarantee)',
    note: 'Only 99.7% is evidenced. Tenders demanding 99.9%+ require verification.',
    triggers: ['sla', 'uptime', 'availability guarantee'],
  },

  // -- Onboarding & support ------------------------------------------------
  {
    key: 'remote_onboarding', label: 'Remote full-service library build and onboarding', support: 'YES',
    evidenceSource: 'IDOH §3 and §11; TRAENA §5; RFI §7',
    note: 'IDOH: complete library built by SDS Manager in 5–7 business days at no charge. Delivered remotely.',
    triggers: ['onboarding', 'setup', 'library build', 'implementation support'],
  },
  {
    key: 'remote_training', label: 'Remote training, video tutorials and documentation', support: 'YES',
    evidenceSource: 'IDOH §9; TRAENA §5 (admin training by video meeting); MAYOLY training section',
    triggers: ['training', 'user training', 'admin training', 'documentation'],
  },
  {
    key: 'support_desk', label: 'Ticketed support with SLAs, email and phone', support: 'YES',
    evidenceSource: 'IDOH §9 (8am–4pm CST plus emergency call centre); RFI §9; MAYOLY',
    note: 'IDOH evidences business-hours support plus an emergency line. 24/7 standard support is not established.',
    triggers: ['support', 'helpdesk', 'service desk', 'response time'],
  },
  {
    key: 'supplier_portal', label: 'Vendor portal and automated SDS collection from suppliers', support: 'YES',
    evidenceSource: 'RFI §4 and §5',
    triggers: ['vendor portal', 'supplier portal', 'collect sds from suppliers', 'supplier outreach'],
  },

  // -- Not established / not offered --------------------------------------
  {
    key: 'sds_authoring', label: 'Authoring original SDS for the buyer\'s own products', support: 'UNKNOWN',
    evidenceSource: 'Not established in any supplied reference document',
    note: 'The reference files describe sourcing, extracting, managing and updating third-party SDS. None describes regulatory authoring of new SDS for a customer\'s manufactured products. Report as Unknown / Requires Verification.',
    triggers: ['sds authoring', 'author sds', 'create safety data sheets', 'sds generation', 'regulatory authoring'],
  },
  {
    key: 'on_premise_deployment', label: 'Deployment on customer-controlled infrastructure', support: 'NO',
    evidenceSource: 'RULE — business rule from the qualification brief',
    note: 'SDS Manager runs its own Kubernetes infrastructure in Norway (TRAENA §6). That is SDS Manager\'s infrastructure, not the customer\'s, and is not an on-premise offering for buyers.',
    triggers: ['on-premise', 'on premises', 'customer server', 'our data centre', 'installed locally'],
  },
  {
    key: 'vendor_onsite_installation', label: 'Supplier personnel performing on-site installation', support: 'NO',
    evidenceSource: 'RULE — business rule from the qualification brief',
    triggers: ['on-site installation', 'physical installation'],
  },
  {
    key: 'vendor_onsite_implementation', label: 'Supplier personnel performing on-site implementation', support: 'NO',
    evidenceSource: 'RULE — business rule from the qualification brief',
    triggers: ['on-site implementation', 'implementation at customer premises'],
  },
  {
    key: 'vendor_onsite_training', label: 'Supplier-delivered in-person training at customer sites', support: 'NO',
    evidenceSource: 'RULE — business rule; reference files evidence remote/video training only',
    triggers: ['on-site training', 'in-person training', 'classroom training'],
  },
  {
    key: 'vendor_onsite_inventory', label: 'Supplier-performed physical chemical inventory on site', support: 'CONFLICTED',
    evidenceSource: 'PROFILE p.14 pricing table lists "On-site Inventory — Physical inventory of chemicals — Free" | RULE says not supported',
    note: 'DELIBERATE CONFLICT. The company profile deck offers on-site physical inventory as a free line item, while the qualification brief treats vendor on-site inventory as a non-fit. The engine flags every instance for human review rather than auto-rejecting. Resolve this internally and set support to YES or NO.',
    triggers: ['on-site inventory', 'physical inventory', 'walk-down', 'chemical count'],
  },
  {
    key: 'hardware_supply', label: 'Supply or installation of hardware', support: 'NO',
    evidenceSource: 'RULE — SDS Manager is a software subscription (NAICS 511210, Software Publishers, per IDOH)',
    triggers: ['hardware', 'kiosk', 'terminal', 'scanner supply', 'tablet supply'],
  },
  {
    key: 'onsite_support_presence', label: 'Resident or on-site support personnel', support: 'NO',
    evidenceSource: 'RULE — reference files evidence remote support channels only',
    triggers: ['on-site support', 'resident engineer', 'staff stationed'],
  },
];

/**
 * Reference-data inconsistencies found across the supplied files. Surfaced in
 * the Configuration page so nobody quotes an unverified figure into a bid.
 */
export const REFERENCE_DATA_NOTES: string[] = [
  'Legal entity differs by market: SDS Manager Inc. (Delaware, EIN 38-4260254, incorporated 23/03/2023) for the US; SDS Manager AS (Norway, org. 980 243 699, Thunesvei 2 Oslo) for EU/UK. Pick the entity that matches the tender jurisdiction.',
  'Headcount is stated as 350+ (IDOH) and 250+ (Mayoly). SDS document count is stated as 16 million (IDOH), 13M+ (Company Profile). Country coverage is 30+ (IDOH) and 50+ (Company Profile).',
  'Company age/founding is given as "since 2010" (Mayoly), "over 20 years experience" (Træna) and "over 18 years" (Company Profile), while SDS Manager Inc. was incorporated in 2023.',
  'Company Profile p.14 advertises free on-site physical chemical inventory. This directly contradicts the on-site non-fit business rule and is modelled as CONFLICTED, not NO.',
  'Uptime SLA is only evidenced at 99.7% (Træna). Do not answer 99.9%+ availability questions from these files.',
  'Support hours are evidenced as 8am–4pm CST plus an emergency call centre (IDOH). 24/7 support is not established.',
];
