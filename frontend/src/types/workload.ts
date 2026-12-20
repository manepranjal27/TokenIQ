export type ProviderId =
  | "openai"
  | "anthropic"
  | "gemini"
  | "mistral"
  | "deepseek"
  | "groq";

export type ModelTier =
  | "flagship"
  | "mid-tier"
  | "lightweight";

export type TaskType =
  | "chat"
  | "classification"
  | "data-extraction"
  | "summarisation"
  | "code-generation"
  | "rag"
  | "translation"
  | "agentic";

export type QualityRequirement =
  | "frontier"
  | "good-enough"
  | "cheapest";

export type PricingStatus =
  | "verified"
  | "unverified";

export type ModelAvailabilityStatus =
  | "available"
  | "enterprise-unverified"
  | "preview"
  | "unavailable"
  | "discontinued"
  | "deprecated";

export type WorkloadSource =
  | "manual"
  | "conversational";

export interface AIModel {
  id: string;
  name: string;
  providerId: ProviderId;
  providerName: string;
  tier: ModelTier;
  inputPricePerMillion: number | null;
  outputPricePerMillion: number | null;
  cachedInputPricePerMillion: number | null;
  cacheWritePricePerMillion: number | null;
  cacheStacksWithBatch: boolean;
  batchEligible: boolean;
  batchDiscountPercentage: number | null;
  currency: "USD";
  sourceUrl: string;
  lastVerifiedDate: string;
  availabilityStatus: ModelAvailabilityStatus;
  pricingStatus: PricingStatus;
  contextWindowTokens?: number;
  pricingNote?: string;
}

export interface AIProvider {
  id: ProviderId;
  name: string;
  catalogNote?: string;
  sourceUrl: string;
  models: AIModel[];
}

export interface Workload {
  id: string;
  name?: string;
  provider: ProviderId;
  model: string;
  requestsPerMonth: number;
  averageInputTokens: number;
  averageOutputTokens: number;
  taskType: TaskType;
  qualityRequirement: QualityRequirement;
  repeatedPrefixPercentage: number;
  batchPercentage: number;
  source?: WorkloadSource;
}

export interface WorkloadDraft {
  id: string;
  name?: string | null;
  provider: ProviderId | null;
  model: string | null;
  requestsPerMonth: number | null;
  averageInputTokens: number | null;
  averageOutputTokens: number | null;
  taskType: TaskType | null;
  qualityRequirement: QualityRequirement | null;
  repeatedPrefixPercentage: number | null;
  batchPercentage: number | null;
  unrecognizedModel?: string | null;
  inferredFields?: WorkloadEditableField[];
}

export interface AssistantMessage {
  id: string;
  role: "assistant" | "user";
  content: string;
  timestamp: string;
  sourceMode?: "live-ai" | "deterministic-parser" | "system";
  quickReplies?: string[];
}

export interface AssistantConversationThread {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: AssistantMessage[];
  drafts: WorkloadDraft[];
  confirmed: boolean;
  confirmedAt: string | null;
}

export type SaveStatus =
  | "saved"
  | "saving"
  | "error";

export type WorkloadEditableField = Exclude<
  keyof Workload,
  "id" | "source" | "name"
>;

export type NumericWorkloadField =
  | "requestsPerMonth"
  | "averageInputTokens"
  | "averageOutputTokens"
  | "repeatedPrefixPercentage"
  | "batchPercentage";

export type WorkloadFieldErrors = Partial<Record<WorkloadEditableField, string>>;

export type WorkloadErrorsMap = Record<string, WorkloadFieldErrors>;

export interface WorkloadCostEstimate {
  workloadId: string;
  providerName: string;
  modelName: string;
  modelId: string;
  tier: ModelTier;
  monthlyInputTokens: number;
  monthlyOutputTokens: number;
  cacheableInputTokens: number;
  batchEligibleRequests: number;
  baselineMonthlyCostUsd: number | null;
  pricingStatus: PricingStatus;
  pricingNote?: string;
}

export interface ReportContactInfo {
  fullName: string;
  mobileNumber: string;
  email: string;
  companyName: string;
}

export interface SavedCostReport {
  reportId: string;
  sessionId: string;
  createdAt: string;
  isOwnerView?: boolean;
  contact: ReportContactInfo;
  workloads: Workload[];
  analysis: unknown;
}

export interface WorkloadOptimizerPayload {
  version: 1;
  savedAt: string;
  confirmed?: boolean;
  confirmedAt?: string;
  workloads: Workload[];
  totals: {
    workloadCount: number;
    monthlyRequests: number;
    monthlyInputTokens: number;
    monthlyOutputTokens: number;
    estimatedBaselineMonthlyCostUsd: number | null;
    hasUnverifiedPricing: boolean;
  };
  breakdown: WorkloadCostEstimate[];
}
