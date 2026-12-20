import { useEffect, useRef, useState } from "react";
import "./App.css";
import { AboutPage } from "./components/AboutPage";
import { AuthPage } from "./components/AuthPage";
import { ChatbotWorkspacePage } from "./components/ChatbotWorkspacePage";
import { ContactPage } from "./components/ContactPage";
import { Footer } from "./components/Footer";
import { GlobalHeader } from "./components/GlobalHeader";
import { HomePage } from "./components/HomePage";
import { LegalPage } from "./components/LegalPage";
import { ReportPage } from "./components/ReportPage";
import { ResultsPage } from "./components/ResultsPage";
import { WorkloadWorkspace } from "./components/WorkloadWorkspace";
import type { Workload } from "./types/workload";
import {
  type AuthUser,
  authLogoutApi,
  authVerifySessionApi,
  getStoredAuthUser,
} from "./utils/authApi";
import {
  type AppRoute,
  navigateToRoute,
  parseRouteFromLocation,
} from "./utils/router";

export function App() {
  const [route, setRoute] = useState<AppRoute>(() => parseRouteFromLocation());
  const [manualUser, setManualUser] = useState<AuthUser | null>(() =>
    getStoredAuthUser("manual"),
  );
  const [chatbotUser, setChatbotUser] = useState<AuthUser | null>(() =>
    getStoredAuthUser("chatbot"),
  );
  // Manual workloads stay strictly in React memory; zero LocalStorage/SessionStorage.
  const [analysisWorkloads, setAnalysisWorkloads] = useState<Workload[]>([]);
  const routeRef = useRef<AppRoute>(route);

  useEffect(() => {
    routeRef.current = route;
  }, [route]);

  // Verify stored sessions independently against backend SQLite sessions
  useEffect(() => {
    let cancelled = false;
    void authVerifySessionApi("manual").then((user) => {
      if (!cancelled && user?.namespace === "manual") {
        setManualUser(user);
      } else if (!cancelled && !user) {
        setManualUser(null);
      }
    });
    void authVerifySessionApi("chatbot").then((user) => {
      if (!cancelled && user?.namespace === "chatbot") {
        setChatbotUser(user);
      } else if (!cancelled && !user) {
        setChatbotUser(null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const syncRoute = () => {
      const next = parseRouteFromLocation();
      routeRef.current = next;
      setRoute(next);
    };

    window.addEventListener("hashchange", syncRoute);
    window.addEventListener("popstate", syncRoute);
    return () => {
      window.removeEventListener("hashchange", syncRoute);
      window.removeEventListener("popstate", syncRoute);
    };
  }, []);

  function handleNavigate(nextRoute: AppRoute) {
    routeRef.current = nextRoute;
    setRoute(nextRoute);
    navigateToRoute(nextRoute);
  }

  function handleAnalyze(workloads: Workload[]) {
    if (!workloads.length) return;
    setAnalysisWorkloads(workloads);
    handleNavigate("results");
  }

  function handleManualLogout() {
    void authLogoutApi("manual");
    setManualUser(null);
    setAnalysisWorkloads([]);
    handleNavigate("home");
  }

  function handleChatbotLogout() {
    void authLogoutApi("chatbot");
    setChatbotUser(null);
    handleNavigate("chatbot-login");
  }

  // Dedicated full-screen Chatbot tab experience (completely independent from Manual portal)
  if (route === "chatbot" || route === "assistant" || route === "chatbot-login") {
    if (!chatbotUser || route === "chatbot-login") {
      return (
        <AuthPage
          namespace="chatbot"
          onAuthenticated={(user) => {
            setChatbotUser(user);
            handleNavigate("chatbot");
          }}
          onBackHome={() => handleNavigate("home")}
        />
      );
    }

    return (
      <ChatbotWorkspacePage
        user={chatbotUser}
        onLogout={handleChatbotLogout}
        onNavigateHome={() => handleNavigate("home")}
      />
    );
  }

  // Protected Manual Analysis routes
  const isProtectedManualRoute =
    route === "configure" || route === "results" || route === "report";

  return (
    <div className="tokeniq-app">
      <GlobalHeader
        currentRoute={route}
        manualUser={manualUser}
        onManualLogout={handleManualLogout}
        onNavigate={handleNavigate}
      />

      <main className="tokeniq-main">
        {route === "manual-login" || (isProtectedManualRoute && !manualUser) ? (
          <AuthPage
            namespace="manual"
            onAuthenticated={(user) => {
              setManualUser(user);
              handleNavigate("configure");
            }}
            onBackHome={() => handleNavigate("home")}
          />
        ) : route === "configure" ? (
          <WorkloadWorkspace onNavigate={handleNavigate} onAnalyze={handleAnalyze} />
        ) : route === "results" ? (
          <ResultsPage workloads={analysisWorkloads} onNavigate={handleNavigate} />
        ) : route === "report" ? (
          <ReportPage workloads={analysisWorkloads} onNavigate={handleNavigate} />
        ) : route === "about" ? (
          <AboutPage />
        ) : route === "contact" ? (
          <ContactPage />
        ) : route === "privacy" ? (
          <LegalPage mode="privacy" />
        ) : route === "terms" ? (
          <LegalPage mode="terms" />
        ) : (
          <HomePage manualUser={manualUser} onNavigate={handleNavigate} />
        )}
      </main>

      <Footer />
    </div>
  );
}

export default App;
