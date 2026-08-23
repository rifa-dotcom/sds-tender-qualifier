import type { CategoryKey } from '@/lib/types';

// ---------------------------------------------------------------------------
// Everything the engine keys off lives here. Change this file (or override it
// from the Configuration page) and the whole pipeline changes behaviour — no
// engine code needs editing.
// ---------------------------------------------------------------------------

export interface ConceptGroup {
  id: string;
  label: string;
  /** Literal phrases. Matched case-insensitively on word boundaries. */
  terms: string[];
  /** Terms that suggest the concept without naming it (Layer 2). */
  related?: string[];
}

export interface NegativeRule {
  id: string;
  label: string;
  category: CategoryKey;
  /** Phrases that put this rule in play. */
  triggers: string[];
  /** Activity verbs that must also appear for the rule to fire. */
  activities?: string[];
  points: number;
  /** Mandatory + supplier-responsible instances force NON_FIT. */
  blocking: boolean;
  /** Shown in the "why this is a problem" panel. */
  rationale: string;
  /**
   * Fallback rules never fire on keywords. They catch clauses where the
   * linguistic analysis found a supplier-side physical or hosting obligation
   * that none of the phrase-based rules anticipated — for example
   * "Training shall be conducted at the customer's site", which names no
   * supplier and matches no trigger phrase, but still puts someone on a plane.
   */
  fallback?: boolean;
}

export interface PositiveRule {
  id: string;
  label: string;
  category: CategoryKey;
  triggers: string[];
  points: number;
  /** Capability key this maps to, for the capability-matrix lookup. */
  capability?: string;
}

export interface RulesConfig {
  version: string;
  relevance: ConceptGroup[];
  positive: PositiveRule[];
  negative: NegativeRule[];
  onSiteMarkers: string[];
  /** Cancels an on-site reading: "remote", "virtual", "via web conference". */
  remoteNegators: string[];
  supplierTerms: string[];
  customerTerms: string[];
  /** Subjects that mean "the software", not a person who must travel. */
  systemTerms: string[];
  thirdPartyTerms: string[];
  mandatoryTerms: string[];
  optionalTerms: string[];
  /** Verbs describing work that would need someone physically present. */
  physicalActivities: string[];
  /** Phrases that describe users reaching the system, not vendors travelling. */
  accessPhrases: string[];
  scoring: {
    verdictThresholds: { strongMatch: number; partialMatch: number };
    /** Below this relevance score the tender is LOW_RELEVANCE regardless. */
    minRelevanceScore: number;
    /** Cap so a long tender doesn't inflate its score by repetition. */
    maxPointsPerRule: number;
    baseScore: number;
  };
}

export const DEFAULT_RULES: RulesConfig = {
  version: '1.0.0',

  // -- Category 1: is this tender even about SDS / chemical management? -----
  relevance: [
    {
      id: 'sds_core',
      label: 'Safety Data Sheet management',
      terms: [
        'sds', 'msds', 'safety data sheet', 'safety data sheets', 'sds management',
        'sds library', 'sds database', 'sds repository', 'sds authoring',
        'sds distribution', 'material safety data sheet', 'stoffkartotek',
        'sikkerhetsdatablad', 'fiche de données de sécurité', 'sicherheitsdatenblatt',
      ],
      related: [
        'hazard communication documentation', 'hazcom documentation',
        'chemical safety documentation', 'substance documentation',
        'product safety documentation', 'ghs documentation',
      ],
    },
    {
      id: 'chemical_mgmt',
      label: 'Chemical / hazardous substance management',
      terms: [
        'chemical management', 'chemical inventory', 'chemical register',
        'hazardous chemical', 'hazardous substance', 'hazardous material',
        'dangerous goods', 'chemical compliance', 'chemical tracking',
        'substance inventory', 'coshh', 'reach', 'clp', 'ghs', 'whmis',
      ],
      related: [
        'controlled substances register', 'substance risk assessment',
        'chemical approval workflow', 'restricted substance',
      ],
    },
    {
      id: 'ehs_software',
      label: 'EHS software with chemical scope',
      terms: [
        'ehs software', 'hse software', 'ehs system', 'health and safety software',
        'hazard communication', 'occupational safety software',
      ],
      related: ['safety management system', 'compliance management platform'],
    },
  ],

  // -- Positive scoring rules ----------------------------------------------
  positive: [
    { id: 'p_sds_mgmt', label: 'SDS management requirement', category: 'SDS_RELEVANCE', points: 20, capability: 'sds_repository',
      triggers: ['sds management', 'manage safety data sheet', 'sds system', 'sds platform', 'sds solution', 'safety data sheet management', 'digital sds', 'stoffkartotek'] },
    { id: 'p_chem_mgmt', label: 'Chemical management requirement', category: 'SDS_RELEVANCE', points: 15, capability: 'chemical_inventory',
      triggers: ['chemical management', 'hazardous substance management', 'chemical compliance', 'substance register'] },
    { id: 'p_sds_authoring', label: 'SDS authoring / generation requirement', category: 'FUNCTIONAL_FIT', points: 15, capability: 'sds_authoring',
      triggers: ['sds authoring', 'author safety data sheets', 'sds creation', 'create safety data sheets', 'generate safety data sheets', 'sds generation'] },
    { id: 'p_saas', label: 'Cloud / SaaS delivery required', category: 'SAAS_CLOUD', points: 10, capability: 'saas_cloud',
      triggers: ['saas', 'software as a service', 'cloud-based', 'cloud based', 'cloud hosted', 'cloud-hosted', 'subscription software', 'hosted solution', 'skybasert'] },
    { id: 'p_inventory', label: 'Chemical inventory functionality', category: 'FUNCTIONAL_FIT', points: 10, capability: 'chemical_inventory',
      triggers: ['chemical inventory', 'inventory of chemicals', 'stock tracking', 'quantity tracking', 'substance inventory', 'inventory module'] },
    { id: 'p_hazcom', label: 'Hazard communication requirement', category: 'FUNCTIONAL_FIT', points: 10, capability: 'hazcom_compliance',
      triggers: ['hazard communication', 'hazcom', '1910.1200', 'ghs compliance', 'clp compliance', 'reach compliance', 'coshh'] },
    { id: 'p_web', label: 'Web / browser-based access', category: 'SAAS_CLOUD', points: 5, capability: 'web_access',
      triggers: ['web-based', 'web based', 'browser-based', 'via a web browser', 'through a web browser', 'nettleser'] },
    { id: 'p_api', label: 'Integration / API requirement', category: 'FUNCTIONAL_FIT', points: 5, capability: 'rest_api',
      triggers: ['api', 'rest api', 'integration with', 'webhook', 'sftp', 'single sign-on', 'sso', 'active directory'] },
    { id: 'p_qr', label: 'QR code access', category: 'FUNCTIONAL_FIT', points: 5, capability: 'qr_access',
      triggers: ['qr code', 'qr-code', 'qr poster'] },
    { id: 'p_labels', label: 'Label generation', category: 'FUNCTIONAL_FIT', points: 5, capability: 'labels',
      triggers: ['secondary container label', 'clp label', 'ghs label', 'nfpa label', 'hmis label', 'label generation', 'label printing'] },
    { id: 'p_mobile', label: 'Mobile access', category: 'FUNCTIONAL_FIT', points: 5, capability: 'mobile_offline',
      triggers: ['mobile app', 'mobile access', 'ios and android', 'offline access', 'smartphone access'] },
    { id: 'p_multilang', label: 'Multilingual SDS', category: 'FUNCTIONAL_FIT', points: 5, capability: 'multilanguage',
      triggers: ['multilingual', 'multi-language', 'multiple languages', 'in french', 'in norwegian', 'language versions'] },
    { id: 'p_reporting', label: 'Reporting / audit trail', category: 'FUNCTIONAL_FIT', points: 5, capability: 'reporting',
      triggers: ['audit trail', 'audit log', 'compliance report', 'reporting dashboard', 'management reporting', 'tier ii'] },
  ],

  // -- Negative / blocking rules -------------------------------------------
  negative: [
    {
      id: 'n_onsite_installation', label: 'Vendor on-site installation', category: 'PHYSICAL_ONSITE', points: -40, blocking: true,
      triggers: ['on-site installation', 'onsite installation', 'physical installation', 'install at', 'installation at the customer', 'installation at customer premises', 'physical installation and commissioning'],
      activities: ['install', 'installation', 'commission', 'commissioning'],
      rationale: 'The clause assigns physical installation work to the supplier and requires supplier personnel at customer premises. SDS Manager is delivered as a cloud service with no installable on-site component.',
    },
    {
      id: 'n_onsite_implementation', label: 'Vendor on-site implementation', category: 'PHYSICAL_ONSITE', points: -40, blocking: true,
      triggers: ['on-site implementation', 'onsite implementation', 'implementation at the customer', 'implementation at customer premises', 'customer-site implementation', 'on-site deployment', 'onsite deployment', 'on-site configuration', 'onsite configuration'],
      activities: ['implement', 'implementation', 'deploy', 'deployment', 'configure', 'configuration', 'roll out', 'rollout'],
      rationale: 'Implementation is required to take place at the customer location with supplier personnel present. SDS Manager implements remotely.',
    },
    {
      id: 'n_onsite_training', label: 'Vendor on-site training', category: 'PHYSICAL_ONSITE', points: -25, blocking: false,
      triggers: ['on-site training', 'onsite training', 'training at the customer', 'training at customer premises', 'classroom training at', 'in-person training', 'face-to-face training'],
      activities: ['train', 'training', 'instruct', 'workshop'],
      rationale: 'Training is required to be delivered in person at customer locations. SDS Manager provides remote/video training only. Confirm whether remote delivery is acceptable before disqualifying.',
    },
    {
      id: 'n_onsite_inventory', label: 'Vendor-performed on-site chemical inventory', category: 'PHYSICAL_ONSITE', points: -40, blocking: true,
      triggers: ['on-site inventory', 'onsite inventory', 'physical inventory', 'walk-down', 'walkdown', 'inventory at each facility', 'inventory of all chemicals at'],
      activities: ['conduct', 'perform', 'carry out', 'undertake', 'inventory', 'count', 'survey'],
      rationale: 'The supplier is required to physically attend and inventory chemicals. Note: the SDS Manager company profile advertises a free on-site inventory line item — confirm internally before treating as an automatic blocker.',
    },
    {
      id: 'n_onsite_data_collection', label: 'On-site data collection / scanning by vendor', category: 'PHYSICAL_ONSITE', points: -40, blocking: true,
      triggers: ['on-site data collection', 'on-site scanning', 'onsite scanning', 'scan all', 'scan the containers', 'barcode all containers', 'data capture at each site', 'label every container'],
      activities: ['scan', 'collect', 'capture', 'photograph', 'tag', 'label'],
      rationale: 'The supplier must physically capture data at customer sites. SDS Manager supplies the tooling; the customer performs container-level capture.',
    },
    {
      id: 'n_onsite_migration', label: 'On-site data migration', category: 'PHYSICAL_ONSITE', points: -30, blocking: false,
      triggers: ['on-site migration', 'onsite migration', 'migration at the customer', 'migrate data on site', 'data migration on-site'],
      activities: ['migrate', 'migration', 'transfer'],
      rationale: 'Migration is scoped to happen at the customer location. SDS Manager performs migration remotely and free of charge.',
    },
    {
      id: 'n_site_visits', label: 'Mandatory site visits / facility-by-facility attendance', category: 'PHYSICAL_ONSITE', points: -40, blocking: true,
      triggers: ['site visit', 'site survey', 'visit each facility', 'visit each site', 'visit every location', 'facility-by-facility', 'attend each site', 'shall be present on site', 'personnel shall be present', 'presence at each'],
      activities: ['visit', 'attend', 'survey', 'inspect', 'be present'],
      rationale: 'The supplier is required to travel to customer facilities. This conflicts with the fully remote delivery model.',
    },
    {
      id: 'n_on_premise', label: 'On-premise / customer-infrastructure deployment', category: 'ON_PREMISE', points: -40, blocking: true,
      triggers: ['on-premise', 'on premises', 'on-premises deployment', "customer's server", 'customer server', 'customer data centre', 'customer data center', 'internal server', 'client infrastructure', 'installed on the customer', 'hosted on customer infrastructure', 'hosted within the authority', 'our own servers', 'buyer-hosted'],
      activities: ['install', 'host', 'deploy', 'run'],
      rationale: 'The tender requires the software to run on infrastructure the customer controls. SDS Manager is a multi-tenant SaaS platform and is not offered as a customer-hosted installation.',
    },
    {
      id: 'n_hardware', label: 'Hardware supply / installation', category: 'PHYSICAL_ONSITE', points: -40, blocking: true,
      triggers: ['supply and install hardware', 'hardware installation', 'provide kiosks', 'install terminals', 'supply tablets', 'install printers', 'cabling', 'commissioning of equipment'],
      activities: ['install', 'supply', 'mount', 'commission'],
      rationale: 'Physical hardware supply or installation is out of scope for a pure software subscription.',
    },
    {
      id: 'n_onsite_support', label: 'On-site support / resident personnel', category: 'PHYSICAL_ONSITE', points: -30, blocking: false,
      triggers: ['on-site support', 'onsite support', 'resident engineer', 'dedicated on-site', 'staff stationed at', 'presence at the buyer'],
      activities: ['support', 'station', 'base'],
      rationale: 'Ongoing physical presence is required. SDS Manager supports customers remotely via ticketing, email and phone.',
    },
    {
      id: 'n_sds_authoring_scope', label: 'Author original SDS on behalf of the buyer', category: 'FUNCTIONAL_FIT', points: -10, blocking: false,
      triggers: ['author safety data sheets on behalf', 'produce sds for our products', 'create sds for manufactured products', 'sds authoring service', 'regulatory authoring'],
      activities: ['author', 'write', 'produce', 'compile'],
      rationale: 'Authoring original SDS for the buyer\'s own manufactured products is not established anywhere in the SDS Manager reference material. Treat as Unknown / Requires Verification rather than a supported capability.',
    },
    {
      id: 'n_onsite_unattributed', label: 'Supplier attendance implied without a named activity', category: 'PHYSICAL_ONSITE', points: -25, blocking: false, fallback: true,
      triggers: [],
      rationale: 'The clause places work at a customer location on the supplier side, but does not use any of the standard on-site phrasings. Read the surrounding section before relying on this.',
    },
    {
      id: 'n_on_premise_unattributed', label: 'Customer-controlled hosting implied', category: 'ON_PREMISE', points: -25, blocking: false, fallback: true,
      triggers: [],
      rationale: 'The clause implies the software runs on infrastructure the customer controls, without using standard on-premise phrasing. Confirm the intended deployment model.',
    },
  ],

  onSiteMarkers: [
    'on-site', 'onsite', 'on site', 'customer premises', "customer's premises",
    'customer facility', 'customer facilities', "customer's site", 'client site',
    'client premises', 'buyer premises', 'our premises', 'our facilities',
    'each location', 'each facility', 'each site', 'in person', 'in-person',
    'physically', 'physical presence', 'at our sites', 'på stedet',
  ],

  remoteNegators: [
    'remote', 'remotely', 'virtual', 'virtually', 'online', 'web conference',
    'video conference', 'videomøte', 'teams', 'zoom', 'webinar', 'telephone',
    'no installation required', 'without installation', 'uten installasjon',
    'may be replaced by remote', 'or remote', 'remote alternative',
  ],

  supplierTerms: [
    'supplier', 'suppliers', 'vendor', 'vendors', 'contractor', 'contractors',
    'bidder', 'bidders', 'tenderer', 'tenderers', 'provider', 'service provider',
    'successful bidder', 'awarded supplier', 'the company shall', 'leverandør',
    'consultant', 'implementation partner', 'supplier personnel', 'vendor personnel',
    'contractor personnel', 'supplier staff', 'vendor staff',
  ],

  customerTerms: [
    'customer', 'customers', 'client', 'buyer', 'authority', 'contracting authority',
    'the council', 'the agency', 'the department', 'the trust', 'the university',
    'our staff', 'our employees', 'our personnel', 'customer personnel',
    'customer staff', 'client personnel', 'end user', 'end users', 'employees',
    'site users', 'kommunen', 'oppdragsgiver',
  ],

  systemTerms: [
    'the system', 'the platform', 'the solution', 'the software', 'the application',
    'the tool', 'the portal', 'the database', 'the service', 'the product',
    'løsningen', 'systemet', 'la solution',
  ],

  thirdPartyTerms: [
    'third party', 'third-party', 'subcontractor', 'sub-contractor',
    'incumbent supplier', 'existing supplier', 'partner organisation',
  ],

  mandatoryTerms: [
    'shall', 'must', 'is required to', 'are required to', 'required to',
    'will be responsible for', 'is responsible for', 'are responsible for',
    'mandatory', 'obligatory', 'minimum requirement', 'essential',
    'must have', 'shall provide', 'shall perform', 'shall ensure',
    'skal', 'må', 'doit', 'obligatoire',
  ],

  optionalTerms: [
    'may', 'optional', 'optionally', 'if required', 'where applicable',
    'preferred', 'preferably', 'desirable', 'nice to have', 'would be advantageous',
    'advantageous', 'could have', 'should have', 'is welcome', 'at the discretion',
    'if requested', 'as an option', 'alternatively', 'ønskelig', 'kan',
  ],

  physicalActivities: [
    'install', 'installation', 'installing', 'implement', 'implementation',
    'implementing', 'deploy', 'deployment', 'deploying', 'configure',
    'configuration', 'commission', 'commissioning', 'migrate', 'migration',
    'train', 'training', 'scan', 'scanning', 'inventory', 'stocktake',
    'visit', 'attend', 'survey', 'inspect', 'collect', 'capture', 'label',
    'mount', 'cabling', 'walk-down', 'roll out', 'rollout', 'set up', 'setup',
  ],

  accessPhrases: [
    'access to', 'shall provide access', 'available to users', 'accessible',
    'view sds', 'retrieve sds', 'look up', 'consult the', 'read the sds',
    'at the point of use', 'from their workstations', 'from any device',
    'employees can access', 'staff can access', 'users can access',
    'display', 'availability of', 'shall be available',
  ],

  scoring: {
    verdictThresholds: { strongMatch: 70, partialMatch: 40 },
    minRelevanceScore: 1,
    maxPointsPerRule: 40,
    baseScore: 0,
  },
};
