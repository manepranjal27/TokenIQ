import crypto from "node:crypto";
import dns from "node:dns/promises";
import net from "node:net";
import tls from "node:tls";

const EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

export async function verifyRecipientEmailAddress(rawEmail) {
  const email = typeof rawEmail === "string" ? rawEmail.trim() : "";
  if (!email || !EMAIL_REGEX.test(email)) {
    return {
      valid: false,
      error: "Please enter a valid recipient email address (e.g. name@company.com).",
    };
  }

  const domain = email.split("@")[1]?.toLowerCase() ?? "";
  if (!domain || domain === "example.com" || domain === "example.org" || domain === "localhost") {
    return {
      valid: false,
      error: `The email domain "${domain}" cannot receive real email deliveries.`,
    };
  }

  try {
    const mxRecords = await dns.resolveMx(domain);
    if (!Array.isArray(mxRecords) || mxRecords.length === 0) {
      return {
        valid: false,
        error: `No mail server (MX record) found for domain "${domain}". Please verify the email address.`,
      };
    }
    return { valid: true, email, domain, mxHosts: mxRecords.map((r) => r.exchange) };
  } catch (err) {
    return {
      valid: false,
      error: `Unable to verify mail domain "${domain}" (${
        err instanceof Error ? err.code || err.message : "DNS lookup failed"
      }).`,
    };
  }
}

export function getConfiguredEmailTransportStatus() {
  if (process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim()) {
    return { configured: true, provider: "resend" };
  }
  if (process.env.SENDGRID_API_KEY?.trim() && process.env.EMAIL_FROM?.trim()) {
    return { configured: true, provider: "sendgrid" };
  }
  if (
    process.env.SMTP_HOST?.trim() &&
    process.env.SMTP_USER?.trim() &&
    process.env.SMTP_PASS?.trim()
  ) {
    return { configured: true, provider: "smtp" };
  }
  return { configured: false, provider: null };
}

function buildMimeWithPdfAttachment({
  from,
  to,
  subject,
  textBody,
  fileName,
  pdfBase64,
}) {
  const boundary = `----TokenIQ_${crypto.randomBytes(8).toString("hex")}`;
  const wrappedPdf = pdfBase64.replace(/(.{76})/g, "$1\r\n");

  return [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${subject}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    'Content-Type: text/plain; charset="utf-8"',
    "Content-Transfer-Encoding: 7bit",
    "",
    textBody,
    "",
    `--${boundary}`,
    `Content-Type: application/pdf; name="${fileName}"`,
    "Content-Transfer-Encoding: base64",
    `Content-Disposition: attachment; filename="${fileName}"`,
    "",
    wrappedPdf,
    "",
    `--${boundary}--`,
    "",
  ].join("\r\n");
}

function sendViaSmtp({
  host,
  port,
  secure,
  user,
  pass,
  from,
  to,
  mimeMessage,
}) {
  return new Promise((resolve, reject) => {
    const useImplicitTls = secure || Number(port) === 465;
    let socket = useImplicitTls
      ? tls.connect({ host, port: Number(port), servername: host })
      : net.connect({ host, port: Number(port) });

    let buffer = "";
    let step = "GREETING";
    let settled = false;

    const fail = (err) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      reject(err instanceof Error ? err : new Error(String(err)));
    };

    const succeed = (info) => {
      if (settled) return;
      settled = true;
      socket.end();
      resolve(info);
    };

    socket.setTimeout(15_000, () => {
      fail(new Error("SMTP connection timed out."));
    });
    socket.on("error", fail);

    const writeLine = (line) => {
      socket.write(`${line}\r\n`);
    };

    const onData = (chunk) => {
      buffer += chunk.toString("utf8");
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        if (!line) continue;
        // Multi-line SMTP reply (dash after 3 digits)
        if (/^\d{3}-/.test(line)) continue;
        const codeMatch = line.match(/^(\d{3})\s(.*)$/);
        if (!codeMatch) continue;
        const code = Number(codeMatch[1]);

        if (code >= 400) {
          fail(new Error(`SMTP error (${step}): ${line}`));
          return;
        }

        if (step === "GREETING" && code === 220) {
          step = "EHLO";
          writeLine(`EHLO tokeniq.local`);
        } else if (step === "EHLO" && code === 250) {
          if (!useImplicitTls) {
            step = "STARTTLS";
            writeLine("STARTTLS");
          } else {
            step = "AUTH_LOGIN";
            writeLine("AUTH LOGIN");
          }
        } else if (step === "STARTTLS" && code === 220) {
          socket.removeListener("data", onData);
          const tlsSocket = tls.connect({ socket, servername: host });
          socket = tlsSocket;
          socket.on("error", fail);
          socket.on("data", onData);
          step = "EHLO_TLS";
          writeLine("EHLO tokeniq.local");
        } else if (step === "EHLO_TLS" && code === 250) {
          step = "AUTH_LOGIN";
          writeLine("AUTH LOGIN");
        } else if (step === "AUTH_LOGIN" && code === 334) {
          step = "AUTH_USER";
          writeLine(Buffer.from(user, "utf8").toString("base64"));
        } else if (step === "AUTH_USER" && code === 334) {
          step = "AUTH_PASS";
          writeLine(Buffer.from(pass, "utf8").toString("base64"));
        } else if (step === "AUTH_PASS" && code === 235) {
          step = "MAIL_FROM";
          writeLine(`MAIL FROM:<${from}>`);
        } else if (step === "MAIL_FROM" && code === 250) {
          step = "RCPT_TO";
          writeLine(`RCPT TO:<${to}>`);
        } else if (step === "RCPT_TO" && (code === 250 || code === 251)) {
          step = "DATA";
          writeLine("DATA");
        } else if (step === "DATA" && code === 354) {
          step = "DATA_BODY";
          // Dot-stuff lines beginning with '.'
          const safeMime = mimeMessage.replace(/^\./gm, "..");
          socket.write(`${safeMime}\r\n.\r\n`);
        } else if (step === "DATA_BODY" && code === 250) {
          step = "QUIT";
          writeLine("QUIT");
          succeed({ ok: true, response: line });
        }
      }
    };

    socket.on("data", onData);
  });
}

export async function deliverReportPdfByEmail({
  recipientEmail,
  contact,
  pdfBase64,
  fileName = "TokenIQ_Report.pdf",
  summary,
  verifyFn = verifyRecipientEmailAddress,
}) {
  const emailCheck = await verifyFn(recipientEmail);
  if (!emailCheck.valid) {
    return {
      ok: false,
      statusCode: 400,
      message: emailCheck.error,
    };
  }

  const cleanBase64 = typeof pdfBase64 === "string" ? pdfBase64.trim() : "";
  if (!cleanBase64 || cleanBase64.length < 100) {
    return {
      ok: false,
      statusCode: 400,
      message: "Generated PDF attachment is missing or invalid.",
    };
  }

  const transport = getConfiguredEmailTransportStatus();
  if (!transport.configured) {
    return {
      ok: false,
      statusCode: 503,
      code: "EMAIL_SERVICE_NOT_CONFIGURED",
      message:
        "Real email delivery is not configured on the backend server. Configure RESEND_API_KEY + EMAIL_FROM, SENDGRID_API_KEY + EMAIL_FROM, or SMTP_HOST/SMTP_USER/SMTP_PASS in backend/.env.",
    };
  }

  const subject = `TokenIQ AI Cost Analysis Report - ${contact.fullName}`;
  const textBody = [
    `Hello,`,
    "",
    `${contact.fullName} (Mobile: ${contact.mobileNumber}${
      contact.companyName ? `, Company: ${contact.companyName}` : ""
    }) shared a TokenIQ AI Cost Optimization Report with you.`,
    "",
    summary
      ? `Summary: Current $${Number(summary.currentMonthlyCostUsd ?? 0).toFixed(
          2,
        )}/mo -> Optimized $${Number(
          summary.optimizedMonthlyCostUsd ?? 0,
        ).toFixed(2)}/mo (Save $${Number(summary.monthlySavingsUsd ?? 0).toFixed(
          2,
        )}/mo | $${Number(summary.annualSavingsUsd ?? 0).toFixed(2)}/yr)`
      : "",
    "",
    `The full PDF report (${fileName}) is attached.`,
  ]
    .filter((line) => line !== undefined)
    .join("\n");

  if (transport.provider === "resend") {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}`,
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM.trim(),
        to: [emailCheck.email],
        subject,
        text: textBody,
        attachments: [{ filename: fileName, content: cleanBase64 }],
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return {
        ok: false,
        statusCode: 502,
        message: `Resend email delivery failed (HTTP ${res.status}): ${errText || "Provider rejected request"}`,
      };
    }

    const data = await res.json().catch(() => ({}));
    return {
      ok: true,
      delivered: true,
      provider: "resend",
      messageId: data.id ?? null,
    };
  }

  if (transport.provider === "sendgrid") {
    const res = await fetch("https://api.sendgrid.com/v3/mail/send", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.SENDGRID_API_KEY.trim()}`,
      },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: emailCheck.email }] }],
        from: { email: process.env.EMAIL_FROM.trim() },
        subject,
        content: [{ type: "text/plain", value: textBody }],
        attachments: [
          {
            content: cleanBase64,
            filename: fileName,
            type: "application/pdf",
            disposition: "attachment",
          },
        ],
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return {
        ok: false,
        statusCode: 502,
        message: `SendGrid email delivery failed (HTTP ${res.status}): ${errText || "Provider rejected request"}`,
      };
    }

    return {
      ok: true,
      delivered: true,
      provider: "sendgrid",
      messageId: res.headers.get("x-message-id") ?? null,
    };
  }

  // SMTP transport
  const fromEmail =
    process.env.EMAIL_FROM?.trim() || process.env.SMTP_USER.trim();
  const mimeMessage = buildMimeWithPdfAttachment({
    from: fromEmail,
    to: emailCheck.email,
    subject,
    textBody,
    fileName,
    pdfBase64: cleanBase64,
  });

  try {
    await sendViaSmtp({
      host: process.env.SMTP_HOST.trim(),
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === "true",
      user: process.env.SMTP_USER.trim(),
      pass: process.env.SMTP_PASS.trim(),
      from: fromEmail,
      to: emailCheck.email,
      mimeMessage,
    });
    return {
      ok: true,
      delivered: true,
      provider: "smtp",
      messageId: null,
    };
  } catch (err) {
    return {
      ok: false,
      statusCode: 502,
      message:
        err instanceof Error
          ? `SMTP email delivery failed: ${err.message}`
          : "SMTP email delivery failed.",
    };
  }
}

export async function deliverPlainTextEmail({ toEmail, subject, textBody }) {
  const emailCheck = await verifyRecipientEmailAddress(toEmail);
  if (!emailCheck.valid) {
    return { ok: false, statusCode: 400, message: emailCheck.error };
  }

  const transport = getConfiguredEmailTransportStatus();
  if (!transport.configured) {
    return {
      ok: false,
      statusCode: 503,
      code: "EMAIL_SERVICE_NOT_CONFIGURED",
      message:
        "Password reset emails require an email service (RESEND_API_KEY, SENDGRID_API_KEY, or SMTP credentials) configured in backend/.env.",
    };
  }

  if (transport.provider === "resend") {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}`,
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM.trim(),
        to: [emailCheck.email],
        subject,
        text: textBody,
      }),
    });
    if (!res.ok) {
      return { ok: false, statusCode: 502, message: `Resend failed (HTTP ${res.status}).` };
    }
    return { ok: true, delivered: true, provider: "resend" };
  }

  if (transport.provider === "sendgrid") {
    const res = await fetch("https://api.sendgrid.com/v3/mail/send", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.SENDGRID_API_KEY.trim()}`,
      },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: emailCheck.email }] }],
        from: { email: process.env.EMAIL_FROM.trim() },
        subject,
        content: [{ type: "text/plain", value: textBody }],
      }),
    });
    if (!res.ok) {
      return { ok: false, statusCode: 502, message: `SendGrid failed (HTTP ${res.status}).` };
    }
    return { ok: true, delivered: true, provider: "sendgrid" };
  }

  const fromEmail = process.env.EMAIL_FROM?.trim() || process.env.SMTP_USER.trim();
  const mimeMessage = [
    `From: ${fromEmail}`,
    `To: ${emailCheck.email}`,
    `Subject: ${subject}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="utf-8"',
    "",
    textBody,
    "",
  ].join("\r\n");

  try {
    await sendViaSmtp({
      host: process.env.SMTP_HOST.trim(),
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === "true",
      user: process.env.SMTP_USER.trim(),
      pass: process.env.SMTP_PASS.trim(),
      from: fromEmail,
      to: emailCheck.email,
      mimeMessage,
    });
    return { ok: true, delivered: true, provider: "smtp" };
  } catch (err) {
    return {
      ok: false,
      statusCode: 502,
      message: err instanceof Error ? `SMTP failed: ${err.message}` : "SMTP failed.",
    };
  }
}
