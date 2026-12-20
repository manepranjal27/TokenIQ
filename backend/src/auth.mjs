import crypto from "node:crypto";
import { getDb } from "./db.mjs";

const EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const SESSION_TTL_DAYS = 7;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (typeof storedHash !== "string" || !storedHash.startsWith("scrypt$")) {
    return false;
  }
  const parts = storedHash.split("$");
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, "hex");
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function validateAuthInput({ fullName, email, password }, isSignup = false) {
  const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  const cleanPass = typeof password === "string" ? password : "";
  const cleanName = typeof fullName === "string" ? fullName.trim() : "";

  if (isSignup && (!cleanName || cleanName.length < 2)) {
    return { valid: false, error: "Full Name is required (at least 2 characters)." };
  }
  if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
    return { valid: false, error: "Please enter a valid email address." };
  }
  if (!cleanPass || cleanPass.length < 8) {
    return {
      valid: false,
      error: "Password must be at least 8 characters long.",
    };
  }

  return {
    valid: true,
    fullName: cleanName,
    email: cleanEmail,
    password: cleanPass,
  };
}

function issueSessionToken(userId, namespace, dbInstance) {
  const token = crypto.randomBytes(32).toString("hex");
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString();

  dbInstance
    .prepare(
      `INSERT INTO auth_sessions (token, user_id, namespace, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(token, userId, namespace, expiresAt, now.toISOString());

  return { token, expiresAt };
}

export function registerUser(
  { namespace, fullName, email, password },
  dbInstance = getDb(),
) {
  if (namespace !== "manual" && namespace !== "chatbot") {
    return { ok: false, statusCode: 400, error: "Invalid auth namespace." };
  }

  const check = validateAuthInput({ fullName, email, password }, true);
  if (!check.valid) {
    return { ok: false, statusCode: 400, error: check.error };
  }

  const existing = dbInstance
    .prepare("SELECT id FROM users WHERE namespace = ? AND email = ?")
    .get(namespace, check.email);

  if (existing) {
    return {
      ok: false,
      statusCode: 409,
      error: `An account with ${check.email} already exists for ${
        namespace === "manual" ? "Manual Analysis" : "TokenIQ Chatbot"
      }. Please sign in instead.`,
    };
  }

  const userId = `USR-${namespace.toUpperCase()}-${crypto.randomUUID()}`;
  const passwordHash = hashPassword(check.password);
  const now = new Date().toISOString();

  dbInstance
    .prepare(
      `INSERT INTO users (id, namespace, full_name, email, password_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(userId, namespace, check.fullName, check.email, passwordHash, now);

  const session = issueSessionToken(userId, namespace, dbInstance);

  return {
    ok: true,
    token: session.token,
    expiresAt: session.expiresAt,
    user: {
      id: userId,
      namespace,
      fullName: check.fullName,
      email: check.email,
      createdAt: now,
    },
  };
}

export function loginUser(
  { namespace, email, password },
  dbInstance = getDb(),
) {
  if (namespace !== "manual" && namespace !== "chatbot") {
    return { ok: false, statusCode: 400, error: "Invalid auth namespace." };
  }

  const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  const cleanPass = typeof password === "string" ? password : "";
  if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail) || !cleanPass) {
    return {
      ok: false,
      statusCode: 400,
      error: "Valid email address and password are required.",
    };
  }

  const user = dbInstance
    .prepare("SELECT * FROM users WHERE namespace = ? AND email = ?")
    .get(namespace, cleanEmail);

  if (!user || !verifyPassword(cleanPass, user.password_hash)) {
    return {
      ok: false,
      statusCode: 401,
      error: `Invalid ${
        namespace === "manual" ? "Manual Analysis" : "Chatbot"
      } email or password.`,
    };
  }

  const session = issueSessionToken(user.id, namespace, dbInstance);

  return {
    ok: true,
    token: session.token,
    expiresAt: session.expiresAt,
    user: {
      id: user.id,
      namespace,
      fullName: user.full_name,
      email: user.email,
      createdAt: user.created_at,
    },
  };
}

export function extractBearerToken(req) {
  const header = req.headers?.authorization || req.headers?.Authorization || "";
  if (typeof header !== "string") return "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : "";
}

export function authenticateSession(
  token,
  expectedNamespace,
  dbInstance = getDb(),
) {
  if (!token || typeof token !== "string") {
    return { authenticated: false, statusCode: 401, error: "Authentication required." };
  }

  const row = dbInstance
    .prepare(
      `SELECT s.token, s.namespace, s.expires_at, u.id, u.full_name, u.email, u.created_at
       FROM auth_sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`,
    )
    .get(token.trim());

  if (!row) {
    return { authenticated: false, statusCode: 401, error: "Session not found or expired." };
  }

  if (row.namespace !== expectedNamespace) {
    return {
      authenticated: false,
      statusCode: 403,
      error: `Cross-system access denied: ${row.namespace} credentials cannot access ${expectedNamespace} endpoints.`,
    };
  }

  if (Date.parse(row.expires_at) <= Date.now()) {
    dbInstance.prepare("DELETE FROM auth_sessions WHERE token = ?").run(token.trim());
    return { authenticated: false, statusCode: 401, error: "Session expired. Please sign in again." };
  }

  return {
    authenticated: true,
    user: {
      id: row.id,
      namespace: row.namespace,
      fullName: row.full_name,
      email: row.email,
      createdAt: row.created_at,
    },
  };
}

export function logoutSession(token, dbInstance = getDb()) {
  if (!token || typeof token !== "string") return { ok: true };
  dbInstance.prepare("DELETE FROM auth_sessions WHERE token = ?").run(token.trim());
  return { ok: true };
}

export function createPasswordResetToken(
  { namespace, email },
  dbInstance = getDb(),
) {
  const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!EMAIL_REGEX.test(cleanEmail)) {
    return { ok: false, statusCode: 400, error: "Please enter a valid email address." };
  }

  const user = dbInstance
    .prepare("SELECT id, full_name, email FROM users WHERE namespace = ? AND email = ?")
    .get(namespace, cleanEmail);

  if (!user) {
    return { ok: true, userFound: false, token: null };
  }

  const token = crypto.randomBytes(24).toString("hex");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 60 * 1000).toISOString();

  dbInstance
    .prepare(
      `INSERT INTO password_resets (token, user_id, namespace, expires_at, used, created_at)
       VALUES (?, ?, ?, ?, 0, ?)`,
    )
    .run(token, user.id, namespace, expiresAt, now.toISOString());

  return { ok: true, userFound: true, user, token, expiresAt };
}

export function resetPasswordWithToken(
  { namespace, token, newPassword },
  dbInstance = getDb(),
) {
  if (!token || typeof token !== "string") {
    return { ok: false, statusCode: 400, error: "Reset token is required." };
  }
  if (typeof newPassword !== "string" || newPassword.length < 8) {
    return { ok: false, statusCode: 400, error: "New password must be at least 8 characters." };
  }

  const row = dbInstance
    .prepare("SELECT * FROM password_resets WHERE token = ? AND namespace = ?")
    .get(token.trim(), namespace);

  if (!row || row.used || Date.parse(row.expires_at) <= Date.now()) {
    return { ok: false, statusCode: 400, error: "Password reset link is invalid or expired." };
  }

  const newHash = hashPassword(newPassword);
  dbInstance.exec("BEGIN");
  try {
    dbInstance
      .prepare("UPDATE users SET password_hash = ? WHERE id = ?")
      .run(newHash, row.user_id);
    dbInstance
      .prepare("UPDATE password_resets SET used = 1 WHERE token = ?")
      .run(token.trim());
    dbInstance
      .prepare("DELETE FROM auth_sessions WHERE user_id = ?")
      .run(row.user_id);
    dbInstance.exec("COMMIT");
    return { ok: true };
  } catch (err) {
    dbInstance.exec("ROLLBACK");
    throw err;
  }
}
