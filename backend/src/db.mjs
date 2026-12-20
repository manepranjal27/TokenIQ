import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_DB_PATH = path.resolve(__dirname, "../data/tokeniq.db");

function openDatabase(dbPath = process.env.TOKENIQ_DB_PATH || DEFAULT_DB_PATH) {
  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS workload_sessions (
      session_id TEXT PRIMARY KEY,
      source TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS workloads (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      position INTEGER NOT NULL,
      name TEXT,
      provider TEXT NOT NULL,
      model TEXT NOT NULL,
      requests_per_month INTEGER NOT NULL,
      average_input_tokens INTEGER NOT NULL,
      average_output_tokens INTEGER NOT NULL,
      task_type TEXT NOT NULL,
      quality_requirement TEXT NOT NULL,
      repeated_prefix_percentage REAL NOT NULL,
      batch_percentage REAL NOT NULL,
      source TEXT,
      FOREIGN KEY (session_id) REFERENCES workload_sessions(session_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS reports (
      report_id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      idempotency_key TEXT UNIQUE,
      owner_token TEXT NOT NULL,
      full_name TEXT NOT NULL,
      mobile_number TEXT NOT NULL,
      email TEXT NOT NULL,
      company_name TEXT,
      workloads_json TEXT NOT NULL,
      analysis_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (session_id) REFERENCES workload_sessions(session_id)
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      namespace TEXT NOT NULL CHECK (namespace IN ('manual', 'chatbot')),
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE (namespace, email)
    );

    CREATE TABLE IF NOT EXISTS auth_sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      namespace TEXT NOT NULL CHECK (namespace IN ('manual', 'chatbot')),
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      namespace TEXT NOT NULL CHECK (namespace IN ('manual', 'chatbot')),
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS chatbot_conversations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      drafts_json TEXT NOT NULL DEFAULT '[]',
      report_json TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS chatbot_messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      position INTEGER NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      source_mode TEXT,
      quick_replies_json TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (conversation_id) REFERENCES chatbot_conversations(id) ON DELETE CASCADE
    );
  `);
  return db;
}

let singletonDb = null;

export function getDb(customPath) {
  if (customPath) {
    return openDatabase(customPath);
  }
  if (!singletonDb) {
    singletonDb = openDatabase();
  }
  return singletonDb;
}

export function generateSessionId() {
  return `SES-${crypto.randomUUID()}`;
}

export function generateReportId() {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const suffix = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `RPT-${stamp}-${suffix}`;
}

function mapWorkloadRow(row) {
  return {
    id: row.id,
    ...(row.name ? { name: row.name } : {}),
    provider: row.provider,
    model: row.model,
    requestsPerMonth: row.requests_per_month,
    averageInputTokens: row.average_input_tokens,
    averageOutputTokens: row.average_output_tokens,
    taskType: row.task_type,
    qualityRequirement: row.quality_requirement,
    repeatedPrefixPercentage: row.repeated_prefix_percentage,
    batchPercentage: row.batch_percentage,
    ...(row.source ? { source: row.source } : {}),
  };
}

export function saveWorkloadSession(
  { sessionId, workloads, source = "manual" },
  dbInstance = getDb(),
) {
  const safeSessionId =
    typeof sessionId === "string" && sessionId.trim()
      ? sessionId.trim()
      : generateSessionId();
  const now = new Date().toISOString();

  const existing = dbInstance
    .prepare("SELECT session_id, created_at FROM workload_sessions WHERE session_id = ?")
    .get(safeSessionId);

  const createdAt = existing ? existing.created_at : now;

  dbInstance.exec("BEGIN");
  try {
    dbInstance
      .prepare(
        `INSERT INTO workload_sessions (session_id, source, created_at, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(session_id) DO UPDATE SET
           source = excluded.source,
           updated_at = excluded.updated_at`,
      )
      .run(safeSessionId, source, createdAt, now);

    dbInstance
      .prepare("DELETE FROM workloads WHERE session_id = ?")
      .run(safeSessionId);

    const insertWorkload = dbInstance.prepare(
      `INSERT INTO workloads (
        id, session_id, position, name, provider, model,
        requests_per_month, average_input_tokens, average_output_tokens,
        task_type, quality_requirement, repeated_prefix_percentage, batch_percentage, source
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    const seenIds = new Set();
    const savedWorkloads = workloads.map((w, idx) => {
      let safeWorkloadId =
        typeof w.id === "string" && w.id.trim()
          ? `${safeSessionId}::${w.id.trim()}`
          : `${safeSessionId}::wl-${idx + 1}-${crypto.randomBytes(3).toString("hex")}`;
      while (seenIds.has(safeWorkloadId)) {
        safeWorkloadId = `${safeSessionId}::wl-${idx + 1}-${crypto.randomBytes(3).toString("hex")}`;
      }
      seenIds.add(safeWorkloadId);

      const originalClientId =
        typeof w.id === "string" && w.id.trim()
          ? w.id.trim()
          : `wl-${idx + 1}`;

      insertWorkload.run(
        safeWorkloadId,
        safeSessionId,
        idx,
        w.name ? String(w.name).trim() : null,
        w.provider,
        w.model,
        Math.round(w.requestsPerMonth),
        Math.round(w.averageInputTokens),
        Math.round(w.averageOutputTokens),
        w.taskType,
        w.qualityRequirement,
        Number(w.repeatedPrefixPercentage),
        Number(w.batchPercentage),
        w.source || source,
      );

      return {
        ...w,
        id: originalClientId,
        ...(w.name ? { name: String(w.name).trim() } : {}),
        source: w.source || source,
      };
    });

    dbInstance.exec("COMMIT");

    return {
      sessionId: safeSessionId,
      source,
      createdAt,
      updatedAt: now,
      workloads: savedWorkloads,
    };
  } catch (err) {
    dbInstance.exec("ROLLBACK");
    throw err;
  }
}

export function getWorkloadSession(sessionId, dbInstance = getDb()) {
  if (!sessionId || typeof sessionId !== "string") return null;

  const session = dbInstance
    .prepare("SELECT session_id, source, created_at, updated_at FROM workload_sessions WHERE session_id = ?")
    .get(sessionId.trim());
  if (!session) return null;

  const rows = dbInstance
    .prepare("SELECT * FROM workloads WHERE session_id = ? ORDER BY position ASC")
    .all(session.session_id);

  return {
    sessionId: session.session_id,
    source: session.source,
    createdAt: session.created_at,
    updatedAt: session.updated_at,
    workloads: rows.map((r) => {
      const mapped = mapWorkloadRow(r);
      const splitPrefix = `${session.session_id}::`;
      return {
        ...mapped,
        id: mapped.id.startsWith(splitPrefix)
          ? mapped.id.slice(splitPrefix.length)
          : mapped.id,
      };
    }),
  };
}

function maskEmail(email) {
  const parts = String(email || "").split("@");
  if (parts.length !== 2) return "***";
  const [local, domain] = parts;
  const visible = local.slice(0, 1);
  return `${visible}***@${domain}`;
}

function maskMobile(mobile) {
  const clean = String(mobile || "").trim();
  if (clean.length <= 4) return "****";
  return `${"*".repeat(Math.max(4, clean.length - 4))}${clean.slice(-4)}`;
}

export function formatReportRecord(row, { includeFullContact = false } = {}) {
  if (!row) return null;
  const workloads = JSON.parse(row.workloads_json);
  const analysis = JSON.parse(row.analysis_json);

  const contact = includeFullContact
    ? {
        fullName: row.full_name,
        mobileNumber: row.mobile_number,
        email: row.email,
        companyName: row.company_name || "",
      }
    : {
        fullName: row.full_name,
        mobileNumber: maskMobile(row.mobile_number),
        email: maskEmail(row.email),
        companyName: row.company_name || "",
      };

  return {
    reportId: row.report_id,
    sessionId: row.session_id,
    createdAt: row.created_at,
    isOwnerView: includeFullContact,
    contact,
    workloads,
    analysis,
  };
}

export function createOrReuseReport(
  { sessionId, idempotencyKey, contact, workloads, analysis },
  dbInstance = getDb(),
) {
  if (idempotencyKey) {
    const existingByKey = dbInstance
      .prepare("SELECT * FROM reports WHERE idempotency_key = ?")
      .get(idempotencyKey);
    if (existingByKey) {
      return {
        duplicatePrevented: true,
        ownerToken: existingByKey.owner_token,
        report: formatReportRecord(existingByKey, { includeFullContact: true }),
      };
    }
  }

  let safeSessionId =
    typeof sessionId === "string" && sessionId.trim()
      ? sessionId.trim()
      : "";

  if (!safeSessionId || !getWorkloadSession(safeSessionId, dbInstance)) {
    const createdSession = saveWorkloadSession(
      { sessionId: safeSessionId || undefined, workloads, source: "manual" },
      dbInstance,
    );
    safeSessionId = createdSession.sessionId;
  }

  const reportId = generateReportId();
  const ownerToken = crypto.randomBytes(16).toString("hex");
  const now = new Date().toISOString();

  dbInstance
    .prepare(
      `INSERT INTO reports (
        report_id, session_id, idempotency_key, owner_token,
        full_name, mobile_number, email, company_name,
        workloads_json, analysis_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      reportId,
      safeSessionId,
      idempotencyKey || null,
      ownerToken,
      contact.fullName.trim(),
      contact.mobileNumber.trim(),
      contact.email.trim(),
      contact.companyName ? contact.companyName.trim() : "",
      JSON.stringify(workloads),
      JSON.stringify(analysis),
      now,
    );

  const inserted = dbInstance
    .prepare("SELECT * FROM reports WHERE report_id = ?")
    .get(reportId);

  return {
    duplicatePrevented: false,
    ownerToken,
    report: formatReportRecord(inserted, { includeFullContact: true }),
  };
}

export function getReportById(reportId, ownerToken, dbInstance = getDb()) {
  if (!reportId || typeof reportId !== "string") return null;
  const row = dbInstance
    .prepare("SELECT * FROM reports WHERE report_id = ?")
    .get(reportId.trim());
  if (!row) return null;

  const isOwner = Boolean(ownerToken && ownerToken === row.owner_token);
  return formatReportRecord(row, { includeFullContact: isOwner });
}
