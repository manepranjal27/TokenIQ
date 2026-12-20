import {
  getModelById,
  isValidProviderId,
  isValidQualityRequirement,
  isValidTaskType,
} from "../data/modelCatalog";
import type { WorkloadDraft, WorkloadEditableField } from "../types/workload";
import {
  determineNextFollowUp,
  processConversationalTurn,
} from "./workloadAssistantEngine";
import { createWorkloadId } from "./workloadValidation";

export interface AssistantBackendStatus {
  reachable: boolean;
  aiConfigured: boolean;
  activeProvider: string | null;
  message: string;
}

export interface AssistantTurnResponse {
  mode: "live-ai" | "deterministic-parser";
  aiConfigured: boolean;
  providerLabel: string | null;
  nextDrafts: WorkloadDraft[];
  assistantMessage: string;
  quickReplies: string[];
  nextExpectedField: WorkloadEditableField | null;
  nextTargetIndex: number;
  errorNotice?: string;
}

export async function fetchAssistantBackendStatus(): Promise<AssistantBackendStatus> {
  try {
    const response = await fetch("/api/assistant/status", {
      method: "GET",
      headers: { Accept: "application/json" },
    });

    if (!response.ok) {
      return {
        reachable: false,
        aiConfigured: false,
        activeProvider: null,
        message: "Backend assistant endpoint returned an error.",
      };
    }

    const data = (await response.json()) as {
      aiConfigured?: boolean;
      activeProvider?: string | null;
      message?: string;
    };

    return {
      reachable: true,
      aiConfigured: Boolean(data.aiConfigured),
      activeProvider: data.activeProvider ?? null,
      message:
        data.message ??
        (data.aiConfigured
          ? "Server AI provider is configured."
          : "No AI provider API key is configured on the server."),
    };
  } catch {
    return {
      reachable: false,
      aiConfigured: false,
      activeProvider: null,
      message:
        "Backend server is not running or unreachable. Using local structured extraction.",
    };
  }
}

function sanitizeServerDraft(raw: unknown): WorkloadDraft {
  const obj = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const rawProvider = typeof obj.provider === "string" ? obj.provider : "";
  const provider = isValidProviderId(rawProvider) ? rawProvider : null;

  const rawModel = typeof obj.model === "string" ? obj.model : "";
  const model =
    provider && rawModel && getModelById(provider, rawModel) ? rawModel : null;

  const rawTask = typeof obj.taskType === "string" ? obj.taskType : "";
  const taskType = isValidTaskType(rawTask) ? rawTask : null;

  const rawQuality =
    typeof obj.qualityRequirement === "string" ? obj.qualityRequirement : "";
  const qualityRequirement = isValidQualityRequirement(rawQuality)
    ? rawQuality
    : null;

  const numOrNull = (val: unknown) =>
    typeof val === "number" && Number.isFinite(val) ? val : null;

  return {
    id:
      typeof obj.id === "string" && obj.id.trim()
        ? obj.id
        : createWorkloadId(),
    provider,
    model,
    requestsPerMonth: numOrNull(obj.requestsPerMonth),
    averageInputTokens: numOrNull(obj.averageInputTokens),
    averageOutputTokens: numOrNull(obj.averageOutputTokens),
    taskType,
    qualityRequirement,
    repeatedPrefixPercentage: numOrNull(obj.repeatedPrefixPercentage),
    batchPercentage: numOrNull(obj.batchPercentage),
    unrecognizedModel:
      typeof obj.unrecognizedModel === "string" ? obj.unrecognizedModel : null,
    inferredFields: Array.isArray(obj.inferredFields)
      ? obj.inferredFields.filter(
          (f): f is WorkloadEditableField => typeof f === "string",
        )
      : [],
  };
}

export async function sendAssistantMessage(params: {
  message: string;
  drafts: WorkloadDraft[];
  history: Array<{ role: "user" | "assistant"; content: string }>;
  lastExpectedField: WorkloadEditableField | null;
  lastTargetIndex: number;
  status: AssistantBackendStatus;
}): Promise<AssistantTurnResponse> {
  const {
    message,
    drafts,
    history,
    lastExpectedField,
    lastTargetIndex,
    status,
  } = params;

  // Call the secure backend endpoint when an AI provider key is configured on the server
  if (status.reachable && status.aiConfigured) {
    try {
      const response = await fetch("/api/assistant/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          currentWorkloads: drafts,
          history,
        }),
      });

      const data = (await response.json()) as {
        ok?: boolean;
        aiConfigured?: boolean;
        provider?: string;
        workloads?: unknown[];
        assistantMessage?: string;
        message?: string;
      };

      if (response.ok && data.ok && Array.isArray(data.workloads)) {
        const sanitized = data.workloads.map(sanitizeServerDraft);
        const followUp = determineNextFollowUp(sanitized);
        return {
          mode: "live-ai",
          aiConfigured: true,
          providerLabel: data.provider ?? status.activeProvider,
          nextDrafts: sanitized,
          assistantMessage: data.assistantMessage ?? followUp.question,
          quickReplies: followUp.quickReplies,
          nextExpectedField: followUp.expectedField,
          nextTargetIndex: followUp.targetIndex,
        };
      }

      // Graceful fallback if live AI call failed
      const fallback = processConversationalTurn(
        message,
        drafts,
        lastExpectedField,
        lastTargetIndex,
      );
      return {
        mode: "deterministic-parser",
        aiConfigured: false,
        providerLabel: null,
        ...fallback,
        errorNotice:
          data.message ??
          "Server AI request could not complete; fell back to local structured extraction.",
      };
    } catch {
      const fallback = processConversationalTurn(
        message,
        drafts,
        lastExpectedField,
        lastTargetIndex,
      );
      return {
        mode: "deterministic-parser",
        aiConfigured: false,
        providerLabel: null,
        ...fallback,
        errorNotice:
          "Network error reaching backend AI endpoint; used local structured extraction.",
      };
    }
  }

  // Honest deterministic local parser mode when server AI provider is not configured
  const localTurn = processConversationalTurn(
    message,
    drafts,
    lastExpectedField,
    lastTargetIndex,
  );

  return {
    mode: "deterministic-parser",
    aiConfigured: false,
    providerLabel: null,
    ...localTurn,
  };
}
