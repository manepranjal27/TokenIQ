import assert from "node:assert/strict";
import test from "node:test";
import {
  deliverReportPdfByEmail,
  getConfiguredEmailTransportStatus,
} from "../src/emailService.mjs";

const fakeVerifyOk = async (email) => ({
  valid: true,
  email: email.trim(),
  domain: email.split("@")[1],
  mxHosts: ["mx.mock.local"],
});

test("deliverReportPdfByEmail handles missing configuration honestly without throwing", async () => {
  const prevResend = process.env.RESEND_API_KEY;
  const prevSendgrid = process.env.SENDGRID_API_KEY;
  const prevSmtpUser = process.env.SMTP_USER;
  const prevSmtpPass = process.env.SMTP_PASS;
  const prevFrom = process.env.EMAIL_FROM;

  try {
    delete process.env.RESEND_API_KEY;
    delete process.env.SENDGRID_API_KEY;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
    delete process.env.EMAIL_FROM;

    const status = getConfiguredEmailTransportStatus();
    assert.equal(status.configured, false);

    const res = await deliverReportPdfByEmail({
      recipientEmail: "recipient@tokeniq.ai",
      contact: {
        fullName: "Pranjal Sharma",
        mobileNumber: "9876543210",
        companyName: "TokenIQ",
      },
      fileName: "TokenIQ_Report.pdf",
      pdfBase64: "JVBERi0xLjQK" + "A".repeat(120),
      verifyFn: fakeVerifyOk,
    });

    assert.equal(res.ok, false);
    assert.equal(res.statusCode, 503);
    assert.equal(res.code, "EMAIL_SERVICE_NOT_CONFIGURED");
  } finally {
    if (prevResend !== undefined) process.env.RESEND_API_KEY = prevResend;
    if (prevSendgrid !== undefined) process.env.SENDGRID_API_KEY = prevSendgrid;
    if (prevSmtpUser !== undefined) process.env.SMTP_USER = prevSmtpUser;
    if (prevSmtpPass !== undefined) process.env.SMTP_PASS = prevSmtpPass;
    if (prevFrom !== undefined) process.env.EMAIL_FROM = prevFrom;
  }
});

test("deliverReportPdfByEmail sends real Resend API payload with base64 PDF attachment and reports errors honestly", async () => {
  const prevResend = process.env.RESEND_API_KEY;
  const prevFrom = process.env.EMAIL_FROM;
  const prevFetch = globalThis.fetch;

  try {
    process.env.RESEND_API_KEY = "re_test_key";
    process.env.EMAIL_FROM = "reports@tokeniq.ai";

    let capturedRequest = null;
    globalThis.fetch = async (url, init) => {
      capturedRequest = { url, init, body: JSON.parse(init.body) };
      return new Response(JSON.stringify({ id: "email_msg_123" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    const okResult = await deliverReportPdfByEmail({
      recipientEmail: "cto@acme.com",
      contact: {
        fullName: "Pranjal Sharma",
        mobileNumber: "9876543210",
        companyName: "Acme Corp",
      },
      fileName: "TokenIQ_Report_2026-12-19.pdf",
      pdfBase64: "JVBERi0xLjQK" + "A".repeat(120),
      summary: {
        workloadCount: 2,
        currentMonthlyCostUsd: 1200,
        optimizedMonthlyCostUsd: 400,
        monthlySavingsUsd: 800,
        annualSavingsUsd: 9600,
      },
      verifyFn: fakeVerifyOk,
    });

    assert.equal(okResult.ok, true);
    assert.equal(okResult.delivered, true);
    assert.equal(okResult.provider, "resend");
    assert.equal(okResult.messageId, "email_msg_123");
    assert.equal(capturedRequest.url, "https://api.resend.com/emails");
    assert.equal(capturedRequest.body.to[0], "cto@acme.com");
    assert.equal(capturedRequest.body.attachments[0].filename, "TokenIQ_Report_2026-12-19.pdf");

    // Failed upstream Resend rejection must return ok: false
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ message: "Domain not verified" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });

    const failResult = await deliverReportPdfByEmail({
      recipientEmail: "cto@acme.com",
      contact: {
        fullName: "Pranjal",
        mobileNumber: "9876543210",
      },
      fileName: "TokenIQ_Report.pdf",
      pdfBase64: "JVBERi0xLjQK" + "A".repeat(120),
      verifyFn: fakeVerifyOk,
    });

    assert.equal(failResult.ok, false);
    assert.equal(failResult.statusCode, 502);
    assert.match(failResult.message, /Domain not verified/);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevResend === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevResend;
    if (prevFrom === undefined) delete process.env.EMAIL_FROM;
    else process.env.EMAIL_FROM = prevFrom;
  }
});
