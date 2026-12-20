import {
  CATALOG_LAST_VERIFIED_DATE,
  doesTierMeetRequirement,
  getAllServerModels,
  getModelEntry,
  getProviderEntry,
  VALID_QUALITY_REQUIREMENTS,
  VALID_TASK_TYPES,
} from "./catalog.mjs";

const SMART_ROUTING_EASY_TRAFFIC_SHARE = 0.35;
const COMMITTED_CAPACITY_ASSUMED_DISCOUNT = 0.2;
const METERLINE_MONTHLY_SAVINGS_THRESHOLD_USD = 1000;
const LOW_SAVINGS_THRESHOLD_USD = 50;
const NO_CHEAPER_MODEL_MESSAGE =
  "No cheaper suitable model found for your quality requirements. Your current model remains the recommended option.";
const LOWEST_COST_UNAVAILABLE_MESSAGE =
  "No verified and available model meets the selected task and quality requirements.";

function roundUsd(value) {
  return Math.round(value * 100) / 100;
}

export function validateWorkloadArray(rawWorkloads) {
  if (!Array.isArray(rawWorkloads) || rawWorkloads.length === 0) {
    return { valid: false, error: "At least one valid workload is required." };
  }

  const sanitized = [];
  for (let i = 0; i < rawWorkloads.length; i += 1) {
    const w = rawWorkloads[i];
    if (!w || typeof w !== "object") {
      return { valid: false, error: `Workload #${i + 1} must be an object.` };
    }
    const provider = getProviderEntry(w.provider);
    if (!provider) {
      return { valid: false, error: `Workload #${i + 1} has invalid provider.` };
    }
    const model = getModelEntry(w.provider, w.model);
    if (!model) {
      return {
        valid: false,
        error: `Workload #${i + 1} has invalid model for ${provider.name}.`,
      };
    }
    if (!VALID_TASK_TYPES.includes(w.taskType)) {
      return { valid: false, error: `Workload #${i + 1} has invalid taskType.` };
    }
    if (!VALID_QUALITY_REQUIREMENTS.includes(w.qualityRequirement)) {
      return {
        valid: false,
        error: `Workload #${i + 1} has invalid qualityRequirement.`,
      };
    }

    const req = Number(w.requestsPerMonth);
    const inTok = Number(w.averageInputTokens);
    const outTok = Number(w.averageOutputTokens);
    const prefixPct = Number(w.repeatedPrefixPercentage);
    const batchPct = Number(w.batchPercentage);

    if (!Number.isFinite(req) || req < 1) {
      return {
        valid: false,
        error: `Workload #${i + 1} requestsPerMonth must be >= 1.`,
      };
    }
    if (!Number.isFinite(inTok) || inTok < 0 || !Number.isFinite(outTok) || outTok < 0) {
      return {
        valid: false,
        error: `Workload #${i + 1} token counts cannot be negative.`,
      };
    }
    if (
      !Number.isFinite(prefixPct) ||
      prefixPct < 0 ||
      prefixPct > 100 ||
      !Number.isFinite(batchPct) ||
      batchPct < 0 ||
      batchPct > 100
    ) {
      return {
        valid: false,
        error: `Workload #${i + 1} percentage fields must be between 0 and 100.`,
      };
    }

    sanitized.push({
      id: typeof w.id === "string" && w.id.trim() ? w.id.trim() : `wl-${i + 1}`,
      ...(typeof w.name === "string" && w.name.trim()
        ? { name: w.name.trim() }
        : {}),
      provider: w.provider,
      model: w.model,
      requestsPerMonth: Math.round(req),
      averageInputTokens: Math.round(inTok),
      averageOutputTokens: Math.round(outTok),
      taskType: w.taskType,
      qualityRequirement: w.qualityRequirement,
      repeatedPrefixPercentage: prefixPct,
      batchPercentage: batchPct,
      source: w.source === "conversational" ? "conversational" : "manual",
    });
  }

  return { valid: true, workloads: sanitized };
}

function calculateBaseMonthlyCost(model, workload) {
  if (
    model.pricingStatus !== "verified" ||
    model.inputPricePerMillion === null ||
    model.outputPricePerMillion === null
  ) {
    return null;
  }
  const inputTokens = workload.requestsPerMonth * workload.averageInputTokens;
  const outputTokens = workload.requestsPerMonth * workload.averageOutputTokens;
  return (
    (inputTokens / 1_000_000) * model.inputPricePerMillion +
    (outputTokens / 1_000_000) * model.outputPricePerMillion
  );
}

function isServerModelAvailableAndVerified(model) {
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

function findEligibleModels(workload, catalog = null) {
  const allModels = catalog
    ? catalog.flatMap((p) => p.models)
    : getAllServerModels();
  const totalPerRequestTokens =
    Math.max(0, workload.averageInputTokens) +
    Math.max(0, workload.averageOutputTokens);
  const eligible = [];

  for (const model of allModels) {
    if (!isServerModelAvailableAndVerified(model)) {
      continue;
    }

    if (
      typeof model.contextWindowTokens === "number" &&
      totalPerRequestTokens > model.contextWindowTokens
    ) {
      continue;
    }

    const taskTier = model.taskTiers?.[workload.taskType];
    if (!doesTierMeetRequirement(taskTier, workload.qualityRequirement)) {
      continue;
    }

    const cost = calculateBaseMonthlyCost(model, workload);
    if (cost === null) continue;

    eligible.push({ model, taskTier, monthlyCostUsd: cost });
  }

  eligible.sort((a, b) => a.monthlyCostUsd - b.monthlyCostUsd);
  return eligible;
}

export function analyzeSingleWorkloadOnServer(workload) {
  const providerObj = getProviderEntry(workload.provider);
  const currentModel = getModelEntry(workload.provider, workload.model);
  const currentQualityTier =
    currentModel?.taskTiers?.[workload.taskType] ?? currentModel?.tier ?? "unverified";
  const lastVerifiedDate = currentModel?.lastVerifiedDate ?? CATALOG_LAST_VERIFIED_DATE;
  const sourceUrl =
    currentModel?.sourceUrl ??
    providerObj?.sourceUrl ??
    "https://artificialanalysis.ai/leaderboards/models";

  const eligibleCandidates = findEligibleModels(workload);
  const baselineCostRaw = currentModel
    ? calculateBaseMonthlyCost(currentModel, workload)
    : null;

  if (baselineCostRaw === null || !currentModel) {
    const warning = currentModel?.pricingNote
      ? `Pricing could not be verified for ${currentModel.name}: ${currentModel.pricingNote} (Last checked: ${lastVerifiedDate}).`
      : `Pricing is unavailable or unverified for ${workload.provider} / ${workload.model}.`;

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
      topThreeModels: [],
      steps: [],
      optimizationOpportunities: [
        "Verify Enterprise / custom rate card pricing to unlock baseline and savings calculations.",
      ],
    };
  }

  const baselineCost = roundUsd(baselineCostRaw);
  const monthlyRequests = workload.requestsPerMonth;
  const totalInTokens = monthlyRequests * workload.averageInputTokens;
  const totalOutTokens = monthlyRequests * workload.averageOutputTokens;

  // Step 2: Model Downgrade
  const cheapestEligible = eligibleCandidates[0] ?? null;
  let activeModel = currentModel;
  let activeTier = currentQualityTier;
  let recommendationReason = NO_CHEAPER_MODEL_MESSAGE;
  const afterDowngradeRaw =
    cheapestEligible && cheapestEligible.monthlyCostUsd < baselineCostRaw - 0.005
      ? cheapestEligible.monthlyCostUsd
      : baselineCostRaw;

  if (cheapestEligible && cheapestEligible.monthlyCostUsd < baselineCostRaw - 0.005) {
    activeModel = cheapestEligible.model;
    activeTier = cheapestEligible.taskTier;
    recommendationReason = `${activeModel.name} (${activeModel.providerName}) satisfies "${workload.qualityRequirement}" quality for ${workload.taskType} at $${activeModel.inputPricePerMillion}/$${activeModel.outputPricePerMillion} per 1M tokens.`;
  }

  const afterDowngrade = roundUsd(Math.max(0, afterDowngradeRaw));
  const downgradeSavings = roundUsd(Math.max(0, baselineCost - afterDowngrade));

  const activeInRate = activeModel.inputPricePerMillion;
  const activeOutRate = activeModel.outputPricePerMillion;
  const baseActiveInCost = (totalInTokens / 1_000_000) * activeInRate;
  const baseActiveOutCost = (totalOutTokens / 1_000_000) * activeOutRate;

  // Step 3: Prompt Caching
  const prefixRatio = Math.min(1, Math.max(0, workload.repeatedPrefixPercentage / 100));
  let effectiveInCostAfterCache = baseActiveInCost;
  let cacheExplanation = "No repeated input prefix percentage configured (0%).";

  if (
    prefixRatio > 0 &&
    activeModel.cachedInputPricePerMillion !== null &&
    totalInTokens > 0
  ) {
    const repeatedTokens = totalInTokens * prefixRatio;
    const writeShare = Math.min(0.05, 1 / Math.max(20, monthlyRequests));
    const readShare = 1 - writeShare;
    const writeRate = activeModel.cacheWritePricePerMillion ?? activeInRate;
    const readRate = activeModel.cachedInputPricePerMillion;

    const standardRepeatedCost = (repeatedTokens / 1_000_000) * activeInRate;
    const cachedRepeatedCost =
      ((repeatedTokens * readShare) / 1_000_000) * readRate +
      ((repeatedTokens * writeShare) / 1_000_000) * writeRate;

    if (cachedRepeatedCost < standardRepeatedCost) {
      const cacheDiff = standardRepeatedCost - cachedRepeatedCost;
      effectiveInCostAfterCache = baseActiveInCost - cacheDiff;
      cacheExplanation = `Applied prompt caching to ${workload.repeatedPrefixPercentage}% repeated prefix using $${readRate}/1M read and $${writeRate}/1M write rates.`;
    }
  } else if (prefixRatio > 0 && activeModel.cachedInputPricePerMillion === null) {
    cacheExplanation = `${activeModel.name} does not publish a cached input rate on its standard rate card; $0.00 caching savings calculated.`;
  }

  const afterCacheRaw = Math.max(0, effectiveInCostAfterCache + baseActiveOutCost);
  const afterCache = roundUsd(afterCacheRaw);
  const cachingSavings = roundUsd(Math.max(0, afterDowngrade - afterCache));

  // Step 4: Batch Pricing
  const batchRatio = Math.min(1, Math.max(0, workload.batchPercentage / 100));
  let batchSavingsRaw = 0;
  let batchExplanation = "No requests marked as tolerant of up to 24-hour batch processing (0%).";

  if (
    batchRatio > 0 &&
    activeModel.batchEligible &&
    activeModel.batchDiscountPercentage > 0
  ) {
    const batchDiscount = activeModel.batchDiscountPercentage / 100;
    if (activeModel.cacheStacksWithBatch) {
      batchSavingsRaw = afterCacheRaw * batchRatio * batchDiscount;
      batchExplanation = `Applied ${activeModel.batchDiscountPercentage}% Batch API discount to ${workload.batchPercentage}% of post-cache traffic.`;
    } else {
      const uncachedInAndOutCost =
        baseActiveInCost * (1 - prefixRatio) + baseActiveOutCost;
      batchSavingsRaw = uncachedInAndOutCost * batchRatio * batchDiscount;
      batchExplanation = `Applied ${activeModel.batchDiscountPercentage}% Batch API discount to ${workload.batchPercentage}% of uncached spend (provider does not stack batch and caching).`;
    }
  } else if (batchRatio > 0 && !activeModel.batchEligible) {
    batchExplanation = `${activeModel.name} (${activeModel.providerName}) does not offer an asynchronous Batch API; $0.00 batch savings calculated.`;
  }

  const afterBatchRaw = Math.max(0, afterCacheRaw - batchSavingsRaw);
  const afterBatch = roundUsd(afterBatchRaw);
  const batchSavings = roundUsd(Math.max(0, afterCache - afterBatch));

  // Step 5: Smart Routing (strictly on remaining non-batch real-time spend)
  let smartRoutingSavingsRaw = 0;
  const realTimeRemainingRatio = 1 - batchRatio;
  let smartRoutingExplanation =
    realTimeRemainingRatio <= 0
      ? "100% of requests use 24h batch processing; no remaining real-time traffic requires smart routing ($0.00)."
      : `${activeModel.name} is already the lowest-cost eligible option meeting your ${workload.taskType} and "${workload.qualityRequirement}" constraints ($0.00).`;

  if (realTimeRemainingRatio > 0 && afterBatchRaw > 0) {
    const activeBaseCost = baseActiveInCost + baseActiveOutCost;
    const smallerCandidates = eligibleCandidates.filter(
      (c) => c.model.id !== activeModel.id && c.monthlyCostUsd < activeBaseCost - 0.005,
    );

    const easyCandidate =
      smallerCandidates[0] ??
      (workload.qualityRequirement !== "frontier"
        ? findEligibleModels({ ...workload, qualityRequirement: "cheapest" }).find(
            (c) => c.model.id !== activeModel.id && c.monthlyCostUsd < activeBaseCost - 0.005,
          )
        : undefined);

    if (
      easyCandidate &&
      activeBaseCost > 0 &&
      (workload.qualityRequirement !== "frontier" ||
        easyCandidate.taskTier === "flagship")
    ) {
      const ratioReduction = Math.max(
        0,
        1 - easyCandidate.monthlyCostUsd / activeBaseCost,
      );
      const realTimeRemainingCost = Math.min(
        afterBatchRaw,
        afterCacheRaw * realTimeRemainingRatio,
      );
      smartRoutingSavingsRaw =
        realTimeRemainingCost *
        SMART_ROUTING_EASY_TRAFFIC_SHARE *
        ratioReduction;
      if (smartRoutingSavingsRaw > 0.01) {
        smartRoutingExplanation = `Routed 35% of remaining real-time (${Math.round(
          realTimeRemainingRatio * 100,
        )}%) queries to ${easyCandidate.model.name} (${easyCandidate.model.providerName}).`;
      } else {
        smartRoutingSavingsRaw = 0;
      }
    }
  }

  const afterSmartRoutingRaw = Math.max(0, afterBatchRaw - smartRoutingSavingsRaw);
  const afterSmartRouting = roundUsd(afterSmartRoutingRaw);
  const smartRoutingSavings = roundUsd(Math.max(0, afterBatch - afterSmartRouting));

  const nonAssumedSavings = roundUsd(
    downgradeSavings + cachingSavings + batchSavings + smartRoutingSavings,
  );
  const reconciledOptimizedCost = roundUsd(
    Math.max(0, baselineCost - nonAssumedSavings),
  );
  const committedDiscount = roundUsd(
    reconciledOptimizedCost * COMMITTED_CAPACITY_ASSUMED_DISCOUNT,
  );
  const postCommitted = roundUsd(
    Math.max(0, reconciledOptimizedCost - committedDiscount),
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
    optimizedMonthlyCostUsd: reconciledOptimizedCost,
    monthlySavingsUsd: nonAssumedSavings,
    annualSavingsUsd: roundUsd(nonAssumedSavings * 12),
    downgradeSavingsUsd: downgradeSavings,
    cachingSavingsUsd: cachingSavings,
    batchSavingsUsd: batchSavings,
    smartRoutingSavingsUsd: smartRoutingSavings,
    committedCapacityAssumedDiscountUsd: committedDiscount,
    postCommittedCapacityMonthlyCostUsd: postCommitted,
    recommendedModel: activeModel,
    recommendedQualityTier: activeTier,
    recommendationReason,
    alreadyCostEfficient: nonAssumedSavings < 1,
    afterDowngrade,
    afterCache,
    afterBatch,
    steps: [
      {
        stepNumber: 1,
        key: "baseline",
        label: "Current Monthly Cost",
        applied: true,
        inputCostUsd: baselineCost,
        savingsUsd: 0,
        remainingCostUsd: baselineCost,
        explanation: `${monthlyRequests.toLocaleString()} requests/mo`,
      },
      {
        stepNumber: 2,
        key: "model-downgrade",
        label: "Model Downgrade",
        applied: downgradeSavings > 0,
        inputCostUsd: baselineCost,
        savingsUsd: downgradeSavings,
        remainingCostUsd: afterDowngrade,
        explanation:
          downgradeSavings > 0
            ? `Switched from ${currentModel.name} to ${activeModel.name} (-$${downgradeSavings.toFixed(2)}/mo).`
            : NO_CHEAPER_MODEL_MESSAGE,
      },
      {
        stepNumber: 3,
        key: "prompt-caching",
        label: "Prompt Caching",
        applied: cachingSavings > 0,
        inputCostUsd: afterDowngrade,
        savingsUsd: cachingSavings,
        remainingCostUsd: afterCache,
        explanation: cacheExplanation,
      },
      {
        stepNumber: 4,
        key: "batch-pricing",
        label: "Batch Pricing",
        applied: batchSavings > 0,
        inputCostUsd: afterCache,
        savingsUsd: batchSavings,
        remainingCostUsd: afterBatch,
        explanation: batchExplanation,
      },
      {
        stepNumber: 5,
        key: "smart-routing",
        label: "Smart Routing",
        applied: smartRoutingSavings > 0,
        isAssumption: smartRoutingSavings > 0,
        inputCostUsd: afterBatch,
        savingsUsd: smartRoutingSavings,
        remainingCostUsd: reconciledOptimizedCost,
        explanation: smartRoutingExplanation,
      },
      {
        stepNumber: 6,
        key: "committed-capacity",
        label: "Committed Capacity (Assumed 20%)",
        applied: committedDiscount > 0,
        isAssumption: true,
        inputCostUsd: reconciledOptimizedCost,
        savingsUsd: committedDiscount,
        remainingCostUsd: postCommitted,
        explanation: `Assumed 20% discount applied separately to remaining $${reconciledOptimizedCost.toFixed(2)}/mo spend.`,
      },
    ],
    topThreeModels: eligibleCandidates.slice(0, 3).map((c) => ({
      modelId: c.model.id,
      modelName: c.model.name,
      providerId: c.model.providerId,
      providerName: c.model.providerName,
      inputPricePerMillion: c.model.inputPricePerMillion,
      outputPricePerMillion: c.model.outputPricePerMillion,
      qualityTier: c.taskTier,
      projectedMonthlyCostUsd: roundUsd(c.monthlyCostUsd),
      monthlySavingsVsCurrentUsd: roundUsd(baselineCost - roundUsd(c.monthlyCostUsd)),
      evidenceUrl: c.model.sourceUrl,
    })),
    optimizationOpportunities: [
      ...(downgradeSavings > 0
        ? [`Model downgrade to ${activeModel.name}: save $${downgradeSavings.toFixed(2)}/mo`]
        : []),
      ...(cachingSavings > 0
        ? [`Prompt caching on ${workload.repeatedPrefixPercentage}% prefix: save $${cachingSavings.toFixed(2)}/mo`]
        : []),
      ...(batchSavings > 0
        ? [`24h Batch API on ${workload.batchPercentage}% traffic: save $${batchSavings.toFixed(2)}/mo`]
        : []),
      ...(smartRoutingSavings > 0
        ? [`Smart routing (35% easy real-time split): save $${smartRoutingSavings.toFixed(2)}/mo`]
        : []),
    ],
  };
}

function scoreBestMatchServer(candidate, workload, minCost, maxCost) {
  let score = 0;
  if (workload.qualityRequirement === "frontier") {
    score += candidate.taskTier === "flagship" ? 32 : 0;
  } else if (workload.qualityRequirement === "good-enough") {
    score += candidate.taskTier === "mid-tier" ? 30 : candidate.taskTier === "flagship" ? 20 : 10;
  } else {
    score += candidate.taskTier === "lightweight" ? 26 : candidate.taskTier === "mid-tier" ? 22 : 12;
  }

  const span = Math.max(0.0001, maxCost - minCost);
  score += 24 * (1 - Math.min(1, Math.max(0, (candidate.monthlyCostUsd - minCost) / span)));

  if (workload.repeatedPrefixPercentage > 0) {
    if (
      candidate.model.cachedInputPricePerMillion !== null &&
      candidate.model.inputPricePerMillion > 0
    ) {
      score += Math.max(0, 1 - candidate.model.cachedInputPricePerMillion / candidate.model.inputPricePerMillion) * 16;
    } else {
      score -= 4;
    }
  }
  if (workload.batchPercentage > 0) {
    score += candidate.model.batchEligible ? 14 : -6;
  }
  if (candidate.model.providerId === workload.provider) {
    score += 4;
  }
  return score;
}

function getTierRankServer(tier) {
  if (tier === "flagship") return 3;
  if (tier === "mid-tier") return 2;
  if (tier === "lightweight") return 1;
  return 0;
}

function buildRecommendedTrioForWorkloadServer(workload) {
  const eligible = findEligibleModels(workload);
  const lowestCandidate = eligible[0] ?? null;

  let bestMatchCandidate = null;
  if (eligible.length > 0) {
    const minCost = eligible[0].monthlyCostUsd;
    const maxCost = eligible[eligible.length - 1].monthlyCostUsd;
    const scored = [...eligible].sort(
      (a, b) => scoreBestMatchServer(b, workload, minCost, maxCost) - scoreBestMatchServer(a, workload, minCost, maxCost),
    );
    bestMatchCandidate =
      eligible.length >= 2
        ? scored.find((c) => c.model.id !== lowestCandidate?.model.id) ?? scored[0]
        : scored[0];
  }

  let highCapCandidate = null;
  if (eligible.length > 0) {
    const rankedCap = [...eligible].sort((a, b) => {
      const td = getTierRankServer(b.taskTier) - getTierRankServer(a.taskTier);
      if (td !== 0) return td;
      const cd = (b.model.contextWindowTokens ?? 0) - (a.model.contextWindowTokens ?? 0);
      if (cd !== 0) return cd;
      return b.monthlyCostUsd - a.monthlyCostUsd;
    });

    if (eligible.length >= 3) {
      highCapCandidate =
        rankedCap.find(
          (c) => c.model.id !== lowestCandidate?.model.id && c.model.id !== bestMatchCandidate?.model.id,
        ) ??
        rankedCap.find((c) => c.model.id !== lowestCandidate?.model.id) ??
        rankedCap[0];
    } else if (eligible.length === 2) {
      highCapCandidate =
        rankedCap.find((c) => c.model.id !== lowestCandidate?.model.id) ?? rankedCap[0];
    } else {
      highCapCandidate =
        rankedCap[0].taskTier === "flagship" || workload.qualityRequirement !== "frontier"
          ? rankedCap[0]
          : null;
    }
  }

  const makeSlot = (role, badgeLabel, candidate, prefix) => {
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
    return {
      role,
      badgeLabel,
      available: true,
      modelId: candidate.model.id,
      modelName: candidate.model.name,
      providerId: candidate.model.providerId,
      providerName: candidate.model.providerName,
      qualityTier: candidate.taskTier,
      monthlyCostUsd: roundUsd(candidate.monthlyCostUsd),
      explanation: `${prefix} (${rateLabel}).`,
      evidenceUrl: candidate.model.sourceUrl,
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

export function buildCombinedRecommendedTrioOnServer(workloads) {
  if (!Array.isArray(workloads) || workloads.length === 0) return [];
  if (workloads.length === 1) {
    return buildRecommendedTrioForWorkloadServer(workloads[0]);
  }

  const perWorkload = workloads.map(buildRecommendedTrioForWorkloadServer);
  const summarize = (idx, role, badgeLabel) => {
    const slots = perWorkload.map((t) => t[idx]);
    const avail = slots.filter((s) => s.available && s.monthlyCostUsd !== null);
    if (avail.length === 0) {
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

    const totalCost = roundUsd(avail.reduce((s, x) => s + x.monthlyCostUsd, 0));
    const uniqueNames = Array.from(new Set(avail.map((s) => s.modelName)));
    const uniqueProvs = Array.from(new Set(avail.map((s) => s.providerId)));
    const modelName =
      uniqueNames.length === 1
        ? uniqueNames[0]
        : uniqueNames.slice(0, 2).join(" + ") +
          (uniqueNames.length > 2 ? ` +${uniqueNames.length - 2}` : "");

    return {
      role,
      badgeLabel,
      available: true,
      modelId: avail[0].modelId,
      modelName,
      providerId: uniqueProvs.length === 1 ? uniqueProvs[0] : "multi",
      providerName:
        uniqueProvs.length === 1 ? avail[0].providerName : `${uniqueProvs.length} Providers`,
      qualityTier: avail[0].qualityTier,
      monthlyCostUsd: totalCost,
      explanation: `Combined ${badgeLabel.toLowerCase()} stack across ${workloads.length} workloads.`,
      evidenceUrl: avail[0].evidenceUrl,
    };
  };

  return [
    summarize(0, "lowest-cost", "Lowest Cost"),
    summarize(1, "best-match", "Best Match"),
    summarize(2, "high-capability", "High Capability"),
  ];
}

export function analyzeWorkloadsOnServer(workloads) {
  const workloadResults = workloads.map(analyzeSingleWorkloadOnServer);

  let verifiedWorkloadsCount = 0;
  let unverifiedWorkloadsCount = 0;
  let currentCombined = 0;
  let optimizedCombined = 0;
  let downgradeTotal = 0;
  let cachingTotal = 0;
  let batchTotal = 0;
  let smartRoutingTotal = 0;
  let committedTotal = 0;
  let postCommittedCombined = 0;

  for (const res of workloadResults) {
    if (res.pricingStatus === "verified" && res.currentMonthlyCostUsd !== null) {
      verifiedWorkloadsCount += 1;
      currentCombined += res.currentMonthlyCostUsd;
      optimizedCombined += res.optimizedMonthlyCostUsd ?? res.currentMonthlyCostUsd;
      downgradeTotal += res.downgradeSavingsUsd;
      cachingTotal += res.cachingSavingsUsd;
      batchTotal += res.batchSavingsUsd;
      smartRoutingTotal += res.smartRoutingSavingsUsd;
      committedTotal += res.committedCapacityAssumedDiscountUsd;
      postCommittedCombined +=
        res.postCommittedCapacityMonthlyCostUsd ??
        res.optimizedMonthlyCostUsd ??
        res.currentMonthlyCostUsd;
    } else {
      unverifiedWorkloadsCount += 1;
    }
  }

  const currentCombinedMonthlyCostUsd = roundUsd(currentCombined);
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
  void optimizedCombined;

  return {
    analyzedAt: new Date().toISOString(),
    totalWorkloads: workloads.length,
    verifiedWorkloadsCount,
    unverifiedWorkloadsCount,
    dataVerificationStatus:
      unverifiedWorkloadsCount === 0
        ? "all-verified"
        : verifiedWorkloadsCount === 0
          ? "unverified"
          : "partial",
    currentCombinedMonthlyCostUsd,
    optimizedCombinedMonthlyCostUsd,
    potentialMonthlySavingsUsd,
    potentialAnnualSavingsUsd: roundUsd(potentialMonthlySavingsUsd * 12),
    leverTotals: {
      modelDowngradeUsd: roundedDowngrade,
      promptCachingUsd: roundedCaching,
      batchPricingUsd: roundedBatch,
      smartRoutingUsd: roundedSmartRouting,
      committedCapacityAssumedUsd: roundUsd(committedTotal),
    },
    postCommittedCapacityMonthlyCostUsd: roundUsd(postCommittedCombined),
    surfaceMeterlineBanner:
      potentialMonthlySavingsUsd >= METERLINE_MONTHLY_SAVINGS_THRESHOLD_USD,
    offerPriceAlertSignup:
      potentialMonthlySavingsUsd < LOW_SAVINGS_THRESHOLD_USD,
    workloadResults,
  };
}
