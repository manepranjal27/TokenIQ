import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getConfiguredAiStatus, runAiExtraction } from "./aiExtractor.mjs";
import {
  authenticateSession,
  createPasswordResetToken,
  extractBearerToken,
  loginUser,
  logoutSession,
  registerUser,
  resetPasswordWithToken,
} from "./auth.mjs";
import {
  clearChatbotConversation,
  createChatbotConversation,
  deleteChatbotConversation,
  generateReportForChatbotConversation,
  getChatbotConversation,
  listChatbotConversations,
  processChatbotMessage,
} from "./chatbotService.mjs";
import {
  analyzeWorkloadsOnServer,
  validateWorkloadArray,
} from "./costEngineServer.mjs";
import {
  createOrReuseReport,
  getDb,
  getReportById,
  getWorkloadSession,
  saveWorkloadSession,
} from "./db.mjs";
import {
  deliverPlainTextEmail,
  deliverReportPdfByEmail,
  getConfiguredEmailTransportStatus,
} from "./emailService.mjs";
import { discoverModelsAcrossProviders } from "./modelDiscovery.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ENV_PATH = path.resolve(__dirname, "../.env");

if (fs.existsSync(ENV_PATH) && typeof process.loadEnvFile === "function") {
  try {
    process.loadEnvFile(ENV_PATH);
  } catch {
    // Ignore malformed .env entries; process.env remains intact
  }
}

const PORT = Number(process.env.PORT || 8787);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function setCorsHeaders(req, res) {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Report-Owner");
}

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 2_000_000) {
        reject(new Error("Request payload too large."));
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error("Invalid JSON request body."));
      }
    });
    req.on("error", reject);
  });
}

function validateContact(raw) {
  if (!raw || typeof raw !== "object") {
    return { valid: false, error: "Contact information is required." };
  }
  const fullName = typeof raw.fullName === "string" ? raw.fullName.trim() : "";
  const mobileNumber =
    typeof raw.mobileNumber === "string" ? raw.mobileNumber.trim() : "";
  const email = typeof raw.email === "string" ? raw.email.trim() : "";
  const companyName =
    typeof raw.companyName === "string" ? raw.companyName.trim() : "";

  if (!fullName || fullName.length < 2) {
    return { valid: false, error: "Full Name is required." };
  }

  const digits = mobileNumber.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15 || !/^[+\d\s\-()]+$/.test(mobileNumber)) {
    return {
      valid: false,
      error: "Please enter a valid mobile number (7–15 digits).",
    };
  }

  if (!EMAIL_REGEX.test(email)) {
    return { valid: false, error: "Please enter a valid email address." };
  }

  return {
    valid: true,
    contact: { fullName, mobileNumber, email, companyName },
  };
}

export async function handleApiRequest(req, res, dbInstance = getDb()) {
  if (typeof res.setHeader === "function") {
    setCorsHeaders(req, res);
  }

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(
    req.url || "/",
    `http://${req.headers.host || "localhost"}`,
  );

  // Health & Public Model Discovery
  if (req.method === "GET" && url.pathname === "/api/health") {
    return sendJson(res, 200, { ok: true, service: "tokeniq-backend" });
  }

  if (req.method === "GET" && url.pathname === "/api/models/discover") {
    try {
      const discovery = await discoverModelsAcrossProviders();
      return sendJson(res, 200, discovery);
    } catch (err) {
      return sendJson(res, 500, {
        ok: false,
        message: err instanceof Error ? err.message : "Model discovery failed.",
      });
    }
  }

  // Independent Authentication Endpoints (/api/auth/manual/* and /api/auth/chatbot/*)
  const authMatch = url.pathname.match(
    /^\/api\/auth\/(manual|chatbot)\/(signup|login|logout|me|forgot-password|reset-password)$/,
  );
  if (authMatch) {
    const namespace = authMatch[1];
    const action = authMatch[2];

    if (req.method === "GET" && action === "me") {
      const token = extractBearerToken(req);
      const auth = authenticateSession(token, namespace, dbInstance);
      if (!auth.authenticated) {
        return sendJson(res, auth.statusCode, { ok: false, message: auth.error });
      }
      return sendJson(res, 200, { ok: true, user: auth.user });
    }

    if (req.method === "POST" && action === "signup") {
      const body = await readJsonBody(req);
      const result = registerUser(
        {
          namespace,
          fullName: body.fullName,
          email: body.email,
          password: body.password,
        },
        dbInstance,
      );
      if (!result.ok) {
        return sendJson(res, result.statusCode, {
          ok: false,
          message: result.error,
        });
      }
      return sendJson(res, 201, {
        ok: true,
        token: result.token,
        expiresAt: result.expiresAt,
        user: result.user,
      });
    }

    if (req.method === "POST" && action === "login") {
      const body = await readJsonBody(req);
      const result = loginUser(
        { namespace, email: body.email, password: body.password },
        dbInstance,
      );
      if (!result.ok) {
        return sendJson(res, result.statusCode, {
          ok: false,
          message: result.error,
        });
      }
      return sendJson(res, 200, {
        ok: true,
        token: result.token,
        expiresAt: result.expiresAt,
        user: result.user,
      });
    }

    if (req.method === "POST" && action === "logout") {
      const token = extractBearerToken(req);
      logoutSession(token, dbInstance);
      return sendJson(res, 200, { ok: true, message: "Signed out." });
    }

    if (req.method === "POST" && action === "forgot-password") {
      const body = await readJsonBody(req);
      const reset = createPasswordResetToken(
        { namespace, email: body.email },
        dbInstance,
      );
      if (!reset.ok) {
        return sendJson(res, reset.statusCode, {
          ok: false,
          message: reset.error,
        });
      }
      if (!reset.userFound) {
        return sendJson(res, 200, {
          ok: true,
          message:
            "If an account exists for that email in this portal, reset instructions will be sent when backend email delivery is configured.",
        });
      }

      const transport = getConfiguredEmailTransportStatus();
      if (!transport.configured) {
        return sendJson(res, 503, {
          ok: false,
          code: "EMAIL_SERVICE_NOT_CONFIGURED",
          message:
            "Password reset email delivery is not configured on the backend server. Configure SMTP, Resend, or SendGrid credentials in backend/.env.",
        });
      }

      const mailRes = await deliverPlainTextEmail({
        toEmail: reset.user.email,
        subject: `TokenIQ ${
          namespace === "manual" ? "Manual Portal" : "Chatbot Portal"
        } Password Reset`,
        textBody: `Hello ${reset.user.full_name},\n\nUse this 30-minute reset code to reset your TokenIQ password:\n\n${reset.token}\n\nIf you did not request this, ignore this email.`,
      });

      if (!mailRes.ok) {
        return sendJson(res, mailRes.statusCode || 502, {
          ok: false,
          message: mailRes.message,
        });
      }

      return sendJson(res, 200, {
        ok: true,
        message: "Password reset instructions sent to your email address.",
      });
    }

    if (req.method === "POST" && action === "reset-password") {
      const body = await readJsonBody(req);
      const resReset = resetPasswordWithToken(
        { namespace, token: body.token, newPassword: body.newPassword },
        dbInstance,
      );
      if (!resReset.ok) {
        return sendJson(res, resReset.statusCode, {
          ok: false,
          message: resReset.error,
        });
      }
      return sendJson(res, 200, {
        ok: true,
        message: "Password updated. You can now log in with your new password.",
      });
    }
  }

  // Protected Chatbot Workspace APIs (strictly requires 'chatbot' namespace token)
  if (url.pathname.startsWith("/api/chatbot/")) {
    const token = extractBearerToken(req);
    const auth = authenticateSession(token, "chatbot", dbInstance);
    if (!auth.authenticated) {
      return sendJson(res, auth.statusCode, { ok: false, message: auth.error });
    }
    const userId = auth.user.id;

    if (req.method === "GET" && url.pathname === "/api/chatbot/status") {
      const status = getConfiguredAiStatus();
      return sendJson(res, 200, {
        ok: true,
        ...status,
        message: status.aiConfigured
          ? `Live AI active (${status.activeProvider}).`
          : "Connected to TokenIQ Backend NLP Engine (set an AI key in backend/.env for live LLM mode).",
      });
    }

    if (req.method === "GET" && url.pathname === "/api/chatbot/conversations") {
      const conversations = listChatbotConversations(userId, dbInstance);
      return sendJson(res, 200, { ok: true, conversations });
    }

    if (req.method === "POST" && url.pathname === "/api/chatbot/conversations") {
      const body = await readJsonBody(req);
      const conversation = createChatbotConversation(
        userId,
        typeof body.title === "string" && body.title.trim()
          ? body.title.trim()
          : "New Chat",
        dbInstance,
      );
      return sendJson(res, 201, { ok: true, conversation });
    }

    const convMsgMatch = url.pathname.match(
      /^\/api\/chatbot\/conversations\/([^/]+)\/messages$/,
    );
    if (req.method === "POST" && convMsgMatch) {
      const conversationId = decodeURIComponent(convMsgMatch[1]);
      const body = await readJsonBody(req);
      const result = await processChatbotMessage(
        { conversationId, userId, message: body.message },
        dbInstance,
      );
      if (!result.ok) {
        return sendJson(res, result.statusCode || 400, {
          ok: false,
          message: result.message,
        });
      }
      return sendJson(res, 200, { ok: true, conversation: result.conversation });
    }

    const convClearMatch = url.pathname.match(
      /^\/api\/chatbot\/conversations\/([^/]+)\/clear$/,
    );
    if (req.method === "POST" && convClearMatch) {
      const conversationId = decodeURIComponent(convClearMatch[1]);
      const cleared = clearChatbotConversation(conversationId, userId, dbInstance);
      if (!cleared) {
        return sendJson(res, 404, { ok: false, message: "Conversation not found." });
      }
      return sendJson(res, 200, { ok: true, conversation: cleared });
    }

    const convGenMatch = url.pathname.match(
      /^\/api\/chatbot\/conversations\/([^/]+)\/generate-report$/,
    );
    if (req.method === "POST" && convGenMatch) {
      const conversationId = decodeURIComponent(convGenMatch[1]);
      const body = await readJsonBody(req);
      const result = generateReportForChatbotConversation(
        { conversationId, userId, draftsOverride: body.workloads },
        dbInstance,
      );
      if (!result.ok) {
        return sendJson(res, result.statusCode || 400, {
          ok: false,
          message: result.message,
        });
      }
      return sendJson(res, 200, { ok: true, conversation: result.conversation });
    }

    const convIdMatch = url.pathname.match(/^\/api\/chatbot\/conversations\/([^/]+)$/);
    if (convIdMatch) {
      const conversationId = decodeURIComponent(convIdMatch[1]);
      if (req.method === "GET") {
        const conversation = getChatbotConversation(conversationId, userId, dbInstance);
        if (!conversation) {
          return sendJson(res, 404, { ok: false, message: "Conversation not found." });
        }
        return sendJson(res, 200, { ok: true, conversation });
      }
      if (req.method === "DELETE") {
        const deleted = deleteChatbotConversation(conversationId, userId, dbInstance);
        if (!deleted) {
          return sendJson(res, 404, { ok: false, message: "Conversation not found." });
        }
        return sendJson(res, 200, { ok: true });
      }
    }

    return sendJson(res, 404, { ok: false, message: "Chatbot endpoint not found." });
  }

  // Legacy Assistant Status / Extract (kept for compatibility)
  if (req.method === "GET" && url.pathname === "/api/assistant/status") {
    const status = getConfiguredAiStatus();
    return sendJson(res, 200, {
      ok: true,
      ...status,
      message: status.aiConfigured
        ? `Live AI extraction active (${status.activeProvider}).`
        : "No AI provider API key is configured on the server.",
    });
  }

  if (req.method === "POST" && url.pathname === "/api/assistant/extract") {
    try {
      const body = await readJsonBody(req);
      const message = typeof body.message === "string" ? body.message.trim() : "";
      if (!message) {
        return sendJson(res, 400, {
          ok: false,
          code: "EMPTY_MESSAGE",
          message: "Please provide a workload description message.",
        });
      }
      const result = await runAiExtraction({
        message,
        currentWorkloads: body.currentWorkloads,
        history: body.history,
      });
      if (!result.ok) {
        return sendJson(res, 503, result);
      }
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, 500, {
        ok: false,
        code: "EXTRACTION_FAILED",
        message:
          err instanceof Error
            ? err.message
            : "Unexpected server error during workload extraction.",
      });
    }
  }

  // Email Status & Real Email Delivery (supports BOTH authenticated Manual AND authenticated Chatbot reports)
  if (req.method === "GET" && url.pathname === "/api/reports/email-status") {
    return sendJson(res, 200, {
      ok: true,
      ...getConfiguredEmailTransportStatus(),
    });
  }

  if (req.method === "POST" && url.pathname === "/api/reports/share-email") {
    try {
      const token = extractBearerToken(req);
      const body = await readJsonBody(req);
      const requestedSource = body.source === "chatbot" ? "chatbot" : "manual";
      const auth = authenticateSession(token, requestedSource, dbInstance);

      if (!auth.authenticated) {
        return sendJson(res, auth.statusCode, {
          ok: false,
          message: auth.error,
        });
      }

      const rawContact = body.contact || {};
      const fullName =
        typeof rawContact.fullName === "string" && rawContact.fullName.trim()
          ? rawContact.fullName.trim()
          : auth.user.fullName;
      const mobileNumber =
        typeof rawContact.mobileNumber === "string"
          ? rawContact.mobileNumber.trim()
          : "";
      const companyName =
        typeof rawContact.companyName === "string"
          ? rawContact.companyName.trim()
          : "";

      if (requestedSource === "manual") {
        if (!fullName || fullName.length < 2) {
          return sendJson(res, 400, {
            ok: false,
            message: "Full Name is required before sharing the report.",
          });
        }
        if (!/^\d{10}$/.test(mobileNumber)) {
          return sendJson(res, 400, {
            ok: false,
            message: "Mobile Number must be exactly 10 numeric digits.",
          });
        }
      }

      const delivery = await deliverReportPdfByEmail({
        recipientEmail: body.recipientEmail,
        contact: {
          fullName,
          mobileNumber: mobileNumber || "Chatbot User",
          companyName,
        },
        pdfBase64: body.pdfBase64,
        fileName:
          typeof body.fileName === "string" && body.fileName.trim()
            ? body.fileName.trim()
            : "TokenIQ_Report.pdf",
        summary: body.summary,
      });

      if (!delivery.ok) {
        return sendJson(res, delivery.statusCode || 500, {
          ok: false,
          code: delivery.code,
          message: delivery.message,
        });
      }

      return sendJson(res, 200, {
        ok: true,
        delivered: true,
        provider: delivery.provider,
        messageId: delivery.messageId,
        message: "PDF report delivered successfully.",
      });
    } catch (err) {
      return sendJson(res, 500, {
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : "Unexpected error while sending report email.",
      });
    }
  }

  // Protected Manual Analysis Endpoints (strictly requires 'manual' namespace token)
  if (req.method === "POST" && url.pathname === "/api/workloads") {
    const auth = authenticateSession(extractBearerToken(req), "manual", dbInstance);
    if (!auth.authenticated) {
      return sendJson(res, auth.statusCode, { ok: false, message: auth.error });
    }
    try {
      const body = await readJsonBody(req);
      const check = validateWorkloadArray(body.workloads);
      if (!check.valid) {
        return sendJson(res, 400, { ok: false, message: check.error });
      }
      const saved = saveWorkloadSession(
        {
          sessionId: typeof body.sessionId === "string" ? body.sessionId : undefined,
          workloads: check.workloads,
          source: "manual",
        },
        dbInstance,
      );
      const analysis = analyzeWorkloadsOnServer(saved.workloads);
      return sendJson(res, 200, {
        ok: true,
        sessionId: saved.sessionId,
        workloads: saved.workloads,
        analysis,
      });
    } catch (err) {
      return sendJson(res, 500, {
        ok: false,
        message: err instanceof Error ? err.message : "Failed to save workloads.",
      });
    }
  }

  const workloadMatch = url.pathname.match(/^\/api\/workloads\/([^/]+)$/);
  if (req.method === "GET" && workloadMatch) {
    const auth = authenticateSession(extractBearerToken(req), "manual", dbInstance);
    if (!auth.authenticated) {
      return sendJson(res, auth.statusCode, { ok: false, message: auth.error });
    }
    const sessionId = decodeURIComponent(workloadMatch[1]);
    const session = getWorkloadSession(sessionId, dbInstance);
    if (!session) {
      return sendJson(res, 404, { ok: false, message: "Workload session not found." });
    }
    const analysis = analyzeWorkloadsOnServer(session.workloads);
    return sendJson(res, 200, {
      ok: true,
      sessionId: session.sessionId,
      workloads: session.workloads,
      analysis,
    });
  }

  if (req.method === "POST" && url.pathname === "/api/analyze") {
    const auth = authenticateSession(extractBearerToken(req), "manual", dbInstance);
    if (!auth.authenticated) {
      return sendJson(res, auth.statusCode, { ok: false, message: auth.error });
    }
    try {
      const body = await readJsonBody(req);
      let workloads = body.workloads;
      const sessionId =
        typeof body.sessionId === "string" && body.sessionId.trim()
          ? body.sessionId.trim()
          : undefined;
      if (!workloads && sessionId) {
        const existing = getWorkloadSession(sessionId, dbInstance);
        if (existing) workloads = existing.workloads;
      }
      const check = validateWorkloadArray(workloads);
      if (!check.valid) {
        return sendJson(res, 400, { ok: false, message: check.error });
      }
      const saved = saveWorkloadSession(
        { sessionId, workloads: check.workloads, source: "manual" },
        dbInstance,
      );
      const analysis = analyzeWorkloadsOnServer(saved.workloads);
      return sendJson(res, 200, {
        ok: true,
        sessionId: saved.sessionId,
        workloads: saved.workloads,
        analysis,
      });
    } catch (err) {
      return sendJson(res, 500, {
        ok: false,
        message: err instanceof Error ? err.message : "Failed to analyze workloads.",
      });
    }
  }

  if (req.method === "POST" && url.pathname === "/api/reports") {
    const auth = authenticateSession(extractBearerToken(req), "manual", dbInstance);
    if (!auth.authenticated) {
      return sendJson(res, auth.statusCode, { ok: false, message: auth.error });
    }
    try {
      const body = await readJsonBody(req);
      const contactCheck = validateContact(body.contact);
      if (!contactCheck.valid) {
        return sendJson(res, 400, { ok: false, message: contactCheck.error });
      }
      const workloadCheck = validateWorkloadArray(body.workloads);
      if (!workloadCheck.valid) {
        return sendJson(res, 400, { ok: false, message: workloadCheck.error });
      }
      const serverAnalysis = analyzeWorkloadsOnServer(workloadCheck.workloads);
      const finalAnalysis =
        body.analysis &&
        typeof body.analysis === "object" &&
        Array.isArray(body.analysis.workloadResults) &&
        body.analysis.workloadResults.length === workloadCheck.workloads.length
          ? body.analysis
          : serverAnalysis;
      const idempotencyKey =
        typeof body.idempotencyKey === "string" && body.idempotencyKey.trim()
          ? body.idempotencyKey.trim()
          : undefined;
      const result = createOrReuseReport(
        {
          sessionId: typeof body.sessionId === "string" ? body.sessionId : undefined,
          idempotencyKey,
          contact: contactCheck.contact,
          workloads: workloadCheck.workloads,
          analysis: finalAnalysis,
        },
        dbInstance,
      );
      return sendJson(res, 200, {
        ok: true,
        duplicatePrevented: result.duplicatePrevented,
        reportId: result.report.reportId,
        ownerToken: result.ownerToken,
        report: result.report,
      });
    } catch (err) {
      return sendJson(res, 500, {
        ok: false,
        message: err instanceof Error ? err.message : "Failed to save report.",
      });
    }
  }

  const reportMatch = url.pathname.match(/^\/api\/reports\/([^/]+)$/);
  if (req.method === "GET" && reportMatch) {
    const reportId = decodeURIComponent(reportMatch[1]);
    const ownerToken =
      url.searchParams.get("owner") || req.headers["x-report-owner"] || "";
    const report = getReportById(
      reportId,
      typeof ownerToken === "string" ? ownerToken : "",
      dbInstance,
    );
    if (!report) {
      return sendJson(res, 404, { ok: false, message: "Saved report not found." });
    }
    return sendJson(res, 200, { ok: true, report });
  }

  return sendJson(res, 404, {
    ok: false,
    code: "NOT_FOUND",
    message: "Endpoint not found.",
  });
}

// Start HTTP server only when executed directly
const isMainModule =
  typeof process !== "undefined" &&
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop() || "");

if (isMainModule) {
  const server = http.createServer((req, res) => {
    void handleApiRequest(req, res);
  });

  server.listen(PORT, "127.0.0.1", () => {
    const status = getConfiguredAiStatus();
    const emailStatus = getConfiguredEmailTransportStatus();
    console.log(`TokenIQ backend listening on http://127.0.0.1:${PORT}`);
    console.log(
      status.aiConfigured
        ? `AI provider active: ${status.activeProvider}`
        : "AI provider: not configured (running SQLite DB + backend NLP & cost engine)",
    );
    console.log(
      emailStatus.configured
        ? `Email delivery active: ${emailStatus.provider}`
        : "Email delivery: not configured yet (set SMTP/Resend/SendGrid vars in backend/.env)",
    );
  });
}
