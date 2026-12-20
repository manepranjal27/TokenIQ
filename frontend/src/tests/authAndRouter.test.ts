import { describe, expect, it } from "vitest";
import {
  clearStoredAuthSession,
  getStoredAuthToken,
  getStoredAuthUser,
} from "../utils/authApi";
import {
  analyzeAllWorkloads,
  buildCombinedRecommendedTrio,
} from "../utils/costEngine";
import {
  buildTokenIqReportPdfBytes,
  uint8ArrayToBase64,
} from "../utils/pdfReportGenerator";
import { parseRouteFromLocation } from "../utils/router";
import type { Workload } from "../types/workload";

function createMockStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
  };
}

describe("Router & Independent Auth Namespaces", () => {
  it("parses manual, chatbot, analysis, and login hash routes cleanly", () => {
    const prevWindow = (globalThis as { window?: unknown }).window;
    const mockWin = {
      location: { hash: "#/", pathname: "/", search: "" },
    };
    (globalThis as { window: unknown }).window = mockWin;

    try {
      expect(parseRouteFromLocation()).toBe("home");

      mockWin.location.hash = "#/login";
      expect(parseRouteFromLocation()).toBe("manual-login");

      mockWin.location.hash = "#/configure";
      expect(parseRouteFromLocation()).toBe("configure");

      mockWin.location.hash = "#/chatbot-login";
      expect(parseRouteFromLocation()).toBe("chatbot-login");

      mockWin.location.hash = "#/chatbot";
      expect(parseRouteFromLocation()).toBe("chatbot");

      mockWin.location.hash = "#/analyze";
      expect(parseRouteFromLocation()).toBe("results");

      mockWin.location.hash = "#/report";
      expect(parseRouteFromLocation()).toBe("report");
    } finally {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  });

  it("isolates manual and chatbot auth sessions and rejects expired or mismatched sessions", () => {
    const prevWindow = (globalThis as { window?: unknown }).window;
    const localStorage = createMockStorage();
    (globalThis as { window: unknown }).window = { localStorage };

    try {
      const futureIso = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      const pastIso = new Date(Date.now() - 60 * 1000).toISOString();

      localStorage.setItem(
        "tokeniq-manual-auth-session-v1",
        JSON.stringify({
          token: "tok-manual-123",
          expiresAt: futureIso,
          user: {
            id: "USR-MANUAL-1",
            namespace: "manual",
            fullName: "Manual User",
            email: "manual@tokeniq.ai",
          },
        }),
      );

      // Manual session present; chatbot remains unauthenticated
      expect(getStoredAuthToken("manual")).toBe("tok-manual-123");
      expect(getStoredAuthUser("manual")?.email).toBe("manual@tokeniq.ai");
      expect(getStoredAuthToken("chatbot")).toBeNull();
      expect(getStoredAuthUser("chatbot")).toBeNull();

      // Cross-namespace tampering in chatbot storage key is rejected
      localStorage.setItem(
        "tokeniq-chatbot-auth-session-v1",
        JSON.stringify({
          token: "tok-tampered",
          expiresAt: futureIso,
          user: {
            id: "USR-MANUAL-1",
            namespace: "manual",
            fullName: "Manual User",
            email: "manual@tokeniq.ai",
          },
        }),
      );
      expect(getStoredAuthUser("chatbot")).toBeNull();

      // Expired session clears itself automatically
      localStorage.setItem(
        "tokeniq-chatbot-auth-session-v1",
        JSON.stringify({
          token: "tok-expired",
          expiresAt: pastIso,
          user: {
            id: "USR-CHATBOT-1",
            namespace: "chatbot",
            fullName: "Bot User",
            email: "bot@tokeniq.ai",
          },
        }),
      );
      expect(getStoredAuthToken("chatbot")).toBeNull();

      clearStoredAuthSession("manual");
      expect(getStoredAuthToken("manual")).toBeNull();
    } finally {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  });

  it("generates real PDF binary bytes for both manual and chatbot reports", () => {
    const sampleWorkloads: Workload[] = [
      {
        id: "wl-pdf-1",
        name: "Customer Chat",
        provider: "openai",
        model: "gpt-6.3-astra",
        requestsPerMonth: 1000,
        averageInputTokens: 700,
        averageOutputTokens: 300,
        taskType: "chat",
        qualityRequirement: "good-enough",
        repeatedPrefixPercentage: 25,
        batchPercentage: 0,
      },
    ];

    const analysis = analyzeAllWorkloads(sampleWorkloads);
    const recommendedTrio = buildCombinedRecommendedTrio(sampleWorkloads);

    const bytes = buildTokenIqReportPdfBytes({
      contact: {
        fullName: "Alice Bot",
        mobileNumber: "Chatbot Workspace",
        companyName: "TokenIQ Chatbot Report",
      },
      workloads: sampleWorkloads,
      analysis,
      recommendedTrio,
    });

    const text = new TextDecoder("latin1").decode(bytes);
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text.includes("%%EOF")).toBe(true);
    expect(text.includes("Alice Bot")).toBe(true);
    expect(uint8ArrayToBase64(bytes).length).toBeGreaterThan(200);
  });
});
