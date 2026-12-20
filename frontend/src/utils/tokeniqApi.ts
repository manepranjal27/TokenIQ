import type {
  ReportContactInfo,
  Workload,
  WorkloadSource,
} from "../types/workload";
import { getStoredAuthToken } from "./authApi";
import type { CombinedCostAnalysis } from "./costEngine";

export interface SessionSaveResponse {
  ok: true;
  sessionId: string;
  workloads: Workload[];
  analysis: CombinedCostAnalysis;
}

export interface ReportSaveResponse {
  ok: true;
  duplicatePrevented: boolean;
  reportId: string;
  ownerToken: string;
  report: {
    reportId: string;
    sessionId: string;
    createdAt: string;
    isOwnerView?: boolean;
    contact: ReportContactInfo;
    workloads: Workload[];
    analysis: CombinedCostAnalysis;
  };
}

export interface ReportFetchResponse {
  ok: true;
  report: ReportSaveResponse["report"];
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { message?: string };
    return data.message || fallback;
  } catch {
    return `${fallback} (HTTP ${res.status})`;
  }
}

export async function saveWorkloadSessionApi(
  workloads: Workload[],
  options: { sessionId?: string | null; source?: WorkloadSource } = {},
): Promise<SessionSaveResponse> {
  const res = await fetch("/api/workloads", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sessionId: options.sessionId || undefined,
      source: options.source ?? "manual",
      workloads,
    }),
  });

  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(
        res,
        "Unable to save workloads to backend database.",
      ),
    );
  }

  return (await res.json()) as SessionSaveResponse;
}

export async function fetchWorkloadSessionApi(
  sessionId: string,
): Promise<SessionSaveResponse> {
  const res = await fetch(
    `/api/workloads/${encodeURIComponent(sessionId)}`,
    { method: "GET", headers: { Accept: "application/json" } },
  );

  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, "Unable to load saved workload session."),
    );
  }

  return (await res.json()) as SessionSaveResponse;
}

export async function analyzeWorkloadsApi(
  workloads: Workload[],
  options: { sessionId?: string | null; source?: WorkloadSource } = {},
): Promise<SessionSaveResponse> {
  const res = await fetch("/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sessionId: options.sessionId || undefined,
      source: options.source ?? "manual",
      workloads,
    }),
  });

  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, "Unable to analyze workloads on server."),
    );
  }

  return (await res.json()) as SessionSaveResponse;
}

export interface ShareReportEmailPayload {
  source?: "manual" | "chatbot";
  recipientEmail: string;
  contact: {
    fullName: string;
    mobileNumber?: string;
    companyName?: string;
  };
  pdfBase64: string;
  fileName: string;
  summary: {
    currentMonthlyCostUsd: number;
    optimizedMonthlyCostUsd: number;
    monthlySavingsUsd: number;
    annualSavingsUsd: number;
  };
}

export interface ShareReportEmailResponse {
  ok: true;
  delivered: true;
  provider: string;
  messageId: string | null;
  message: string;
}

export async function sendReportEmailApi(
  payload: ShareReportEmailPayload,
): Promise<ShareReportEmailResponse> {
  const namespace = payload.source === "chatbot" ? "chatbot" : "manual";
  const token = getStoredAuthToken(namespace);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch("/api/reports/share-email", {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(
      "Cannot reach the TokenIQ backend email server. Please start the backend server and configure an email provider in backend/.env.",
    );
  }

  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(
        res,
        "Email delivery failed. Please verify the recipient address and backend email configuration.",
      ),
    );
  }

  const data = (await res.json()) as Partial<ShareReportEmailResponse> & {
    message?: string;
  };
  if (!data.ok || !data.delivered) {
    throw new Error(
      data.message || "Email provider did not confirm delivery of the report.",
    );
  }

  return data as ShareReportEmailResponse;
}

export async function saveReportApi(payload: {
  sessionId?: string | null;
  idempotencyKey?: string;
  contact: ReportContactInfo;
  workloads: Workload[];
  analysis: CombinedCostAnalysis;
}): Promise<ReportSaveResponse> {
  const res = await fetch("/api/reports", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(
        res,
        "Unable to save cost analysis report to backend database.",
      ),
    );
  }

  return (await res.json()) as ReportSaveResponse;
}

export async function fetchReportApi(
  reportId: string,
  ownerToken?: string | null,
): Promise<ReportFetchResponse> {
  const query = ownerToken ? `?owner=${encodeURIComponent(ownerToken)}` : "";
  const res = await fetch(
    `/api/reports/${encodeURIComponent(reportId)}${query}`,
    { method: "GET", headers: { Accept: "application/json" } },
  );

  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, "Unable to load saved report."),
    );
  }

  return (await res.json()) as ReportFetchResponse;
}
