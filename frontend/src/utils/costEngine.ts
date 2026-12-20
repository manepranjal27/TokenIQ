import {
  doesModelMeetQualityRequirement,
  getModelTaskEvidence,
  type ModelTaskEvidence,
  type TaskCapabilityTier,
} from "../data/benchmarkMatrix";
import {
  getAllCatalogModels,
  getModelById,
  getProviderById,
  MODEL_CATALOG,
} from "../data/modelCatalog";
import type {
  AIModel,
  AIProvider,
  ModelTier,
  PricingStatus,
  ProviderId,
  Workload,
} from "../types/workload";

export const SMART_ROUTING_EASY_TRAFFIC_SHARE = 0.35;
export const COMMITTED_CAPACITY_ASSUMED_DISCOUNT = 0.2;
export const METERLINE_MONTHLY_SAVINGS_THRESHOLD_USD = 1000;
export const LOW_SAVINGS_THRESHOLD_USD = 50;
export const NO_CHEAPER_MODEL_MESSAGE =
  "No cheaper suitable model found for your quality requirements. Your current model remains the recommended option.";
export const NO_ELIGIBLE_MODELS_MESSAGE =
  "No eligible models available for this workload.";
export const LOWEST_COST_UNAVAILABLE_MESSAGE =
  "No verified and available model meets the selected task and quality requirements.";

/**
 * Formats percentage values with decimal precision so 99.8% is not rounded to
 * 100% and 0.2% is not rounded to 0%.
 */
export function formatSavingsPercentage(part: number, whole: number): string {
  if (!Number.isFinite(part) || !Number.isFinite(whole) || whole <= 0 || part <= 0) {
    return "0";
  }
  const pct = (part / whole) * 100;
  if (part >= whole - 1e-9 || pct >= 99.995) {
    return "100";
  }
  if (pct > 99.9) {
    return "99.9";
  }
  if (pct < 0.05) {
    return Number(pct.toFixed(2)).toString();
  }
  return Number(pct.toFixed(1)).toString();
}

export interface EligibleModelComparison {
  modelId: string;
  modelName: string;
  providerId: string;
  providerName: string;
  inputPricePerMillion: number;
  outputPricePerMillion: number;
  qualityTier: TaskCapabilityTier;
  projectedMonthlyCostUsd: number;
  monthlySavingsVsCurrentUsd: number;
  tradeOffs: string;
  evidenceSummary: string;
  evidenceUrl: string;
}

export interface OptimizationStepBreakdown {
  stepNumber: 1 | 2 | 3 | 4 | 5 | 6;
  key:
    | "baseline"
    | "model-downgrade"
    | "prompt-caching"
    | "batch-pricing"
    | "smart-routing"
    | "committed-capacity";
  label: string;
  applied: boolean;
  isAssumption?: boolean;
  inputCostUsd: number | null;
  savingsUsd: number;
  remainingCostUsd: number | null;
  explanation: string;
  assumptions: string[];
}

export interface VariantModelSummary {
  modelId: string;
  modelName: string;
  providerId: string;
  providerName: string;
  projectedMonthlyCostUsd: number | null;
  meetsQualityRequirement: boolean;
}

export interface UnavailableVariantModelSummary {
  modelId: string;
  modelName: string;
  providerId: string;
  providerName: string;
  reason: string;
}

export interface ModelVariantAvailability {
  size: "small" | "medium" | "large";
  sizeLabel: "Small" | "Medium" | "Large";
  catalogTier: ModelTier;
  status: "available" | "excluded-by-quality" | "unavailable";
  statusMessage: string;
  providerHasAvailableModel: boolean;
  providerUnavailableMessage: string | null;
  availableModels: VariantModelSummary[];
  unavailableModels: UnavailableVariantModelSummary[];
}

export interface WorkloadAnalysisResult {
  workload: Workload;
  currentProviderName: string;
  currentModel: AIModel | null;
  currentQualityTier: TaskCapabilityTier;
  pricingStatus: PricingStatus;
  pricingWarning: string | null;
  lastVerifiedDate: string;
  sourceUrl: string;

  // Core costs (null when current model pricing is unverified)
  currentMonthlyCostUsd: number | null;
  /** Optimized cost after deterministic non-assumed steps (Steps 2-5) */
  optimizedMonthlyCostUsd: number | null;
  /** Total non-assumed savings (Steps 2-5) */
  monthlySavingsUsd: number;
  annualSavingsUsd: number;

  // Individual lever savings (non-overlapping, sequential)
  downgradeSavingsUsd: number;
  cachingSavingsUsd: number;
  batchSavingsUsd: number;
  smartRoutingSavingsUsd: number;

  // Separate assumed 20% committed-capacity lever (Step 6)
  committedCapacityAssumedDiscountUsd: number;
  postCommittedCapacityMonthlyCostUsd: number | null;

  // Model recommendation
  recommendedModel: AIModel | null;
  recommendedQualityTier: TaskCapabilityTier;
  recommendationReason: string;
  alreadyCostEfficient: boolean;

  // Real-world Small / Medium / Large availability for this task & provider
  variantAvailability: ModelVariantAvailability[];

  // Top up to 3 eligible alternatives
  topThreeModels: EligibleModelComparison[];

  // Detailed step-by-step audit trail
  steps: OptimizationStepBreakdown[];
  optimizationOpportunities: string[];
  workloadSpecificSuggestions: string[];
}

export interface CombinedCostAnalysis {
  analyzedAt: string;
  totalWorkloads: number;
  verifiedWorkloadsCount: number;
  unverifiedWorkloadsCount: number;
  dataVerificationStatus: "all-verified" | "partial" | "unverified";

  currentCombinedMonthlyCostUsd: number;
  optimizedCombinedMonthlyCostUsd: number;
  potentialMonthlySavingsUsd: number;
  potentialAnnualSavingsUsd: number;

  leverTotals: {
    modelDowngradeUsd: number;
    promptCachingUsd: number;
    batchPricingUsd: number;
    smartRoutingUsd: number;
    committedCapacityAssumedUsd: number;
  };
  postCommittedCapacityMonthlyCostUsd: number;

  surfaceMeterlineBanner: boolean;
  offerPriceAlertSignup: boolean;
  workloadResults: WorkloadAnalysisResult[];
}

function roundUsd(value: number): number {
  return Math.round(value * 100) / 100;
}

export function calculateModelBaseMonthlyCost(
  model: AIModel,
  workload: Workload,
): number | null {
  if (
    model.pricingStatus !== "verified" ||
    model.inputPricePerMillion === null ||
    model.outputPricePerMillion === null
  ) {
    return null;
  }

  const inputTokens = Math.max(0, workload.requestsPerMonth) * Math.max(0, workload.averageInputTokens);
  const outputTokens = Math.max(0, workload.requestsPerMonth) * Math.max(0, workload.averageOutputTokens);

  return (
    (inputTokens / 1_000_000) * model.inputPricePerMillion +
    (outputTokens / 1_000_000) * model.outputPricePerMillion
  );
}

export function isModelAvailableAndVerified(model: AIModel): boolean {
  if (
    model.availabilityStatus === "deprecated" ||
    model.availabilityStatus === "unavailable" ||
    model.availabilityStatus === "discontinued" ||
    model.availabilityStatus === "enterprise-unverified"
  ) {
    return false;
  }
  if (
    model.pricingStatus !== "verified" ||
    model.inputPricePerMillion === null ||
    model.outputPricePerMillion === null ||
    !Number.isFinite(model.inputPricePerMillion) ||
    !Number.isFinite(model.outputPricePerMillion) ||
    model.inputPricePerMillion < 0 ||
    model.outputPricePerMillion < 0
  ) {
    return false;
  }
  return true;
}

/**
 * Finds all verified-price, available models eligible for the workload's
 * context size, taskType, and qualityRequirement, sorted by lowest projected
 * monthly baseline cost.
 */
export function findEligibleModelsForWorkload(
  workload: Workload,
  catalog: AIProvider[] = MODEL_CATALOG,
): Array<{
  model: AIModel;
  evidence: ModelTaskEvidence;
  monthlyCostUsd: number;
}> {
  const allModels = getAllCatalogModels(catalog);
  const totalPerRequestTokens =
    Math.max(0, workload.averageInputTokens) +
    Math.max(0, workload.averageOutputTokens);
  const eligible: Array<{
    model: AIModel;
    evidence: ModelTaskEvidence;
    monthlyCostUsd: number;
  }> = [];

  for (const model of allModels) {
    if (!isModelAvailableAndVerified(model)) {
      continue;
    }

    if (
      typeof model.contextWindowTokens === "number" &&
      totalPerRequestTokens > model.contextWindowTokens
    ) {
      continue;
    }

    const evidence = getModelTaskEvidence(model.id, workload.taskType);
    if (!evidence) continue;
    if (!doesModelMeetQualityRequirement(evidence.tier, workload.qualityRequirement)) {
      continue;
    }

    const cost = calculateModelBaseMonthlyCost(model, workload);
    if (cost === null) continue;

    eligible.push({ model, evidence, monthlyCostUsd: cost });
  }

  eligible.sort((a, b) => a.monthlyCostUsd - b.monthlyCostUsd);
  return eligible;
}

const VARIANT_SIZE_DEFS: ReadonlyArray<{
  size: "small" | "medium" | "large";
  sizeLabel: "Small" | "Medium" | "Large";
  catalogTier: ModelTier;
}> = [
  { size: "small", sizeLabel: "Small", catalogTier: "lightweight" },
  { size: "medium", sizeLabel: "Medium", catalogTier: "mid-tier" },
  { size: "large", sizeLabel: "Large", catalogTier: "flagship" },
];

export function computeVariantAvailability(
  workload: Workload,
  catalog: AIProvider[] = MODEL_CATALOG,
): ModelVariantAvailability[] {
  const allModels = getAllCatalogModels(catalog);
  const selectedProvider = getProviderById(workload.provider, catalog);
  const providerName = selectedProvider?.name ?? workload.provider;

  return VARIANT_SIZE_DEFS.map(({ size, sizeLabel, catalogTier }) => {
    const modelsInTier = allModels.filter((m) => m.tier === catalogTier);
    const availableModels: VariantModelSummary[] = [];
    const unavailableModels: UnavailableVariantModelSummary[] = [];

    for (const model of modelsInTier) {
      const evidence = getModelTaskEvidence(model.id, workload.taskType);

      if (
        model.availabilityStatus === "deprecated" ||
        model.availabilityStatus === "unavailable" ||
        model.availabilityStatus === "discontinued"
      ) {
        unavailableModels.push({
          modelId: model.id,
          modelName: model.name,
          providerId: model.providerId,
          providerName: model.providerName,
          reason: `Marked ${model.availabilityStatus} in catalog.`,
        });
        continue;
      }

      if (
        model.pricingStatus !== "verified" ||
        model.inputPricePerMillion === null ||
        model.outputPricePerMillion === null
      ) {
        unavailableModels.push({
          modelId: model.id,
          modelName: model.name,
          providerId: model.providerId,
          providerName: model.providerName,
          reason: model.pricingNote || "Public pricing unverified.",
        });
        continue;
      }

      if (!evidence || evidence.tier === "unverified") {
        unavailableModels.push({
          modelId: model.id,
          modelName: model.name,
          providerId: model.providerId,
          providerName: model.providerName,
          reason:
            evidence?.evidenceSummary ||
            `${sizeLabel} variant lacks verified benchmark evidence for this task.`,
        });
        continue;
      }

      const rawCost = calculateModelBaseMonthlyCost(model, workload);
      availableModels.push({
        modelId: model.id,
        modelName: model.name,
        providerId: model.providerId,
        providerName: model.providerName,
        projectedMonthlyCostUsd: rawCost !== null ? roundUsd(rawCost) : null,
        meetsQualityRequirement: doesModelMeetQualityRequirement(
          evidence.tier,
          workload.qualityRequirement,
        ),
      });
    }

    availableModels.sort(
      (a, b) =>
        (a.projectedMonthlyCostUsd ?? Infinity) -
        (b.projectedMonthlyCostUsd ?? Infinity),
    );

    const eligibleInTier = availableModels.filter((m) => m.meetsQualityRequirement);
    const providerAvailable = availableModels.some(
      (m) => m.providerId === workload.provider,
    );

    let status: ModelVariantAvailability["status"] = "available";
    let statusMessage = `${eligibleInTier.length} verified ${sizeLabel.toLowerCase()} option${
      eligibleInTier.length === 1 ? "" : "s"
    } meet your quality requirement.`;

    if (availableModels.length === 0) {
      status = "unavailable";
      statusMessage = `${sizeLabel} model variant is not available for this task.`;
    } else if (eligibleInTier.length === 0) {
      status = "excluded-by-quality";
      statusMessage = `${availableModels.length} ${sizeLabel.toLowerCase()} model${
        availableModels.length === 1 ? "" : "s"
      } exist, but excluded under "${workload.qualityRequirement}" quality requirement.`;
    }

    let providerUnavailableMessage: string | null = null;
    if (!providerAvailable) {
      const providerHasAnyInTier = modelsInTier.some(
        (m) => m.providerId === workload.provider,
      );
      providerUnavailableMessage = providerHasAnyInTier
        ? `${sizeLabel} model variant is not available for ${providerName} on this task.`
        : `${providerName} does not offer a verified ${sizeLabel.toLowerCase()} model variant in the catalog.`;
    }

    return {
      size,
      sizeLabel,
      catalogTier,
      status,
      statusMessage,
      providerHasAvailableModel: providerAvailable,
      providerUnavailableMessage,
      availableModels,
      unavailableModels,
    };
  });
}

function buildWorkloadSpecificSuggestions(
  workload: Workload,
  currentModel: AIModel,
  recommendedModel: AIModel,
  variantAvailability: ModelVariantAvailability[],
  metrics: {
    downgradeSavings: number;
    cachingSavings: number;
    batchSavings: number;
    smartRoutingSavings: number;
  },
): string[] {
  const suggestions: string[] = [];
  const smallVariant = variantAvailability.find((v) => v.size === "small");

  if (smallVariant && smallVariant.providerUnavailableMessage) {
    suggestions.push(smallVariant.providerUnavailableMessage);
  }
  if (smallVariant && smallVariant.status === "unavailable") {
    suggestions.push(
      `Small model variant is not available for this task; TokenIQ selected from verified available Medium/Large models.`,
    );
  }

  switch (workload.taskType) {
    case "summarisation":
      if (workload.repeatedPrefixPercentage === 0 && workload.averageInputTokens >= 1000) {
        suggestions.push(
          "Place repeated style guidelines and boilerplate headers at the start of your prompt to unlock Prompt Caching on long summarization inputs.",
        );
      }
      if (workload.batchPercentage === 0 && recommendedModel.batchEligible) {
        suggestions.push(
          "Scheduled digest and report summaries that can wait up to 24 hours can use Batch Processing for an additional 50% token discount.",
        );
      }
      if (workload.averageOutputTokens > 500) {
        suggestions.push(
          "Constrained bulleted summary templates help reduce high output-token spend (output tokens bill 3×–5× higher than input tokens).",
        );
      }
      break;

    case "code-generation":
      suggestions.push(
        "Small variants without verified code benchmarks (e.g., Gemini 3.5 Flash-Lite, Ministral 3 3B, GPT-OSS 20B) are automatically excluded for Code Generation reliability.",
      );
      if (workload.repeatedPrefixPercentage < 30 && workload.averageInputTokens >= 1200) {
        suggestions.push(
          "Keep repository file trees, coding standards, and tool schemas as a static leading prefix to leverage Prompt Caching across coding turns.",
        );
      }
      if (metrics.smartRoutingSavings > 0) {
        suggestions.push(
          "Use Smart Routing to send inline docstrings/syntax fixes to a smaller verified model while keeping complex refactoring on the recommended tier.",
        );
      }
      break;

    case "chat":
      if (metrics.smartRoutingSavings > 0) {
        suggestions.push(
          "Conversational traffic typically mixes simple FAQ greetings with complex support queries—route routine real-time turns to cut latency and cost.",
        );
      }
      if (workload.repeatedPrefixPercentage === 0) {
        suggestions.push(
          "Pin a consistent system persona and policy header across chat sessions so providers can discount repeated input tokens via caching.",
        );
      }
      break;

    case "classification":
      suggestions.push(
        "Classification works reliably on compact models—consider enabling 24h Batch Processing for bulk tagging backfills.",
      );
      break;

    case "data-extraction":
      suggestions.push(
        "For structured Data Extraction, prioritize models with verified JSON schema adherence and cache static extraction schemas.",
      );
      break;

    case "translation":
      suggestions.push(
        "For multilingual Translation workloads, benchmark idiomatic accuracy per target locale and batch offline localization jobs for a 50% discount.",
      );
      break;

    case "rag":
      if (workload.repeatedPrefixPercentage < 40) {
        suggestions.push(
          "Keep shared RAG instructions and static corpus preambles before dynamic retrieved chunks to maximize Prompt Caching hit rates.",
        );
      }
      if (workload.averageOutputTokens > workload.averageInputTokens * 0.6) {
        suggestions.push(
          "Keep cited answers concise, as RAG output tokens dominate cost relative to cached input context.",
        );
      }
      break;

    case "agentic":
      suggestions.push(
        "Most Small model variants lack verified reliability for long-horizon agentic tool loops; prioritize verified Medium or Large models with stable tool schemas.",
      );
      if (workload.repeatedPrefixPercentage < 50) {
        suggestions.push(
          "Keep multi-step agent system prompts and tool definitions static between tool-call iterations to capture heavy prefix caching discounts.",
        );
      }
      break;
  }

  if (
    metrics.downgradeSavings === 0 &&
    metrics.cachingSavings === 0 &&
    metrics.batchSavings === 0 &&
    metrics.smartRoutingSavings === 0 &&
    currentModel.id === recommendedModel.id
  ) {
    suggestions.push(
      `Your ${currentModel.name} configuration is already cost-efficient for ${workload.taskType} under "${workload.qualityRequirement}".`,
    );
  }

  return suggestions;
}

/**
 * Deterministic 6-step cost optimization calculation for a single workload.
 * Order enforced to prevent double counting:
 *   1. Baseline cost
 *   2. Model downgrade (when cheaper eligible model meets task & quality tier)
 *   3. Prompt caching on repeated prefix % (accounting for cache write + read)
 *   4. Batch pricing on eligible 24h-tolerant % (respecting stacking rules)
 *   5. Smart routing on remaining non-downgraded real-time complex traffic
 *   6. Assumed 20% committed-capacity discount on remaining spend (reported separately)
 */
export function analyzeSingleWorkload(
  workload: Workload,
  catalog: AIProvider[] = MODEL_CATALOG,
): WorkloadAnalysisResult {
  const providerObj = getProviderById(workload.provider, catalog);
  const currentModel = getModelById(workload.provider, workload.model, catalog) ?? null;
  const currentEvidence = currentModel
    ? getModelTaskEvidence(currentModel.id, workload.taskType)
    : null;
  const currentQualityTier: TaskCapabilityTier =
    currentEvidence?.tier ?? currentModel?.tier ?? "unverified";

  const lastVerifiedDate = currentModel?.lastVerifiedDate ?? "Unknown";
  const sourceUrl =
    currentModel?.sourceUrl ??
    providerObj?.sourceUrl ??
    "https://artificialanalysis.ai/leaderboards/models";

  // Eligible candidates + verified Small / Medium / Large availability
  const eligibleCandidates = findEligibleModelsForWorkload(workload, catalog);
  const variantAvailability = computeVariantAvailability(workload, catalog);

  // Step 1: Baseline Cost
  const baselineCostRaw = currentModel
    ? calculateModelBaseMonthlyCost(currentModel, workload)
    : null;

  if (baselineCostRaw === null || !currentModel) {
    const warning = currentModel?.pricingNote
      ? `Pricing could not be verified for ${currentModel.name}: ${currentModel.pricingNote} (Last checked: ${lastVerifiedDate}).`
      : `Pricing is unavailable or unverified for ${workload.provider} / ${workload.model}. Savings cannot be verified.`;

    return {
      workload,
      currentProviderName: providerObj?.name ?? workload.provider,
      currentModel,
      currentQualityTier,
      pricingStatus: "unverified",
      pricingWarning: warning,
      lastVerifiedDate,
      sourceUrl,
      currentMonthlyCostUsd: null,
      optimizedMonthlyCostUsd: null,
      monthlySavingsUsd: 0,
      annualSavingsUsd: 0,
      downgradeSavingsUsd: 0,
      cachingSavingsUsd: 0,
      batchSavingsUsd: 0,
      smartRoutingSavingsUsd: 0,
      committedCapacityAssumedDiscountUsd: 0,
      postCommittedCapacityMonthlyCostUsd: null,
      recommendedModel: currentModel,
      recommendedQualityTier: currentQualityTier,
      recommendationReason: warning,
      alreadyCostEfficient: false,
      variantAvailability,
      topThreeModels: eligibleCandidates.slice(0, 3).map((c) => ({
        modelId: c.model.id,
        modelName: c.model.name,
        providerId: c.model.providerId,
        providerName: c.model.providerName,
        inputPricePerMillion: c.model.inputPricePerMillion!,
        outputPricePerMillion: c.model.outputPricePerMillion!,
        qualityTier: c.evidence.tier,
        projectedMonthlyCostUsd: roundUsd(c.monthlyCostUsd),
        monthlySavingsVsCurrentUsd: 0,
        tradeOffs: c.evidence.tradeOffs,
        evidenceSummary: c.evidence.evidenceSummary,
        evidenceUrl: c.evidence.evidenceUrl,
      })),
      steps: [
        {
          stepNumber: 1,
          key: "baseline",
          label: "Current Monthly Cost",
          applied: false,
          inputCostUsd: null,
          savingsUsd: 0,
          remainingCostUsd: null,
          explanation: warning,
          assumptions: [
            "Missing or unverified provider pricing is never fabricated.",
          ],
        },
      ],
      optimizationOpportunities: [
        "Verify Enterprise / custom rate card pricing to unlock baseline and savings calculations.",
      ],
      workloadSpecificSuggestions: [
        "Switch to a model with verified public pay-as-you-go pricing from the catalog to unlock deterministic savings calculations.",
      ],
    };
  }

  const baselineCost = roundUsd(baselineCostRaw);
  const monthlyRequests = Math.max(0, workload.requestsPerMonth);
  const avgIn = Math.max(0, workload.averageInputTokens);
  const avgOut = Math.max(0, workload.averageOutputTokens);
  const totalInTokens = monthlyRequests * avgIn;
  const totalOutTokens = monthlyRequests * avgOut;

  const steps: OptimizationStepBreakdown[] = [
    {
      stepNumber: 1,
      key: "baseline",
      label: "Current Monthly Cost",
      applied: true,
      inputCostUsd: baselineCost,
      savingsUsd: 0,
      remainingCostUsd: baselineCost,
      explanation: `${monthlyRequests.toLocaleString()} reqs × (${avgIn.toLocaleString()} input @ $${currentModel.inputPricePerMillion}/1M + ${avgOut.toLocaleString()} output @ $${currentModel.outputPricePerMillion}/1M).`,
      assumptions: [
        `Rates verified on ${currentModel.lastVerifiedDate} (${currentModel.sourceUrl}).`,
      ],
    },
  ];

  // Step 2: Model Downgrade
  const cheapestEligible = eligibleCandidates[0] ?? null;
  let activeModel: AIModel = currentModel;
  let activeEvidence: ModelTaskEvidence | null = currentEvidence;
  let recommendationReason = NO_CHEAPER_MODEL_MESSAGE;

  const afterDowngradeRaw =
    cheapestEligible && cheapestEligible.monthlyCostUsd < baselineCostRaw - 0.005
      ? cheapestEligible.monthlyCostUsd
      : baselineCostRaw;

  if (
    cheapestEligible &&
    cheapestEligible.monthlyCostUsd < baselineCostRaw - 0.005
  ) {
    activeModel = cheapestEligible.model;
    activeEvidence = cheapestEligible.evidence;
    recommendationReason = `${activeModel.name} (${activeModel.providerName}) satisfies "${workload.qualityRequirement}" quality for ${workload.taskType} at $${activeModel.inputPricePerMillion}/$${activeModel.outputPricePerMillion} per 1M tokens. Evidence: ${cheapestEligible.evidence.evidenceSummary}`;
  }

  const afterDowngrade = roundUsd(Math.max(0, afterDowngradeRaw));
  const downgradeSavings = roundUsd(Math.max(0, baselineCost - afterDowngrade));

  steps.push({
    stepNumber: 2,
    key: "model-downgrade",
    label: "Model Downgrade",
    applied: downgradeSavings > 0,
    inputCostUsd: baselineCost,
    savingsUsd: downgradeSavings,
    remainingCostUsd: afterDowngrade,
    explanation:
      downgradeSavings > 0
        ? `Switching from ${currentModel.name} to ${activeModel.name} reduces base spend by $${downgradeSavings.toFixed(2)}/mo while meeting ${workload.qualityRequirement} quality.`
        : NO_CHEAPER_MODEL_MESSAGE,
    assumptions: [
      `Evaluated only models verified for ${workload.taskType} at "${workload.qualityRequirement}" quality or higher.`,
    ],
  });

  // Track exact input & output spend components on activeModel to avoid double counting
  const activeInRate = activeModel.inputPricePerMillion!;
  const activeOutRate = activeModel.outputPricePerMillion!;
  const baseActiveInCost = (totalInTokens / 1_000_000) * activeInRate;
  const baseActiveOutCost = (totalOutTokens / 1_000_000) * activeOutRate;

  // Step 3: Prompt Caching (applied to repeated input prefix %)
  const prefixRatio = Math.min(1, Math.max(0, workload.repeatedPrefixPercentage / 100));
  let cachingSavingsRaw = 0;
  let effectiveInCostAfterCache = baseActiveInCost;
  let cacheExplanation =
    "No repeated input prefix percentage configured (0%).";
  const cacheAssumptions: string[] = [];

  if (
    prefixRatio > 0 &&
    activeModel.cachedInputPricePerMillion !== null &&
    totalInTokens > 0
  ) {
    const repeatedTokens = totalInTokens * prefixRatio;
    // Assume 1 cache write refresh per ~100 requests (1% write overhead, capped at 10% of repeated tokens)
    const writeShare = Math.min(0.05, 1 / Math.max(20, monthlyRequests));
    const readShare = 1 - writeShare;

    const writeRate =
      activeModel.cacheWritePricePerMillion ?? activeInRate;
    const readRate = activeModel.cachedInputPricePerMillion;

    const standardRepeatedCost = (repeatedTokens / 1_000_000) * activeInRate;
    const cachedRepeatedCost =
      ((repeatedTokens * readShare) / 1_000_000) * readRate +
      ((repeatedTokens * writeShare) / 1_000_000) * writeRate;

    if (cachedRepeatedCost < standardRepeatedCost) {
      cachingSavingsRaw = standardRepeatedCost - cachedRepeatedCost;
      effectiveInCostAfterCache = baseActiveInCost - cachingSavingsRaw;
      cacheExplanation = `Applied prompt caching to ${workload.repeatedPrefixPercentage}% repeated prefix (${Math.round(repeatedTokens).toLocaleString()} tokens/mo) using $${readRate}/1M read and $${writeRate}/1M write rates.`;
      cacheAssumptions.push(
        `Assumes ${(readShare * 100).toFixed(1)}% cache hit ratio and ${(writeShare * 100).toFixed(1)}% cache-write refresh overhead.`,
      );
    }
  } else if (prefixRatio > 0 && activeModel.cachedInputPricePerMillion === null) {
    cacheExplanation = `${activeModel.name} does not publish a cached input rate on its standard rate card; $0.00 caching savings assumed.`;
  }

  const afterCacheRaw = Math.max(0, effectiveInCostAfterCache + baseActiveOutCost);
  const afterCache = roundUsd(afterCacheRaw);
  const cachingSavings = roundUsd(Math.max(0, afterDowngrade - afterCache));
  void cachingSavingsRaw;

  steps.push({
    stepNumber: 3,
    key: "prompt-caching",
    label: "Prompt Caching",
    applied: cachingSavings > 0,
    inputCostUsd: afterDowngrade,
    savingsUsd: cachingSavings,
    remainingCostUsd: afterCache,
    explanation: cacheExplanation,
    assumptions: cacheAssumptions,
  });

  // Step 4: Batch Pricing (applied ONLY to batchPercentage of traffic, using post-cache cost)
  const batchRatio = Math.min(1, Math.max(0, workload.batchPercentage / 100));
  let batchSavingsRaw = 0;
  let batchExplanation = "No requests marked as tolerant of up to 24-hour batch processing (0%).";
  const batchAssumptions: string[] = [];

  if (
    batchRatio > 0 &&
    activeModel.batchEligible &&
    activeModel.batchDiscountPercentage &&
    activeModel.batchDiscountPercentage > 0
  ) {
    const batchDiscount = activeModel.batchDiscountPercentage / 100;
    if (activeModel.cacheStacksWithBatch) {
      // Discount applies cleanly to the remaining post-cache cost for batchRatio of traffic
      batchSavingsRaw = afterCacheRaw * batchRatio * batchDiscount;
      batchExplanation = `Applied ${activeModel.batchDiscountPercentage}% Batch API discount to ${workload.batchPercentage}% of post-cache traffic (${Math.round(monthlyRequests * batchRatio).toLocaleString()} requests/mo).`;
      batchAssumptions.push(
        `${activeModel.providerName} allows Batch API discounts to stack with prompt caching on remaining spend.`,
      );
    } else {
      // Do not stack: only apply batch discount to uncached input + output portion for batchRatio,
      // or take the better of batch vs cache on the cached input slice so discounts never stack twice.
      const uncachedInAndOutCost =
        baseActiveInCost * (1 - prefixRatio) + baseActiveOutCost;
      const batchOnUncachedPortion = uncachedInAndOutCost * batchRatio * batchDiscount;
      batchSavingsRaw = batchOnUncachedPortion;
      batchExplanation = `Applied ${activeModel.batchDiscountPercentage}% Batch API discount to ${workload.batchPercentage}% of non-cached token spend (provider does not stack batch and cache discounts).`;
      batchAssumptions.push(
        "Excluded already-cached prefix slice from batch discount to prevent double-discounting.",
      );
    }
  } else if (batchRatio > 0 && !activeModel.batchEligible) {
    batchExplanation = `${activeModel.name} (${activeModel.providerName}) does not offer an asynchronous Batch API; $0.00 batch savings calculated.`;
  }

  const afterBatchRaw = Math.max(0, afterCacheRaw - batchSavingsRaw);
  const afterBatch = roundUsd(afterBatchRaw);
  const batchSavings = roundUsd(Math.max(0, afterCache - afterBatch));

  steps.push({
    stepNumber: 4,
    key: "batch-pricing",
    label: "Batch Pricing",
    applied: batchSavings > 0,
    inputCostUsd: afterCache,
    savingsUsd: batchSavings,
    remainingCostUsd: afterBatch,
    explanation: batchExplanation,
    assumptions: batchAssumptions,
  });

  // Step 5: Smart Routing (applied ONLY to remaining non-batch real-time traffic when a smaller eligible model is cheaper than activeModel)
  let smartRoutingSavingsRaw = 0;
  const realTimeRemainingRatio = 1 - batchRatio;
  const activeTier = activeEvidence?.tier ?? activeModel.tier;
  let smartRoutingExplanation =
    realTimeRemainingRatio <= 0
      ? "100% of requests use 24h batch processing; no remaining real-time traffic requires smart routing ($0.00)."
      : `${activeModel.name} is already the lowest-cost eligible option meeting your ${workload.taskType} and "${workload.qualityRequirement}" constraints ($0.00).`;
  const smartRoutingAssumptions: string[] = [];

  if (realTimeRemainingRatio > 0 && afterBatchRaw > 0) {
    const activeBaseCostForAll =
      (totalInTokens / 1_000_000) * activeInRate +
      (totalOutTokens / 1_000_000) * activeOutRate;

    const smallerCandidates = eligibleCandidates.filter(
      (c) =>
        c.model.id !== activeModel.id &&
        c.monthlyCostUsd < activeBaseCostForAll - 0.005,
    );

    // If user didn't restrict to "frontier", allow routing 35% of easy real-time queries to a cheaper task-verified model
    const easyRouterCandidate =
      smallerCandidates[0] ??
      (workload.qualityRequirement !== "frontier"
        ? findEligibleModelsForWorkload(
            { ...workload, qualityRequirement: "cheapest" },
            catalog,
          ).find(
            (c) =>
              c.model.id !== activeModel.id &&
              c.monthlyCostUsd < activeBaseCostForAll - 0.005,
          )
        : undefined);

    if (
      easyRouterCandidate &&
      activeBaseCostForAll > 0 &&
      (workload.qualityRequirement !== "frontier" ||
        easyRouterCandidate.evidence.tier === "flagship")
    ) {
      const ratioReduction = Math.max(
        0,
        1 - easyRouterCandidate.monthlyCostUsd / activeBaseCostForAll,
      );

      // Actual cost of the non-batch real-time traffic slice (after cache, unbatched)
      const realTimeRemainingCost = Math.min(
        afterBatchRaw,
        afterCacheRaw * realTimeRemainingRatio,
      );
      smartRoutingSavingsRaw =
        realTimeRemainingCost * SMART_ROUTING_EASY_TRAFFIC_SHARE * ratioReduction;

      if (smartRoutingSavingsRaw > 0.01) {
        smartRoutingExplanation = `Routed ${Math.round(
          SMART_ROUTING_EASY_TRAFFIC_SHARE * 100,
        )}% of remaining real-time (${Math.round(
          realTimeRemainingRatio * 100,
        )}%) requests—simple queries not needing ${activeTier} reasoning—to ${
          easyRouterCandidate.model.name
        } (${easyRouterCandidate.model.providerName}).`;
        smartRoutingAssumptions.push(
          `Assumes ${Math.round(
            SMART_ROUTING_EASY_TRAFFIC_SHARE * 100,
          )}% of real-time ${workload.taskType} traffic is low-complexity and can safely route to ${easyRouterCandidate.model.name} without violating "${workload.qualityRequirement}" SLA.`,
          "Applied strictly to unbatched real-time spend so batched traffic is never double-counted.",
        );
      } else {
        smartRoutingSavingsRaw = 0;
      }
    }
  }

  const afterSmartRoutingRaw = Math.max(0, afterBatchRaw - smartRoutingSavingsRaw);
  const afterSmartRouting = roundUsd(afterSmartRoutingRaw);
  const smartRoutingSavings = roundUsd(Math.max(0, afterBatch - afterSmartRouting));

  // Total 4-stage savings and optimized monthly cost strictly reconciled to Stage 1-4 differences
  const nonAssumedSavings = roundUsd(
    downgradeSavings + cachingSavings + batchSavings + smartRoutingSavings,
  );
  const reconciledOptimizedMonthlyCost = roundUsd(
    Math.max(0, baselineCost - nonAssumedSavings),
  );

  steps.push({
    stepNumber: 5,
    key: "smart-routing",
    label: "Smart Routing",
    applied: smartRoutingSavings > 0,
    isAssumption: smartRoutingSavings > 0,
    inputCostUsd: afterBatch,
    savingsUsd: smartRoutingSavings,
    remainingCostUsd: reconciledOptimizedMonthlyCost,
    explanation: smartRoutingExplanation,
    assumptions: smartRoutingAssumptions,
  });

  // Step 6: Committed Capacity (20% assumed discount on remaining spend, reported SEPARATELY)
  const committedDiscountRaw =
    reconciledOptimizedMonthlyCost * COMMITTED_CAPACITY_ASSUMED_DISCOUNT;
  const committedDiscount = roundUsd(committedDiscountRaw);
  const postCommittedRaw = Math.max(
    0,
    reconciledOptimizedMonthlyCost - committedDiscountRaw,
  );
  const postCommitted = roundUsd(postCommittedRaw);

  steps.push({
    stepNumber: 6,
    key: "committed-capacity",
    label: "Committed Capacity (Assumed 20%)",
    applied: committedDiscount > 0,
    isAssumption: true,
    inputCostUsd: reconciledOptimizedMonthlyCost,
    savingsUsd: committedDiscount,
    remainingCostUsd: postCommitted,
    explanation: `Assumed 20% enterprise committed-capacity discount applied to remaining $${reconciledOptimizedMonthlyCost.toFixed(2)}/mo spend (separate from list-price optimizations).`,
    assumptions: [
      "ASSUMPTION: 20% committed-capacity discount is a modeling assumption, kept separate from the four list-price optimization stages.",
    ],
  });

  const annualSavings = roundUsd(nonAssumedSavings * 12);

  // Build Top 3 Eligible Models comparison (do not force 3 if fewer exist)
  const topThreeModels: EligibleModelComparison[] = eligibleCandidates
    .slice(0, 3)
    .map((candidate) => {
      const projected = roundUsd(candidate.monthlyCostUsd);
      return {
        modelId: candidate.model.id,
        modelName: candidate.model.name,
        providerId: candidate.model.providerId,
        providerName: candidate.model.providerName,
        inputPricePerMillion: candidate.model.inputPricePerMillion!,
        outputPricePerMillion: candidate.model.outputPricePerMillion!,
        qualityTier: candidate.evidence.tier,
        projectedMonthlyCostUsd: projected,
        monthlySavingsVsCurrentUsd: roundUsd(baselineCost - projected),
        tradeOffs: candidate.evidence.tradeOffs,
        evidenceSummary: candidate.evidence.evidenceSummary,
        evidenceUrl: candidate.evidence.evidenceUrl,
      };
    });

  const opportunities: string[] = [];
  if (downgradeSavings > 0) {
    opportunities.push(
      `Model downgrade to ${activeModel.name}: save $${downgradeSavings.toFixed(2)}/mo`,
    );
  }
  if (cachingSavings > 0) {
    opportunities.push(
      `Prompt caching on ${workload.repeatedPrefixPercentage}% prefix: save $${cachingSavings.toFixed(2)}/mo`,
    );
  }
  if (batchSavings > 0) {
    opportunities.push(
      `24h Batch API on ${workload.batchPercentage}% traffic: save $${batchSavings.toFixed(2)}/mo`,
    );
  }
  if (smartRoutingSavings > 0) {
    opportunities.push(
      `Smart routing (35% easy real-time split): save $${smartRoutingSavings.toFixed(2)}/mo`,
    );
  }

  const alreadyCostEfficient =
    nonAssumedSavings < 1 ||
    (downgradeSavings === 0 && nonAssumedSavings < LOW_SAVINGS_THRESHOLD_USD);

  if (opportunities.length === 0) {
    opportunities.push(
      "Your current setup is already cost-efficient under the selected constraints.",
    );
  }

  const workloadSpecificSuggestions = buildWorkloadSpecificSuggestions(
    workload,
    currentModel,
    activeModel,
    variantAvailability,
    {
      downgradeSavings,
      cachingSavings,
      batchSavings,
      smartRoutingSavings,
    },
  );

  return {
    workload,
    currentProviderName: providerObj?.name ?? workload.provider,
    currentModel,
    currentQualityTier,
    pricingStatus: "verified",
    pricingWarning: null,
    lastVerifiedDate,
    sourceUrl,
    currentMonthlyCostUsd: baselineCost,
    optimizedMonthlyCostUsd: reconciledOptimizedMonthlyCost,
    monthlySavingsUsd: nonAssumedSavings,
    annualSavingsUsd: annualSavings,
    downgradeSavingsUsd: downgradeSavings,
    cachingSavingsUsd: cachingSavings,
    batchSavingsUsd: batchSavings,
    smartRoutingSavingsUsd: smartRoutingSavings,
    committedCapacityAssumedDiscountUsd: committedDiscount,
    postCommittedCapacityMonthlyCostUsd: postCommitted,
    recommendedModel: activeModel,
    recommendedQualityTier: activeEvidence?.tier ?? activeModel.tier,
    recommendationReason,
    alreadyCostEfficient,
    variantAvailability,
    topThreeModels,
    steps,
    optimizationOpportunities: opportunities,
    workloadSpecificSuggestions,
  };
}

export interface RecommendedTrioCardData {
  role: "lowest-cost" | "best-match" | "high-capability";
  badgeLabel: "Lowest Cost" | "Best Match" | "High Capability";
  available: boolean;
  modelId: string;
  modelName: string;
  providerId: ProviderId | "multi";
  providerName: string;
  qualityTier: TaskCapabilityTier;
  monthlyCostUsd: number | null;
  explanation: string;
  evidenceUrl: string;
}

function scoreBestMatchCandidate(
  candidate: {
    model: AIModel;
    evidence: ModelTaskEvidence;
    monthlyCostUsd: number;
  },
  workload: Workload,
  minCost: number,
  maxCost: number,
): number {
  let score = 0;

  // 1. Quality requirement & task capability tier alignment
  if (workload.qualityRequirement === "frontier") {
    score += candidate.evidence.tier === "flagship" ? 32 : 0;
  } else if (workload.qualityRequirement === "good-enough") {
    score +=
      candidate.evidence.tier === "mid-tier"
        ? 30
        : candidate.evidence.tier === "flagship"
          ? 20
          : 10;
  } else {
    // "cheapest"
    score +=
      candidate.evidence.tier === "lightweight"
        ? 26
        : candidate.evidence.tier === "mid-tier"
          ? 22
          : 12;
  }

  // 2. Cost efficiency relative to eligible pool
  const span = Math.max(0.0001, maxCost - minCost);
  const costRatio = (candidate.monthlyCostUsd - minCost) / span;
  score += 24 * (1 - Math.min(1, Math.max(0, costRatio)));

  // 3. Workload caching & 24h batch feature fit
  if (workload.repeatedPrefixPercentage > 0) {
    if (
      candidate.model.cachedInputPricePerMillion !== null &&
      candidate.model.inputPricePerMillion &&
      candidate.model.inputPricePerMillion > 0
    ) {
      const discount =
        1 -
        candidate.model.cachedInputPricePerMillion /
          candidate.model.inputPricePerMillion;
      score += Math.max(0, discount) * 16;
    } else {
      score -= 4;
    }
  }

  if (workload.batchPercentage > 0) {
    score += candidate.model.batchEligible ? 14 : -6;
  }

  // 4. Provider ecosystem continuity tie-breaker
  if (candidate.model.providerId === workload.provider) {
    score += 4;
  }

  return score;
}

function getTierRank(tier: TaskCapabilityTier): number {
  if (tier === "flagship") return 3;
  if (tier === "mid-tier") return 2;
  if (tier === "lightweight") return 1;
  return 0;
}

export function buildRecommendedModelTrioForWorkload(
  workload: Workload,
  catalog: AIProvider[] = MODEL_CATALOG,
): RecommendedTrioCardData[] {
  const eligible = findEligibleModelsForWorkload(workload, catalog);

  // 1. Lowest Cost — strictly cheapest genuinely eligible verified model (never falls back to Best Match / High Capability / unverified)
  const lowestCandidate = eligible[0] ?? null;

  // 2. Best Match — dynamically scored independently from eligible pool based on cost, quality, caching & batch fit
  let bestMatchCandidate: (typeof eligible)[number] | null = null;
  if (eligible.length > 0) {
    const minCost = eligible[0].monthlyCostUsd;
    const maxCost = eligible[eligible.length - 1].monthlyCostUsd;
    const scored = [...eligible].sort(
      (a, b) =>
        scoreBestMatchCandidate(b, workload, minCost, maxCost) -
        scoreBestMatchCandidate(a, workload, minCost, maxCost),
    );
    bestMatchCandidate =
      eligible.length >= 2
        ? scored.find((c) => c.model.id !== lowestCandidate?.model.id) ??
          scored[0]
        : scored[0];
  }

  // 3. High Capability — independently selects highest-capability eligible model meeting task & quality constraints
  let highCapCandidate: (typeof eligible)[number] | null = null;
  if (eligible.length > 0) {
    const rankedCap = [...eligible].sort((a, b) => {
      const tierDiff = getTierRank(b.evidence.tier) - getTierRank(a.evidence.tier);
      if (tierDiff !== 0) return tierDiff;
      const ctxDiff =
        (b.model.contextWindowTokens ?? 0) - (a.model.contextWindowTokens ?? 0);
      if (ctxDiff !== 0) return ctxDiff;
      // Prefer premium flagship reasoning models when tier & context match
      return b.monthlyCostUsd - a.monthlyCostUsd;
    });

    if (eligible.length >= 3) {
      highCapCandidate =
        rankedCap.find(
          (c) =>
            c.model.id !== lowestCandidate?.model.id &&
            c.model.id !== bestMatchCandidate?.model.id,
        ) ??
        rankedCap.find((c) => c.model.id !== lowestCandidate?.model.id) ??
        rankedCap[0];
    } else if (eligible.length === 2) {
      highCapCandidate =
        rankedCap.find((c) => c.model.id !== lowestCandidate?.model.id) ??
        rankedCap[0];
    } else {
      highCapCandidate =
        rankedCap[0].evidence.tier === "flagship" ||
        workload.qualityRequirement !== "frontier"
          ? rankedCap[0]
          : null;
    }
  }

  const makeSlot = (
    role: RecommendedTrioCardData["role"],
    badgeLabel: RecommendedTrioCardData["badgeLabel"],
    candidate: (typeof eligible)[number] | null,
    explanationPrefix: string,
  ): RecommendedTrioCardData => {
    if (!candidate) {
      return {
        role,
        badgeLabel,
        available: false,
        modelId: "not-available",
        modelName: "Not Available",
        providerId: workload.provider,
        providerName: "No Verified Match",
        qualityTier: "unverified",
        monthlyCostUsd: null,
        explanation: LOWEST_COST_UNAVAILABLE_MESSAGE,
        evidenceUrl: "https://artificialanalysis.ai/leaderboards/models",
      };
    }

    const rateLabel = `$${candidate.model.inputPricePerMillion}/$${candidate.model.outputPricePerMillion} per 1M · Verified ${candidate.model.lastVerifiedDate}`;
    const singleModelNote =
      eligible.length === 1
        ? " Only 1 verified model qualifies for this workload."
        : eligible.length === 2
          ? " Only 2 verified models qualify for this workload."
          : "";

    return {
      role,
      badgeLabel,
      available: true,
      modelId: candidate.model.id,
      modelName: candidate.model.name,
      providerId: candidate.model.providerId,
      providerName: candidate.model.providerName,
      qualityTier: candidate.evidence.tier,
      monthlyCostUsd: roundUsd(candidate.monthlyCostUsd),
      explanation: `${explanationPrefix} (${rateLabel}). ${candidate.evidence.evidenceSummary}${singleModelNote}`,
      evidenceUrl: candidate.evidence.evidenceUrl,
    };
  };

  return [
    makeSlot(
      "lowest-cost",
      "Lowest Cost",
      lowestCandidate,
      `Cheapest verified model for ${workload.taskType} meeting "${workload.qualityRequirement}"`,
    ),
    makeSlot(
      "best-match",
      "Best Match",
      bestMatchCandidate,
      `Balanced price, quality tier, caching/batch fit for ${workload.taskType}`,
    ),
    makeSlot(
      "high-capability",
      "High Capability",
      highCapCandidate,
      `Highest-capability verified model qualifying for ${workload.taskType}`,
    ),
  ];
}

export function buildCombinedRecommendedTrio(
  workloads: Workload[],
  catalog: AIProvider[] = MODEL_CATALOG,
): RecommendedTrioCardData[] {
  if (workloads.length === 0) return [];
  if (workloads.length === 1) {
    return buildRecommendedModelTrioForWorkload(workloads[0], catalog);
  }

  const perWorkloadTrios = workloads.map((w) => ({
    workload: w,
    trio: buildRecommendedModelTrioForWorkload(w, catalog),
  }));

  const summarizeRole = (
    index: 0 | 1 | 2,
    role: RecommendedTrioCardData["role"],
    badgeLabel: RecommendedTrioCardData["badgeLabel"],
  ): RecommendedTrioCardData => {
    const slots = perWorkloadTrios.map((item) => item.trio[index]);
    const availableSlots = slots.filter((s) => s.available && s.monthlyCostUsd !== null);

    if (availableSlots.length === 0) {
      return {
        role,
        badgeLabel,
        available: false,
        modelId: "not-available",
        modelName: "Not Available",
        providerId: "multi",
        providerName: "No Verified Match",
        qualityTier: "unverified",
        monthlyCostUsd: null,
        explanation: LOWEST_COST_UNAVAILABLE_MESSAGE,
        evidenceUrl: "https://artificialanalysis.ai/leaderboards/models",
      };
    }

    const totalCost = roundUsd(
      availableSlots.reduce((sum, s) => sum + (s.monthlyCostUsd ?? 0), 0),
    );
    const uniqueNames = Array.from(new Set(availableSlots.map((s) => s.modelName)));
    const uniqueProviders = Array.from(
      new Set(availableSlots.map((s) => s.providerId)),
    );

    const modelName =
      uniqueNames.length === 1
        ? uniqueNames[0]
        : uniqueNames.slice(0, 2).join(" + ") +
          (uniqueNames.length > 2 ? ` +${uniqueNames.length - 2}` : "");

    const providerId: RecommendedTrioCardData["providerId"] =
      uniqueProviders.length === 1 && uniqueProviders[0] !== "multi"
        ? uniqueProviders[0]
        : "multi";

    const providerName =
      uniqueProviders.length === 1
        ? availableSlots[0].providerName
        : `${uniqueProviders.length} Providers`;

    return {
      role,
      badgeLabel,
      available: true,
      modelId: availableSlots[0].modelId,
      modelName,
      providerId,
      providerName,
      qualityTier: availableSlots[0].qualityTier,
      monthlyCostUsd: totalCost,
      explanation: `Combined ${badgeLabel.toLowerCase()} stack across all ${workloads.length} submitted workloads (${availableSlots
        .map((s) => s.modelName)
        .join(", ")}).`,
      evidenceUrl: availableSlots[0].evidenceUrl,
    };
  };

  return [
    summarizeRole(0, "lowest-cost", "Lowest Cost"),
    summarizeRole(1, "best-match", "Best Match"),
    summarizeRole(2, "high-capability", "High Capability"),
  ];
}

export function analyzeAllWorkloads(
  workloads: Workload[],
  catalog: AIProvider[] = MODEL_CATALOG,
): CombinedCostAnalysis {
  const workloadResults = workloads.map((w) =>
    analyzeSingleWorkload(w, catalog),
  );

  let verifiedWorkloadsCount = 0;
  let unverifiedWorkloadsCount = 0;
  let currentCombinedRaw = 0;
  let optimizedCombinedRaw = 0;
  let downgradeTotal = 0;
  let cachingTotal = 0;
  let batchTotal = 0;
  let smartRoutingTotal = 0;
  let committedTotal = 0;
  let postCommittedCombinedRaw = 0;

  for (const res of workloadResults) {
    if (res.pricingStatus === "verified" && res.currentMonthlyCostUsd !== null) {
      verifiedWorkloadsCount += 1;
      currentCombinedRaw += res.currentMonthlyCostUsd;
      optimizedCombinedRaw +=
        res.optimizedMonthlyCostUsd ?? res.currentMonthlyCostUsd;
      downgradeTotal += res.downgradeSavingsUsd;
      cachingTotal += res.cachingSavingsUsd;
      batchTotal += res.batchSavingsUsd;
      smartRoutingTotal += res.smartRoutingSavingsUsd;
      committedTotal += res.committedCapacityAssumedDiscountUsd;
      postCommittedCombinedRaw +=
        res.postCommittedCapacityMonthlyCostUsd ??
        res.optimizedMonthlyCostUsd ??
        res.currentMonthlyCostUsd;
    } else {
      unverifiedWorkloadsCount += 1;
    }
  }

  const currentCombinedMonthlyCostUsd = roundUsd(currentCombinedRaw);
  const roundedDowngrade = roundUsd(downgradeTotal);
  const roundedCaching = roundUsd(cachingTotal);
  const roundedBatch = roundUsd(batchTotal);
  const roundedSmartRouting = roundUsd(smartRoutingTotal);

  const potentialMonthlySavingsUsd = roundUsd(
    roundedDowngrade + roundedCaching + roundedBatch + roundedSmartRouting,
  );
  const optimizedCombinedMonthlyCostUsd = roundUsd(
    Math.max(0, currentCombinedMonthlyCostUsd - potentialMonthlySavingsUsd),
  );
  const potentialAnnualSavingsUsd = roundUsd(potentialMonthlySavingsUsd * 12);
  void optimizedCombinedRaw;

  const dataVerificationStatus: CombinedCostAnalysis["dataVerificationStatus"] =
    unverifiedWorkloadsCount === 0
      ? "all-verified"
      : verifiedWorkloadsCount === 0
        ? "unverified"
        : "partial";

  return {
    analyzedAt: new Date().toISOString(),
    totalWorkloads: workloads.length,
    verifiedWorkloadsCount,
    unverifiedWorkloadsCount,
    dataVerificationStatus,
    currentCombinedMonthlyCostUsd,
    optimizedCombinedMonthlyCostUsd,
    potentialMonthlySavingsUsd,
    potentialAnnualSavingsUsd,
    leverTotals: {
      modelDowngradeUsd: roundedDowngrade,
      promptCachingUsd: roundedCaching,
      batchPricingUsd: roundedBatch,
      smartRoutingUsd: roundedSmartRouting,
      committedCapacityAssumedUsd: roundUsd(committedTotal),
    },
    postCommittedCapacityMonthlyCostUsd: roundUsd(postCommittedCombinedRaw),
    surfaceMeterlineBanner:
      potentialMonthlySavingsUsd >= METERLINE_MONTHLY_SAVINGS_THRESHOLD_USD,
    offerPriceAlertSignup:
      potentialMonthlySavingsUsd < LOW_SAVINGS_THRESHOLD_USD,
    workloadResults,
  };
}
