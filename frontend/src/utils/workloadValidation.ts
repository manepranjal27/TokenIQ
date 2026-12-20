import {
  getDefaultModelForProvider,
  getModelById,
  getProviderById,
  isValidProviderId,
  isValidQualityRequirement,
  isValidTaskType,
} from "../data/modelCatalog";
import type {
  NumericWorkloadField,
  ProviderId,
  Workload,
  WorkloadCostEstimate,
  WorkloadEditableField,
  WorkloadErrorsMap,
  WorkloadFieldErrors,
  WorkloadOptimizerPayload,
} from "../types/workload";

export type RawNumericInputsMap = Record<
  string,
  Partial<Record<NumericWorkloadField, string>>
>;

export const FIELD_ORDER: WorkloadEditableField[] = [
  "provider",
  "model",
  "requestsPerMonth",
  "averageInputTokens",
  "averageOutputTokens",
  "taskType",
  "qualityRequirement",
  "repeatedPrefixPercentage",
  "batchPercentage",
];

export function createWorkloadId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `wl-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function createDefaultWorkload(
  overrides: Partial<Workload> = {},
): Workload {
  const provider: ProviderId =
    overrides.provider && isValidProviderId(overrides.provider)
      ? overrides.provider
      : "openai";

  const model =
    overrides.model && getModelById(provider, overrides.model)
      ? overrides.model
      : getDefaultModelForProvider(provider);

  return {
    id: overrides.id ?? createWorkloadId(),
    provider,
    model,
    requestsPerMonth: overrides.requestsPerMonth ?? 10000,
    averageInputTokens: overrides.averageInputTokens ?? 800,
    averageOutputTokens: overrides.averageOutputTokens ?? 300,
    taskType: overrides.taskType ?? "chat",
    qualityRequirement: overrides.qualityRequirement ?? "good-enough",
    repeatedPrefixPercentage: overrides.repeatedPrefixPercentage ?? 0,
    batchPercentage: overrides.batchPercentage ?? 0,
    source: overrides.source ?? "manual",
  };
}

export const MANDATORY_FIELD_MESSAGE = "This field is mandatory. Please fill it.";

function getNumericValidationError(
  field: NumericWorkloadField,
  value: number,
  rawValue?: string,
): string | undefined {
  const isOptionalPercentage =
    field === "repeatedPrefixPercentage" || field === "batchPercentage";

  if (rawValue !== undefined) {
    const trimmed = rawValue.trim();
    if (trimmed === "") {
      if (isOptionalPercentage) {
        return undefined;
      }
      return MANDATORY_FIELD_MESSAGE;
    }

    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      return "Enter a valid number.";
    }
  }

  if (!Number.isFinite(value)) {
    return isOptionalPercentage ? undefined : MANDATORY_FIELD_MESSAGE;
  }

  switch (field) {
    case "requestsPerMonth":
      if (value < 0) {
        return "Requests per month cannot be negative.";
      }
      if (value < 1) {
        return "Requests per month must be at least 1.";
      }
      if (!Number.isInteger(value)) {
        return "Requests per month must be a whole number.";
      }
      return undefined;

    case "averageInputTokens":
      if (value < 0) {
        return "Average input tokens cannot be negative.";
      }
      if (!Number.isInteger(value)) {
        return "Average input tokens must be a whole number.";
      }
      return undefined;

    case "averageOutputTokens":
      if (value < 0) {
        return "Average output tokens cannot be negative.";
      }
      if (!Number.isInteger(value)) {
        return "Average output tokens must be a whole number.";
      }
      return undefined;

    case "repeatedPrefixPercentage":
    case "batchPercentage":
      if (value < 0) {
        return "Percentage cannot be negative.";
      }
      if (value > 100) {
        return "Percentage must be between 0 and 100.";
      }
      return undefined;
  }
}

export function validateWorkload(
  workload: Workload,
  rawInputs?: Partial<Record<NumericWorkloadField, string>>,
): WorkloadFieldErrors {
  const errors: WorkloadFieldErrors = {};

  if (!workload.provider || !isValidProviderId(workload.provider)) {
    errors.provider = MANDATORY_FIELD_MESSAGE;
  }

  if (!workload.model || !getModelById(workload.provider, workload.model)) {
    errors.model = MANDATORY_FIELD_MESSAGE;
  }

  const numericFields: NumericWorkloadField[] = [
    "requestsPerMonth",
    "averageInputTokens",
    "averageOutputTokens",
    "repeatedPrefixPercentage",
    "batchPercentage",
  ];

  for (const field of numericFields) {
    const message = getNumericValidationError(
      field,
      workload[field],
      rawInputs?.[field],
    );
    if (message) {
      errors[field] = message;
    }
  }

  if (!workload.taskType || !isValidTaskType(workload.taskType)) {
    errors.taskType = MANDATORY_FIELD_MESSAGE;
  }

  if (
    !workload.qualityRequirement ||
    !isValidQualityRequirement(workload.qualityRequirement)
  ) {
    errors.qualityRequirement = MANDATORY_FIELD_MESSAGE;
  }

  return errors;
}

export function getControlElementId(
  workloadId: string,
  field: WorkloadEditableField,
): string {
  return `workload-${workloadId}-${field}`;
}

export function validateAllWorkloads(
  workloads: Workload[],
  rawInputsMap: RawNumericInputsMap = {},
): {
  isValid: boolean;
  errors: WorkloadErrorsMap;
  errorCount: number;
  firstInvalidElementId: string | null;
} {
  const errors: WorkloadErrorsMap = {};
  let errorCount = 0;
  let firstInvalidElementId: string | null = null;

  for (const workload of workloads) {
    const fieldErrors = validateWorkload(workload, rawInputsMap[workload.id]);
    const keys = Object.keys(fieldErrors) as WorkloadEditableField[];

    if (keys.length > 0) {
      errors[workload.id] = fieldErrors;
      errorCount += keys.length;

      if (!firstInvalidElementId) {
        const firstField = FIELD_ORDER.find((field) => fieldErrors[field]);
        if (firstField) {
          firstInvalidElementId = getControlElementId(workload.id, firstField);
        }
      }
    }
  }

  return {
    isValid: errorCount === 0 && workloads.length > 0,
    errors,
    errorCount,
    firstInvalidElementId,
  };
}

export function buildWorkloadOptimizerPayload(
  workloads: Workload[],
  options: { confirmed?: boolean } = {},
): WorkloadOptimizerPayload {
  let monthlyRequests = 0;
  let monthlyInputTokens = 0;
  let monthlyOutputTokens = 0;
  let verifiedCostSum = 0;
  let hasUnverifiedPricing = false;

  const breakdown: WorkloadCostEstimate[] = workloads.map((workload) => {
    const provider = getProviderById(workload.provider);
    const model = getModelById(workload.provider, workload.model);

    const safeRequests = Math.max(0, workload.requestsPerMonth);
    const safeInputTokens = Math.max(0, workload.averageInputTokens);
    const safeOutputTokens = Math.max(0, workload.averageOutputTokens);
    const safeRepeatedPct = Math.min(
      100,
      Math.max(0, workload.repeatedPrefixPercentage),
    );
    const safeBatchPct = Math.min(100, Math.max(0, workload.batchPercentage));

    const inputTokensTotal = safeRequests * safeInputTokens;
    const outputTokensTotal = safeRequests * safeOutputTokens;
    const cacheableInputTokens = Math.round(
      inputTokensTotal * (safeRepeatedPct / 100),
    );
    const batchEligibleRequests = Math.round(
      safeRequests * (safeBatchPct / 100),
    );

    monthlyRequests += safeRequests;
    monthlyInputTokens += inputTokensTotal;
    monthlyOutputTokens += outputTokensTotal;

    let baselineMonthlyCostUsd: number | null = null;
    if (
      model &&
      model.pricingStatus === "verified" &&
      model.inputPricePerMillion !== null &&
      model.outputPricePerMillion !== null
    ) {
      baselineMonthlyCostUsd =
        (inputTokensTotal / 1_000_000) * model.inputPricePerMillion +
        (outputTokensTotal / 1_000_000) * model.outputPricePerMillion;
      verifiedCostSum += baselineMonthlyCostUsd;
    } else {
      hasUnverifiedPricing = true;
    }

    return {
      workloadId: workload.id,
      providerName: provider?.name ?? workload.provider,
      modelName: model?.name ?? workload.model,
      modelId: model?.id ?? workload.model,
      tier: model?.tier ?? "mid-tier",
      monthlyInputTokens: inputTokensTotal,
      monthlyOutputTokens: outputTokensTotal,
      cacheableInputTokens,
      batchEligibleRequests,
      baselineMonthlyCostUsd,
      pricingStatus: model?.pricingStatus ?? "unverified",
      pricingNote: model?.pricingNote,
    };
  });

  const now = new Date().toISOString();

  return {
    version: 1,
    savedAt: now,
    ...(options.confirmed ? { confirmed: true, confirmedAt: now } : {}),
    workloads,
    totals: {
      workloadCount: workloads.length,
      monthlyRequests,
      monthlyInputTokens,
      monthlyOutputTokens,
      estimatedBaselineMonthlyCostUsd:
        workloads.length > 0 && !hasUnverifiedPricing
          ? verifiedCostSum
          : workloads.some((_, idx) => breakdown[idx].baselineMonthlyCostUsd !== null)
            ? verifiedCostSum
            : null,
      hasUnverifiedPricing,
    },
    breakdown,
  };
}
