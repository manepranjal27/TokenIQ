import {
  getModelEntry,
  getProviderEntry,
  SERVER_MODEL_CATALOG,
  VALID_QUALITY_REQUIREMENTS,
  VALID_TASK_TYPES,
} from "./catalog.mjs";

function toFiniteInt(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.trunc(value);
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return Math.trunc(parsed);
    }
  }
  return null;
}

function toFiniteNumber(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return null;
}

export function sanitizeExtractedWorkload(raw, fallbackId) {
  const warnings = [];
  const obj = typeof raw === "object" && raw !== null ? raw : {};

  const id =
    typeof obj.id === "string" && obj.id.trim() !== ""
      ? obj.id.trim()
      : fallbackId;

  // Validate provider strictly against catalog
  const rawProvider =
    typeof obj.provider === "string" ? obj.provider.trim().toLowerCase() : "";
  const providerEntry = getProviderEntry(rawProvider);
  const provider = providerEntry ? providerEntry.id : null;
  if (rawProvider && !providerEntry) {
    warnings.push(`Unsupported provider "${obj.provider}" was cleared.`);
  }

  // Validate model strictly against provider's catalog models
  let model = null;
  let unrecognizedModel =
    typeof obj.unrecognizedModel === "string" && obj.unrecognizedModel.trim()
      ? obj.unrecognizedModel.trim()
      : null;

  if (typeof obj.model === "string" && obj.model.trim() !== "") {
    const candidate = obj.model.trim();
    if (provider) {
      const matched =
        getModelEntry(provider, candidate) ??
        providerEntry.models.find(
          (m) => m.name.toLowerCase() === candidate.toLowerCase(),
        );
      if (matched) {
        model = matched.id;
      } else {
        unrecognizedModel = unrecognizedModel ?? candidate;
        warnings.push(
          `Model "${candidate}" is not in the verified ${providerEntry.name} catalog.`,
        );
      }
    } else {
      // Check if model uniquely identifies a provider
      for (const p of SERVER_MODEL_CATALOG) {
        const matched = p.models.find(
          (m) =>
            m.id.toLowerCase() === candidate.toLowerCase() ||
            m.name.toLowerCase() === candidate.toLowerCase(),
        );
        if (matched) {
          model = matched.id;
          break;
        }
      }
      if (!model) {
        unrecognizedModel = unrecognizedModel ?? candidate;
      }
    }
  }

  // Validate numeric fields strictly (do not invent missing values)
  const reqVal = toFiniteInt(obj.requestsPerMonth);
  const requestsPerMonth = reqVal !== null && reqVal >= 1 ? reqVal : null;
  if (reqVal !== null && reqVal < 1) {
    warnings.push("Requests per month must be at least 1.");
  }

  const inVal = toFiniteInt(obj.averageInputTokens);
  const averageInputTokens = inVal !== null && inVal >= 0 ? inVal : null;
  if (inVal !== null && inVal < 0) {
    warnings.push("Average input tokens cannot be negative.");
  }

  const outVal = toFiniteInt(obj.averageOutputTokens);
  const averageOutputTokens = outVal !== null && outVal >= 0 ? outVal : null;
  if (outVal !== null && outVal < 0) {
    warnings.push("Average output tokens cannot be negative.");
  }

  const prefixVal = toFiniteNumber(obj.repeatedPrefixPercentage);
  const repeatedPrefixPercentage =
    prefixVal !== null && prefixVal >= 0 && prefixVal <= 100
      ? prefixVal
      : null;
  if (prefixVal !== null && (prefixVal < 0 || prefixVal > 100)) {
    warnings.push("Repeated prefix percentage must be between 0 and 100.");
  }

  const batchVal = toFiniteNumber(
    obj.batchPercentage ?? obj.batchEligiblePercentage,
  );
  const batchPercentage =
    batchVal !== null && batchVal >= 0 && batchVal <= 100 ? batchVal : null;
  if (batchVal !== null && (batchVal < 0 || batchVal > 100)) {
    warnings.push("Batch percentage must be between 0 and 100.");
  }

  const rawTask =
    typeof obj.taskType === "string" ? obj.taskType.trim().toLowerCase() : "";
  const taskType = VALID_TASK_TYPES.includes(rawTask) ? rawTask : null;

  const rawQuality =
    typeof obj.qualityRequirement === "string"
      ? obj.qualityRequirement.trim().toLowerCase()
      : "";
  const qualityRequirement = VALID_QUALITY_REQUIREMENTS.includes(rawQuality)
    ? rawQuality
    : null;

  const missingFields = [];
  if (!provider) missingFields.push("provider");
  if (!model) missingFields.push("model");
  if (requestsPerMonth === null) missingFields.push("requestsPerMonth");
  if (averageInputTokens === null) missingFields.push("averageInputTokens");
  if (averageOutputTokens === null) missingFields.push("averageOutputTokens");
  if (!taskType) missingFields.push("taskType");
  if (!qualityRequirement) missingFields.push("qualityRequirement");
  if (repeatedPrefixPercentage === null) {
    missingFields.push("repeatedPrefixPercentage");
  }
  if (batchPercentage === null) missingFields.push("batchPercentage");

  const inferredFields = Array.isArray(obj.inferredFields)
    ? obj.inferredFields.filter((f) => typeof f === "string")
    : [];

  return {
    workload: {
      id,
      provider,
      model,
      requestsPerMonth,
      averageInputTokens,
      averageOutputTokens,
      taskType,
      qualityRequirement,
      repeatedPrefixPercentage,
      batchPercentage,
      unrecognizedModel,
      inferredFields,
    },
    missingFields,
    warnings,
  };
}
