import assert from "node:assert/strict";
import test from "node:test";
import { handleApiRequest } from "../src/server.mjs";
import { createPasswordResetToken } from "../src/auth.mjs";
import {
  analyzeWorkloadsOnServer,
  buildCombinedRecommendedTrioOnServer,
} from "../src/costEngineServer.mjs";
import { VALID_TASK_TYPES } from "../src/catalog.mjs";
import { getDb } from "../src/db.mjs";

function invokeMock(method, path, bodyObj = null, dbInstance, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const rawBody = bodyObj ? JSON.stringify(bodyObj) : "";
    const req = {
      method,
      url: path,
      headers: { host: "127.0.0.1:8787", ...extraHeaders },
      on(event, cb) {
        if (event === "data" && rawBody) {
          cb(rawBody);
        } else if (event === "end") {
          setImmediate(cb);
        }
        return req;
      },
      destroy() {},
    };

    let statusCode = 200;
    const res = {
      writeHead(code) {
        statusCode = code;
      },
      end(payload) {
        try {
          resolve({
            statusCode,
            body: payload ? JSON.parse(payload) : null,
          });
        } catch (err) {
          reject(err);
        }
      },
    };

    Promise.resolve(handleApiRequest(req, res, dbInstance)).catch(reject);
  });
}

test("TokenIQ Auth & Namespace Isolation: Manual vs Chatbot signup/login, scrypt hashing, and 401/403 route protection", async () => {
  const db = getDb(":memory:");

  // Unauthenticated access to protected routes is rejected
  const unauthWorkloads = await invokeMock("POST", "/api/workloads", { workloads: [] }, db);
  assert.equal(unauthWorkloads.statusCode, 401);

  const unauthChatbot = await invokeMock("GET", "/api/chatbot/conversations", null, db);
  assert.equal(unauthChatbot.statusCode, 401);

  // Manual user signup
  const manualSignup = await invokeMock(
    "POST",
    "/api/auth/manual/signup",
    {
      fullName: "Manual User",
      email: "manual@tokeniq.ai",
      password: "Password123!",
    },
    db,
  );
  assert.equal(manualSignup.statusCode, 201);
  assert.equal(manualSignup.body.ok, true);
  assert.equal(manualSignup.body.user.namespace, "manual");
  assert.ok(manualSignup.body.token);

  // Verify password is stored hashed with salt, never plaintext
  const dbRow = db
    .prepare("SELECT password_hash FROM users WHERE email = ? AND namespace = 'manual'")
    .get("manual@tokeniq.ai");
  assert.ok(dbRow);
  assert.notEqual(dbRow.password_hash, "Password123!");
  assert.ok(dbRow.password_hash.startsWith("scrypt$"));

  // Same email can register independently in chatbot namespace; Manual credentials do NOT work for Chatbot login
  const crossLoginFail = await invokeMock(
    "POST",
    "/api/auth/chatbot/login",
    { email: "manual@tokeniq.ai", password: "Password123!" },
    db,
  );
  assert.equal(crossLoginFail.statusCode, 401);

  const chatbotSignup = await invokeMock(
    "POST",
    "/api/auth/chatbot/signup",
    {
      fullName: "Chatbot User",
      email: "manual@tokeniq.ai",
      password: "BotPassword456!",
    },
    db,
  );
  assert.equal(chatbotSignup.statusCode, 201);
  assert.equal(chatbotSignup.body.user.namespace, "chatbot");

  // Manual token calling Chatbot API -> 403 Forbidden
  const crossCallBot = await invokeMock(
    "GET",
    "/api/chatbot/conversations",
    null,
    db,
    { authorization: `Bearer ${manualSignup.body.token}` },
  );
  assert.equal(crossCallBot.statusCode, 403);

  // Chatbot token calling Manual API -> 403 Forbidden
  const crossCallManual = await invokeMock(
    "POST",
    "/api/workloads",
    { workloads: [] },
    db,
    { authorization: `Bearer ${chatbotSignup.body.token}` },
  );
  assert.equal(crossCallManual.statusCode, 403);

  // Forgot password refuses to leak tokens over HTTP when SMTP/email isn't configured (503)
  const prevEmailEnv = {
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    SENDGRID_API_KEY: process.env.SENDGRID_API_KEY,
    SMTP_USER: process.env.SMTP_USER,
    SMTP_PASS: process.env.SMTP_PASS,
    EMAIL_FROM: process.env.EMAIL_FROM,
  };
  delete process.env.RESEND_API_KEY;
  delete process.env.SENDGRID_API_KEY;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  delete process.env.EMAIL_FROM;
  try {
    const forgotUnconfigured = await invokeMock(
      "POST",
      "/api/auth/manual/forgot-password",
      { email: "manual@tokeniq.ai" },
      db,
    );
    assert.equal(forgotUnconfigured.statusCode, 503);
    assert.equal(forgotUnconfigured.body.code, "EMAIL_SERVICE_NOT_CONFIGURED");
  } finally {
    for (const [k, v] of Object.entries(prevEmailEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }

  // Reset password flow using generated server reset token
  const tokenObj = createPasswordResetToken(
    { namespace: "manual", email: "manual@tokeniq.ai" },
    db,
  );
  assert.equal(tokenObj.ok, true);
  assert.ok(tokenObj.token);

  const resetRes = await invokeMock(
    "POST",
    "/api/auth/manual/reset-password",
    {
      token: tokenObj.token,
      newPassword: "NewPassword999!",
    },
    db,
  );
  assert.equal(resetRes.statusCode, 200);

  const newLoginRes = await invokeMock(
    "POST",
    "/api/auth/manual/login",
    { email: "manual@tokeniq.ai", password: "NewPassword999!" },
    db,
  );
  assert.equal(newLoginRes.statusCode, 200);
});

test("TokenIQ Backend SQLite API: protected Manual flow (1/2/3+ workloads session save, analysis, idempotent report save, PII masking, and share-email checks)", async () => {
  const db = getDb(":memory:");
  const auth = await invokeMock(
    "POST",
    "/api/auth/manual/signup",
    { fullName: "Pranjal", email: "pranjal.manual@tokeniq.ai", password: "SecretPass1!" },
    db,
  );
  assert.equal(auth.statusCode, 201);
  const authHeaders = { authorization: `Bearer ${auth.body.token}` };

  const workloads = [
    {
      id: "wl-1",
      name: "Customer Chat",
      provider: "openai",
      model: "gpt-6.3-astra",
      requestsPerMonth: 100000,
      averageInputTokens: 1000,
      averageOutputTokens: 200,
      taskType: "chat",
      qualityRequirement: "good-enough",
      repeatedPrefixPercentage: 40,
      batchPercentage: 10,
      source: "manual",
    },
    {
      id: "wl-2",
      name: "Code Review",
      provider: "anthropic",
      model: "claude-opus-5-5",
      requestsPerMonth: 50000,
      averageInputTokens: 2000,
      averageOutputTokens: 400,
      taskType: "code-generation",
      qualityRequirement: "frontier",
      repeatedPrefixPercentage: 25,
      batchPercentage: 0,
      source: "manual",
    },
  ];

  // 1. Save workloads session
  const saveRes = await invokeMock(
    "POST",
    "/api/workloads",
    { workloads, source: "manual" },
    db,
    authHeaders,
  );
  assert.equal(saveRes.statusCode, 200);
  assert.equal(saveRes.body.ok, true);
  assert.ok(saveRes.body.sessionId.startsWith("SES-"));
  assert.equal(saveRes.body.workloads.length, 2);
  assert.equal(saveRes.body.analysis.totalWorkloads, 2);
  assert.ok(saveRes.body.analysis.potentialMonthlySavingsUsd > 0);

  const sessionId = saveRes.body.sessionId;

  // 2. Retrieve saved workloads session
  const getRes = await invokeMock("GET", `/api/workloads/${sessionId}`, null, db, authHeaders);
  assert.equal(getRes.statusCode, 200);
  assert.equal(getRes.body.workloads.length, 2);
  assert.equal(getRes.body.workloads[0].name, "Customer Chat");

  // 3. Reject invalid contact payload when saving report
  const invalidReportRes = await invokeMock(
    "POST",
    "/api/reports",
    {
      sessionId,
      contact: { fullName: "", mobileNumber: "123", email: "bad" },
      workloads,
      analysis: saveRes.body.analysis,
    },
    db,
    authHeaders,
  );
  assert.equal(invalidReportRes.statusCode, 400);

  // 4. Save valid report & verify duplicate protection via idempotencyKey
  const reportPayload = {
    sessionId,
    idempotencyKey: "idem-test-123",
    contact: {
      fullName: "Pranjal Sharma",
      mobileNumber: "+1 555 234 9876",
      email: "pranjal@tokeniq.ai",
      companyName: "TokenIQ Labs",
    },
    workloads,
    analysis: saveRes.body.analysis,
  };

  const reportRes1 = await invokeMock("POST", "/api/reports", reportPayload, db, authHeaders);
  assert.equal(reportRes1.statusCode, 200);
  assert.equal(reportRes1.body.duplicatePrevented, false);
  assert.ok(reportRes1.body.reportId.startsWith("RPT-"));
  assert.equal(reportRes1.body.report.contact.email, "pranjal@tokeniq.ai");

  const reportRes2 = await invokeMock("POST", "/api/reports", reportPayload, db, authHeaders);
  assert.equal(reportRes2.statusCode, 200);
  assert.equal(reportRes2.body.duplicatePrevented, true);
  assert.equal(reportRes2.body.reportId, reportRes1.body.reportId);

  // 5. Public shareable GET masks sensitive contact PII while preserving owner view with ?owner=token
  const publicFetch = await invokeMock(
    "GET",
    `/api/reports/${reportRes1.body.reportId}`,
    null,
    db,
  );
  assert.equal(publicFetch.statusCode, 200);
  assert.equal(publicFetch.body.report.isOwnerView, false);
  assert.equal(publicFetch.body.report.contact.email, "p***@tokeniq.ai");
  assert.match(publicFetch.body.report.contact.mobileNumber, /\*+9876$/);

  const ownerFetch = await invokeMock(
    "GET",
    `/api/reports/${reportRes1.body.reportId}?owner=${reportRes1.body.ownerToken}`,
    null,
    db,
  );
  assert.equal(ownerFetch.statusCode, 200);
  assert.equal(ownerFetch.body.report.isOwnerView, true);
  assert.equal(ownerFetch.body.report.contact.email, "pranjal@tokeniq.ai");

  // 6. Share report email validation: enforce 10-digit mobile and real email syntax/domain
  const badMobileShare = await invokeMock(
    "POST",
    "/api/reports/share-email",
    {
      contact: { fullName: "Pranjal Sharma", mobileNumber: "12345" },
      recipientEmail: "test@example.com",
      pdfBase64: "JVBERi0xLjQK...",
    },
    db,
    authHeaders,
  );
  assert.equal(badMobileShare.statusCode, 400);
  assert.match(badMobileShare.body.message, /10 numeric digits/i);

  const badDomainShare = await invokeMock(
    "POST",
    "/api/reports/share-email",
    {
      contact: { fullName: "Pranjal Sharma", mobileNumber: "9876543210" },
      recipientEmail: "invalid@example.com",
      pdfBase64: "A".repeat(150),
    },
    db,
    authHeaders,
  );
  assert.equal(badDomainShare.statusCode, 400);
  assert.match(badDomainShare.body.message, /cannot receive real email/i);
});

test("TokenIQ Chatbot Workspace API: natural multi-turn conversation, exact canonical in-chat report, persistence, user isolation, clear, and chatbot email validation", async () => {
  const db = getDb(":memory:");

  const user1 = await invokeMock(
    "POST",
    "/api/auth/chatbot/signup",
    { fullName: "Alice Bot", email: "alice@tokeniq.ai", password: "BotPassword1!" },
    db,
  );
  const user2 = await invokeMock(
    "POST",
    "/api/auth/chatbot/signup",
    { fullName: "Bob Bot", email: "bob@tokeniq.ai", password: "BotPassword2!" },
    db,
  );
  assert.equal(user1.statusCode, 201);
  assert.equal(user2.statusCode, 201);

  const h1 = { authorization: `Bearer ${user1.body.token}` };
  const h2 = { authorization: `Bearer ${user2.body.token}` };

  // 1. Create conversation
  const createConv = await invokeMock("POST", "/api/chatbot/conversations", {}, db, h1);
  assert.equal(createConv.statusCode, 201);
  const convId = createConv.body.conversation.id;
  assert.ok(convId.startsWith("CONV-"));
  assert.equal(createConv.body.conversation.messages.length, 1);

  // 2. Greeting & general Q&A
  const hiRes = await invokeMock(
    "POST",
    `/api/chatbot/conversations/${convId}/messages`,
    { message: "Hi!" },
    db,
    h1,
  );
  assert.equal(hiRes.statusCode, 200);
  assert.match(hiRes.body.conversation.messages.at(-1).content, /TokenIQ/i);

  const faqRes = await invokeMock(
    "POST",
    `/api/chatbot/conversations/${convId}/messages`,
    { message: "What is TokenIQ?" },
    db,
    h1,
  );
  assert.equal(faqRes.statusCode, 200);
  assert.match(faqRes.body.conversation.messages.at(-1).content, /cost optimization/i);

  // 3. Gradual workload entry -> GPT-4 + monthly 700K input tokens and 300K output tokens
  const modelMsg = await invokeMock(
    "POST",
    `/api/chatbot/conversations/${convId}/messages`,
    { message: "I am using GPT-4 for my application" },
    db,
    h1,
  );
  assert.equal(modelMsg.statusCode, 200);
  assert.equal(modelMsg.body.conversation.drafts.length, 1);
  assert.equal(modelMsg.body.conversation.drafts[0].provider, "openai");
  assert.equal(modelMsg.body.conversation.drafts[0].model, "gpt-6.3-astra");

  const tokensMsg = await invokeMock(
    "POST",
    `/api/chatbot/conversations/${convId}/messages`,
    { message: "My input tokens are 700K and output tokens are 300K" },
    db,
    h1,
  );
  assert.equal(tokensMsg.statusCode, 200);
  assert.equal(tokensMsg.body.conversation.report, null);

  // 4. Generate in-chat report
  const reportMsg = await invokeMock(
    "POST",
    `/api/chatbot/conversations/${convId}/messages`,
    { message: "Yes, generate my report" },
    db,
    h1,
  );
  assert.equal(reportMsg.statusCode, 200);
  const generated = reportMsg.body.conversation.report;
  assert.ok(generated);
  assert.equal(generated.workloads.length, 1);
  assert.equal(generated.analysis.totalWorkloads, 1);
  assert.ok(generated.analysis.currentCombinedMonthlyCostUsd > 0);
  assert.ok(Array.isArray(generated.recommendedTrio));
  assert.equal(generated.recommendedTrio.length, 3);
  assert.ok(generated.recommendedTrio.some((m) => m.role === "best-match" && m.available));

  // 5. Verify Chatbot cost equals canonical /api/analyze calculation for same workload
  const manualAuth = await invokeMock(
    "POST",
    "/api/auth/manual/signup",
    { fullName: "Alice Manual", email: "alice@tokeniq.ai", password: "ManualPassword1!" },
    db,
  );
  const directAnalyze = await invokeMock(
    "POST",
    "/api/analyze",
    { workloads: generated.workloads },
    db,
    { authorization: `Bearer ${manualAuth.body.token}` },
  );
  assert.equal(directAnalyze.statusCode, 200);
  assert.equal(
    generated.analysis.currentCombinedMonthlyCostUsd,
    directAnalyze.body.analysis.currentCombinedMonthlyCostUsd,
  );
  assert.equal(
    generated.analysis.optimizedCombinedMonthlyCostUsd,
    directAnalyze.body.analysis.optimizedCombinedMonthlyCostUsd,
  );

  // 6. Per-user conversation isolation (Bob cannot read Alice's chat)
  const forbiddenRead = await invokeMock(
    "GET",
    `/api/chatbot/conversations/${convId}`,
    null,
    db,
    h2,
  );
  assert.equal(forbiddenRead.statusCode, 404);

  // 7. Chatbot share-email does NOT require 10-digit mobileNumber and rejects invalid email domain with 400
  const botShareBadEmail = await invokeMock(
    "POST",
    "/api/reports/share-email",
    {
      source: "chatbot",
      recipientEmail: "invalid@example.com",
      pdfBase64: "A".repeat(150),
    },
    db,
    h1,
  );
  assert.equal(botShareBadEmail.statusCode, 400);

  // 8. Clear conversation resets messages & report while keeping conversation row
  const cleared = await invokeMock(
    "POST",
    `/api/chatbot/conversations/${convId}/clear`,
    {},
    db,
    h1,
  );
  assert.equal(cleared.statusCode, 200);
  assert.equal(cleared.body.conversation.report, null);
  assert.equal(cleared.body.conversation.drafts.length, 0);
  assert.equal(cleared.body.conversation.messages.length, 1);
});

test("Server Cost Engine: all 8 task types, sequential 4-stage reconciliation, and Not Available handling", () => {
  for (const taskType of VALID_TASK_TYPES) {
    const wl = {
      id: `srv-${taskType}`,
      provider: "openai",
      model: "gpt-6.3-astra",
      requestsPerMonth: 100000,
      averageInputTokens: 1500,
      averageOutputTokens: 400,
      taskType,
      qualityRequirement: "frontier",
      repeatedPrefixPercentage: 40,
      batchPercentage: 50,
    };

    const analysis = analyzeWorkloadsOnServer([wl]);
    const trio = buildCombinedRecommendedTrioOnServer([wl]);

    const stageSum =
      Math.round(
        (analysis.leverTotals.modelDowngradeUsd +
          analysis.leverTotals.promptCachingUsd +
          analysis.leverTotals.batchPricingUsd +
          analysis.leverTotals.smartRoutingUsd) *
          100,
      ) / 100;

    assert.equal(stageSum, analysis.potentialMonthlySavingsUsd);
    assert.equal(
      Math.round(
        (analysis.currentCombinedMonthlyCostUsd -
          analysis.optimizedCombinedMonthlyCostUsd) *
          100,
      ) / 100,
      analysis.potentialMonthlySavingsUsd,
    );
    assert.equal(trio[0].available, true);
  }

  // Translation excludes Groq GPT-OSS 120B (unverified translation), whereas Code Generation includes it
  const codeTrio = buildCombinedRecommendedTrioOnServer([
    {
      id: "srv-code",
      provider: "openai",
      model: "gpt-6.3-astra",
      requestsPerMonth: 10000,
      averageInputTokens: 1000,
      averageOutputTokens: 300,
      taskType: "code-generation",
      qualityRequirement: "frontier",
      repeatedPrefixPercentage: 0,
      batchPercentage: 0,
    },
  ]);
  const transTrio = buildCombinedRecommendedTrioOnServer([
    {
      id: "srv-trans",
      provider: "openai",
      model: "gpt-6.3-astra",
      requestsPerMonth: 10000,
      averageInputTokens: 1000,
      averageOutputTokens: 300,
      taskType: "translation",
      qualityRequirement: "frontier",
      repeatedPrefixPercentage: 0,
      batchPercentage: 0,
    },
  ]);
  assert.notEqual(codeTrio[0].modelId, transTrio[0].modelId);

  // Oversized context > 1M tokens returns "Not Available" on Lowest Cost
  const emptyTrio = buildCombinedRecommendedTrioOnServer([
    {
      id: "srv-empty",
      provider: "openai",
      model: "gpt-6.3-astra",
      requestsPerMonth: 1000,
      averageInputTokens: 2000000,
      averageOutputTokens: 1000,
      taskType: "chat",
      qualityRequirement: "frontier",
      repeatedPrefixPercentage: 0,
      batchPercentage: 0,
    },
  ]);
  assert.equal(emptyTrio[0].available, false);
  assert.equal(emptyTrio[0].modelName, "Not Available");
});
