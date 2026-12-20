export type AppRoute =
  | "home"
  | "manual-login"
  | "configure"
  | "chatbot-login"
  | "chatbot"
  | "assistant"
  | "results"
  | "report"
  | "about"
  | "contact"
  | "privacy"
  | "terms";

export const ROUTES: Record<AppRoute, string> = {
  home: "#/",
  "manual-login": "#/login",
  configure: "#/configure",
  "chatbot-login": "#/chatbot-login",
  chatbot: "#/chatbot",
  assistant: "#/chatbot",
  results: "#/analyze",
  report: "#/report",
  about: "#/about",
  contact: "#/contact",
  privacy: "#/privacy",
  terms: "#/terms",
};

export function parseReportIdFromLocation(): string | null {
  if (typeof window === "undefined") return null;
  const hash = window.location.hash || "";
  const match = hash.match(/^#\/report\/([^/?#]+)/);
  if (match && match[1]) {
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return match[1];
    }
  }
  const urlParams = new URLSearchParams(window.location.search);
  return urlParams.get("report");
}

export function parseRouteFromLocation(): AppRoute {
  if (typeof window === "undefined") return "home";

  const { hash, pathname } = window.location;
  if (hash.startsWith("#/chatbot-login") || pathname === "/chatbot-login") {
    return "chatbot-login";
  }
  if (
    hash.startsWith("#/chatbot") ||
    hash.startsWith("#/assistant") ||
    pathname === "/chatbot" ||
    pathname === "/assistant"
  ) {
    return "chatbot";
  }
  if (hash.startsWith("#/login") || pathname === "/login") {
    return "manual-login";
  }
  if (
    hash.startsWith("#/configure") ||
    hash.startsWith("#/workloads") ||
    hash === "#builder" ||
    pathname === "/configure" ||
    pathname === "/workloads"
  ) {
    return "configure";
  }
  if (
    hash.startsWith("#/analyze") ||
    hash.startsWith("#/results") ||
    pathname === "/analyze" ||
    pathname === "/results"
  ) {
    return "results";
  }
  if (hash.startsWith("#/report") || pathname.startsWith("/report")) {
    return "report";
  }
  if (hash.startsWith("#/about") || pathname === "/about") {
    return "about";
  }
  if (hash.startsWith("#/contact") || pathname === "/contact") {
    return "contact";
  }
  if (hash.startsWith("#/privacy") || pathname === "/privacy") {
    return "privacy";
  }
  if (hash.startsWith("#/terms") || pathname === "/terms") {
    return "terms";
  }

  return "home";
}

export function navigateToRoute(route: AppRoute, param?: string): void {
  if (typeof window === "undefined") return;

  const targetHash =
    route === "report" && param
      ? `#/report/${encodeURIComponent(param)}`
      : ROUTES[route];
  if (window.location.hash !== targetHash) {
    window.location.hash = targetHash;
  }
  window.scrollTo({ top: 0, behavior: "auto" });
}
