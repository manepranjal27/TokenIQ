import { type AuthUser } from "../utils/authApi";
import { type AppRoute, navigateToRoute } from "../utils/router";
import { FloatingRobotAssistant } from "./FloatingRobotAssistant";
import { TokenIQLogo } from "./TokenIQLogo";

interface HomePageProps {
  manualUser: AuthUser | null;
  onNavigate: (route: AppRoute) => void;
}

export function HomePage({ manualUser, onNavigate }: HomePageProps) {
  function handleGetStarted() {
    const target: AppRoute = manualUser ? "configure" : "manual-login";
    onNavigate(target);
    navigateToRoute(target);
  }

  return (
    <section className="hero-page" aria-labelledby="hero-brand-heading">
      {/* Full-screen Autoplay Muted Loop Uploaded Background Video (object-fit: cover) */}
      <div className="video-bg-layer" aria-hidden="true">
        <div className="video-static-fallback" />
        <video
          className="video-bg-element"
          src="/hero-bg.mp4"
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
        />
        <div className="video-navy-overlay" />
      </div>

      {/* Center Hero: TokenIQ Branding + Prominent Get Started -> Manual Login / Configure */}
      <div className="hero-center-content">
        <span className="hero-eyebrow-pill">AI COST OPTIMIZATION PLATFORM</span>

        <h1 id="hero-brand-heading" className="hero-logo-heading">
          <TokenIQLogo size="hero" />
        </h1>

        <div className="hero-cta-wrap">
          <button
            type="button"
            className="hero-start-btn"
            onClick={handleGetStarted}
          >
            <span>Get Started</span>
            <span className="hero-btn-arrow" aria-hidden="true">
              →
            </span>
          </button>
        </div>
      </div>

      {/* Floating 3D AI Robot Mascot — Opens Independent Chatbot Portal in a NEW Browser Tab */}
      <FloatingRobotAssistant />
    </section>
  );
}

export default HomePage;
