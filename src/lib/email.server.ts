/**
 * email.server.ts
 * Server-only email delivery helper using Resend HTTP API (zero extra npm dependencies).
 *
 * Environment variables (server-only, never VITE_*):
 *   RESEND_API_KEY          API key from resend.com (3,000 free emails/month)
 *   RESEND_FROM_EMAIL       Optional sender address (defaults to "KCT PULSE <onboarding@resend.dev>")
 *   FEEDBACK_NOTIFY_EMAIL   Optional recipient override (defaults to "navneeth.25it@kct.ac.in")
 */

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
    return { sent: false, configured: false, error: "RESEND_API_KEY is not configured." };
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

/**
 * Sends a notification email to the developer (navneeth.25it@kct.ac.in) whenever
 * a user submits feedback, with `reply_to` set to the submitter's email.
 */
export async function sendFeedbackNotificationEmail(
  params: FeedbackNotificationParams,
  fetchFn: typeof fetch = fetch,
): Promise<EmailSendResult> {
  const toEmail = (process.env.FEEDBACK_NOTIFY_EMAIL || DEFAULT_NOTIFY_EMAIL).trim();
  const fromEmail = (process.env.RESEND_FROM_EMAIL || DEFAULT_FROM_EMAIL).trim();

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

  return sendViaResend(
    {
      from: fromEmail,
      to: [toEmail],
      reply_to: params.email,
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
  const fromEmail = (process.env.RESEND_FROM_EMAIL || DEFAULT_FROM_EMAIL).trim();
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

  return sendViaResend(
    {
      from: fromEmail,
      to: [params.to],
      reply_to: replyToEmail,
      subject: `Re: ${cleanSubject} — KCT PULSE`,
      text,
      html,
    },
    fetchFn,
  );
}
