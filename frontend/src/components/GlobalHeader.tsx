import { useEffect, useState } from "react";
import type { AuthUser } from "../utils/authApi";
import { type AppRoute, navigateToRoute, ROUTES } from "../utils/router";
import { TokenIQLogo } from "./TokenIQLogo";

interface GlobalHeaderProps {
  currentRoute: AppRoute;
  manualUser: AuthUser | null;
  onManualLogout: () => void;
  onNavigate: (route: AppRoute) => void;
}

const NAV_ITEMS: ReadonlyArray<{ route: AppRoute; label: string }> = [
  { route: "home", label: "Home" },
  { route: "about", label: "About" },
  { route: "contact", label: "Contact" },
];

export function GlobalHeader({
  currentRoute,
  manualUser,
  onManualLogout,
  onNavigate,
}: GlobalHeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  function handleNav(
    e: React.MouseEvent<HTMLAnchorElement>,
    route: AppRoute,
  ) {
    e.preventDefault();
    setMobileMenuOpen(false);
    onNavigate(route);
    navigateToRoute(route);
  }

  const isMinimalLanding = currentRoute === "home";

  return (
    <header
      className={`global-header ${isMinimalLanding ? "global-header-landing" : ""}`}
    >
      <div className="global-header-inner">
        <a
          href={ROUTES.home}
          className="global-brand-link"
          aria-label="TokenIQ Home"
          onClick={(e) => handleNav(e, "home")}
        >
          <TokenIQLogo size="header" />
        </a>

        <nav className="global-nav-desktop" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const isActive = currentRoute === item.route;
            return (
              <a
                key={item.route}
                href={ROUTES[item.route]}
                className={`global-nav-link ${isActive ? "is-active" : ""}`}
                aria-current={isActive ? "page" : undefined}
                onClick={(e) => handleNav(e, item.route)}
              >
                {item.label}
              </a>
            );
          })}

          {manualUser && (
            <div className="header-auth-pill" aria-label="Manual Analysis session">
              <span className="header-user-name" title={manualUser.email}>
                {manualUser.fullName}
              </span>
              <button
                type="button"
                className="header-logout-btn"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onManualLogout();
                }}
              >
                Logout
              </button>
            </div>
          )}
        </nav>

        <button
          type="button"
          className="global-mobile-toggle"
          aria-expanded={mobileMenuOpen}
          aria-controls="global-mobile-menu"
          aria-label={
            mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"
          }
          onClick={() => setMobileMenuOpen((prev) => !prev)}
        >
          {mobileMenuOpen ? "✕" : "☰"}
        </button>
      </div>

      {mobileMenuOpen && (
        <nav
          id="global-mobile-menu"
          className="global-mobile-menu"
          aria-label="Mobile navigation"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = currentRoute === item.route;
            return (
              <a
                key={item.route}
                href={ROUTES[item.route]}
                className={`global-mobile-link ${isActive ? "is-active" : ""}`}
                aria-current={isActive ? "page" : undefined}
                onClick={(e) => handleNav(e, item.route)}
              >
                {item.label}
              </a>
            );
          })}

          {manualUser && (
            <button
              type="button"
              className="global-mobile-logout-btn"
              onClick={() => {
                setMobileMenuOpen(false);
                onManualLogout();
              }}
            >
              Logout ({manualUser.fullName})
            </button>
          )}
        </nav>
      )}
    </header>
  );
}
