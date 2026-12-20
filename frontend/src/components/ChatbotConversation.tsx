import { useEffect, useMemo, useRef, useState } from "react";
import symbolDark from "../assets/tokeniq-symbol-dark.png";
import type {
  AssistantConversationThread,
  AssistantMessage,
  Workload,
  WorkloadDraft,
  WorkloadEditableField,
} from "../types/workload";
import {
  type AssistantBackendStatus,
  fetchAssistantBackendStatus,
  sendAssistantMessage,
} from "../utils/assistantApi";
import { type AppRoute, navigateToRoute } from "../utils/router";
import { saveWorkloadSessionApi } from "../utils/tokeniqApi";
import {
  ASSISTANT_SUGGESTION_CHIPS,
  ASSISTANT_WELCOME_MESSAGE,
  draftsToValidatedWorkloads,
} from "../utils/workloadAssistantEngine";
import {
  loadActiveSessionId,
  loadAssistantThreads,
  mergeConfirmedWorkloads,
  saveActiveSessionId,
  saveAssistantThreads,
  saveOptimizerPayload,
} from "../utils/workloadStorage";
import {
  buildWorkloadOptimizerPayload,
  createWorkloadId,
} from "../utils/workloadValidation";
import { InChatWorkloadSummary } from "./InChatWorkloadSummary";

interface ChatbotConversationProps {
  compact?: boolean;
  onClose?: () => void;
  onNavigate: (route: AppRoute) => void;
  onAnalyze?: (workloads: Workload[]) => void;
}

function createWelcomeMessage(): AssistantMessage {
  return {
    id: `welcome-${createWorkloadId()}`,
    role: "assistant",
    content: ASSISTANT_WELCOME_MESSAGE,
    timestamp: new Date().toISOString(),
    sourceMode: "system",
    quickReplies: [...ASSISTANT_SUGGESTION_CHIPS],
  };
}

function createNewThread(): AssistantConversationThread {
  const now = new Date().toISOString();
  return {
    id: `thread-${createWorkloadId()}`,
    title: "New Chat",
    createdAt: now,
    updatedAt: now,
    messages: [createWelcomeMessage()],
    drafts: [],
    confirmed: false,
    confirmedAt: null,
  };
}

function deriveThreadTitle(text: string): string {
  const clean = text.trim().replace(/\s+/g, " ");
  if (!clean) return "New Chat";
  return clean.length > 34 ? `${clean.slice(0, 34)}…` : clean;
}

function getInitialThreadStore(): {
  threads: AssistantConversationThread[];
  activeThreadId: string;
} {
  const saved = loadAssistantThreads();
  if (saved && saved.threads.length > 0) {
    const validActive =
      saved.activeThreadId &&
      saved.threads.some((t) => t.id === saved.activeThreadId)
        ? saved.activeThreadId
        : saved.threads[0].id;
    return { threads: saved.threads, activeThreadId: validActive };
  }
  const fresh = createNewThread();
  return { threads: [fresh], activeThreadId: fresh.id };
}

export function ChatbotConversation({
  compact = false,
  onClose,
  onNavigate,
  onAnalyze,
}: ChatbotConversationProps) {
  const [store] = useState(getInitialThreadStore);
  const [threads, setThreads] = useState<AssistantConversationThread[]>(
    store.threads,
  );
  const [activeThreadId, setActiveThreadId] = useState<string>(
    store.activeThreadId,
  );
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(!compact);
  const [inputValue, setInputValue] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [confirmedNotice, setConfirmedNotice] = useState<string | null>(null);
  const [lastExpectedField, setLastExpectedField] =
    useState<WorkloadEditableField | null>(null);
  const [lastTargetIndex, setLastTargetIndex] = useState<number>(0);

  const [backendStatus, setBackendStatus] = useState<AssistantBackendStatus>({
    reachable: false,
    aiConfigured: false,
    activeProvider: null,
    message: "Checking AI configuration...",
  });

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) ?? threads[0],
    [threads, activeThreadId],
  );

  useEffect(() => {
    let mounted = true;
    fetchAssistantBackendStatus().then((status) => {
      if (mounted) setBackendStatus(status);
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    saveAssistantThreads({
      version: 1,
      activeThreadId,
      threads,
    });
  }, [threads, activeThreadId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  }, [activeThread?.messages.length, activeThread?.drafts.length, isProcessing]);

  function updateActiveThread(
    updater: (thread: AssistantConversationThread) => AssistantConversationThread,
  ) {
    setThreads((prev) =>
      prev.map((t) => (t.id === activeThread.id ? updater(t) : t)),
    );
  }

  function handleNewChat() {
    const fresh = createNewThread();
    setThreads((prev) => [fresh, ...prev]);
    setActiveThreadId(fresh.id);
    setConfirmedNotice(null);
    setLastExpectedField(null);
    setLastTargetIndex(0);
  }

  function handleSelectThread(threadId: string) {
    setActiveThreadId(threadId);
    setConfirmedNotice(null);
    setLastExpectedField(null);
    setLastTargetIndex(0);
    if (compact || window.innerWidth <= 860) {
      setSidebarOpen(false);
    }
  }

  function handleDeleteThread(
    e: React.MouseEvent<HTMLButtonElement>,
    threadId: string,
  ) {
    e.stopPropagation();
    setThreads((prev) => {
      const remaining = prev.filter((t) => t.id !== threadId);
      if (remaining.length === 0) {
        const fresh = createNewThread();
        setActiveThreadId(fresh.id);
        return [fresh];
      }
      if (activeThreadId === threadId) {
        setActiveThreadId(remaining[0].id);
      }
      return remaining;
    });
  }

  async function submitPrompt(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || isProcessing || !activeThread) return;

    const userMsg: AssistantMessage = {
      id: `user-${createWorkloadId()}`,
      role: "user",
      content: trimmed,
      timestamp: new Date().toISOString(),
    };

    const nextMessages = [...activeThread.messages, userMsg];
    const nextTitle =
      activeThread.title === "New Chat"
        ? deriveThreadTitle(trimmed)
        : activeThread.title;

    updateActiveThread((thread) => ({
      ...thread,
      title: nextTitle,
      updatedAt: new Date().toISOString(),
      messages: nextMessages,
      confirmed: false,
      confirmedAt: null,
    }));

    setInputValue("");
    setConfirmedNotice(null);
    setIsProcessing(true);

    const history = nextMessages
      .filter((m) => !m.id.startsWith("welcome-"))
      .map((m) => ({ role: m.role, content: m.content }));

    const result = await sendAssistantMessage({
      message: trimmed,
      drafts: activeThread.drafts,
      history,
      lastExpectedField,
      lastTargetIndex,
      status: backendStatus,
    });

    const assistantMsg: AssistantMessage = {
      id: `assistant-${createWorkloadId()}`,
      role: "assistant",
      content: result.assistantMessage,
      timestamp: new Date().toISOString(),
      sourceMode: result.mode,
      quickReplies: result.quickReplies,
    };

    setLastExpectedField(result.nextExpectedField);
    setLastTargetIndex(result.nextTargetIndex);

    updateActiveThread((thread) => ({
      ...thread,
      updatedAt: new Date().toISOString(),
      messages: [...thread.messages, assistantMsg],
      drafts: result.nextDrafts,
    }));

    setIsProcessing(false);
  }

  function handleFormSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void submitPrompt(inputValue);
  }

  function handleUpdateDraft(id: string, patch: Partial<WorkloadDraft>) {
    setConfirmedNotice(null);
    updateActiveThread((thread) => ({
      ...thread,
      updatedAt: new Date().toISOString(),
      confirmed: false,
      confirmedAt: null,
      drafts: thread.drafts.map((d) => (d.id === id ? { ...d, ...patch } : d)),
    }));
  }

  function handleRemoveDraft(id: string) {
    setConfirmedNotice(null);
    updateActiveThread((thread) => ({
      ...thread,
      updatedAt: new Date().toISOString(),
      confirmed: false,
      confirmedAt: null,
      drafts: thread.drafts.filter((d) => d.id !== id),
    }));
  }

  async function handleConfirmWorkloadsAsync(): Promise<boolean> {
    if (!activeThread || isConfirming) return false;
    const check = draftsToValidatedWorkloads(activeThread.drafts);
    if (!check.valid || check.workloads.length === 0) {
      return false;
    }

    setIsConfirming(true);
    setConfirmedNotice(null);

    try {
      const existingSessionId = loadActiveSessionId();
      const { merged } = mergeConfirmedWorkloads(check.workloads);

      const savedSession = await saveWorkloadSessionApi(merged, {
        sessionId: existingSessionId,
        source: "conversational",
      });

      saveActiveSessionId(savedSession.sessionId);
      const payload = buildWorkloadOptimizerPayload(savedSession.workloads, {
        confirmed: true,
      });
      saveOptimizerPayload(payload);

      const now = new Date().toISOString();
      const notice = `Confirmed and saved ${check.workloads.length} workload${
        check.workloads.length === 1 ? "" : "s"
      } to session ${savedSession.sessionId}. Opening Cost Analysis.`;
      setConfirmedNotice(notice);

      const confirmMsg: AssistantMessage = {
        id: `confirm-${createWorkloadId()}`,
        role: "assistant",
        content: notice,
        timestamp: now,
        sourceMode: "system",
      };

      const nextThreads = threads.map((t) =>
        t.id === activeThread.id
          ? {
              ...t,
              updatedAt: now,
              confirmed: true,
              confirmedAt: now,
              messages: [...t.messages, confirmMsg],
            }
          : t,
      );

      setThreads(nextThreads);
      saveAssistantThreads({
        version: 1,
        activeThreadId,
        threads: nextThreads,
      });

      if (onClose) onClose();
      if (onAnalyze) {
        onAnalyze(check.workloads);
      } else {
        onNavigate("results");
        navigateToRoute("results");
      }
      return true;
    } catch {
      // Fallback: still allow React-state analysis if backend save fails
      if (onAnalyze) {
        if (onClose) onClose();
        onAnalyze(check.workloads);
        return true;
      }
      setConfirmedNotice("Confirmed workloads ready for analysis.");
      onNavigate("results");
      navigateToRoute("results");
      return true;
    } finally {
      setIsConfirming(false);
    }
  }

  function handleConfirmWorkloads(): boolean {
    void handleConfirmWorkloadsAsync();
    return true;
  }

  const latestAssistantMsgId = [...(activeThread?.messages ?? [])]
    .reverse()
    .find((m) => m.role === "assistant")?.id;

  return (
    <div
      className={`chatgpt-shell ${compact ? "chatgpt-shell-compact" : ""} ${
        sidebarOpen ? "sidebar-open" : "sidebar-collapsed"
      }`}
    >
      {sidebarOpen && (
        <aside className="chatgpt-sidebar" aria-label="Conversation history">
          <div className="chatgpt-sidebar-top">
            <span className="sidebar-section-label">Conversations</span>
            <button
              type="button"
              className="sidebar-collapse-btn"
              onClick={() => setSidebarOpen(false)}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
            >
              ‹
            </button>
          </div>

          <button
            type="button"
            className="new-chat-btn"
            onClick={handleNewChat}
          >
            + New Chat
          </button>

          <div className="chat-history-list" role="list">
            {threads.map((thread) => {
              const isActive = thread.id === activeThread?.id;
              return (
                <div
                  key={thread.id}
                  role="listitem"
                  className={`chat-history-item ${isActive ? "active" : ""}`}
                  onClick={() => handleSelectThread(thread.id)}
                >
                  <span className="chat-history-title">{thread.title}</span>
                  <button
                    type="button"
                    className="chat-delete-btn"
                    aria-label={`Delete ${thread.title}`}
                    title="Delete conversation"
                    onClick={(e) => handleDeleteThread(e, thread.id)}
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </div>
        </aside>
      )}

      <div className="chatgpt-main">
        <div className="chatgpt-topbar">
          <div className="chatgpt-topbar-left">
            {!sidebarOpen && (
              <button
                type="button"
                className="sidebar-expand-btn"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open chat history"
                title="Chat history"
              >
                ☰
              </button>
            )}

            <button
              type="button"
              className="sidebar-expand-btn"
              onClick={handleNewChat}
              title="New conversation"
            >
              + New
            </button>

            <span className="chatgpt-thread-title">
              {activeThread?.title ?? "TokenIQ Assistant"}
            </span>
          </div>

          <div className="chatgpt-topbar-right">
            <span
              className={`assistant-mode-pill ${
                backendStatus.aiConfigured ? "live" : "local"
              }`}
              title={backendStatus.message}
            >
              {backendStatus.aiConfigured
                ? `AI (${backendStatus.activeProvider})`
                : "TokenIQ AI"}
            </span>

            {onClose && (
              <button
                type="button"
                className="sidepanel-close-btn"
                onClick={onClose}
                aria-label="Close TokenIQ Chatbot panel"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        <div className="chatgpt-messages" role="log" aria-live="polite">
          <div className="chatgpt-messages-inner">
            {activeThread?.messages.map((msg) => {
              const isLatestAssistant = msg.id === latestAssistantMsgId;
              return (
                <div
                  key={msg.id}
                  className={`cgpt-msg-row cgpt-msg-${msg.role}`}
                >
                  {msg.role === "assistant" && (
                    <div className="cgpt-avatar" aria-hidden="true">
                      <img
                        src={symbolDark}
                        alt=""
                        className="cgpt-avatar-img"
                      />
                    </div>
                  )}

                  <div className={`cgpt-bubble cgpt-bubble-${msg.role}`}>
                    <p className="cgpt-text">{msg.content}</p>

                    {isLatestAssistant &&
                      msg.quickReplies &&
                      msg.quickReplies.length > 0 && (
                        <div className="chat-quick-replies">
                          {msg.quickReplies.map((chip) => (
                            <button
                              key={chip}
                              type="button"
                              className="suggestion-chip"
                              disabled={isProcessing || isConfirming}
                              onClick={() => void submitPrompt(chip)}
                            >
                              {chip}
                            </button>
                          ))}
                        </div>
                      )}
                  </div>
                </div>
              );
            })}

            {activeThread && activeThread.drafts.length > 0 && (
              <div className="cgpt-msg-row cgpt-msg-assistant">
                <div className="cgpt-avatar" aria-hidden="true">
                  <img src={symbolDark} alt="" className="cgpt-avatar-img" />
                </div>
                <div className="cgpt-summary-wrapper">
                  <InChatWorkloadSummary
                    drafts={activeThread.drafts}
                    confirmed={activeThread.confirmed}
                    confirmedNotice={confirmedNotice}
                    onUpdateDraft={handleUpdateDraft}
                    onRemoveDraft={handleRemoveDraft}
                    onConfirm={handleConfirmWorkloads}
                  />
                </div>
              </div>
            )}

            {isProcessing && (
              <div className="cgpt-msg-row cgpt-msg-assistant">
                <div className="cgpt-avatar" aria-hidden="true">
                  <img src={symbolDark} alt="" className="cgpt-avatar-img" />
                </div>
                <div className="cgpt-bubble cgpt-bubble-assistant">
                  <span className="typing-dots" aria-label="Assistant typing">
                    <span />
                    <span />
                    <span />
                  </span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </div>

        <form className="chatgpt-composer-wrap" onSubmit={handleFormSubmit}>
          <div className="chatgpt-composer">
            <label
              htmlFor={
                compact ? "sidepanel-chat-input" : "assistant-chat-input"
              }
              className="visually-hidden"
            >
              Message TokenIQ Assistant
            </label>
            <input
              id={compact ? "sidepanel-chat-input" : "assistant-chat-input"}
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Describe your workloads or ask anything about AI costs..."
              disabled={isProcessing || isConfirming}
            />
            <button
              type="submit"
              className="composer-send-btn"
              disabled={isProcessing || isConfirming || !inputValue.trim()}
            >
              Send
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
