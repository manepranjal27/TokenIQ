import { ROUTES } from "../utils/router";

export function FloatingRobotAssistant() {
  const chatbotHref = `${typeof window !== "undefined" ? window.location.origin : ""}/${ROUTES.chatbot}`;

  return (
    <div className="frontpage-robot-dock">
      <a
        href={chatbotHref}
        target="_blank"
        rel="noopener noreferrer"
        className="robot-greeting-bubble"
        aria-label="Open TokenIQ AI Chatbot in a new tab"
      >
        <span>Hi! I&apos;m TokenIQ </span>
      </a>

      <a
        href={chatbotHref}
        target="_blank"
        rel="noopener noreferrer"
        className="robot-mascot-trigger"
        aria-label="Open TokenIQ AI Chatbot in a new browser tab"
        title="Open TokenIQ AI Chatbot in a new tab"
      >
        <svg
          viewBox="0 0 100 100"
          className="robot-3d-svg"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="robotShell" cx="35%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="65%" stopColor="#E6F0FF" />
              <stop offset="100%" stopColor="#B8CEF0" />
            </radialGradient>
            <linearGradient id="robotBlue" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#3478F6" />
              <stop offset="100%" stopColor="#42D9E8" />
            </linearGradient>
            <linearGradient id="robotVisor" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#0C172B" />
              <stop offset="100%" stopColor="#16294A" />
            </linearGradient>
          </defs>

          <ellipse
            cx="50"
            cy="91"
            rx="22"
            ry="4.5"
            fill="rgba(5, 10, 22, 0.45)"
          />

          <line
            x1="50"
            y1="11"
            x2="50"
            y2="21"
            stroke="#3478F6"
            strokeWidth="3.4"
            strokeLinecap="round"
          />
          <circle cx="50" cy="9" r="5" fill="url(#robotBlue)" />
          <circle cx="48.5" cy="7.5" r="1.5" fill="#FFFFFF" opacity="0.9" />

          <rect x="14" y="34" width="7" height="17" rx="3.5" fill="#3478F6" />
          <rect x="79" y="34" width="7" height="17" rx="3.5" fill="#3478F6" />

          <rect
            x="27"
            y="60"
            width="46"
            height="24"
            rx="12"
            fill="url(#robotShell)"
            stroke="#9BB8E8"
            strokeWidth="1.1"
          />
          <circle cx="50" cy="72" r="6" fill="url(#robotBlue)" />
          <circle cx="50" cy="72" r="2.2" fill="#FFFFFF" />

          <path
            d="M 26 65 C 18 67, 17 76, 25 78"
            fill="none"
            stroke="#EAF1FC"
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          <path
            d="M 74 65 C 82 67, 83 76, 75 78"
            fill="none"
            stroke="#EAF1FC"
            strokeWidth="5.5"
            strokeLinecap="round"
          />

          <rect
            x="19"
            y="20"
            width="62"
            height="42"
            rx="18"
            fill="url(#robotShell)"
            stroke="#9BB8E8"
            strokeWidth="1.1"
          />

          <rect
            x="26"
            y="27"
            width="48"
            height="27"
            rx="11"
            fill="url(#robotVisor)"
          />

          <circle cx="40" cy="39" r="4.2" fill="#42D9E8" />
          <circle cx="38.8" cy="37.6" r="1.3" fill="#FFFFFF" />
          <circle cx="60" cy="39" r="4.2" fill="#42D9E8" />
          <circle cx="58.8" cy="37.6" r="1.3" fill="#FFFFFF" />
          <path
            d="M 43 45.5 Q 50 50.5 57 45.5"
            fill="none"
            stroke="#42D9E8"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
        </svg>
      </a>
    </div>
  );
}
