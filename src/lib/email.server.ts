/**
 * email.server.ts
 * Server-only email delivery helper supporting:
 *   1. SMTP via nodemailer (Gmail App Password, Outlook, or custom SMTP) — preferred when configured
 *   2. Resend HTTP API fallback (`RESEND_API_KEY`)
 *
 * Environment variables (server-only, never VITE_*):
 *   SMTP_USER / GMAIL_USER            Sender email (e.g. "yourname@gmail.com")
 *   SMTP_PASS / GMAIL_APP_PASSWORD    16-char Gmail App Password (or SMTP password)
 *   SMTP_HOST                         Optional (auto-detected for gmail.com / outlook.com)
 *   SMTP_PORT                         Optional (defaults to 465 for Gmail, 587 otherwise)
 *   RESEND_API_KEY                    Optional Resend API key fallback
 *   RESEND_FROM_EMAIL                 Optional Resend sender
 *   FEEDBACK_NOTIFY_EMAIL             Optional recipient override (defaults to "navneeth.25it@kct.ac.in")
 */

import nodemailer from "nodemailer";

const DEFAULT_NOTIFY_EMAIL = "navneeth.25it@kct.ac.in";
const DEFAULT_FROM_EMAIL = "KCT PULSE <onboarding@resend.dev>";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface FeedbackNotificationParams {
  name: string;
  email: string;
  subject: string;
  message: string;
}

export interface FeedbackReplyParams {
  to: string;
  toName: string;
  subject: string;
  replyText: string;
  originalMessage: string;
}

export interface EmailSendResult {
  sent: boolean;
  configured: boolean;
  error?: string;
}

function getSmtpConfig(): {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
} | null {
  const user = (process.env.SMTP_USER || process.env.GMAIL_USER || "").trim();
  const pass = (process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || "").trim();
  if (!user || !pass) return null;

  const domain = user.split("@")[1]?.toLowerCase() || "";
  let host = (process.env.SMTP_HOST || "").trim();
  let defaultPort = 587;

  if (!host) {
    if (domain === "gmail.com" || domain === "googlemail.com") {
      host = "smtp.gmail.com";
      defaultPort = 465;
    } else if (
      domain === "outlook.com" ||
      domain === "hotmail.com" ||
      domain === "live.com" ||
      domain === "msn.com"
    ) {
      host = "smtp-mail.outlook.com";
      defaultPort = 587;
    } else {
      host = "smtp.gmail.com";
      defaultPort = 465;
    }
  }

  const parsedPort = Number(process.env.SMTP_PORT || defaultPort);
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : defaultPort;
  return {
    host,
    port,
    secure: port === 465,
    user,
    pass,
  };
}

async function sendViaSmtp(payload: {
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
}): Promise<EmailSendResult> {
  const cfg = getSmtpConfig();
  if (!cfg) {
    return { sent: false, configured: false };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: {
        user: cfg.user,
        pass: cfg.pass,
      },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
    });

    await transporter.sendMail({
      from: `KCT PULSE <${cfg.user}>`,
      to: payload.to,
      replyTo: payload.replyTo,
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
    });
    return { sent: true, configured: true };
  } catch (err) {
    return {
      sent: false,
      configured: true,
      error: err instanceof Error ? err.message.slice(0, 200) : "SMTP error",
    };
  }
}

async function sendViaResend(
  payload: {
    from: string;
    to: string[];
    reply_to?: string;
    subject: string;
    text: string;
    html: string;
  },
  fetchFn: typeof fetch = fetch,
): Promise<EmailSendResult> {
  const apiKey = (process.env.RESEND_API_KEY || "").trim();
  if (!apiKey) {
    return { sent: false, configured: false, error: "No email provider configured." };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetchFn("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => `HTTP ${res.status}`);
      return { sent: false, configured: true, error: errText.slice(0, 200) };
    }
    return { sent: true, configured: true };
  } catch (err) {
    return {
      sent: false,
      configured: true,
      error: err instanceof Error ? err.message : "Network error",
    };
  } finally {
    clearTimeout(timer);
  }
}

async function dispatchEmail(
  params: {
    to: string;
    replyTo?: string;
    subject: string;
    text: string;
    html: string;
  },
  fetchFn: typeof fetch = fetch,
): Promise<EmailSendResult> {
  const smtpResult = await sendViaSmtp(params);
  if (smtpResult.configured) {
    if (smtpResult.sent) return smtpResult;
    // If SMTP failed and Resend is also configured, try Resend fallback
    const resendKey = (process.env.RESEND_API_KEY || "").trim();
    if (!resendKey) return smtpResult;
  }

  const fromEmail = (process.env.RESEND_FROM_EMAIL || DEFAULT_FROM_EMAIL).trim();
  return sendViaResend(
    {
      from: fromEmail,
      to: [params.to],
      reply_to: params.replyTo,
      subject: params.subject,
      text: params.text,
      html: params.html,
    },
    fetchFn,
  );
}

/**
 * Sends a notification email to the developer (navneeth.25it@kct.ac.in) whenever
 * a user submits feedback, with `replyTo` set to the submitter's email.
 */
export async function sendFeedbackNotificationEmail(
  params: FeedbackNotificationParams,
  fetchFn: typeof fetch = fetch,
): Promise<EmailSendResult> {
  const toEmail = (process.env.FEEDBACK_NOTIFY_EMAIL || DEFAULT_NOTIFY_EMAIL).trim();

  const text = [
    `New KCT PULSE Feedback Received`,
    `--------------------------------`,
    `From: ${params.name} <${params.email}>`,
    `Category: ${params.subject}`,
    ``,
    params.message,
    ``,
    `---`,
    `Reply directly to this email to respond to ${params.email}.`,
  ].join("\n");

  const html = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:600px;margin:0 auto;padding:20px;border:1px solid #e5e7eb;border-radius:12px;">
      <h2 style="margin:0 0 12px;color:#0f172a;">New KCT PULSE Feedback</h2>
      <p style="margin:4px 0;color:#334155;"><strong>From:</strong> ${escapeHtml(params.name)} (${escapeHtml(params.email)})</p>
      <p style="margin:4px 0 16px;color:#334155;"><strong>Category:</strong> ${escapeHtml(params.subject)}</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:14px;white-space:pre-wrap;color:#0f172a;">${escapeHtml(params.message)}</div>
      <p style="margin:16px 0 0;font-size:12px;color:#64748b;">Hit <strong>Reply</strong> in your mail app to respond directly to ${escapeHtml(params.email)}.</p>
    </div>
  `;

  return dispatchEmail(
    {
      to: toEmail,
      replyTo: params.email,
      subject: `[KCT PULSE Feedback] ${params.subject} — ${params.name}`,
      text,
      html,
    },
    fetchFn,
  );
}

/**
 * Sends a direct admin reply email back to a feedback submitter.
 */
export async function sendFeedbackReplyEmail(
  params: FeedbackReplyParams,
  fetchFn: typeof fetch = fetch,
): Promise<EmailSendResult> {
  const replyToEmail = (process.env.FEEDBACK_NOTIFY_EMAIL || DEFAULT_NOTIFY_EMAIL).trim();
  const cleanSubject = params.subject.replace(/^Re:\s*/i, "");

  const text = [
    `Hi ${params.toName},`,
    ``,
    params.replyText,
    ``,
    `--`,
    `KCT PULSE Team (${replyToEmail})`,
    ``,
    `Original feedback:`,
    `> ${params.originalMessage.replace(/\n/g, "\n> ")}`,
  ].join("\n");

  const html = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:600px;margin:0 auto;padding:20px;border:1px solid #e5e7eb;border-radius:12px;">
      <p style="margin:0 0 12px;color:#0f172a;">Hi ${escapeHtml(params.toName)},</p>
      <div style="white-space:pre-wrap;color:#0f172a;line-height:1.6;">${escapeHtml(params.replyText)}</div>
      <p style="margin:18px 0 12px;font-size:13px;color:#475569;">— KCT PULSE Team (<a href="mailto:${escapeHtml(replyToEmail)}">${escapeHtml(replyToEmail)}</a>)</p>
      <div style="margin-top:16px;padding-top:12px;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;white-space:pre-wrap;"><strong>Your original feedback:</strong><br/>${escapeHtml(params.originalMessage)}</div>
    </div>
  `;

  return dispatchEmail(
    {
      to: params.to,
      replyTo: replyToEmail,
      subject: `Re: ${cleanSubject} — KCT PULSE`,
      text,
      html,
    },
    fetchFn,
  );
}
