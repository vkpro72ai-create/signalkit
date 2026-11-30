/**
 * Minimal typed API client for the web app. Reads the bearer token saved at
 * login. Server stays the single source of truth; this never imports server-only
 * packages (e.g. @signalkit/llm pulls node:crypto and must not reach the browser).
 */
import type { LocaleCode, ResearchBriefTranslation, ResearchBriefView } from '@signalkit/shared';

export const API_BASE = process.env.NEXT_PUBLIC_API_URL?.trim() || '';

function authHeaders(): Record<string, string> {
  const token = typeof window !== 'undefined' ? window.localStorage.getItem('signalkit_token') : null;
  return token ? { authorization: `Bearer ${token}` } : {};
}

/**
 * No token, or the API rejected it (expired/invalid) — every page's fetch
 * would otherwise show a generic "something went wrong". Send the user to
 * sign in instead, once per navigation.
 */
function redirectToLogin() {
  if (typeof window === 'undefined') return;
  if (window.location.pathname === '/login') return;
  window.location.href = '/login';
}

export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, { headers: authHeaders() });
  if (res.status === 401) {
    redirectToLogin();
    throw new Error('http_401');
  }
  if (!res.ok) throw new Error(`http_${res.status}`);
  return (await res.json()) as T;
}

async function apiSend<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...authHeaders() },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401) {
    redirectToLogin();
    throw new Error('http_401');
  }
  if (!res.ok) {
    let code = `http_${res.status}`;
    try {
      const data = (await res.json()) as { code?: string };
      if (data.code) code = data.code;
    } catch {
      /* ignore */
    }
    throw new Error(code);
  }
  return (await res.json()) as T;
}

export const apiPost = <T>(path: string, body?: unknown) => apiSend<T>('POST', path, body);
export const apiPut = <T>(path: string, body?: unknown) => apiSend<T>('PUT', path, body);
export const apiPatch = <T>(path: string, body?: unknown) => apiSend<T>('PATCH', path, body);
export const apiDelete = <T>(path: string) => apiSend<T>('DELETE', path);

export interface CountryView {
  code: string;
  primaryLanguage: string;
  names: Record<string, string>;
}
export interface MeWorkspaces {
  user: { id: string; email: string; displayName: string | null };
  memberships: { workspace: { id: string; name: string }; role: string; billingPlan: string }[];
  settings: {
    countryOfResidence: string | null;
    geoConsentStatus: string;
    detectedCountry: string | null;
    interfaceLocale?: string;
    defaultDocumentLanguage?: string;
    fallbackLanguage?: string;
  } | null;
}

export async function firstWorkspaceId(): Promise<string | null> {
  const me = await apiGet<MeWorkspaces>('/me');
  return me.memberships[0]?.workspace.id ?? null;
}

// ── Workspace / project bootstrap ────────────────────────────────────────────

export interface ProjectView {
  id: string;
  name: string;
  status: string;
  marketScope: string;
  targetCountry: string | null;
  createdAt: string;
}

export interface WorkspaceSettingsView {
  id: string;
  workspaceId: string;
  defaultLocale: string;
  whiteLabelEnabled: boolean;
  brandName: string | null;
  hideSignalKitBrand: boolean;
  aiEngineName: string | null;
}

export const workspaceApi = {
  create: (name: string) =>
    apiPost<{ id: string; name: string }>('/workspaces', {
      name,
      slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
    }),
  listProjects: (workspaceId: string, opts?: { includeArchived?: boolean }) =>
    apiGet<ProjectView[]>(`/workspaces/${workspaceId}/projects?view=compact${opts?.includeArchived ? '&includeArchived=true' : ''}`),
  getBrief: (workspaceId: string, projectId: string) =>
    apiGet<ResearchBriefView>(`/workspaces/${workspaceId}/projects/${projectId}/brief`),
  translateBrief: (workspaceId: string, projectId: string, input: { locale: LocaleCode; revision: string; part: number }) =>
    apiPost<ResearchBriefTranslation>(`/workspaces/${workspaceId}/projects/${projectId}/brief/translation`, input),
  createProject: (workspaceId: string, name: string, goal?: string) =>
    apiPost<ProjectView>(`/workspaces/${workspaceId}/projects`, { name, goal, marketScope: 'global' }),
  archiveProject: (workspaceId: string, id: string, archived: boolean) =>
    apiPatch<ProjectView>(`/workspaces/${workspaceId}/projects/${id}/archive`, { archived }),
  deleteProject: (workspaceId: string, id: string) =>
    apiDelete<{ id: string; deleted: boolean }>(`/workspaces/${workspaceId}/projects/${id}`),
  getSettings: (workspaceId: string) => apiGet<WorkspaceSettingsView>(`/workspaces/${workspaceId}/settings`),
  updateSettings: (workspaceId: string, body: Partial<Pick<WorkspaceSettingsView, 'aiEngineName'>>) =>
    apiPut<WorkspaceSettingsView>(`/workspaces/${workspaceId}/settings`, body),
};

export interface NicheSummary {
  id: string;
  projectId: string;
  title: string;
  oneLiner: string;
  riskLevel: string;
  scores: { totalScore: number; confidenceLevel: string; confidenceValue: number }[];
}

/** Opportunity card shape — workspace-wide, evidence-backed, no fabricated fields. */
export interface OpportunityCard {
  id: string;
  name: string;
  oneLiner: string;
  whyNow: string;
  riskLevel: string;
  projectId: string;
  targetMarket: string | null;
  evidenceCount: number;
  opportunityScore: number;
  confidence: { level: string; value: number };
  ventureScaleScore: number | null;
  ventureScaleLevel: string | null;
  buildReadinessScore: number | null;
}

export interface AiRunMetadata {
  provider: string;
  model: string;
  task: string;
  status: string;
  durationMs: number;
  inputTokens?: number | null;
  outputTokens?: number | null;
  estimatedCost?: number | null;
  generatedAt: string;
  usageLogId?: string | null;
  mode?: string | null;
}

export interface GeneratedOpportunityCard extends OpportunityCard {
  assumptions?: string[];
  risks?: string[];
  validationQuestions?: string[];
  generationMetadata?: AiRunMetadata | null;
}

export interface DiscoverOpportunitiesInput {
  market?: string;
  marketScope?: string;
  locations?: string[];
  directions?: string[];
  subthemes?: string[];
  audiences?: string[];
  buyerType?: 'consumer' | 'smb' | 'enterprise' | 'agency' | 'government' | 'mixed';
  productFormats?: string[];
  riskTolerance?: 'low' | 'medium' | 'high';
  mvpTimeline?: '2_weeks' | '6_weeks' | '3_months';
  evidenceMode?: 'starter_hypothesis' | 'source_backed' | 'deep_research';
  investorLens?: boolean;
  verticals?: string[];
  language?: string;
  role?: string;
  mode?: 'find_opportunities';
  confirmReplace?: boolean;
}

export interface DiscoverOpportunitiesResult {
  niches: number;
  opportunities: GeneratedOpportunityCard[];
  generation: AiRunMetadata;
}

export interface CreateOpportunityFromIdeaInput {
  founderIdea: string;
  targetMarket?: string;
  targetAudience?: string;
  productFormat?: string;
  outputLanguage?: string;
  evidenceMode?: 'starter_hypothesis' | 'source_backed' | 'deep_research';
  riskTolerance?: 'low' | 'medium' | 'high';
}

export interface RadarSummary {
  opportunitiesFound: { total: number; deltaPct: number | null };
  avgConfidence: { value: number; level: string; deltaPct: number | null };
  investorInterest: { level: string; deltaPct: number | null };
  aiEngine: { displayName: string | null; active: boolean; lastActiveAt: string | null };
}

export const opportunityApi = {
  list: (workspaceId: string, projectId: string) =>
    apiGet<NicheSummary[]>(`/workspaces/${workspaceId}/projects/${projectId}/niches`),
  listAll: (workspaceId: string, projectId?: string) =>
    apiGet<OpportunityCard[]>(`/workspaces/${workspaceId}/niches${projectId ? `?projectId=${projectId}` : ''}`),
  discover: (workspaceId: string, projectId: string, body?: DiscoverOpportunitiesInput) =>
    apiPost<DiscoverOpportunitiesResult>(`/workspaces/${workspaceId}/projects/${projectId}/discover-niches`, body ?? {}),
  createFromIdea: (workspaceId: string, projectId: string, body: CreateOpportunityFromIdeaInput) =>
    apiPost<DiscoverOpportunitiesResult>(`/workspaces/${workspaceId}/projects/${projectId}/niches/from-idea`, body),
  radarSummary: (workspaceId: string, projectId: string) =>
    apiGet<RadarSummary>(`/workspaces/${workspaceId}/projects/${projectId}/radar-summary`),
  clearRejected: (workspaceId: string, projectId: string) =>
    apiDelete<{ deletedCount: number }>(`/workspaces/${workspaceId}/projects/${projectId}/niches/rejected`),
};

export interface PackListItem {
  id: string;
  title: string;
  primaryLanguage: string;
  depth: string;
  status: string;
  documents: { id: string }[];
  qualityGate: { status: string } | null;
}

export interface WorkspacePackListItem extends PackListItem {
  projectId: string;
  niche: { id: string; title: string };
}

export const packListApi = {
  listForNiche: (workspaceId: string, nicheId: string) =>
    apiGet<PackListItem[]>(`/workspaces/${workspaceId}/niches/${nicheId}/packs`),
  listForWorkspace: (workspaceId: string, projectId?: string) =>
    apiGet<WorkspacePackListItem[]>(`/workspaces/${workspaceId}/packs${projectId ? `?projectId=${projectId}` : ''}`),
};

export interface DocumentCommentView {
  id: string;
  authorId: string;
  body: string;
  status: string;
  sectionHeading: string | null;
  createdAt: string;
}

export const commentApi = {
  list: (workspaceId: string, packId: string, documentId: string) =>
    apiGet<DocumentCommentView[]>(`/workspaces/${workspaceId}/packs/${packId}/documents/${documentId}/comments`),
  create: (workspaceId: string, packId: string, documentId: string, body: string, sectionHeading?: string) =>
    apiPost<DocumentCommentView>(`/workspaces/${workspaceId}/packs/${packId}/documents/${documentId}/comments`, { body, sectionHeading }),
  resolve: (workspaceId: string, commentId: string) =>
    apiPost<DocumentCommentView>(`/workspaces/${workspaceId}/comments/${commentId}/resolve`),
  openSummary: (workspaceId: string, packId: string) =>
    apiGet<{ documentsAffected: number }>(`/workspaces/${workspaceId}/packs/${packId}/comments/open-summary`),
};

export interface ApplyCommentsResult {
  documentsAffected: number;
  documentsUpdated: number;
  documentsFailed: number;
  results: Array<{ documentId: string; status: 'updated' | 'failed'; title?: string; commentsResolved?: number; error?: string }>;
}

export const packApi = {
  applyComments: (workspaceId: string, packId: string) =>
    apiPost<ApplyCommentsResult>(`/workspaces/${workspaceId}/packs/${packId}/apply-comments`),
};

// ── LLM connections (AI Engine) ──────────────────────────────────────────────

export interface LlmConnectionView {
  id: string;
  workspaceId: string;
  userId: string | null;
  provider: string;
  label: string;
  maskedKey: string;
  baseUrl: string | null;
  status: string;
  createdAt: string;
}

export interface LlmSettingsView {
  id: string;
  workspaceId: string;
  mode: 'byok' | 'platform';
  defaultModelId: string | null;
  fallbackModelId: string | null;
}

export interface LlmSmokeResult {
  ok: boolean;
  provider?: string;
  modelId?: string;
  task?: string;
  text?: string;
  usageLogged?: boolean;
  latencyMs?: number;
  latency?: number;
  inputTokens?: number;
  outputTokens?: number;
  tokens?: { inputTokens: number; outputTokens: number };
  estimatedCost?: number;
  code?: string;
  message?: string;
}

export interface UsageSummary {
  recent: Array<{
    id: string;
    provider: string;
    model: string;
    taskType: string;
    estimatedCost: number;
    latencyMs: number;
    status: string;
    errorCode: string | null;
    createdAt: string;
  }>;
  totals: { _count: number; _sum: { estimatedCost: number | null; inputTokens: number | null; outputTokens?: number | null } };
  byProvider: Array<{ provider?: string; _count: number; _sum: { estimatedCost: number | null } }>;
  byModel: Array<{ model?: string; _count: number; _sum: { estimatedCost: number | null } }>;
  byTask: Array<{ taskType?: string; _count: number; _sum: { estimatedCost: number | null } }>;
  failures: number;
  mostExpensive: Array<{ id: string; model: string; taskType: string; estimatedCost: number }>;
}

export const llmApi = {
  connections: (workspaceId: string) => apiGet<LlmConnectionView[]>(`/llm/connections?workspaceId=${workspaceId}`),
  models: () => apiGet<CatalogModelView[]>('/llm/models'),
  refreshModels: (workspaceId?: string) =>
    apiPost<{ refreshed: number; byProvider: Record<string, number>; failures: Record<string, string>; message: string }>(
      workspaceId ? `/llm/models/refresh?workspaceId=${encodeURIComponent(workspaceId)}` : '/llm/models/refresh',
    ),
  providers: () => apiGet<ProviderView[]>('/llm/providers'),
  connect: (input: { workspaceId: string; provider: string; apiKey: string; label: string; baseUrl?: string; defaultModelId?: string }) =>
    apiPost<LlmConnectionView>('/llm/providers/connect', input),
  testStored: (id: string, workspaceId: string) =>
    apiPost<{ ok: boolean; message?: string }>(`/llm/connections/${id}/test?workspaceId=${workspaceId}`),
  remove: (id: string, workspaceId: string) => apiDelete(`/llm/connections/${id}?workspaceId=${workspaceId}`),
  settings: (workspaceId: string) => apiGet<LlmSettingsView>(`/llm/settings?workspaceId=${workspaceId}`),
  updateSettings: (input: { workspaceId: string; mode?: 'byok' | 'platform'; defaultModelId?: string; fallbackModelId?: string }) =>
    apiPut<LlmSettingsView>('/llm/settings', input),
  smoke: (input: { workspaceId: string; prompt?: string }) => apiPost<LlmSmokeResult>('/llm/smoke', input),
  usage: (workspaceId: string) => apiGet<UsageSummary>(`/llm/usage?workspaceId=${workspaceId}`),
};

// ── Account / entitlements ────────────────────────────────────────────────────

export interface EntitlementsView {
  plan: string;
  isPro: boolean;
  canExportPDF: boolean;
  canExportBundle: boolean;
  canExportMarkdown: boolean;
  canFullPack: boolean;
  canBuildBlueprint: boolean;
  canVentureThesis: boolean;
  canMultiMarket: boolean;
  canAdvancedBlueprintDetails: boolean;
  canDiscovery: boolean;
  canCreateWorkspace: boolean;
  canCreateProject: boolean;
}

export const accountApi = {
  entitlements: () => apiGet<EntitlementsView>('/me/entitlements'),
};

export const PROVIDER_LABELS: Record<string, string> = {
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  google: 'Google Gemini',
  mistral: 'Mistral',
  deepseek: 'DeepSeek',
  openrouter: 'OpenRouter',
  openai_compatible: 'Custom OpenAI-compatible',
  custom: 'Custom',
};

/** Catalog model shape returned by GET /llm/models (subset used by the UI). */
export interface CatalogModelView {
  id: string;
  provider: string;
  modelId: string;
  displayName: string;
  contextWindow: number;
  inputTokenPrice: number;
  outputTokenPrice: number;
  currency: string;
  pricingSource: string | null;
  ratingOverall: number | null;
  speedRating: number | null;
  privacyRating: number | null;
  strengths: string[];
  weaknesses: string[];
  bestUseCases: string[];
  supportedLanguages: string[];
}

export interface ProviderView {
  type: string;
  displayName: string;
  defaultBaseUrl: string | null;
  requiresBaseUrl: boolean;
}

/** Browser-side pack-cost estimate (mirrors @signalkit/llm; kept node-free). */
const PACK_TOKENS: Record<string, { input: number; output: number }> = {
  quick_opportunity: { input: 8_000, output: 6_000 },
  build_ready: { input: 40_000, output: 60_000 },
  investor_grade: { input: 30_000, output: 42_000 },
  agency_client: { input: 35_000, output: 48_000 },
  ai_agent_engineering: { input: 45_000, output: 72_000 },
};

export function estimatePackCostUsd(
  model: Pick<CatalogModelView, 'inputTokenPrice' | 'outputTokenPrice'>,
  depth: keyof typeof PACK_TOKENS,
): number {
  const b = PACK_TOKENS[depth]!;
  return (b.input / 1e6) * model.inputTokenPrice + (b.output / 1e6) * model.outputTokenPrice;
}

export const PACK_DEPTHS = Object.keys(PACK_TOKENS) as (keyof typeof PACK_TOKENS)[];

// ── Export Center API ─────────────────────────────────────────────────────────

export interface ExportJobView {
  id: string;
  packId: string;
  workspaceId: string;
  type: string;
  language: string;
  roleBrief: string | null;
  applyBranding: boolean;
  status: 'queued' | 'processing' | 'ready' | 'failed' | 'expired';
  errorCode: string | null;
  retries: number;
  createdAt: string;
  updatedAt: string;
  artifact: {
    id: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    checksum: string;
  } | null;
}

export interface CreateExportInput {
  type: string;
  language?: string;
  roleBrief?: string | null;
  applyBranding?: boolean;
}

export const EXPORT_TYPES = [
  { id: 'full_pdf_pack', label: 'Full Product Pack PDF', format: 'pdf', category: 'pdf' },
  { id: 'founder_summary_pdf', label: 'Founder Summary PDF', format: 'pdf', category: 'pdf' },
  { id: 'investor_memo_pdf', label: 'Investor Memo PDF', format: 'pdf', category: 'pdf' },
  { id: 'roadmap_pdf', label: 'Roadmap PDF', format: 'pdf', category: 'pdf' },
  { id: 'client_agency_export', label: 'Client-Ready Agency Export', format: 'pdf', category: 'pdf' },
  { id: 'markdown_zip', label: 'Markdown ZIP', format: 'zip', category: 'bundle' },
  { id: 'ai_agent_engineering_bundle', label: 'AI-Agent Engineering Bundle', format: 'zip', category: 'bundle' },
  { id: 'json_bundle', label: 'JSON Bundle', format: 'zip', category: 'bundle' },
  { id: 'pm_brief', label: 'PM Brief', format: 'md', category: 'brief' },
  { id: 'designer_brd', label: 'Designer BRD', format: 'md', category: 'brief' },
  { id: 'frontend_brd', label: 'Frontend BRD', format: 'md', category: 'brief' },
  { id: 'backend_brd', label: 'Backend BRD', format: 'md', category: 'brief' },
  { id: 'growth_brief', label: 'Growth Brief', format: 'md', category: 'brief' },
  { id: 'sales_brief', label: 'Sales Brief', format: 'md', category: 'brief' },
  { id: 'evidence_appendix', label: 'Evidence Appendix', format: 'md', category: 'evidence' },
  { id: 'source_appendix', label: 'Source Appendix', format: 'md', category: 'evidence' },
] as const;

export const ROLE_BRIEF_TYPES = [
  { id: 'founder', label: 'Founder' },
  { id: 'pm', label: 'Product Manager' },
  { id: 'designer', label: 'Designer' },
  { id: 'frontend', label: 'Frontend Dev' },
  { id: 'backend', label: 'Backend Dev' },
  { id: 'growth', label: 'Growth / Marketing' },
  { id: 'sales', label: 'Sales' },
  { id: 'investor', label: 'Investor' },
  { id: 'ai_agent', label: 'AI Coding Agent' },
] as const;

export type ExportTypeId = typeof EXPORT_TYPES[number]['id'];
export type RoleBriefId = typeof ROLE_BRIEF_TYPES[number]['id'];

// ── Human decision layer, lineage, diagnostics, manifest, evidence scan ──────

export type FounderDecision = 'undecided' | 'explore' | 'generate_pack' | 'postpone' | 'reject' | 'ready_to_commit';
export type AmbitionMode = 'cash_flow_business' | 'venture_scale' | 'unicorn_ambition';

export interface FounderVerdictView {
  mine: { rating: number | null; comment: string; decision: FounderDecision } | null;
  others: { userId: string; rating: number | null; comment: string; decision: FounderDecision; user: { displayName: string | null; email: string } }[];
}

export interface ReadinessView {
  buildReady: boolean;
  ventureReady: boolean;
  unicornPotential: boolean;
  qualityGateStatus: string;
  ventureScaleLevel: string;
  topRisks: string[];
  promotable: boolean;
  alreadyPromoted: boolean;
}

export interface ImplementationProjectView {
  id: string;
  ambitionMode: AmbitionMode;
  founderRatingSnapshot: number | null;
  founderCommentSnapshot: string;
  buildReadySnapshot: boolean;
  ventureReadySnapshot: boolean;
  unicornPotentialSnapshot: boolean;
  topRisksSnapshot: string[];
  committedAt: string;
  status: string;
  niche: { id: string; title: string };
  pack: { id: string; title: string; status: string };
  researchProject: { id: string; name: string };
  createdBy?: { id: string; displayName: string | null; email: string };
  lineage?: LineageView;
}

export interface LineageView {
  research: { id: string; name: string } | null;
  opportunity: { id: string; title: string } | null;
  pack?: { id: string; title: string; status: string } | null;
  packs?: { id: string; title: string; status: string }[];
  project: { id: string; status?: string } | null;
}

export interface ManifestPromptView {
  promptId: string; title: string; workstream: string; groupingConfidence: 'low' | 'medium' | 'high';
  phase: number; sequence: number; targetAgent: string; objective: string;
  dependsOn: string[]; blocks: string[]; parallelizable: string[]; requiredContext: string[];
  expectedFiles: string[]; instructions: string; acceptanceCriteria: string[]; verification: string[];
  forbiddenShortcuts: string[]; handoffNotes: string;
}
export interface ImplementationManifestView {
  totalPrompts: number; workstreams: string[]; sprints: number[]; prompts: ManifestPromptView[];
}

export interface PackDiagnosticsView {
  jobId: string; packId: string; status: string; overallProgress: number; currentStep: string | null;
  steps: { stepKey: string; status: string; provider: string | null; model: string | null; attemptCount: number; repairCount: number; errorCode: string | null; errorReason: string | null }[];
  readyDocumentCount: number; totalExpectedDocumentCount: number; buildReady: boolean;
  errorCode: string | null; errorReason: string | null;
  failedStep: string | null; lastSuccessfulStep: string | null; retryable: boolean; contextChanged?: boolean;
  generationMode: string;
}

export interface EvidenceScanView {
  status: 'claims_found' | 'no_strong_claims' | 'configuration_needed' | 'failed';
  signalsScanned?: number; evidenceItems?: number; claims?: number; verifiedClaims?: number;
  assumptions?: number; unresolvedQuestions?: number; contradictions?: number;
  autoScanAdapters: { type: string; name: string; configured: boolean }[];
  missingConfiguration: { type: string; name: string; envVar: string | null; hint: string }[];
  message?: string;
}

export const decisionApi = {
  getFounderVerdict: (ws: string, nicheId: string) => apiGet<FounderVerdictView>(`/workspaces/${ws}/niches/${nicheId}/founder-verdict`),
  putFounderVerdict: (ws: string, nicheId: string, body: { rating?: number | null; comment?: string; decision?: FounderDecision }) =>
    apiPut(`/workspaces/${ws}/niches/${nicheId}/founder-verdict`, body),
  getReadiness: (ws: string, packId: string) => apiGet<ReadinessView>(`/workspaces/${ws}/packs/${packId}/readiness`),
  promote: (ws: string, packId: string, body: { ambitionMode: AmbitionMode; commitmentConfirmed: boolean; reviewedRisks: boolean }) =>
    apiPost<ImplementationProjectView>(`/workspaces/${ws}/packs/${packId}/promote`, body),
  listProjects: (ws: string) => apiGet<ImplementationProjectView[]>(`/workspaces/${ws}/implementation-projects`),
  getProject: (ws: string, id: string) => apiGet<ImplementationProjectView>(`/workspaces/${ws}/implementation-projects/${id}`),
  updateProject: (ws: string, id: string, body: { status: string }) => apiPatch<ImplementationProjectView>(`/workspaces/${ws}/implementation-projects/${id}`, body),
  nicheLineage: (ws: string, nicheId: string) => apiGet<LineageView>(`/workspaces/${ws}/niches/${nicheId}/lineage`),
  packLineage: (ws: string, packId: string) => apiGet<LineageView>(`/workspaces/${ws}/packs/${packId}/lineage`),
  manifest: (ws: string, packId: string) => apiGet<ImplementationManifestView>(`/workspaces/${ws}/packs/${packId}/implementation-manifest`),
  diagnostics: (ws: string, packId: string) => apiGet<PackDiagnosticsView>(`/workspaces/${ws}/packs/${packId}/diagnostics`),
  retryPack: (ws: string, packId: string) => apiPost<PackDiagnosticsView>(`/workspaces/${ws}/packs/${packId}/retry`),
  evidenceScan: (ws: string, nicheId: string) => apiPost<EvidenceScanView>(`/workspaces/${ws}/niches/${nicheId}/evidence/scan`),
};
