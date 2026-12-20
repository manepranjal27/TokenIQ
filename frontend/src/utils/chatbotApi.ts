import type { Workload } from "../types/workload";
import { getStoredAuthToken } from "./authApi";
import type {
  CombinedCostAnalysis,
  RecommendedTrioCardData,
} from "./costEngine";

export interface ChatbotConversationSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  hasReport: boolean;
}

export interface ChatbotMessageRecord {
  id: string;
  role: "user" | "assistant";
  content: string;
  sourceMode: string;
  quickReplies: string[];
  timestamp: string;
}

export interface ChatbotGeneratedReport {
  reportId: string;
  generatedAt: string;
  workloads: Workload[];
  analysis: CombinedCostAnalysis;
  recommendedTrio: RecommendedTrioCardData[];
}

export interface ChatbotConversationFull {
  id: string;
  title: string;
  drafts: unknown[];
  report: ChatbotGeneratedReport | null;
  createdAt: string;
  updatedAt: string;
  messages: ChatbotMessageRecord[];
}

export interface ChatbotEngineStatus {
  aiConfigured: boolean;
  activeProvider: string | null;
  message: string;
}

function authHeaders(): HeadersInit {
  const token = getStoredAuthToken("chatbot");
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function parseError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { message?: string };
    return data.message || fallback;
  } catch {
    return `${fallback} (HTTP ${res.status})`;
  }
}

export async function fetchChatbotEngineStatusApi(): Promise<ChatbotEngineStatus> {
  const res = await fetch("/api/chatbot/status", {
    method: "GET",
    headers: authHeaders(),
  });
  if (!res.ok) {
    throw new Error(await parseError(res, "Unable to verify chatbot status."));
  }
  return (await res.json()) as ChatbotEngineStatus;
}

export async function listChatbotConversationsApi(): Promise<
  ChatbotConversationSummary[]
> {
  const res = await fetch("/api/chatbot/conversations", {
    method: "GET",
    headers: authHeaders(),
  });
  if (!res.ok) {
    throw new Error(await parseError(res, "Unable to load conversations."));
  }
  const data = (await res.json()) as {
    conversations: ChatbotConversationSummary[];
  };
  return data.conversations ?? [];
}

export async function createChatbotConversationApi(
  title = "New Chat",
): Promise<ChatbotConversationFull> {
  const res = await fetch("/api/chatbot/conversations", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ title }),
  });
  if (!res.ok) {
    throw new Error(await parseError(res, "Unable to create conversation."));
  }
  const data = (await res.json()) as { conversation: ChatbotConversationFull };
  return data.conversation;
}

export async function getChatbotConversationApi(
  conversationId: string,
): Promise<ChatbotConversationFull> {
  const res = await fetch(
    `/api/chatbot/conversations/${encodeURIComponent(conversationId)}`,
    { method: "GET", headers: authHeaders() },
  );
  if (!res.ok) {
    throw new Error(await parseError(res, "Unable to open conversation."));
  }
  const data = (await res.json()) as { conversation: ChatbotConversationFull };
  return data.conversation;
}

export async function sendChatbotMessageApi(
  conversationId: string,
  message: string,
): Promise<ChatbotConversationFull> {
  const res = await fetch(
    `/api/chatbot/conversations/${encodeURIComponent(conversationId)}/messages`,
    {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ message }),
    },
  );
  if (!res.ok) {
    throw new Error(await parseError(res, "Failed to send message."));
  }
  const data = (await res.json()) as { conversation: ChatbotConversationFull };
  return data.conversation;
}

export async function clearChatbotConversationApi(
  conversationId: string,
): Promise<ChatbotConversationFull> {
  const res = await fetch(
    `/api/chatbot/conversations/${encodeURIComponent(conversationId)}/clear`,
    { method: "POST", headers: authHeaders(), body: JSON.stringify({}) },
  );
  if (!res.ok) {
    throw new Error(await parseError(res, "Unable to clear conversation."));
  }
  const data = (await res.json()) as { conversation: ChatbotConversationFull };
  return data.conversation;
}

export async function deleteChatbotConversationApi(
  conversationId: string,
): Promise<void> {
  const res = await fetch(
    `/api/chatbot/conversations/${encodeURIComponent(conversationId)}`,
    { method: "DELETE", headers: authHeaders() },
  );
  if (!res.ok) {
    throw new Error(await parseError(res, "Unable to delete conversation."));
  }
}

export async function generateChatbotReportApi(
  conversationId: string,
): Promise<ChatbotConversationFull> {
  const res = await fetch(
    `/api/chatbot/conversations/${encodeURIComponent(conversationId)}/generate-report`,
    { method: "POST", headers: authHeaders(), body: JSON.stringify({}) },
  );
  if (!res.ok) {
    throw new Error(await parseError(res, "Unable to generate report."));
  }
  const data = (await res.json()) as { conversation: ChatbotConversationFull };
  return data.conversation;
}
