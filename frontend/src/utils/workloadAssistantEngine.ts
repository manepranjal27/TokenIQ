import {
  getModelById,
  getModelsByProvider,
  getProviderById,
  MODEL_CATALOG,
  MODEL_TIER_LABELS,
  QUALITY_REQUIREMENT_OPTIONS,
  TASK_TYPE_OPTIONS,
} from "../data/modelCatalog";
import { WorkloadDraftSchema, WorkloadSchema } from "../schemas/workloadSchema";
import type {
  ProviderId,
  QualityRequirement,
  TaskType,
  Workload,
  WorkloadDraft,
  WorkloadEditableField,
  WorkloadFieldErrors,
} from "../types/workload";
import { createWorkloadId, validateWorkload } from "./workloadValidation";

export const ASSISTANT_WELCOME_MESSAGE =
  "Hi! I'm TokenIQ Assistant. Ask me anything about LLM tokens, models, or pricing—or describe your AI workloads in plain English and I'll structure them for you.";

export const ASSISTANT_SUGGESTION_CHIPS: readonly string[] = [
  "I use OpenAI GPT-6.2 Sol for customer support with 100k requests/mo.",
  "What is prompt caching and how does it lower LLM costs?",
  "I use multiple AI providers.",
];

export const DRAFT_FIELD_LABELS: Record<WorkloadEditableField, string> = {
  provider: "Provider",
  model: "Model",
  requestsPerMonth: "Requests per month",
  averageInputTokens: "Average input tokens",
  averageOutputTokens: "Average output tokens",
  taskType: "Task type",
  qualityRequirement: "Quality requirement",
  repeatedPrefixPercentage: "Repeated prefix %",
  batchPercentage: "24h batch-eligible %",
};

export function createEmptyDraft(id = createWorkloadId()): WorkloadDraft {
  return {
    id,
    provider: null,
    model: null,
    requestsPerMonth: null,
    averageInputTokens: null,
    averageOutputTokens: null,
    taskType: null,
    qualityRequirement: null,
    repeatedPrefixPercentage: null,
    batchPercentage: null,
    unrecognizedModel: null,
    inferredFields: [],
  };
}

export function getMissingDraftFields(
  draft: WorkloadDraft,
): WorkloadEditableField[] {
  const missing: WorkloadEditableField[] = [];
  if (!draft.provider) missing.push("provider");
  if (!draft.model || !draft.provider || !getModelById(draft.provider, draft.model)) {
    missing.push("model");
  }
  if (draft.requestsPerMonth === null) missing.push("requestsPerMonth");
  if (draft.averageInputTokens === null) missing.push("averageInputTokens");
  if (draft.averageOutputTokens === null) missing.push("averageOutputTokens");
  if (!draft.taskType) missing.push("taskType");
  if (!draft.qualityRequirement) missing.push("qualityRequirement");
  if (draft.repeatedPrefixPercentage === null) {
    missing.push("repeatedPrefixPercentage");
  }
  if (draft.batchPercentage === null) missing.push("batchPercentage");
  return missing;
}

export function validateDraft(draft: WorkloadDraft): WorkloadFieldErrors {
  const errors: WorkloadFieldErrors = {};

  if (!draft.provider) {
    errors.provider = "Provider is required.";
  }

  if (!draft.model) {
    errors.model = draft.unrecognizedModel
      ? `"${draft.unrecognizedModel}" is not in the verified catalog. Select a verified model.`
      : "Model is required.";
  } else if (draft.provider && !getModelById(draft.provider, draft.model)) {
    errors.model = "Selected model does not belong to this provider.";
  }

  if (draft.requestsPerMonth === null) {
    errors.requestsPerMonth = "Requests per month is required.";
  }
  if (draft.averageInputTokens === null) {
    errors.averageInputTokens = "Average input tokens is required.";
  }
  if (draft.averageOutputTokens === null) {
    errors.averageOutputTokens = "Average output tokens is required.";
  }
  if (!draft.taskType) {
    errors.taskType = "Task type is required.";
  }
  if (!draft.qualityRequirement) {
    errors.qualityRequirement = "Quality requirement is required.";
  }
  if (draft.repeatedPrefixPercentage === null) {
    errors.repeatedPrefixPercentage = "Repeated prefix % is required.";
  }
  if (draft.batchPercentage === null) {
    errors.batchPercentage = "24h batch-eligible % is required.";
  }

  const parsedSchema = WorkloadDraftSchema.safeParse(draft);
  if (!parsedSchema.success) {
    for (const issue of parsedSchema.error.issues) {
      const key = issue.path[0] as WorkloadEditableField | undefined;
      if (key && !errors[key]) {
        errors[key] = issue.message;
      }
    }
  }

  if (
    draft.provider &&
    draft.model &&
    draft.requestsPerMonth !== null &&
    draft.averageInputTokens !== null &&
    draft.averageOutputTokens !== null &&
    draft.taskType &&
    draft.qualityRequirement &&
    draft.repeatedPrefixPercentage !== null &&
    draft.batchPercentage !== null
  ) {
    const strictErrors = validateWorkload({
      id: draft.id,
      provider: draft.provider,
      model: draft.model,
      requestsPerMonth: draft.requestsPerMonth,
      averageInputTokens: draft.averageInputTokens,
      averageOutputTokens: draft.averageOutputTokens,
      taskType: draft.taskType,
      qualityRequirement: draft.qualityRequirement,
      repeatedPrefixPercentage: draft.repeatedPrefixPercentage,
      batchPercentage: draft.batchPercentage,
    });
    return { ...errors, ...strictErrors };
  }

  if (draft.requestsPerMonth !== null) {
    if (draft.requestsPerMonth < 0) {
      errors.requestsPerMonth = "Requests per month cannot be negative.";
    } else if (draft.requestsPerMonth < 1) {
      errors.requestsPerMonth = "Requests per month must be at least 1.";
    } else if (!Number.isInteger(draft.requestsPerMonth)) {
      errors.requestsPerMonth = "Requests per month must be a whole number.";
    }
  }
  if (draft.averageInputTokens !== null && draft.averageInputTokens < 0) {
    errors.averageInputTokens = "Average input tokens cannot be negative.";
  }
  if (draft.averageOutputTokens !== null && draft.averageOutputTokens < 0) {
    errors.averageOutputTokens = "Average output tokens cannot be negative.";
  }
  if (
    draft.repeatedPrefixPercentage !== null &&
    (draft.repeatedPrefixPercentage < 0 || draft.repeatedPrefixPercentage > 100)
  ) {
    errors.repeatedPrefixPercentage = "Percentage must be between 0 and 100.";
  }
  if (
    draft.batchPercentage !== null &&
    (draft.batchPercentage < 0 || draft.batchPercentage > 100)
  ) {
    errors.batchPercentage = "Percentage must be between 0 and 100.";
  }

  return errors;
}

export function draftsToValidatedWorkloads(
  drafts: WorkloadDraft[],
): {
  valid: boolean;
  workloads: Workload[];
  errorsById: Record<string, WorkloadFieldErrors>;
} {
  const errorsById: Record<string, WorkloadFieldErrors> = {};
  const workloads: Workload[] = [];
  let valid = drafts.length > 0;

  for (const draft of drafts) {
    const errs = validateDraft(draft);
    if (Object.keys(errs).length > 0) {
      errorsById[draft.id] = errs;
      valid = false;
      continue;
    }

    const candidate: Workload = {
      id: draft.id,
      provider: draft.provider!,
      model: draft.model!,
      requestsPerMonth: draft.requestsPerMonth!,
      averageInputTokens: draft.averageInputTokens!,
      averageOutputTokens: draft.averageOutputTokens!,
      taskType: draft.taskType!,
      qualityRequirement: draft.qualityRequirement!,
      repeatedPrefixPercentage: draft.repeatedPrefixPercentage!,
      batchPercentage: draft.batchPercentage!,
      source: "conversational",
    };

    const zodResult = WorkloadSchema.safeParse(candidate);
    if (!zodResult.success) {
      valid = false;
      const fieldErrs: WorkloadFieldErrors = {};
      for (const issue of zodResult.error.issues) {
        const k = issue.path[0] as WorkloadEditableField | undefined;
        if (k) fieldErrs[k] = issue.message;
      }
      errorsById[draft.id] = fieldErrs;
      continue;
    }

    workloads.push(zodResult.data);
  }

  return { valid, workloads, errorsById };
}

function parseScaledNumber(numText: string, suffix?: string): number {
  const clean = Number(numText.replace(/,/g, ""));
  if (!Number.isFinite(clean)) return Number.NaN;
  const s = (suffix ?? "").toLowerCase();
  if (s === "k") return Math.round(clean * 1_000);
  if (s === "m" || s === "million") return Math.round(clean * 1_000_000);
  return clean;
}

function extractProviderAndModel(text: string): {
  provider: ProviderId | null;
  model: string | null;
  unrecognizedModel: string | null;
  inferredProvider: boolean;
} {
  const lower = text.toLowerCase();

  for (const provider of MODEL_CATALOG) {
    for (const model of provider.models) {
      const idLower = model.id.toLowerCase();
      const nameLower = model.name.toLowerCase();
      const shortId = idLower.replace(/^openai\//, "");
      if (
        lower.includes(idLower) ||
        lower.includes(nameLower) ||
        lower.includes(shortId)
      ) {
        return {
          provider: provider.id,
          model: model.id,
          unrecognizedModel: null,
          inferredProvider: !lower.includes(provider.name.toLowerCase()),
        };
      }
    }
  }

  const unambiguousAliases: Array<{
    pattern: RegExp;
    provider: ProviderId;
    model: string;
  }> = [
    { pattern: /\b(?:gpt[- ]?6\.3|astra)\b/i, provider: "openai", model: "gpt-6.3-astra" },
    { pattern: /\b(?:gpt[- ]?6\.2|sol)\b/i, provider: "openai", model: "gpt-6.2-sol" },
    { pattern: /\b(?:gpt[- ]?6[- ]?luna|luna)\b/i, provider: "openai", model: "gpt-6-luna" },
    { pattern: /\b(?:opus\s*5\.5|opus\s*5)\b/i, provider: "anthropic", model: "claude-opus-5-5" },
    { pattern: /\b(?:sonnet\s*5\.5|sonnet\s*5)\b/i, provider: "anthropic", model: "claude-sonnet-5-5" },
    { pattern: /\b(?:haiku\s*5\.5|haiku\s*4\.5)\b/i, provider: "anthropic", model: "claude-haiku-5-5" },
    { pattern: /\b(?:gemini\s*4\s*carbon|carbon)\b/i, provider: "gemini", model: "gemini-4-carbon" },
    { pattern: /\b(?:gemini\s*3\.8\s*flash|3\.8\s*flash)\b/i, provider: "gemini", model: "gemini-3.8-flash" },
    { pattern: /\b(?:flash[- ]?lite|3\.5\s*flash[- ]?lite)\b/i, provider: "gemini", model: "gemini-3.5-flash-lite" },
    { pattern: /\b(?:mistral\s*large\s*4)\b/i, provider: "mistral", model: "mistral-large-4" },
    { pattern: /\b(?:mistral\s*small\s*4)\b/i, provider: "mistral", model: "mistral-small-4" },
    { pattern: /\b(?:ministral)\b/i, provider: "mistral", model: "ministral-3-3b-25-12" },
    { pattern: /\b(?:deepseek\s*v4\s*pro|v4\s*pro)\b/i, provider: "deepseek", model: "deepseek-v4-pro" },
    { pattern: /\b(?:deepseek\s*(?:v4\.1\s*)?flash)\b/i, provider: "deepseek", model: "deepseek-flash" },
    { pattern: /\b(?:gpt[- ]?oss[- ]?120b|oss\s*120b)\b/i, provider: "groq", model: "openai/gpt-oss-120b" },
    { pattern: /\b(?:gpt[- ]?oss[- ]?20b|oss\s*20b)\b/i, provider: "groq", model: "openai/gpt-oss-20b" },
    { pattern: /\b(?:llama[- ]?3\.3|70b)\b/i, provider: "groq", model: "llama-3.3-70b-versatile" },
    { pattern: /\b(?:llama[- ]?3\.1|8b)\b/i, provider: "groq", model: "llama-3.1-8b-instant" },
  ];

  for (const alias of unambiguousAliases) {
    if (alias.pattern.test(text)) {
      return {
        provider: alias.provider,
        model: alias.model,
        unrecognizedModel: null,
        inferredProvider: true,
      };
    }
  }

  const legacyGptMatch = text.match(/\b(gpt[- ]?\d+(?:\.\d+)?(?:o|-\w+)?)\b/i);
  if (legacyGptMatch) {
    return {
      provider: "openai",
      model: null,
      unrecognizedModel: legacyGptMatch[1],
      inferredProvider: true,
    };
  }

  const legacyClaudeMatch = text.match(
    /\b(claude(?:\s+\d+(?:\.\d+)?|\s+(?:opus|sonnet|haiku)(?:\s+\d+(?:\.\d+)?)?)?)\b/i,
  );
  if (legacyClaudeMatch) {
    return {
      provider: "anthropic",
      model: null,
      unrecognizedModel: legacyClaudeMatch[1],
      inferredProvider: true,
    };
  }

  const legacyGeminiMatch = text.match(
    /\b(gemini(?:\s+\d+(?:\.\d+)?(?:\s+(?:pro|flash|ultra|nano))?)?)\b/i,
  );
  if (legacyGeminiMatch) {
    return {
      provider: "gemini",
      model: null,
      unrecognizedModel: legacyGeminiMatch[1],
      inferredProvider: true,
    };
  }

  const providerHints: Array<{ pattern: RegExp; provider: ProviderId }> = [
    { pattern: /\bopenai\b/i, provider: "openai" },
    { pattern: /\banthropic\b/i, provider: "anthropic" },
    { pattern: /\b(?:google\s*gemini|google)\b/i, provider: "gemini" },
    { pattern: /\bmistral\b/i, provider: "mistral" },
    { pattern: /\bdeepseek\b/i, provider: "deepseek" },
    { pattern: /\b(?:groq|hosted\s*llama|llama)\b/i, provider: "groq" },
  ];

  for (const hint of providerHints) {
    if (hint.pattern.test(text)) {
      return {
        provider: hint.provider,
        model: null,
        unrecognizedModel: null,
        inferredProvider: false,
      };
    }
  }

  return {
    provider: null,
    model: null,
    unrecognizedModel: null,
    inferredProvider: false,
  };
}

function extractTaskType(text: string): {
  value: TaskType | null;
  inferred: boolean;
} {
  if (/\b(?:agentic|multi[- ]?step|autonomous\s+agent|tool\s+use)\b/i.test(text)) {
    return {
      value: "agentic",
      inferred: !/\bagentic\b/i.test(text),
    };
  }
  if (/\b(?:code\s*generation|coding|code\s+review|refactor|programming|developer\s+copilot)\b/i.test(text)) {
    return {
      value: "code-generation",
      inferred: !/\bcode\s*generation\b/i.test(text),
    };
  }
  if (/\b(?:rag|retrieval|q\s*&\s*a|qa|knowledge\s*base|document\s*qa)\b/i.test(text)) {
    return {
      value: "rag",
      inferred: !/\brag\b/i.test(text),
    };
  }
  if (/\b(?:summari[sz]ation|summari[sz]e|summary|digest)\b/i.test(text)) {
    return {
      value: "summarisation",
      inferred: !/\bsummari[sz]ation\b/i.test(text),
    };
  }
  if (/\b(?:translat|locali[sz]ation|multilingual)\b/i.test(text)) {
    return {
      value: "translation",
      inferred: !/\btranslation\b/i.test(text),
    };
  }
  if (/\b(?:data\s*extract|extract(?:ion)?|json\s*pars|entity\s*extract|structured\s*output)\b/i.test(text)) {
    return {
      value: "data-extraction",
      inferred: !/\bdata\s*extraction\b/i.test(text),
    };
  }
  if (/\b(?:classification|classify|tagging|routing|moderation|sentiment)\b/i.test(text)) {
    return {
      value: "classification",
      inferred: !/\bclassification\b/i.test(text),
    };
  }
  if (/\b(?:chat|customer\s*support|support\s*bot|chatbot|conversational|support)\b/i.test(text)) {
    return {
      value: "chat",
      inferred: !/\bchat\b/i.test(text),
    };
  }
  return { value: null, inferred: false };
}

function extractQualityRequirement(text: string): {
  value: QualityRequirement | null;
  inferred: boolean;
} {
  if (/\b(?:must\s*stay\s*frontier|frontier|highest\s*quality|best\s*quality|top\s*tier|flagship\s*only)\b/i.test(text)) {
    return {
      value: "frontier",
      inferred: !/\bfrontier\b/i.test(text),
    };
  }
  if (/\b(?:good\s*enough|balanced|standard\s*quality|moderate\s*quality)\b/i.test(text)) {
    return {
      value: "good-enough",
      inferred: !/\bgood\s*enough\b/i.test(text),
    };
  }
  if (/\b(?:cheapest|lowest\s*cost|most\s*affordable|cost[- ]?first|budget)\b/i.test(text)) {
    return {
      value: "cheapest",
      inferred: !/\bcheapest\b/i.test(text),
    };
  }
  return { value: null, inferred: false };
}

function extractClauseFields(
  text: string,
  expectedField?: WorkloadEditableField | null,
): Partial<WorkloadDraft> {
  const patch: Partial<WorkloadDraft> = {};
  const inferred: WorkloadEditableField[] = [];

  const { provider, model, unrecognizedModel, inferredProvider } =
    extractProviderAndModel(text);
  if (provider) {
    patch.provider = provider;
    if (inferredProvider) inferred.push("provider");
  }
  if (model) {
    patch.model = model;
    patch.unrecognizedModel = null;
  } else if (unrecognizedModel) {
    patch.unrecognizedModel = unrecognizedModel;
  }

  const taskResult = extractTaskType(text);
  if (taskResult.value) {
    patch.taskType = taskResult.value;
    if (taskResult.inferred) inferred.push("taskType");
  }

  const qualityResult = extractQualityRequirement(text);
  if (qualityResult.value) {
    patch.qualityRequirement = qualityResult.value;
    if (qualityResult.inferred) inferred.push("qualityRequirement");
  }

  const reqMatch = text.match(
    /(-?[\d,]+(?:\.\d+)?)\s*(k|m|million)?\s*(?:requests?|reqs?|calls?)(?:\s*(?:per|\/|a)\s*(?:month|mo))?/i,
  );
  if (reqMatch) {
    const val = parseScaledNumber(reqMatch[1], reqMatch[2]);
    if (Number.isFinite(val)) patch.requestsPerMonth = Math.round(val);
  }

  const inMatch = text.match(
    /(-?[\d,]+(?:\.\d+)?)\s*(k|m|million)?\s*(?:avg\s*|average\s*)?input(?:\s*tokens?)?/i,
  );
  if (inMatch) {
    const val = parseScaledNumber(inMatch[1], inMatch[2]);
    if (Number.isFinite(val)) patch.averageInputTokens = Math.round(val);
  }

  const outMatch = text.match(
    /(-?[\d,]+(?:\.\d+)?)\s*(k|m|million)?\s*(?:avg\s*|average\s*)?output(?:\s*tokens?)?/i,
  );
  if (outMatch) {
    const val = parseScaledNumber(outMatch[1], outMatch[2]);
    if (Number.isFinite(val)) patch.averageOutputTokens = Math.round(val);
  }

  const prefixMatch =
    text.match(
      /(-?\d+(?:\.\d+)?)\s*%?\s*(?:repeated(?:\s+input)?(?:\s+prefix)?|prefix(?:\s+cache|\s+caching)?|cached(?:\s+prefix)?)/i,
    ) ??
    text.match(
      /(?:repeated(?:\s+input)?(?:\s+prefix)?|prefix(?:\s+cache)?)\s*(?:is|at|of|:|=)?\s*(-?\d+(?:\.\d+)?)\s*%?/i,
    );
  if (prefixMatch) {
    const val = Number(prefixMatch[1]);
    if (Number.isFinite(val)) patch.repeatedPrefixPercentage = val;
  } else if (/\b(?:no\s+(?:repeated\s+)?(?:prefix|caching)|none\s+repeated)\b/i.test(text)) {
    patch.repeatedPrefixPercentage = 0;
    inferred.push("repeatedPrefixPercentage");
  }

  const batchMatch =
    text.match(
      /(-?\d+(?:\.\d+)?)\s*%?\s*(?:batch(?:[- ]?eligible)?|can\s+wait(?:\s+up\s+to\s+24\s*(?:hours?|hrs?|h))?|async(?:hronous)?|24[- ]?hour)/i,
    ) ??
    text.match(
      /(?:batch(?:[- ]?eligible)?|24[- ]?(?:hour|hr|h))\s*(?:is|at|of|:|=)?\s*(-?\d+(?:\.\d+)?)\s*%?/i,
    );
  if (batchMatch) {
    const val = Number(batchMatch[1]);
    if (Number.isFinite(val)) patch.batchPercentage = val;
  } else if (/\b(?:no\s+batch|none\s+can\s+wait|all\s+real[- ]?time|must\s+be\s+real[- ]?time)\b/i.test(text)) {
    patch.batchPercentage = 0;
    inferred.push("batchPercentage");
  } else if (/\b(?:all\s+(?:can\s+wait|batch)|100%\s*batch)\b/i.test(text)) {
    patch.batchPercentage = 100;
    inferred.push("batchPercentage");
  }

  if (expectedField && Object.keys(patch).length === 0) {
    const bareNumberMatch = text.trim().match(/^(-?[\d,]+(?:\.\d+)?)\s*(k|m|million|%)?$/i);
    if (bareNumberMatch) {
      const val = parseScaledNumber(
        bareNumberMatch[1],
        bareNumberMatch[2] === "%" ? undefined : bareNumberMatch[2],
      );
      if (Number.isFinite(val)) {
        if (
          expectedField === "requestsPerMonth" ||
          expectedField === "averageInputTokens" ||
          expectedField === "averageOutputTokens"
        ) {
          patch[expectedField] = Math.round(val);
        } else if (
          expectedField === "repeatedPrefixPercentage" ||
          expectedField === "batchPercentage"
        ) {
          patch[expectedField] = val;
        }
      }
    }
  }

  if (inferred.length > 0) {
    patch.inferredFields = inferred;
  }

  return patch;
}

function splitMultiWorkloadClauses(message: string): string[] {
  const normalized = message
    .replace(/\r\n/g, "\n")
    .replace(
      /(?<=[.!?;\n,])\s*(?=(?:i\s+also\s+use|we\s+also\s+use|also\s+(?:use|run|have)|and\s+(?:i|we)\s+also|second(?:ly)?[,:]|third(?:ly)?[,:]|another\s+workload|\d+[.)]\s+))/gi,
      "|||SPLIT|||",
    )
    .replace(/\s*;\s*(?=[a-z0-9])/gi, "|||SPLIT|||")
    .replace(
      /\s+(?:and\s+(?:i|we)\s+also\s+(?:use|run|have)|plus\s+(?:i|we)\s+(?:use|run)|while\s+(?:i|we)\s+also\s+use)\s+/gi,
      "|||SPLIT|||",
    );

  return normalized
    .split("|||SPLIT|||")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

function hasAnyWorkloadSignal(patch: Partial<WorkloadDraft>): boolean {
  return Boolean(
    patch.provider ||
      patch.model ||
      patch.requestsPerMonth !== undefined ||
      patch.averageInputTokens !== undefined ||
      patch.averageOutputTokens !== undefined ||
      patch.taskType ||
      patch.qualityRequirement ||
      patch.repeatedPrefixPercentage !== undefined ||
      patch.batchPercentage !== undefined,
  );
}

function applyPatchToDraft(
  base: WorkloadDraft,
  patch: Partial<WorkloadDraft>,
): WorkloadDraft {
  const nextProvider = patch.provider ?? base.provider;
  let nextModel = patch.model ?? base.model;
  let nextUnrecognized =
    patch.model !== undefined
      ? null
      : patch.unrecognizedModel !== undefined
        ? patch.unrecognizedModel
        : base.unrecognizedModel;

  if (
    patch.provider &&
    patch.provider !== base.provider &&
    !patch.model &&
    nextModel &&
    !getModelById(patch.provider, nextModel)
  ) {
    nextModel = null;
  }

  if (nextModel && nextProvider && !getModelById(nextProvider, nextModel)) {
    nextUnrecognized = nextModel;
    nextModel = null;
  }

  const mergedInferred = new Set<WorkloadEditableField>(
    base.inferredFields ?? [],
  );
  for (const field of patch.inferredFields ?? []) {
    mergedInferred.add(field);
  }

  return {
    ...base,
    provider: nextProvider,
    model: nextModel,
    unrecognizedModel: nextUnrecognized ?? null,
    requestsPerMonth: patch.requestsPerMonth ?? base.requestsPerMonth,
    averageInputTokens: patch.averageInputTokens ?? base.averageInputTokens,
    averageOutputTokens: patch.averageOutputTokens ?? base.averageOutputTokens,
    taskType: patch.taskType ?? base.taskType,
    qualityRequirement: patch.qualityRequirement ?? base.qualityRequirement,
    repeatedPrefixPercentage:
      patch.repeatedPrefixPercentage ?? base.repeatedPrefixPercentage,
    batchPercentage: patch.batchPercentage ?? base.batchPercentage,
    inferredFields: Array.from(mergedInferred),
  };
}

function handleGreetingOrGeneralQuestion(
  trimmed: string,
  existingDrafts: WorkloadDraft[],
): string | null {
  const lower = trimmed.toLowerCase();

  // Friendly greetings
  if (
    /^(?:hi+|hello+|hey+|good\s+(?:morning|afternoon|evening)|howdy|greetings|what'?s\s+up|how\s+are\s+you)(?:[!.,?\s]*)$/i.test(
      trimmed,
    )
  ) {
    if (existingDrafts.length > 0) {
      return "Hello! Good to chat with you. Whenever you're ready, we can continue updating your workload drafts below or you can ask me anything about TokenIQ, tokens, or model pricing.";
    }
    return "Hello! Great to meet you. I'm your TokenIQ Assistant. Ask me anything about LLM tokens, prompt caching, batch pricing, or models—or tell me about the AI workloads you run and I'll organize them for you.";
  }

  // General questions about LLMs, tokens, pricing, caching, batch, TokenIQ
  const looksLikeQuestion =
    trimmed.endsWith("?") ||
    /^(?:what|how|why|which|can|does|do|explain|tell\s+me\s+about)\b/i.test(
      trimmed,
    );

  if (!looksLikeQuestion) return null;

  if (
    /\b(?:prompt\s*cach(?:e|ing)?|cached\s*input|repeated\s*prefix|caching)\b/i.test(
      lower,
    )
  ) {
    return "Prompt caching lets providers reuse identical leading tokens (like system instructions, schemas, or static RAG context) across requests at 50%–95% lower read pricing. Keep in mind some providers also charge a small cache-write fee when initializing a prefix. Want to apply a repeated prefix percentage to one of your workloads?";
  }

  if (/\b(?:batch\s*(?:api|pricing|processing|ing)?|24\s*-?\s*hour|async)\b/i.test(lower)) {
    return "Asynchronous Batch APIs (offered by OpenAI, Anthropic, Google Gemini, Mistral, and Groq) give a 50% token discount for non-urgent jobs that can wait up to 24 hours. DeepSeek uses Peak vs. Off-Peak (50% off) UTC pricing instead of a Batch API. Any time you're ready, share what percentage of your workload can wait up to 24 hours.";
  }

  if (/\b(?:token|tokens)\b/i.test(lower) && !/\b\d+\b/.test(lower)) {
    return "LLM tokens are sub-word chunks of text (~4 characters or ~0.75 words in English). Providers bill input tokens (your prompt + context) separately from output tokens (the model's reply, which usually costs 2x–5x more per million tokens).";
  }

  if (/\b(?:smart\s*routing|model\s*downgrade|quality\s*requirement)\b/i.test(lower)) {
    return "TokenIQ matches each workload's task type against quality tiers ('Must stay frontier', 'Good enough is fine', or 'Cheapest that works'). It never recommends a downgrade that violates your quality requirement, and Smart Routing estimates savings from sending simple real-time queries to a smaller eligible model.";
  }

  if (/\b(?:tokeniq|what\s+do\s+you\s+do|how\s+does\s+this\s+work|providers|pricing)\b/i.test(lower)) {
    return "TokenIQ helps you model LLM workloads across OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, and Groq, then calculates deterministic savings from model selection, prompt caching, 24h batching, and smart routing once you confirm your workloads.";
  }

  return null;
}

export function determineNextFollowUp(drafts: WorkloadDraft[]): {
  targetIndex: number;
  expectedField: WorkloadEditableField | null;
  question: string;
  quickReplies: string[];
} {
  for (let i = 0; i < drafts.length; i += 1) {
    const draft = drafts[i];
    const missing = getMissingDraftFields(draft);
    if (missing.length === 0) continue;

    const label = drafts.length > 1 ? `Workload #${i + 1}` : "this workload";
    const providerObj = draft.provider ? getProviderById(draft.provider) : null;
    const nextField = missing[0];

    if (nextField === "provider") {
      return {
        targetIndex: i,
        expectedField: "provider",
        question: `Which AI provider does ${label} use?`,
        quickReplies: MODEL_CATALOG.map((p) => p.name),
      };
    }

    if (nextField === "model" && providerObj) {
      const models = getModelsByProvider(providerObj.id);
      const modelListText = models
        .map((m) => `${m.name} (${MODEL_TIER_LABELS[m.tier]})`)
        .join(", ");

      const prefix = draft.unrecognizedModel
        ? `I noted ${providerObj.name} for ${label}, though "${draft.unrecognizedModel}" isn't in our verified catalog.`
        : `I've identified your ${providerObj.name} workload${drafts.length > 1 ? ` (#${i + 1})` : ""}.`;

      return {
        targetIndex: i,
        expectedField: "model",
        question: `${prefix} Which verified ${providerObj.name} model should we use (${modelListText})?`,
        quickReplies: models.map((m) => m.name),
      };
    }

    if (nextField === "requestsPerMonth") {
      return {
        targetIndex: i,
        expectedField: "requestsPerMonth",
        question: `Roughly how many requests per month do you send for ${label}?`,
        quickReplies: [
          "10,000 requests per month",
          "100,000 requests per month",
          "500,000 requests per month",
        ],
      };
    }

    if (
      nextField === "averageInputTokens" ||
      nextField === "averageOutputTokens"
    ) {
      if (
        draft.averageInputTokens === null &&
        draft.averageOutputTokens === null
      ) {
        return {
          targetIndex: i,
          expectedField: "averageInputTokens",
          question: `What are the average input tokens and average output tokens per request for ${label}?`,
          quickReplies: [
            "800 input tokens and 300 output tokens",
            "1,500 input tokens and 500 output tokens",
          ],
        };
      }
      if (draft.averageInputTokens === null) {
        return {
          targetIndex: i,
          expectedField: "averageInputTokens",
          question: `What is the average number of input tokens per request for ${label}?`,
          quickReplies: [
            "500 input tokens",
            "1,000 input tokens",
            "2,000 input tokens",
          ],
        };
      }
      return {
        targetIndex: i,
        expectedField: "averageOutputTokens",
        question: `What is the average number of output tokens per request for ${label}?`,
        quickReplies: [
          "150 output tokens",
          "300 output tokens",
          "600 output tokens",
        ],
      };
    }

    if (nextField === "taskType") {
      return {
        targetIndex: i,
        expectedField: "taskType",
        question: `What task type best describes ${label}?`,
        quickReplies: TASK_TYPE_OPTIONS.map((t) => t.label),
      };
    }

    if (nextField === "qualityRequirement") {
      return {
        targetIndex: i,
        expectedField: "qualityRequirement",
        question: `What is your quality requirement for ${label}?`,
        quickReplies: QUALITY_REQUIREMENT_OPTIONS.map((q) => q.label),
      };
    }

    if (
      nextField === "repeatedPrefixPercentage" ||
      nextField === "batchPercentage"
    ) {
      if (
        draft.repeatedPrefixPercentage === null &&
        draft.batchPercentage === null
      ) {
        return {
          targetIndex: i,
          expectedField: "repeatedPrefixPercentage",
          question: `For ${label}, what percentage of input tokens is a repeated prefix (0–100%), and what percentage of requests can wait up to 24 hours for batch processing (0–100%)?`,
          quickReplies: [
            "0% repeated prefix and 0% batch",
            "40% repeated prefix and 25% batch",
            "60% repeated prefix and 80% batch",
          ],
        };
      }
      if (draft.repeatedPrefixPercentage === null) {
        return {
          targetIndex: i,
          expectedField: "repeatedPrefixPercentage",
          question: `What percentage of input tokens is a repeated prefix (0–100%) for ${label}?`,
          quickReplies: [
            "0% repeated prefix",
            "30% repeated prefix",
            "60% repeated prefix",
          ],
        };
      }
      return {
        targetIndex: i,
        expectedField: "batchPercentage",
        question: `What percentage of requests can wait up to 24 hours for batch processing (0–100%) for ${label}?`,
        quickReplies: ["0% batch", "25% batch", "80% batch"],
      };
    }
  }

  return {
    targetIndex: 0,
    expectedField: null,
    question:
      "All workload fields look complete! Review and edit any details in the summary card below, then click Confirm & Analyze Costs when you're ready.",
    quickReplies: [],
  };
}

export function processConversationalTurn(
  userMessage: string,
  existingDrafts: WorkloadDraft[],
  lastExpectedField: WorkloadEditableField | null,
  lastTargetIndex: number,
): {
  nextDrafts: WorkloadDraft[];
  assistantMessage: string;
  quickReplies: string[];
  nextExpectedField: WorkloadEditableField | null;
  nextTargetIndex: number;
} {
  const trimmed = userMessage.trim();
  const lower = trimmed.toLowerCase();

  // 1. Answer greetings & general LLM/TokenIQ questions naturally without breaking state
  const conversationalAnswer = handleGreetingOrGeneralQuestion(
    trimmed,
    existingDrafts,
  );
  if (conversationalAnswer) {
    const followUp =
      existingDrafts.length > 0 ? determineNextFollowUp(existingDrafts) : null;
    return {
      nextDrafts: existingDrafts,
      assistantMessage:
        followUp && followUp.expectedField
          ? `${conversationalAnswer}\n\nWhenever you'd like to continue configuring: ${followUp.question}`
          : conversationalAnswer,
      quickReplies:
        followUp && followUp.quickReplies.length > 0
          ? followUp.quickReplies
          : [...ASSISTANT_SUGGESTION_CHIPS],
      nextExpectedField: followUp?.expectedField ?? lastExpectedField,
      nextTargetIndex: followUp?.targetIndex ?? lastTargetIndex,
    };
  }

  // 2. Guidance / onboarding prompts
  if (
    /^(?:help me configure my workloads|i use multiple ai providers)\.?$/i.test(
      trimmed,
    )
  ) {
    const isMulti = /multiple/i.test(trimmed);
    return {
      nextDrafts: existingDrafts,
      assistantMessage: isMulti
        ? `You can describe multiple providers and workloads in one message. For example:\n\n"I use GPT-6.2 Sol for customer support with 100,000 requests per month, 1,000 input tokens, 300 output tokens, good enough quality, 40% repeated prefix, 0% batch. I also use Claude Sonnet 5.5 for summarisation with 20,000 requests per month, 2,500 input tokens, 400 output tokens, must stay frontier, 20% repeated prefix, and 50% batch."`
        : `Happy to help! Just tell me in plain English which model or provider you use, what it does, and roughly how many requests per month you send.`,
      quickReplies: [
        "I use GPT-6.2 Sol for customer support with 100,000 requests per month, 1,000 input tokens and 300 output tokens.",
        "I use DeepSeek V4.1 Flash for classification with 50,000 requests per month.",
      ],
      nextExpectedField: lastExpectedField,
      nextTargetIndex: lastTargetIndex,
    };
  }

  // 3. Workload extraction (single or multiple workloads)
  const explicitTargetMatch = lower.match(/(?:workload\s*#?|#)\s*(\d+)/);
  const explicitIndex = explicitTargetMatch
    ? Number(explicitTargetMatch[1]) - 1
    : null;

  const isExplicitCorrection =
    /\b(?:change|update|correct|actually|instead|set)\b/i.test(trimmed) ||
    explicitIndex !== null;

  const clauses = splitMultiWorkloadClauses(trimmed);
  const nextDrafts = [...existingDrafts];

  if (clauses.length > 1) {
    const parsedClauses = clauses
      .map((clause) => extractClauseFields(clause, null))
      .filter(hasAnyWorkloadSignal);

    if (parsedClauses.length > 0) {
      for (const patch of parsedClauses) {
        const emptyIdx = nextDrafts.findIndex(
          (d) => !hasAnyWorkloadSignal(d),
        );
        if (emptyIdx >= 0) {
          nextDrafts[emptyIdx] = applyPatchToDraft(nextDrafts[emptyIdx], patch);
        } else {
          nextDrafts.push(applyPatchToDraft(createEmptyDraft(), patch));
        }
      }
    }
  } else {
    const patch = extractClauseFields(trimmed, lastExpectedField);
    if (!hasAnyWorkloadSignal(patch)) {
      const followUp = determineNextFollowUp(nextDrafts);
      return {
        nextDrafts,
        assistantMessage:
          nextDrafts.length === 0
            ? `I didn't catch specific workload parameters there, or feel free to ask a question about models, tokens, or pricing! To configure a workload, mention a provider or model (such as OpenAI GPT-6.2 Sol, Claude Sonnet 5.5, or Gemini 3.8 Flash) and your monthly traffic.`
            : `Got it—let me know if you have a question, or whenever you're ready: ${followUp.question}`,
        quickReplies: followUp.quickReplies,
        nextExpectedField: followUp.expectedField,
        nextTargetIndex: followUp.targetIndex,
      };
    }

    if (nextDrafts.length === 0) {
      nextDrafts.push(applyPatchToDraft(createEmptyDraft(), patch));
    } else if (
      explicitIndex !== null &&
      explicitIndex >= 0 &&
      explicitIndex < nextDrafts.length
    ) {
      nextDrafts[explicitIndex] = applyPatchToDraft(
        nextDrafts[explicitIndex],
        patch,
      );
    } else if (isExplicitCorrection) {
      const idx =
        lastTargetIndex >= 0 && lastTargetIndex < nextDrafts.length
          ? lastTargetIndex
          : nextDrafts.length - 1;
      nextDrafts[idx] = applyPatchToDraft(nextDrafts[idx], patch);
    } else {
      const targetIdx =
        lastTargetIndex >= 0 && lastTargetIndex < nextDrafts.length
          ? lastTargetIndex
          : nextDrafts.findIndex((d) => getMissingDraftFields(d).length > 0);

      const activeDraft = targetIdx >= 0 ? nextDrafts[targetIdx] : null;
      const startsNewWorkload =
        Boolean(patch.provider) &&
        activeDraft !== null &&
        activeDraft.provider !== null &&
        patch.provider !== activeDraft.provider &&
        lastExpectedField !== "provider";

      if (targetIdx === -1 || startsNewWorkload) {
        nextDrafts.push(applyPatchToDraft(createEmptyDraft(), patch));
      } else {
        nextDrafts[targetIdx] = applyPatchToDraft(nextDrafts[targetIdx], patch);
      }
    }
  }

  const followUp = determineNextFollowUp(nextDrafts);
  const completedCount = nextDrafts.filter(
    (d) => getMissingDraftFields(d).length === 0,
  ).length;

  let summaryPrefix = "";
  if (nextDrafts.length > 1 && followUp.expectedField !== null) {
    summaryPrefix = `Captured ${nextDrafts.length} workloads (${completedCount} complete). `;
  }

  return {
    nextDrafts,
    assistantMessage: `${summaryPrefix}${followUp.question}`,
    quickReplies: followUp.quickReplies,
    nextExpectedField: followUp.expectedField,
    nextTargetIndex: followUp.targetIndex,
  };
}
