import {
  getDefaultModelForProvider,
  getModelById,
  isValidProviderId,
  isValidQualityRequirement,
  isValidTaskType,
  LEGACY_MODEL_ID_MAP,
} from "../data/modelCatalog";
import type {
  AssistantConversationThread,
  AssistantMessage,
  ProviderId,
  Workload,
  WorkloadDraft,
  WorkloadOptimizerPayload,
} from "../types/workload";

export const WORKLOAD_STORAGE_KEY = "llm-cost-optimizer-workloads-v1";
export const WORKLOAD_OUTPUT_STORAGE_KEY = "llm-cost-optimizer-payload-v1";
export const ASSISTANT_DRAFT_STORAGE_KEY = "tokeniq-assistant-draft-v1";
export const ASSISTANT_THREADS_STORAGE_KEY = "tokeniq-assistant-threads-v1";
export const PRICE_ALERT_STORAGE_KEY = "tokeniq-price-alerts-v1";
export const ACTIVE_SESSION_STORAGE_KEY = "tokeniq-active-session-v1";
export const SAVED_REPORT_TOKENS_KEY = "tokeniq-report-tokens-v1";
export const WORKLOADS_CHANGED_EVENT = "tokeniq-workloads-changed";

interface StoredWorkloadsEnvelope {
  version: 1;
  updatedAt: string;
  workloads: Workload[];
}

export interface AssistantDraftSession {
  version: 1;
  messages: AssistantMessage[];
  drafts: WorkloadDraft[];
  confirmed: boolean;
  confirmedAt: string | null;
}

export interface StorageOperationResult {
  ok: boolean;
  error?: string;
}

function notifyWorkloadsChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(WORKLOADS_CHANGED_EVENT));
  }
}

export function generateUniqueWorkloadId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `wl-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function sanitizeNumber(value: unknown, fallback: number): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return fallback;
}

function normalizeWorkloadRecord(raw: unknown): Workload | null {
  if (typeof raw !== "object" || raw === null) {
    return null;
  }

  const record = raw as Record<string, unknown>;

  const rawProvider =
    typeof record.provider === "string" ? record.provider : "";
  const provider: ProviderId = isValidProviderId(rawProvider)
    ? rawProvider
    : "openai";

  const rawModel = typeof record.model === "string" ? record.model : "";
  const mappedModel = LEGACY_MODEL_ID_MAP[rawModel] ?? rawModel;
  const matchedModel = getModelById(provider, mappedModel);
  const model = matchedModel
    ? matchedModel.id
    : getDefaultModelForProvider(provider);

  const rawTaskType =
    typeof record.taskType === "string" ? record.taskType : "";
  const taskType = isValidTaskType(rawTaskType) ? rawTaskType : "chat";

  const rawQuality =
    typeof record.qualityRequirement === "string"
      ? record.qualityRequirement
      : "";
  const qualityRequirement = isValidQualityRequirement(rawQuality)
    ? rawQuality
    : "good-enough";

  const id =
    typeof record.id === "string" && record.id.trim().length > 0
      ? record.id
      : generateUniqueWorkloadId();

  const requestsPerMonth = sanitizeNumber(record.requestsPerMonth, 10000);
  const averageInputTokens = sanitizeNumber(
    record.averageInputTokens ?? record.inputTokens,
    800,
  );
  const averageOutputTokens = sanitizeNumber(
    record.averageOutputTokens ?? record.outputTokens,
    300,
  );
  const repeatedPrefixPercentage = sanitizeNumber(
    record.repeatedPrefixPercentage,
    0,
  );
  const batchPercentage = sanitizeNumber(
    record.batchPercentage ?? record.batchEligiblePercentage,
    0,
  );

  const source =
    record.source === "conversational" || record.source === "manual"
      ? record.source
      : undefined;

  const name =
    typeof record.name === "string" && record.name.trim().length > 0
      ? record.name.trim()
      : undefined;

  return {
    id,
    ...(name ? { name } : {}),
    provider,
    model,
    requestsPerMonth,
    averageInputTokens,
    averageOutputTokens,
    taskType,
    qualityRequirement,
    repeatedPrefixPercentage,
    batchPercentage,
    ...(source ? { source } : {}),
  };
}

export function saveWorkloads(workloads: Workload[]): StorageOperationResult {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return {
        ok: false,
        error: "Browser localStorage is unavailable.",
      };
    }

    // Deduplicate by ID before persisting while keeping distinct IDs intact
    const seenIds = new Set<string>();
    const deduped: Workload[] = [];
    for (const item of workloads) {
      const safeId =
        item.id && !seenIds.has(item.id)
          ? item.id
          : generateUniqueWorkloadId();
      seenIds.add(safeId);
      deduped.push({ ...item, id: safeId });
    }

    const payload: StoredWorkloadsEnvelope = {
      version: 1,
      updatedAt: new Date().toISOString(),
      workloads: deduped,
    };

    window.localStorage.setItem(WORKLOAD_STORAGE_KEY, JSON.stringify(payload));
    notifyWorkloadsChanged();
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to save workloads to localStorage.",
    };
  }
}

export function loadWorkloads(): Workload[] {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return [];
    }

    const raw = window.localStorage.getItem(WORKLOAD_STORAGE_KEY);
    if (!raw) {
      return [];
    }

    const parsed: unknown = JSON.parse(raw);

    let candidateList: unknown[] | null = null;
    if (Array.isArray(parsed)) {
      candidateList = parsed;
    } else if (
      typeof parsed === "object" &&
      parsed !== null &&
      Array.isArray((parsed as StoredWorkloadsEnvelope).workloads)
    ) {
      candidateList = (parsed as StoredWorkloadsEnvelope).workloads;
    }

    if (!candidateList) {
      return [];
    }

    return candidateList
      .map(normalizeWorkloadRecord)
      .filter((item): item is Workload => item !== null);
  } catch {
    return [];
  }
}

export function clearWorkloads(): StorageOperationResult {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return {
        ok: false,
        error: "Browser localStorage is unavailable.",
      };
    }

    window.localStorage.removeItem(WORKLOAD_STORAGE_KEY);
    window.localStorage.removeItem(WORKLOAD_OUTPUT_STORAGE_KEY);
    notifyWorkloadsChanged();
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to clear saved workloads.",
    };
  }
}

export function saveOptimizerPayload(
  payload: WorkloadOptimizerPayload,
): StorageOperationResult {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return {
        ok: false,
        error: "Browser localStorage is unavailable.",
      };
    }

    window.localStorage.setItem(
      WORKLOAD_OUTPUT_STORAGE_KEY,
      JSON.stringify(payload),
    );
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to save optimizer payload.",
    };
  }
}

export function loadOptimizerPayload(): WorkloadOptimizerPayload | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return null;
    }

    const raw = window.localStorage.getItem(WORKLOAD_OUTPUT_STORAGE_KEY);
    if (!raw) {
      return null;
    }

    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      (parsed as WorkloadOptimizerPayload).version !== 1 ||
      !Array.isArray((parsed as WorkloadOptimizerPayload).workloads)
    ) {
      return null;
    }

    return parsed as WorkloadOptimizerPayload;
  } catch {
    return null;
  }
}

function getWorkloadSignature(item: Workload): string {
  return [
    item.provider,
    item.model,
    item.requestsPerMonth,
    item.averageInputTokens,
    item.averageOutputTokens,
    item.taskType,
    item.qualityRequirement,
    item.repeatedPrefixPercentage,
    item.batchPercentage,
  ].join("|");
}

/**
 * Merges explicitly confirmed workloads (e.g., from Feature 2) into the shared
 * workload store while preserving ALL existing workloads (Manual or prior
 * Chatbot sessions) and preventing duplicate records.
 */
export function mergeConfirmedWorkloads(
  confirmedWorkloads: Workload[],
): {
  merged: Workload[];
  addedCount: number;
  saveResult: StorageOperationResult;
} {
  const existing = loadWorkloads();
  const seenIds = new Set(existing.map((w) => w.id));
  const seenSignatures = new Set(existing.map(getWorkloadSignature));

  const next = [...existing];
  let addedCount = 0;

  for (const rawItem of confirmedWorkloads) {
    const item: Workload = {
      ...rawItem,
      id: rawItem.id?.trim() ? rawItem.id : generateUniqueWorkloadId(),
    };
    const signature = getWorkloadSignature(item);

    if (seenIds.has(item.id)) {
      const idx = next.findIndex((w) => w.id === item.id);
      if (idx >= 0) {
        next[idx] = item;
      }
      continue;
    }

    if (seenSignatures.has(signature)) {
      continue;
    }

    seenIds.add(item.id);
    seenSignatures.add(signature);
    next.push(item);
    addedCount += 1;
  }

  const saveResult = saveWorkloads(next);
  return { merged: next, addedCount, saveResult };
}

/**
 * Saves or updates a batch of Manual Input workloads into the unified store
 * without overwriting workloads created by Chatbot or other sessions.
 */
export function syncManualWorkloads(
  manualWorkloads: Workload[],
): {
  merged: Workload[];
  saveResult: StorageOperationResult;
} {
  const existing = loadWorkloads();
  const manualIds = new Set(manualWorkloads.map((w) => w.id));

  // Keep all conversational workloads intact, replace/update manual entries cleanly
  const preservedExternal = existing.filter(
    (w) => w.source === "conversational" && !manualIds.has(w.id),
  );

  const combined = [...preservedExternal, ...manualWorkloads];
  const saveResult = saveWorkloads(combined);
  return { merged: combined, saveResult };
}

export function updateSavedWorkload(
  updated: Workload,
): { workloads: Workload[]; saveResult: StorageOperationResult } {
  const existing = loadWorkloads();
  const idx = existing.findIndex((item) => item.id === updated.id);
  const next =
    idx >= 0
      ? existing.map((item) => (item.id === updated.id ? updated : item))
      : [...existing, updated];
  const saveResult = saveWorkloads(next);
  return { workloads: next, saveResult };
}

export function deleteSavedWorkload(
  id: string,
): { workloads: Workload[]; saveResult: StorageOperationResult } {
  const existing = loadWorkloads();
  const next = existing.filter((item) => item.id !== id);
  const saveResult = saveWorkloads(next);
  return { workloads: next, saveResult };
}

export function saveAssistantSession(
  session: AssistantDraftSession,
): StorageOperationResult {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return { ok: false, error: "Browser localStorage is unavailable." };
    }
    window.localStorage.setItem(
      ASSISTANT_DRAFT_STORAGE_KEY,
      JSON.stringify(session),
    );
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to save assistant session.",
    };
  }
}

export function loadAssistantSession(): AssistantDraftSession | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return null;
    }
    const raw = window.localStorage.getItem(ASSISTANT_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      (parsed as AssistantDraftSession).version !== 1 ||
      !Array.isArray((parsed as AssistantDraftSession).messages) ||
      !Array.isArray((parsed as AssistantDraftSession).drafts)
    ) {
      return null;
    }
    return parsed as AssistantDraftSession;
  } catch {
    return null;
  }
}

export function clearAssistantSession(): void {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.removeItem(ASSISTANT_DRAFT_STORAGE_KEY);
    }
  } catch {
    // Ignore storage removal errors.
  }
}

export interface AssistantThreadsStore {
  version: 1;
  activeThreadId: string | null;
  threads: AssistantConversationThread[];
}

export function saveAssistantThreads(
  store: AssistantThreadsStore,
): StorageOperationResult {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return { ok: false, error: "Browser localStorage is unavailable." };
    }
    window.localStorage.setItem(
      ASSISTANT_THREADS_STORAGE_KEY,
      JSON.stringify(store),
    );
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to save conversation history.",
    };
  }
}

export function loadAssistantThreads(): AssistantThreadsStore | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return null;
    }
    const raw = window.localStorage.getItem(ASSISTANT_THREADS_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      (parsed as AssistantThreadsStore).version !== 1 ||
      !Array.isArray((parsed as AssistantThreadsStore).threads)
    ) {
      return null;
    }
    return parsed as AssistantThreadsStore;
  } catch {
    return null;
  }
}

export function savePriceAlertEmail(email: string): StorageOperationResult {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return { ok: false, error: "Browser localStorage is unavailable." };
    }
    const existingRaw = window.localStorage.getItem(PRICE_ALERT_STORAGE_KEY);
    const list: Array<{ email: string; subscribedAt: string }> = existingRaw
      ? (JSON.parse(existingRaw) as Array<{ email: string; subscribedAt: string }>)
      : [];

    if (!list.some((item) => item.email.toLowerCase() === email.toLowerCase())) {
      list.push({ email, subscribedAt: new Date().toISOString() });
    }
    window.localStorage.setItem(PRICE_ALERT_STORAGE_KEY, JSON.stringify(list));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to save alert email.",
    };
  }
}

export function saveActiveSessionId(sessionId: string): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    window.localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, sessionId);
  } catch {
    // ignore storage errors
  }
}

export function loadActiveSessionId(): string | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    const raw = window.localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY);
    return raw && raw.trim() ? raw.trim() : null;
  } catch {
    return null;
  }
}

export function saveReportAccessToken(
  reportId: string,
  ownerToken: string,
): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    const raw = window.localStorage.getItem(SAVED_REPORT_TOKENS_KEY);
    const map: Record<string, string> = raw
      ? (JSON.parse(raw) as Record<string, string>)
      : {};
    map[reportId] = ownerToken;
    map.__lastReportId = reportId;
    window.localStorage.setItem(SAVED_REPORT_TOKENS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function getReportAccessToken(reportId: string): string | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    const raw = window.localStorage.getItem(SAVED_REPORT_TOKENS_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, string>;
    return typeof map[reportId] === "string" ? map[reportId] : null;
  } catch {
    return null;
  }
}

export function loadLastSavedReportId(): string | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    const raw = window.localStorage.getItem(SAVED_REPORT_TOKENS_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, string>;
    return typeof map.__lastReportId === "string" ? map.__lastReportId : null;
  } catch {
    return null;
  }
}
