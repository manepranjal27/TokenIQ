export type AuthNamespace = "manual" | "chatbot";

export interface AuthUser {
  id: string;
  namespace: AuthNamespace;
  fullName: string;
  email: string;
  createdAt?: string;
}

const SESSION_KEYS: Record<AuthNamespace, string> = {
  manual: "tokeniq-manual-auth-session-v1",
  chatbot: "tokeniq-chatbot-auth-session-v1",
};

interface StoredAuthSession {
  token: string;
  expiresAt: string;
  user: AuthUser;
}

export function getStoredAuthToken(namespace: AuthNamespace): string | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    const raw = window.localStorage.getItem(SESSION_KEYS[namespace]);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAuthSession>;
    if (!parsed.token || !parsed.expiresAt) return null;
    if (Date.parse(parsed.expiresAt) <= Date.now()) {
      window.localStorage.removeItem(SESSION_KEYS[namespace]);
      return null;
    }
    return parsed.token;
  } catch {
    return null;
  }
}

export function getStoredAuthUser(namespace: AuthNamespace): AuthUser | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    const raw = window.localStorage.getItem(SESSION_KEYS[namespace]);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAuthSession>;
    if (!parsed.token || !parsed.user || !parsed.expiresAt) return null;
    if (Date.parse(parsed.expiresAt) <= Date.now()) {
      window.localStorage.removeItem(SESSION_KEYS[namespace]);
      return null;
    }
    if (parsed.user.namespace !== namespace) return null;
    return parsed.user;
  } catch {
    return null;
  }
}

function saveStoredAuthSession(
  namespace: AuthNamespace,
  session: StoredAuthSession,
): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    window.localStorage.setItem(SESSION_KEYS[namespace], JSON.stringify(session));
  } catch {
    // ignore storage quota errors
  }
}

export function clearStoredAuthSession(namespace: AuthNamespace): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    window.localStorage.removeItem(SESSION_KEYS[namespace]);
  } catch {
    // ignore storage errors
  }
}

async function parseAuthError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { message?: string };
    return data.message || fallback;
  } catch {
    return `${fallback} (HTTP ${res.status})`;
  }
}

export async function authSignupApi(
  namespace: AuthNamespace,
  payload: { fullName: string; email: string; password: string },
): Promise<AuthUser> {
  const res = await fetch(`/api/auth/${namespace}/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseAuthError(res, "Sign up failed."));
  }
  const data = (await res.json()) as {
    token: string;
    expiresAt: string;
    user: AuthUser;
  };
  saveStoredAuthSession(namespace, {
    token: data.token,
    expiresAt: data.expiresAt,
    user: data.user,
  });
  return data.user;
}

export async function authLoginApi(
  namespace: AuthNamespace,
  payload: { email: string; password: string },
): Promise<AuthUser> {
  const res = await fetch(`/api/auth/${namespace}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseAuthError(res, "Login failed."));
  }
  const data = (await res.json()) as {
    token: string;
    expiresAt: string;
    user: AuthUser;
  };
  saveStoredAuthSession(namespace, {
    token: data.token,
    expiresAt: data.expiresAt,
    user: data.user,
  });
  return data.user;
}

export async function authVerifySessionApi(
  namespace: AuthNamespace,
): Promise<AuthUser | null> {
  const token = getStoredAuthToken(namespace);
  if (!token) return null;

  try {
    const res = await fetch(`/api/auth/${namespace}/me`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        clearStoredAuthSession(namespace);
      }
      return null;
    }
    const data = (await res.json()) as { user?: AuthUser };
    return data.user ?? null;
  } catch {
    return getStoredAuthUser(namespace);
  }
}

export async function authLogoutApi(namespace: AuthNamespace): Promise<void> {
  const token = getStoredAuthToken(namespace);
  clearStoredAuthSession(namespace);
  if (!token) return;
  try {
    await fetch(`/api/auth/${namespace}/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // ignore network errors during logout
  }
}

export async function authForgotPasswordApi(
  namespace: AuthNamespace,
  email: string,
): Promise<string> {
  const res = await fetch(`/api/auth/${namespace}/forgot-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  const data = (await res.json().catch(() => ({}))) as { message?: string };
  if (!res.ok) {
    throw new Error(data.message || "Unable to process password reset request.");
  }
  return data.message || "Password reset request processed.";
}

export async function authResetPasswordApi(
  namespace: AuthNamespace,
  payload: { token: string; newPassword: string },
): Promise<string> {
  const res = await fetch(`/api/auth/${namespace}/reset-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as { message?: string };
  if (!res.ok) {
    throw new Error(data.message || "Unable to reset password.");
  }
  return data.message || "Password updated.";
}
