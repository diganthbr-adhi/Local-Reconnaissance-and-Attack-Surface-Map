export type NavSection =
  | 'overview'
  | 'commands'
  | 'inventory'
  | 'diagram'
  | 'risks';

export type InventoryTab = 'services' | 'routes' | 'headers' | 'inputs';

export type ReconPhase = 'Scope' | 'Network' | 'HTTP' | 'Routes' | 'Inputs';

export type Severity = 'High' | 'Medium' | 'Low' | 'Info';

export type Protocol = 'tcp' | 'udp';

export type PortState = 'open' | 'filtered' | 'closed';

export type HeaderPosture =
  | 'Present'
  | 'Missing'
  | 'Misconfigured'
  | 'Info Leak';

export type AuthLevel = 'Public' | 'Session' | 'Admin' | 'Internal';

export type InputLocation =
  | 'Query'
  | 'Form Body'
  | 'JSON Body'
  | 'Cookie'
  | 'Header'
  | 'Path Param';

export type ObservationKind = 'service' | 'route' | 'header' | 'input';

export type RiskCategory =
  | 'Exposure'
  | 'Auth & Session'
  | 'Config & Headers'
  | 'Input Surface'
  | 'Outdated Component'
  | 'Info Disclosure';

export interface ScopeChecklist {
  writtenAuth: boolean;
  isolatedVlan: boolean;
  egressBlocked: boolean;
  redactionEnabled: boolean;
}

export interface ScopeConfig {
  targetHost: string;
  targetLabel: string;
  labCidr: string;
  analystNode: string;
  analystName: string;
  authReference: string;
  environmentType: string;
  recordedAt: string;
  notes: string;
  checklist: ScopeChecklist;
}

export interface ScopeValidationResult {
  isValidSyntax: boolean;
  isPrivateRange: boolean;
  isWithinCidr: boolean;
  isApproved: boolean;
  classification: string;
  reason: string;
  cidrRangeLabel: string;
  hostType: 'ipv4' | 'hostname' | 'invalid';
}

export interface RedactionMatch {
  category: string;
  count: number;
}

export interface CommandLogEntry {
  id: string;
  timestamp: string;
  phase: ReconPhase;
  tool: string;
  command: string;
  rawOutput: string;
  sanitizedOutput: string;
  redactions: RedactionMatch[];
  operatorNote: string;
  targetVerified: boolean;
}

export interface ServiceRecord {
  id: string;
  port: number;
  protocol: Protocol;
  state: PortState;
  service: string;
  product: string;
  version: string;
  banner: string;
  exposure: 'Lab Network' | 'Host Local' | 'Segmented';
  evidenceCommandId: string;
  notes: string;
}

export interface RouteRecord {
  id: string;
  serviceId: string;
  method: string;
  path: string;
  status: number;
  auth: AuthLevel;
  contentType: string;
  evidenceCommandId: string;
  notes: string;
}

export interface HeaderRecord {
  id: string;
  serviceId: string;
  name: string;
  value: string;
  posture: HeaderPosture;
  evidenceCommandId: string;
  notes: string;
}

export interface InputRecord {
  id: string;
  serviceId: string;
  routeId: string;
  name: string;
  location: InputLocation;
  inputType: string;
  validationHint: string;
  evidenceCommandId: string;
  notes: string;
}

export interface ObservationRef {
  kind: ObservationKind;
  id: string;
}

export interface RiskHypothesis {
  id: string;
  title: string;
  severity: Severity;
  category: RiskCategory;
  status: 'Open Hypothesis' | 'Needs Review' | 'Mitigated';
  observationRefs: ObservationRef[];
  evidenceCommandId: string;
  rationale: string;
  safeCheck: string;
  remediation: string;
}

export interface LabWorkspace {
  schemaVersion: string;
  scope: ScopeConfig;
  commands: CommandLogEntry[];
  services: ServiceRecord[];
  routes: RouteRecord[];
  headers: HeaderRecord[];
  inputs: InputRecord[];
  risks: RiskHypothesis[];
  isSampleData: boolean;
}
