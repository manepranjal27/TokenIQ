import { beforeEach, describe, expect, it } from "vitest";
import { WorkloadSchema } from "../schemas/workloadSchema";
import type { Workload } from "../types/workload";
import {
  createEmptyDraft,
  draftsToValidatedWorkloads,
  processConversationalTurn,
} from "../utils/workloadAssistantEngine";
import {
  deleteSavedWorkload,
  getReportAccessToken,
  loadActiveSessionId,
  loadLastSavedReportId,
  loadWorkloads,
  mergeConfirmedWorkloads,
  saveActiveSessionId,
  saveReportAccessToken,
  syncManualWorkloads,
  updateSavedWorkload,
} from "../utils/workloadStorage";
import { parseReportIdFromLocation } from "../utils/router";

function setupLocalStorageMock() {
  const store = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };

  Object.defineProperty(globalThis, "window", {
    value: {
      localStorage: mockLocalStorage,
      dispatchEvent: () => true,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    },
    configurable: true,
    writable: true,
  });

  Object.defineProperty(globalThis, "CustomEvent", {
    value: class CustomEventShim {
      type: string;
      constructor(type: string) {
        this.type = type;
      }
    },
    configurable: true,
    writable: true,
  });
}

describe("TokenIQ Feature 2 – Plain-English Chatbot & Extraction", () => {
  it("handles casual greetings naturally without failing extraction", () => {
    const turn = processConversationalTurn("Hi", [], null, 0);

    expect(turn.nextDrafts).toHaveLength(0);
    expect(turn.assistantMessage.toLowerCase()).toContain("hi");
    expect(turn.quickReplies.length).toBeGreaterThan(0);
  });

  it("answers general LLM/pricing questions naturally without forcing a form flow", () => {
    const turn = processConversationalTurn(
      "What is prompt caching and how does it save money?",
      [],
      null,
      0,
    );

    expect(turn.nextDrafts).toHaveLength(0);
    expect(turn.assistantMessage.toLowerCase()).toContain("caching");
  });

  it("extracts multiple independent workloads from one natural-language message", () => {
    const turn = processConversationalTurn(
      "I use OpenAI GPT-6.2 Sol for customer support with 100,000 requests per month, 1,000 input tokens and 300 output tokens. I also use Claude Sonnet 5.5 for summarisation with 20,000 requests per month.",
      [],
      null,
      0,
    );

    expect(turn.nextDrafts.length).toBe(2);
    expect(turn.nextDrafts[0].provider).toBe("openai");
    expect(turn.nextDrafts[0].model).toBe("gpt-6.2-sol");
    expect(turn.nextDrafts[0].requestsPerMonth).toBe(100_000);
    expect(turn.nextDrafts[0].averageInputTokens).toBe(1_000);
    expect(turn.nextDrafts[0].averageOutputTokens).toBe(300);

    expect(turn.nextDrafts[1].provider).toBe("anthropic");
    expect(turn.nextDrafts[1].model).toBe("claude-sonnet-5-5");
    expect(turn.nextDrafts[1].taskType).toBe("summarisation");
    expect(turn.nextDrafts[1].requestsPerMonth).toBe(20_000);
  });

  it("asks only for missing essential fields and marks inferred taskType", () => {
    const turn = processConversationalTurn(
      "I use OpenAI GPT-6.2 Sol for customer support.",
      [],
      null,
      0,
    );

    expect(turn.nextDrafts).toHaveLength(1);
    expect(turn.nextDrafts[0].provider).toBe("openai");
    expect(turn.nextDrafts[0].taskType).toBe("chat");
    expect(turn.nextDrafts[0].inferredFields).toContain("taskType");
    // Missing requestsPerMonth — asks for it
    expect(turn.nextExpectedField).toBe("requestsPerMonth");
  });

  it("validates final workloads via Zod and rejects negative or out-of-range values", () => {
    const invalidDraft = {
      ...createEmptyDraft("bad-1"),
      provider: "openai" as const,
      model: "gpt-6.2-sol",
      requestsPerMonth: -10,
      averageInputTokens: 500,
      averageOutputTokens: 200,
      taskType: "chat" as const,
      qualityRequirement: "good-enough" as const,
      repeatedPrefixPercentage: 150,
      batchPercentage: 0,
    };

    const result = draftsToValidatedWorkloads([invalidDraft]);
    expect(result.valid).toBe(false);
    expect(result.workloads).toHaveLength(0);

    const zodCheck = WorkloadSchema.safeParse(invalidDraft);
    expect(zodCheck.success).toBe(false);
  });
});

describe("TokenIQ Common Workload Storage (Manual + Chatbot Unified Collection)", () => {
  beforeEach(() => {
    setupLocalStorageMock();
  });

  it("preserves BOTH Manual and Chatbot workloads together without overwriting each other", () => {
    const manualWorkload: Workload = {
      id: "manual-wl-1",
      provider: "openai",
      model: "gpt-6.2-sol",
      requestsPerMonth: 50_000,
      averageInputTokens: 1_000,
      averageOutputTokens: 250,
      taskType: "chat",
      qualityRequirement: "good-enough",
      repeatedPrefixPercentage: 25,
      batchPercentage: 10,
      source: "manual",
    };

    syncManualWorkloads([manualWorkload]);
    expect(loadWorkloads()).toHaveLength(1);

    const chatWorkload1: Workload = {
      id: "chat-wl-1",
      provider: "anthropic",
      model: "claude-sonnet-5-5",
      requestsPerMonth: 30_000,
      averageInputTokens: 2_000,
      averageOutputTokens: 400,
      taskType: "summarisation",
      qualityRequirement: "frontier",
      repeatedPrefixPercentage: 50,
      batchPercentage: 0,
      source: "conversational",
    };

    const chatWorkload2: Workload = {
      id: "chat-wl-2",
      provider: "gemini",
      model: "gemini-3.8-flash",
      requestsPerMonth: 200_000,
      averageInputTokens: 600,
      averageOutputTokens: 150,
      taskType: "classification",
      qualityRequirement: "cheapest",
      repeatedPrefixPercentage: 0,
      batchPercentage: 40,
      source: "conversational",
    };

    mergeConfirmedWorkloads([chatWorkload1, chatWorkload2]);
    const loadedAfterChat = loadWorkloads();
    expect(loadedAfterChat).toHaveLength(3);
    expect(loadedAfterChat.map((w) => w.id)).toEqual([
      "manual-wl-1",
      "chat-wl-1",
      "chat-wl-2",
    ]);

    // Saving another manual change must still preserve both conversational workloads
    const updatedManual: Workload = { ...manualWorkload, requestsPerMonth: 75_000 };
    syncManualWorkloads([updatedManual]);
    const loadedAfterManualResync = loadWorkloads();
    expect(loadedAfterManualResync).toHaveLength(3);
    expect(
      loadedAfterManualResync.find((w) => w.id === "manual-wl-1")
        ?.requestsPerMonth,
    ).toBe(75_000);
    expect(
      loadedAfterManualResync.filter((w) => w.source === "conversational"),
    ).toHaveLength(2);
  });

  it("updates or deletes one workload without affecting any other saved workload", () => {
    const wl1: Workload = {
      id: "wl-a",
      provider: "openai",
      model: "gpt-6.2-sol",
      requestsPerMonth: 10_000,
      averageInputTokens: 800,
      averageOutputTokens: 200,
      taskType: "chat",
      qualityRequirement: "good-enough",
      repeatedPrefixPercentage: 0,
      batchPercentage: 0,
      source: "manual",
    };
    const wl2: Workload = {
      id: "wl-b",
      provider: "deepseek",
      model: "deepseek-flash",
      requestsPerMonth: 80_000,
      averageInputTokens: 1_200,
      averageOutputTokens: 300,
      taskType: "rag",
      qualityRequirement: "good-enough",
      repeatedPrefixPercentage: 40,
      batchPercentage: 0,
      source: "conversational",
    };

    mergeConfirmedWorkloads([wl1, wl2]);
    expect(loadWorkloads()).toHaveLength(2);

    updateSavedWorkload({ ...wl1, averageOutputTokens: 450 });
    const afterUpdate = loadWorkloads();
    expect(afterUpdate.find((w) => w.id === "wl-a")?.averageOutputTokens).toBe(
      450,
    );
    expect(afterUpdate.find((w) => w.id === "wl-b")?.averageOutputTokens).toBe(
      300,
    );

    deleteSavedWorkload("wl-a");
    const afterDelete = loadWorkloads();
    expect(afterDelete).toHaveLength(1);
    expect(afterDelete[0].id).toBe("wl-b");
  });

  it("persists session IDs, report owner tokens, and parses shareable report IDs", () => {
    saveActiveSessionId("SES-test-999");
    expect(loadActiveSessionId()).toBe("SES-test-999");

    saveReportAccessToken("RPT-20261217-ABCD", "owner-secret-token");
    expect(getReportAccessToken("RPT-20261217-ABCD")).toBe("owner-secret-token");
    expect(loadLastSavedReportId()).toBe("RPT-20261217-ABCD");

    Object.defineProperty(globalThis.window, "location", {
      value: { hash: "#/report/RPT-20261217-ABCD", search: "", pathname: "/" },
      configurable: true,
    });
    expect(parseReportIdFromLocation()).toBe("RPT-20261217-ABCD");
  });
});
