import { type AppRoute, navigateToRoute } from "../utils/router";
import { ChatbotConversation } from "./ChatbotConversation";

import type { Workload } from "../types/workload";

interface WorkloadAssistantPageProps {
  previousRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onAnalyze?: (workloads: Workload[]) => void;
}

export function WorkloadAssistantPage({
  previousRoute,
  onNavigate,
  onAnalyze,
}: WorkloadAssistantPageProps) {
  function handleBack() {
    const target = previousRoute === "assistant" ? "home" : previousRoute;
    onNavigate(target);
    navigateToRoute(target);
  }

  return (
    <div className="assistant-fullpage-wrap">
      <div className="assistant-fullpage-bar">
        <button
          type="button"
          className="chatbot-back-btn"
          onClick={handleBack}
        >
          ← Back
        </button>
        <a
          href="#/configure"
          className="sidebar-footer-link"
          onClick={(e) => {
            e.preventDefault();
            onNavigate("configure");
            navigateToRoute("configure");
          }}
        >
          Configure Manually →
        </a>
      </div>
      <ChatbotConversation onNavigate={onNavigate} onAnalyze={onAnalyze} />
    </div>
  );
}
