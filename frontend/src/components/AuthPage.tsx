import { useState } from "react";
import {
  type AuthNamespace,
  type AuthUser,
  authForgotPasswordApi,
  authLoginApi,
  authResetPasswordApi,
  authSignupApi,
} from "../utils/authApi";
import { TokenIQLogo } from "./TokenIQLogo";

interface AuthPageProps {
  namespace: AuthNamespace;
  onAuthenticated: (user: AuthUser) => void;
  onBackHome?: () => void;
}

type AuthMode = "login" | "signup" | "forgot" | "reset";

const EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

export function AuthPage({
  namespace,
  onAuthenticated,
  onBackHome,
}: AuthPageProps) {
  const [mode, setMode] = useState<AuthMode>("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isChatbot = namespace === "chatbot";

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);

    const trimmedEmail = email.trim();
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    if (mode === "forgot") {
      setLoading(true);
      try {
        const msg = await authForgotPasswordApi(namespace, trimmedEmail);
        setInfoMsg(msg);
        setMode("reset");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Reset request failed.");
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === "reset") {
      if (!resetToken.trim()) {
        setError("Reset token is required.");
        return;
      }
      if (password.length < 8) {
        setError("New password must be at least 8 characters long.");
        return;
      }
      setLoading(true);
      try {
        const msg = await authResetPasswordApi(namespace, {
          token: resetToken.trim(),
          newPassword: password,
        });
        setInfoMsg(msg);
        setPassword("");
        setMode("login");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Password reset failed.");
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === "signup" && fullName.trim().length < 2) {
      setError("Full Name is required (at least 2 characters).");
      return;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    setLoading(true);
    try {
      const user =
        mode === "signup"
          ? await authSignupApi(namespace, {
              fullName: fullName.trim(),
              email: trimmedEmail,
              password,
            })
          : await authLoginApi(namespace, {
              email: trimmedEmail,
              password,
            });
      onAuthenticated(user);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : mode === "signup"
            ? "Account creation failed."
            : "Invalid credentials.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={`page-shell auth-page-shell ${isChatbot ? "auth-chatbot-full" : ""}`}>
      <div className="auth-card-container">
        <div className="auth-card">
          <div className="auth-card-header">
            <div className="auth-brand-row">
              <TokenIQLogo size="header" />
              <span
                className={`auth-namespace-pill ${
                  isChatbot ? "ns-chatbot" : "ns-manual"
                }`}
              >
                {isChatbot ? "CHATBOT PORTAL" : "MANUAL PORTAL"}
              </span>
            </div>

            <h1>Welcome to TokenIQ</h1>
          </div>

          {(mode === "login" || mode === "signup") && (
            <div className="auth-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "login"}
                className={`auth-tab ${mode === "login" ? "active" : ""}`}
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
              >
                Log In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "signup"}
                className={`auth-tab ${mode === "signup" ? "active" : ""}`}
                onClick={() => {
                  setMode("signup");
                  setError(null);
                }}
              >
                Sign Up
              </button>
            </div>
          )}

          {error && (
            <div className="error-summary-banner" role="alert">
              {error}
            </div>
          )}

          {infoMsg && (
            <div className="success-summary-banner" role="status">
              {infoMsg}
            </div>
          )}

          <form
            onSubmit={(e) => void handleSubmit(e)}
            noValidate
            className="contact-form"
          >
            {mode === "signup" && (
              <div className="field-group">
                <label htmlFor={`auth-${namespace}-name`}>Full Name *</label>
                <input
                  id={`auth-${namespace}-name`}
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  required
                />
              </div>
            )}

            <div className="field-group">
              <label htmlFor={`auth-${namespace}-email`}>Email Address *</label>
              <input
                id={`auth-${namespace}-email`}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                required
              />
            </div>

            {mode === "reset" && (
              <div className="field-group">
                <label htmlFor={`auth-${namespace}-token`}>Reset Code *</label>
                <input
                  id={`auth-${namespace}-token`}
                  type="text"
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  placeholder="Paste the reset code from your email"
                  required
                />
              </div>
            )}

            {mode !== "forgot" && (
              <div className="field-group">
                <label htmlFor={`auth-${namespace}-password`}>
                  {mode === "reset" ? "New Password *" : "Password * (min 8 chars)"}
                </label>
                <div className="auth-password-wrap">
                  <input
                    id={`auth-${namespace}-password`}
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    required
                  />
                  <button
                    type="button"
                    className="auth-show-pass-btn"
                    onClick={() => setShowPassword((prev) => !prev)}
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              className="btn-electric auth-submit-btn"
              disabled={loading}
            >
              {loading
                ? "Please wait..."
                : mode === "login"
                  ? `Log In to ${isChatbot ? "Chatbot" : "Manual Portal"}`
                  : mode === "signup"
                    ? `Create ${isChatbot ? "Chatbot" : "Manual"} Account`
                    : mode === "forgot"
                      ? "Send Reset Code"
                      : "Update Password"}
            </button>
          </form>

          <div className="auth-footer-links">
            {mode === "login" && (
              <button
                type="button"
                className="auth-link-btn"
                onClick={() => {
                  setMode("forgot");
                  setError(null);
                  setInfoMsg(null);
                }}
              >
                Forgot password?
              </button>
            )}
            {(mode === "forgot" || mode === "reset") && (
              <button
                type="button"
                className="auth-link-btn"
                onClick={() => {
                  setMode("login");
                  setError(null);
                  setInfoMsg(null);
                }}
              >
                ← Back to Log In
              </button>
            )}
            {onBackHome && (
              <button
                type="button"
                className="auth-link-btn"
                onClick={onBackHome}
              >
                ← Back to Home
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
