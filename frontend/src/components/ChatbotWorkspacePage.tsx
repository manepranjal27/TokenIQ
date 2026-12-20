import { useEffect, useRef, useState } from "react";
import symbolDark from "../assets/tokeniq-symbol-dark.png";
import type { AuthUser } from "../utils/authApi";
import {
  type ChatbotConversationFull,
  type ChatbotConversationSummary,
  type ChatbotEngineStatus,
  clearChatbotConversationApi,
  createChatbotConversationApi,
  deleteChatbotConversationApi,
  fetchChatbotEngineStatusApi,
  generateChatbotReportApi,
  getChatbotConversationApi,
  listChatbotConversationsApi,
  sendChatbotMessageApi,
} from "../utils/chatbotApi";
import { TokenIQLogo } from "./TokenIQLogo";
import { InChatReportCard } from "./InChatReportCard";

interface ChatbotWorkspacePageProps {
  user: AuthUser;
  onLogout: () => void;
  onNavigateHome: () => void;
}

let tempMsgCounter = 0;
function createOptimisticUserMessage(content: string) {
  tempMsgCounter += 1;
  return {
    id: `temp-${Date.now()}-${tempMsgCounter}`,
    role: "user" as const,
    content,
    sourceMode: "user" as const,
    quickReplies: [] as string[],
    timestamp: new Date().toISOString(),
  };
}

export function ChatbotWorkspacePage({
  user,
  onLogout,
  onNavigateHome,
}: ChatbotWorkspacePageProps) {
  const [conversations, setConversations] = useState<ChatbotConversationSummary[]>([]);
  const [activeConv, setActiveConv] = useState<ChatbotConversationFull | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [loadingInit, setLoadingInit] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [engineStatus, setEngineStatus] = useState<ChatbotEngineStatus>({
    aiConfigured: false,
    activeProvider: null,
    message: "Connecting to TokenIQ Backend...",
  });

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function bootWorkspace() {
      setLoadingInit(true);
      setErrorBanner(null);
      try {
        const [status, list] = await Promise.all([
          fetchChatbotEngineStatusApi(),
          listChatbotConversationsApi(),
        ]);
        if (cancelled) return;
        setEngineStatus(status);

        if (list.length > 0) {
          setConversations(list);
          const firstConv = await getChatbotConversationApi(list[0].id);
          if (!cancelled) setActiveConv(firstConv);
        } else {
          const created = await createChatbotConversationApi("New Chat");
          if (cancelled) return;
          setActiveConv(created);
          setConversations([
            {
              id: created.id,
              title: created.title,
              createdAt: created.createdAt,
              updatedAt: created.updatedAt,
              hasReport: false,
            },
          ]);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorBanner(
            err instanceof Error
              ? err.message
              : "Failed to initialize Chatbot Workspace.",
          );
        }
      } finally {
        if (!cancelled) setLoadingInit(false);
      }
    }
    void bootWorkspace();
    return () => {
      cancelled = true;
    };
  }, [user.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [activeConv?.messages.length, activeConv?.report?.reportId, isSending]);

  async function handleNewChat() {
    if (isSending) return;
    setErrorBanner(null);
    try {
      const created = await createChatbotConversationApi("New Chat");
      setActiveConv(created);
      const updatedList = await listChatbotConversationsApi();
      setConversations(updatedList);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Could not create new chat.",
      );
    }
  }

  async function handleSelectConversation(id: string) {
    if (isSending || id === activeConv?.id) return;
    setErrorBanner(null);
    try {
      const loaded = await getChatbotConversationApi(id);
      setActiveConv(loaded);
      if (window.innerWidth <= 860) setSidebarOpen(false);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Could not load conversation.",
      );
    }
  }

  async function handleDeleteConversation(
    e: React.MouseEvent<HTMLButtonElement>,
    id: string,
  ) {
    e.stopPropagation();
    setErrorBanner(null);
    try {
      await deleteChatbotConversationApi(id);
      const remaining = await listChatbotConversationsApi();
      if (remaining.length === 0) {
        const fresh = await createChatbotConversationApi("New Chat");
        setActiveConv(fresh);
        setConversations([
          {
            id: fresh.id,
            title: fresh.title,
            createdAt: fresh.createdAt,
            updatedAt: fresh.updatedAt,
            hasReport: false,
          },
        ]);
      } else {
        setConversations(remaining);
        if (activeConv?.id === id) {
          const next = await getChatbotConversationApi(remaining[0].id);
          setActiveConv(next);
        }
      }
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Failed to delete conversation.",
      );
    }
  }

  async function handleConfirmClearConversation() {
    if (!activeConv) return;
    setConfirmClearOpen(false);
    setErrorBanner(null);
    try {
      const cleared = await clearChatbotConversationApi(activeConv.id);
      setActiveConv(cleared);
      const updatedList = await listChatbotConversationsApi();
      setConversations(updatedList);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Failed to clear conversation.",
      );
    }
  }

  async function handleSendText(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || isSending || !activeConv) return;

    setInputValue("");
    setErrorBanner(null);
    setIsSending(true);

    // Optimistically show user's message immediately
    const optimisticConv: ChatbotConversationFull = {
      ...activeConv,
      messages: [
        ...activeConv.messages,
        createOptimisticUserMessage(trimmed),
      ],
    };
    setActiveConv(optimisticConv);

    try {
      const updated = await sendChatbotMessageApi(activeConv.id, trimmed);
      setActiveConv(updated);
      const updatedList = await listChatbotConversationsApi();
      setConversations(updatedList);
    } catch (err) {
      setActiveConv(activeConv);
      setErrorBanner(
        err instanceof Error ? err.message : "Failed to get AI response.",
      );
    } finally {
      setIsSending(false);
    }
  }

  async function handleGenerateReportButton() {
    if (!activeConv || isSending) return;
    setIsSending(true);
    setErrorBanner(null);
    try {
      const updated = await generateChatbotReportApi(activeConv.id);
      setActiveConv(updated);
      const updatedList = await listChatbotConversationsApi();
      setConversations(updatedList);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Could not generate report yet.",
      );
    } finally {
      setIsSending(false);
    }
  }

  const latestAssistantId = [...(activeConv?.messages ?? [])]
    .reverse()
    .find((m) => m.role === "assistant")?.id;

  return (
    <div className="chatbot-workspace-fullscreen">
      {/* Top Workspace Bar */}
      <header className="chatbot-ws-header">
        <div className="chatbot-ws-brand">
          <button
            type="button"
            className="sidebar-expand-btn"
            onClick={() => setSidebarOpen((prev) => !prev)}
            aria-label="Toggle conversations sidebar"
          >
            ☰
          </button>
          <a
            href="#/"
            className="global-brand-link"
            onClick={(e) => {
              e.preventDefault();
              onNavigateHome();
            }}
            title="Return to TokenIQ Home"
          >
            <TokenIQLogo size="header" />
          </a>
          <span className="auth-namespace-pill ns-chatbot">AI WORKSPACE</span>
        </div>

        <div className="chatbot-ws-controls">
          <span
            className={`assistant-mode-pill ${
              engineStatus.aiConfigured ? "live" : "local"
            }`}
            title={engineStatus.message}
          >
            {engineStatus.aiConfigured
              ? `Live AI (${engineStatus.activeProvider})`
              : "Backend NLP Engine"}
          </span>

          {activeConv && (
            <button
              type="button"
              className="btn-subtle chatbot-clear-btn"
              onClick={() => setConfirmClearOpen(true)}
              disabled={isSending}
            >
              Clear Chat
            </button>
          )}

          <div className="header-auth-pill">
            <span className="header-user-name" title={user.email}>
              {user.fullName}
            </span>
            <button
              type="button"
              className="header-logout-btn"
              onClick={onLogout}
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      {/* Main ChatGPT-Style Body */}
      <div className="chatbot-ws-body">
        {sidebarOpen && (
          <aside className="chatgpt-sidebar chatbot-ws-sidebar" aria-label="Chat history">
            <button
              type="button"
              className="new-chat-btn"
              onClick={() => void handleNewChat()}
            >
              + New Chat
            </button>

            <div className="chat-history-list" role="list">
              {conversations.map((item) => {
                const isActive = item.id === activeConv?.id;
                return (
                  <div
                    key={item.id}
                    role="listitem"
                    className={`chat-history-item ${isActive ? "active" : ""}`}
                    onClick={() => void handleSelectConversation(item.id)}
                  >
                    <span className="chat-history-title">
                      {item.hasReport ? "📊 " : ""}
                      {item.title}
                    </span>
                    <button
                      type="button"
                      className="chat-delete-btn"
                      aria-label={`Delete ${item.title}`}
                      onClick={(e) => void handleDeleteConversation(e, item.id)}
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>
          </aside>
        )}

        <main className="chatgpt-main chatbot-ws-main">
          {errorBanner && (
            <div className="error-summary-banner chatbot-ws-error" role="alert">
              {errorBanner}
            </div>
          )}

          <div className="chatgpt-messages" role="log" aria-live="polite">
            <div className="chatgpt-messages-inner chatbot-ws-messages-inner">
              {loadingInit ? (
                <div className="cgpt-msg-row cgpt-msg-assistant">
                  <div className="cgpt-bubble cgpt-bubble-assistant">
                    Loading your private conversations...
                  </div>
                </div>
              ) : (
                activeConv?.messages.map((msg) => {
                  const isLatestBot = msg.id === latestAssistantId;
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
                        {isLatestBot &&
                          msg.quickReplies &&
                          msg.quickReplies.length > 0 && (
                            <div className="chat-quick-replies">
                              {msg.quickReplies.map((chip) => (
                                <button
                                  key={chip}
                                  type="button"
                                  className="suggestion-chip"
                                  disabled={isSending}
                                  onClick={() => void handleSendText(chip)}
                                >
                                  {chip}
                                </button>
                              ))}
                            </div>
                          )}
                      </div>
                    </div>
                  );
                })
              )}

              {/* Generated Cost Report Rendered Directly Inside the Chat */}
              {activeConv?.report && (
                <div className="cgpt-msg-row cgpt-msg-assistant">
                  <div className="cgpt-avatar" aria-hidden="true">
                    <img src={symbolDark} alt="" className="cgpt-avatar-img" />
                  </div>
                  <div className="cgpt-summary-wrapper inchat-report-wrapper">
                    <InChatReportCard report={activeConv.report} user={user} />
                  </div>
                </div>
              )}

              {/* Action prompt if drafts exist but report hasn't been generated yet */}
              {activeConv &&
                activeConv.drafts.length > 0 &&
                !activeConv.report && (
                  <div className="inchat-generate-strip">
                    <span>
                      Workload parameters collected ({activeConv.drafts.length}).
                    </span>
                    <button
                      type="button"
                      className="btn-cyan-outline"
                      disabled={isSending}
                      onClick={() => void handleGenerateReportButton()}
                    >
                      Generate Cost Report in Chat
                    </button>
                  </div>
                )}

              {isSending && (
                <div className="cgpt-msg-row cgpt-msg-assistant">
                  <div className="cgpt-avatar" aria-hidden="true">
                    <img src={symbolDark} alt="" className="cgpt-avatar-img" />
                  </div>
                  <div className="cgpt-bubble cgpt-bubble-assistant">
                    <span className="typing-dots" aria-label="AI thinking">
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

          <form
            className="chatgpt-composer-wrap"
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendText(inputValue);
            }}
          >
            <div className="chatgpt-composer">
              <label htmlFor="chatbot-ws-input" className="visually-hidden">
                Message TokenIQ Chatbot
              </label>
              <input
                id="chatbot-ws-input"
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Ask anything or describe your LLM models and monthly token usage..."
                disabled={isSending || loadingInit || !activeConv}
              />
              <button
                type="submit"
                className="composer-send-btn"
                disabled={
                  isSending || loadingInit || !activeConv || !inputValue.trim()
                }
              >
                {isSending ? "..." : "Send"}
              </button>
            </div>
          </form>
        </main>
      </div>

      {/* Clear Conversation Confirmation Modal */}
      {confirmClearOpen && (
        <div
          className="dialog-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-chat-title"
        >
          <div className="confirm-dialog">
            <h3 id="clear-chat-title">Clear This Conversation?</h3>
            <p>
              This removes all messages and any generated report in this chat
              thread. Other saved conversations remain untouched.
            </p>
            <div className="dialog-actions">
              <button
                type="button"
                className="btn-subtle"
                onClick={() => setConfirmClearOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-electric"
                onClick={() => void handleConfirmClearConversation()}
              >
                Clear Conversation
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
