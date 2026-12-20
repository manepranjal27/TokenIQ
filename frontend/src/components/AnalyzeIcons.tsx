import type { ProviderId } from "../types/workload";

export function ProviderLogoIcon({
  providerId,
}: {
  providerId: ProviderId | "multi";
}) {
  switch (providerId) {
    case "openai":
      return (
        <svg viewBox="0 0 24 24" className="provider-svg-logo" aria-hidden="true">
          <path
            fill="currentColor"
            d="M12 2.25c1.82 0 3.43.92 4.38 2.32a4.96 4.96 0 0 1 4.1 6.89 4.97 4.97 0 0 1-2.06 6.72 4.96 4.96 0 0 1-6.42 2.86 4.96 4.96 0 0 1-6.42-2.86 4.97 4.97 0 0 1-2.06-6.72 4.96 4.96 0 0 1 4.1-6.89A5.25 5.25 0 0 1 12 2.25Zm0 3.1a2.1 2.1 0 0 0-1.95 1.32l3.87 2.24a.65.65 0 0 1 .33.56v4.47l1.82-1.05a2.11 2.11 0 0 0-1.15-3.82l-.02-.01A2.9 2.9 0 0 0 12 5.35Z"
          />
        </svg>
      );
    case "anthropic":
      return (
        <svg viewBox="0 0 24 24" className="provider-svg-logo" aria-hidden="true">
          <path
            fill="currentColor"
            d="M14.4 4h2.55L21 20h-2.5l-.85-3.6h-3.6l-.85 3.6h-2.4L14.4 4Zm1.1 5.15-1.25 5.1h2.5l-1.25-5.1ZM7.4 4h2.5l3.7 16h-2.45l-2.5-11.2L6.15 20H3.7L7.4 4Z"
          />
        </svg>
      );
    case "gemini":
      return (
        <svg viewBox="0 0 24 24" className="provider-svg-logo" aria-hidden="true">
          <path
            fill="currentColor"
            d="M12 2c.6 5.2 4.8 9.4 10 10-5.2.6-9.4 4.8-10 10-.6-5.2-4.8-9.4-10-10 5.2-.6 9.4-4.8 10-10Z"
          />
        </svg>
      );
    case "mistral":
      return (
        <svg viewBox="0 0 24 24" className="provider-svg-logo" aria-hidden="true">
          <path
            fill="currentColor"
            d="M3 5h4v4H3V5Zm14 0h4v4h-4V5ZM7 9h4v4H7V9Zm6 0h4v4h-4V9ZM3 13h4v6H3v-6Zm7 0h4v6h-4v-6Zm7 0h4v6h-4v-6Z"
          />
        </svg>
      );
    case "deepseek":
      return (
        <svg viewBox="0 0 24 24" className="provider-svg-logo" aria-hidden="true">
          <path
            fill="currentColor"
            d="M12 3a9 9 0 1 0 9 9c0-.8-.12-1.57-.34-2.3-1.45 2.15-3.93 3.55-6.71 3.55-3.58 0-6.5-2.75-6.5-6.15 0-1.44.52-2.77 1.4-3.83A8.93 8.93 0 0 1 12 3Zm2.8 3.2a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 0 1 0-2.8Z"
          />
        </svg>
      );
    case "groq":
      return (
        <svg viewBox="0 0 24 24" className="provider-svg-logo" aria-hidden="true">
          <path
            fill="currentColor"
            d="M12 3a9 9 0 1 0 8.54 11.8h-3.16A5.85 5.85 0 1 1 12 6.15c2.2 0 4.12 1.21 5.12 3.01H12v2.9h8.85c.1-.67.15-1.36.15-2.06A9 9 0 0 0 12 3Z"
          />
        </svg>
      );
    case "multi":
    default:
      return (
        <svg viewBox="0 0 24 24" className="provider-svg-logo" aria-hidden="true">
          <path
            fill="currentColor"
            d="M4 6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6Zm10 0a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2V6ZM4 16a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2Zm10-2a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2v-4Z"
          />
        </svg>
      );
  }
}

export function KpiMetricIcon({
  variant,
}: {
  variant: "current" | "optimized" | "monthly" | "annual";
}) {
  switch (variant) {
    case "current":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="2" y="5" width="20" height="14" rx="2" />
          <line x1="2" y1="10" x2="22" y2="10" />
        </svg>
      );
    case "optimized":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z" />
        </svg>
      );
    case "monthly":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="23 18 13.5 8.5 8.5 13.5 1 6" />
          <polyline points="17 18 23 18 23 12" />
        </svg>
      );
    case "annual":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 3v18h18" />
          <path d="M18 9l-5 5-4-4-3 3" />
        </svg>
      );
  }
}

export function TechniqueIcon({
  technique,
}: {
  technique: "downgrade" | "caching" | "batch" | "routing";
}) {
  switch (technique) {
    case "downgrade":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M16 3h5v5" />
          <path d="M4 20L21 3" />
          <path d="M21 16v5h-5" />
          <path d="M15 15l6 6" />
          <path d="M4 4l5 5" />
        </svg>
      );
    case "caching":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
        </svg>
      );
    case "batch":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <polyline points="12 6 12 12 16 14" />
        </svg>
      );
    case "routing":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="18" cy="18" r="3" />
          <circle cx="6" cy="6" r="3" />
          <path d="M6 21V9a9 9 0 0 0 9 9" />
          <path d="M6 9a9 9 0 0 1 9 9" />
        </svg>
      );
  }
}

export function TrophyBannerIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
      <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
      <path d="M4 22h16" />
      <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
      <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
      <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
    </svg>
  );
}
