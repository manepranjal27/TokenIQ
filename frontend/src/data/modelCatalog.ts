import type {
  AIModel,
  AIProvider,
  ModelTier,
  ProviderId,
  QualityRequirement,
  TaskType,
} from "../types/workload";

export const CATALOG_LAST_VERIFIED_DATE = "2026-12-17";

export const MODEL_CATALOG: AIProvider[] = [
  {
    id: "openai",
    name: "OpenAI",
    sourceUrl: "https://openai.com/api/pricing/",
    models: [
      {
        id: "gpt-6.3-astra",
        name: "GPT-6.3 Astra",
        providerId: "openai",
        providerName: "OpenAI",
        tier: "flagship",
        inputPricePerMillion: 8.0,
        outputPricePerMillion: 40.0,
        cachedInputPricePerMillion: 0.4,
        cacheWritePricePerMillion: 10.0,
        cacheStacksWithBatch: true,
        batchEligible: true,
        batchDiscountPercentage: 50,
        currency: "USD",
        sourceUrl: "https://openai.com/api/pricing/",
        lastVerifiedDate: CATALOG_LAST_VERIFIED_DATE,
        availabilityStatus: "available",
        pricingStatus: "verified",
        contextWindowTokens: 400000,
        pricingNote:
          "Standard context (<=272K tokens). 30m cache write $10.00/1M; Batch API saves 50%.",
      },
      {
        id: "gpt-6.2-sol",
        name: "GPT-6.2 Sol",
        providerId: "openai",
        providerName: "OpenAI",
        tier: "mid-tier",
        inputPricePerMillion: 2.0,
        outputPricePerMillion: 10.0,
        cachedInputPricePerMillion: 0.1,
        cacheWritePricePerMillion: 2.5,
        cacheStacksWithBatch: true,
        batchEligible: true,
        batchDiscountPercentage: 50,
        currency: "USD",
        sourceUrl: "https://openai.com/api/pricing/",
        lastVerifiedDate: CATALOG_LAST_VERIFIED_DATE,
        availabilityStatus: "available",
        pricingStatus: "verified",
        contextWindowTokens: 400000,
        pricingNote:
          "Standard context (<=272K tokens). 30m cache write $2.50/1M; Batch API saves 50%.",
      },
      {
        id: "gpt-6-luna",
        name: "GPT-6 Luna",
        providerId: "openai",
        providerName: "OpenAI",
        tier: "lightweight",
        inputPricePerMillion: 0.1,
        outputPricePerMillion: 0.5,
        cachedInputPricePerMillion: 0.01,
        cacheWritePricePerMillion: 0.125,
        cacheStacksWithBatch: true,
        batchEligible: true,
        batchDiscountPercentage: 50,
        currency: "USD",
        sourceUrl: "https://openai.com/api/pricing/",
        lastVerifiedDate: CATALOG_LAST_VERIFIED_DATE,
        availabilityStatus: "available",
        pricingStatus: "verified",
        contextWindowTokens: 400000,
        pricingNote:
          "High-efficiency lightweight tier. 30m cache write $0.125/1M; Batch API saves 50%.",
      },
    ],
  },
  {
    id: "anthropic",
    name: "Anthropic",
    sourceUrl: "https://www.anthropic.com/pricing",
    models: [
      {
        id: "claude-opus-5-5",
        name: "Claude Opus 5.5",
        providerId: "anthropic",
        providerName: "Anthropic",
        tier: "flagship",
        inputPricePerMillion: 4.0,
        outputPricePerMillion: 20.0,
        cachedInputPricePerMillion: 0.2,
        cacheWritePricePerMillion: 5.0,
        cacheStacksWithBatch: true,
        batchEligible: true,
        batchDiscountPercentage: 50,
        currency: "USD",
        sourceUrl: "https://www.anthropic.com/pricing",
        lastVerifiedDate: CATALOG_LAST_VERIFIED_DATE,
        availabilityStatus: "available",
        pricingStatus: "verified",
        contextWindowTokens: 1000000,
        pricingNote:
          "5m cache write $5.00/1M (1.25x), cache read $0.20/1M. Batch API saves 50%.",
      },
      {
        id: "claude-sonnet-5-5",
        name: "Claude Sonnet 5.5",
        providerId: "anthropic",
        providerName: "Anthropic",
        tier: "mid-tier",
        inputPricePerMillion: 2.0,
        outputPricePerMillion: 10.0,
        cachedInputPricePerMillion: 0.1,
        cacheWritePricePerMillion: 2.5,
        cacheStacksWithBatch: true,
        batchEligible: true,
        batchDiscountPercentage: 50,
        currency: "USD",
        sourceUrl: "https://www.anthropic.com/pricing",
        lastVerifiedDate: CATALOG_LAST_VERIFIED_DATE,
        availabilityStatus: "available",
        pricingStatus: "verified",
        contextWindowTokens: 1000000,
        pricingNote:
          "5m cache write $2.50/1M (1.25x), cache read $0.10/1M. Batch API saves 50%.",
      },
      {
        id: "claude-haiku-5-5",
        name: "Claude Haiku 5.5",
        providerId: "anthropic",
        providerName: "Anthropic",
        tier: "lightweight",
        inputPricePerMillion: 0.1,
        outputPricePerMillion: 0.5,
        cachedInputPricePerMillion: 0.01,
        cacheWritePricePerMillion: 0.125,
        cacheStacksWithBatch: true,
        batchEligible: true,
        batchDiscountPercentage: 50,
        currency: "USD",
        sourceUrl: "https://www.anthropic.com/pricing",
        lastVerifiedDate: CATALOG_LAST_VERIFIED_DATE,
        availabilityStatus: "available",
        pricingStatus: "verified",
        contextWindowTokens: 200000,
        pricingNote:
          "Prompts <=100K tokens ($0.50/$2.50 above 100K). 5m cache write $0.125/1M; Batch API saves 50%.",
      },
    ],
  },
  {
    id: "gemini",
    name: "Google Gemini",
    sourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
    models: [
      {
        id: "gemini-4-carbon",
        name: "Gemini 4 Carbon",
        providerId: "gemini",
        providerName: "Google Gemini",
        tier: "flagship",
        inputPricePerMillion: 4.0,
        outputPricePerMillion: 20.0,
        cachedInputPricePerMillion: 0.2,
        cacheWritePricePerMillion: null,
        cacheStacksWithBatch: true,
        batchEligible: true,
        batchDiscountPercentage: 50,
        currency: "USD",
        sourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
        lastVerifiedDate: CATALOG_LAST_VERIFIED_DATE,
        availabilityStatus: "available",
        pricingStatus: "verified",
        contextWindowTokens: 1000000,
        pricingNote:
          "Implicit prefix caching (95% read discount). Batch API saves 50%.",
      },
      {
        id: "gemini-3.8-flash",
        name: "Gemini 3.8 Flash",
        providerId: "gemini",
        providerName: "Google Gemini",
        tier: "mid-tier",
        inputPricePerMillion: 0.75,
        outputPricePerMillion: 3.75,
        cachedInputPricePerMillion: 0.075,
        cacheWritePricePerMillion: null,
        cacheStacksWithBatch: true,
        batchEligible: true,
        batchDiscountPercentage: 50,
        currency: "USD",
        sourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
        lastVerifiedDate: CATALOG_LAST_VERIFIED_DATE,
        availabilityStatus: "available",
        pricingStatus: "verified",
        contextWindowTokens: 1000000,
        pricingNote:
          "Introductory rate through Dec 31, 2026 ($1.50/$7.50 starting Jan 1, 2027). Batch API saves 50%.",
      },
      {
        id: "gemini-3.5-flash-lite",
        name: "Gemini 3.5 Flash-Lite",
        providerId: "gemini",
        providerName: "Google Gemini",
        tier: "lightweight",
        inputPricePerMillion: 0.3,
        outputPricePerMillion: 2.5,
        cachedInputPricePerMillion: 0.03,
        cacheWritePricePerMillion: null,
        cacheStacksWithBatch: true,
        batchEligible: true,
        batchDiscountPercentage: 50,
        currency: "USD",
        sourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
        lastVerifiedDate: CATALOG_LAST_VERIFIED_DATE,
        availabilityStatus: "available",
        pricingStatus: "verified",
        contextWindowTokens: 1000000,
        pricingNote:
          "Explicit caching also incurs $1.00/1M tokens/hr storage. Batch API saves 50%.",
      },
    ],
  },
  {
    id: "mistral",
    name: "Mistral",
    sourceUrl: "https://docs.mistral.ai/inference/pricing/",
    models: [
      {
        id: "mistral-large-4",
        name: "Mistral Large 4",
        providerId: "mistral",
        providerName: "Mistral",
        tier: "flagship",
        inputPricePerMillion: 0.7,
        outputPricePerMillion: 2.1,
        cachedInputPricePerMillion: 0.07,
        cacheWritePricePerMillion: null,
        cacheStacksWithBatch: true,
        batchEligible: true,
        batchDiscountPercentage: 50,
        currency: "USD",
        sourceUrl: "https://docs.mistral.ai/inference/pricing/",
        lastVerifiedDate: CATALOG_LAST_VERIFIED_DATE,
        availabilityStatus: "available",
        pricingStatus: "verified",
        contextWindowTokens: 1000000,
        pricingNote: "Prompt caching saves 90% on input. Batch API saves 50%.",
      },
      {
        id: "mistral-small-4",
        name: "Mistral Small 4",
        providerId: "mistral",
        providerName: "Mistral",
        tier: "mid-tier",
        inputPricePerMillion: 0.15,
        outputPricePerMillion: 0.6,
        cachedInputPricePerMillion: null,
        cacheWritePricePerMillion: null,
        cacheStacksWithBatch: true,
        batchEligible: true,
        batchDiscountPercentage: 50,
        currency: "USD",
        sourceUrl: "https://docs.mistral.ai/inference/pricing/",
        lastVerifiedDate: CATALOG_LAST_VERIFIED_DATE,
        availabilityStatus: "available",
        pricingStatus: "verified",
        contextWindowTokens: 256000,
        pricingNote:
          "Cached input rate not listed on Mistral standard rate card. Batch API saves 50%.",
      },
      {
        id: "ministral-3-3b-25-12",
        name: "Ministral 3 (3B)",
        providerId: "mistral",
        providerName: "Mistral",
        tier: "lightweight",
        inputPricePerMillion: 0.1,
        outputPricePerMillion: 0.1,
        cachedInputPricePerMillion: null,
        cacheWritePricePerMillion: null,
        cacheStacksWithBatch: true,
        batchEligible: true,
        batchDiscountPercentage: 50,
        currency: "USD",
        sourceUrl: "https://docs.mistral.ai/inference/pricing/",
        lastVerifiedDate: CATALOG_LAST_VERIFIED_DATE,
        availabilityStatus: "available",
        pricingStatus: "verified",
        contextWindowTokens: 128000,
        pricingNote:
          "Edge-class 3B model. Cached input rate not listed on standard rate card.",
      },
    ],
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    sourceUrl: "https://api-docs.deepseek.com/quick_start/pricing",
    catalogNote:
      "DeepSeek's official Dec 2026 API publishes two active models (deepseek-v4-pro and deepseek-flash) with automatic prefix caching and Peak vs. Off-Peak (50% off) pricing rather than an async Batch API.",
    models: [
      {
        id: "deepseek-v4-pro",
        name: "DeepSeek V4 Pro",
        providerId: "deepseek",
        providerName: "DeepSeek",
        tier: "flagship",
        inputPricePerMillion: 1.32,
        outputPricePerMillion: 3.96,
        cachedInputPricePerMillion: 0.044,
        cacheWritePricePerMillion: null,
        cacheStacksWithBatch: false,
        batchEligible: false,
        batchDiscountPercentage: null,
        currency: "USD",
        sourceUrl: "https://api-docs.deepseek.com/quick_start/pricing",
        lastVerifiedDate: CATALOG_LAST_VERIFIED_DATE,
        availabilityStatus: "available",
        pricingStatus: "verified",
        contextWindowTokens: 1000000,
        pricingNote:
          "Peak rate shown. Off-peak (50% off): $0.66 in / $1.98 out / $0.022 cached. No separate Batch API.",
      },
      {
        id: "deepseek-flash",
        name: "DeepSeek V4.1 Flash",
        providerId: "deepseek",
        providerName: "DeepSeek",
        tier: "mid-tier",
        inputPricePerMillion: 0.3,
        outputPricePerMillion: 1.2,
        cachedInputPricePerMillion: 0.006,
        cacheWritePricePerMillion: null,
        cacheStacksWithBatch: false,
        batchEligible: false,
        batchDiscountPercentage: null,
        currency: "USD",
        sourceUrl: "https://api-docs.deepseek.com/quick_start/pricing",
        lastVerifiedDate: CATALOG_LAST_VERIFIED_DATE,
        availabilityStatus: "available",
        pricingStatus: "verified",
        contextWindowTokens: 1000000,
        pricingNote:
          "Peak rate shown (serves mid-tier & lightweight). Off-peak (50% off): $0.15 in / $0.60 out / $0.003 cached.",
      },
    ],
  },
  {
    id: "groq",
    name: "Groq",
    sourceUrl: "https://groq.com/pricing",
    catalogNote:
      "Public pay-as-you-go rates are verified for GPT-OSS models on Groq; Meta Llama production endpoints on Groq Console are Enterprise / Contact Sales as of Dec 2026.",
    models: [
      {
        id: "openai/gpt-oss-120b",
        name: "GPT-OSS 120B",
        providerId: "groq",
        providerName: "Groq",
        tier: "flagship",
        inputPricePerMillion: 0.33,
        outputPricePerMillion: 0.71,
        cachedInputPricePerMillion: 0.17,
        cacheWritePricePerMillion: null,
        cacheStacksWithBatch: false,
        batchEligible: true,
        batchDiscountPercentage: 50,
        currency: "USD",
        sourceUrl: "https://groq.com/pricing",
        lastVerifiedDate: CATALOG_LAST_VERIFIED_DATE,
        availabilityStatus: "available",
        pricingStatus: "verified",
        contextWindowTokens: 131072,
        pricingNote:
          "Batch API saves 50% (does not stack with prompt caching).",
      },
      {
        id: "llama-3.3-70b-versatile",
        name: "Llama 3.3 70B",
        providerId: "groq",
        providerName: "Groq",
        tier: "flagship",
        inputPricePerMillion: null,
        outputPricePerMillion: null,
        cachedInputPricePerMillion: null,
        cacheWritePricePerMillion: null,
        cacheStacksWithBatch: false,
        batchEligible: true,
        batchDiscountPercentage: 50,
        currency: "USD",
        sourceUrl: "https://console.groq.com/docs/models",
        lastVerifiedDate: CATALOG_LAST_VERIFIED_DATE,
        availabilityStatus: "enterprise-unverified",
        pricingStatus: "unverified",
        pricingNote:
          "Enterprise / Contact Sales pricing on Groq Console (public rate unverified).",
      },
      {
        id: "llama-3.1-8b-instant",
        name: "Llama 3.1 8B",
        providerId: "groq",
        providerName: "Groq",
        tier: "mid-tier",
        inputPricePerMillion: null,
        outputPricePerMillion: null,
        cachedInputPricePerMillion: null,
        cacheWritePricePerMillion: null,
        cacheStacksWithBatch: false,
        batchEligible: true,
        batchDiscountPercentage: 50,
        currency: "USD",
        sourceUrl: "https://console.groq.com/docs/models",
        lastVerifiedDate: CATALOG_LAST_VERIFIED_DATE,
        availabilityStatus: "enterprise-unverified",
        pricingStatus: "unverified",
        pricingNote:
          "Enterprise / Contact Sales pricing on Groq Console (public rate unverified).",
      },
      {
        id: "openai/gpt-oss-20b",
        name: "GPT-OSS 20B",
        providerId: "groq",
        providerName: "Groq",
        tier: "lightweight",
        inputPricePerMillion: 0.17,
        outputPricePerMillion: 0.36,
        cachedInputPricePerMillion: null,
        cacheWritePricePerMillion: null,
        cacheStacksWithBatch: false,
        batchEligible: true,
        batchDiscountPercentage: 50,
        currency: "USD",
        sourceUrl: "https://groq.com/pricing",
        lastVerifiedDate: CATALOG_LAST_VERIFIED_DATE,
        availabilityStatus: "available",
        pricingStatus: "verified",
        contextWindowTokens: 131072,
        pricingNote:
          "Batch API saves 50%. Exact per-token cached input figure is not separately published.",
      },
    ],
  },
];

export const MODEL_TIER_LABELS: Record<ModelTier, string> = {
  flagship: "Flagship",
  "mid-tier": "Mid-tier",
  lightweight: "Lightweight",
};

export const TASK_TYPE_OPTIONS: ReadonlyArray<{
  value: TaskType;
  label: string;
}> = [
  { value: "chat", label: "Chat" },
  { value: "classification", label: "Classification" },
  { value: "data-extraction", label: "Data Extraction" },
  { value: "summarisation", label: "Summarisation" },
  { value: "code-generation", label: "Code Generation" },
  { value: "rag", label: "RAG / Q&A" },
  { value: "translation", label: "Translation" },
  { value: "agentic", label: "Agentic Workflows" },
];

export const QUALITY_REQUIREMENT_OPTIONS: ReadonlyArray<{
  value: QualityRequirement;
  label: string;
  description: string;
}> = [
  {
    value: "frontier",
    label: "Must stay frontier",
    description: "Preserve top reasoning & quality tier.",
  },
  {
    value: "good-enough",
    label: "Good enough is fine",
    description: "Allow balanced mid-tier alternatives.",
  },
  {
    value: "cheapest",
    label: "Cheapest that works",
    description: "Prioritize lowest-cost lightweight models.",
  },
];

export const LEGACY_MODEL_ID_MAP: Record<string, string> = {
  "claude-opus-5": "claude-opus-5-5",
  "claude-sonnet-5": "claude-sonnet-5-5",
  "claude-haiku-4-5-20251001": "claude-haiku-5-5",
  "gemini-4-argon": "gemini-4-carbon",
  "ministral-3-3b": "ministral-3-3b-25-12",
};

export const getAllCatalogModels = (
  catalog: AIProvider[] = MODEL_CATALOG,
): AIModel[] => catalog.flatMap((provider) => provider.models);

export const getProviderById = (
  providerId: string,
  catalog: AIProvider[] = MODEL_CATALOG,
): AIProvider | undefined =>
  catalog.find((provider) => provider.id === providerId);

export const getModelsByProvider = (
  providerId: string,
  catalog: AIProvider[] = MODEL_CATALOG,
): AIModel[] => getProviderById(providerId, catalog)?.models ?? [];

export const getModelById = (
  providerId: string,
  modelId: string,
  catalog: AIProvider[] = MODEL_CATALOG,
): AIModel | undefined =>
  getModelsByProvider(providerId, catalog).find(
    (model) => model.id === modelId,
  );

export const getDefaultModelForProvider = (
  providerId: ProviderId,
  catalog: AIProvider[] = MODEL_CATALOG,
): string => {
  const models = getModelsByProvider(providerId, catalog);
  return models[0]?.id ?? "";
};

export const isValidProviderId = (value: string): value is ProviderId =>
  MODEL_CATALOG.some((provider) => provider.id === value);

export const isValidTaskType = (value: string): value is TaskType =>
  TASK_TYPE_OPTIONS.some((option) => option.value === value);

export const isValidQualityRequirement = (
  value: string,
): value is QualityRequirement =>
  QUALITY_REQUIREMENT_OPTIONS.some((option) => option.value === value);

export interface DiscoveredModelEntry {
  providerId: ProviderId;
  id: string;
  name: string;
  sourceUrl: string;
  lastVerifiedDate: string;
}

/**
 * Merges newly discovered models returned from server-side provider APIs into
 * the catalog without inventing pricing (newly discovered uncatalogued models
 * are marked `pricingStatus: "unverified"`).
 */
export function mergeDiscoveredModels(
  discovered: DiscoveredModelEntry[],
): AIProvider[] {
  if (discovered.length === 0) return MODEL_CATALOG;

  return MODEL_CATALOG.map((provider) => {
    const existingIds = new Set(provider.models.map((m) => m.id));
    const additions: AIModel[] = discovered
      .filter(
        (d) => d.providerId === provider.id && !existingIds.has(d.id),
      )
      .map((d) => ({
        id: d.id,
        name: d.name,
        providerId: provider.id,
        providerName: provider.name,
        tier: "mid-tier" as const,
        inputPricePerMillion: null,
        outputPricePerMillion: null,
        cachedInputPricePerMillion: null,
        cacheWritePricePerMillion: null,
        cacheStacksWithBatch: false,
        batchEligible: false,
        batchDiscountPercentage: null,
        currency: "USD" as const,
        sourceUrl: d.sourceUrl,
        lastVerifiedDate: d.lastVerifiedDate,
        availabilityStatus: "available" as const,
        pricingStatus: "unverified" as const,
        pricingNote:
          "Discovered via live provider model API; pricing not yet verified in rate card.",
      }));

    if (additions.length === 0) return provider;
    return {
      ...provider,
      models: [...provider.models, ...additions],
    };
  });
}
