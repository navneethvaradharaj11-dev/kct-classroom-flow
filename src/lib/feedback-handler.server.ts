/**
 * feedback-handler.server.ts
 * Server-only handler for KCT PULSE feedback submissions.
 *
 * Security architecture:
 * 1. Validates the complete feedback payload on the server (name, email, subject, message, honeypot).
 * 2. Enforces server-side rate limiting: 5 submissions per 10 minutes per client identity.
 * 3. Extracts client IP securely: trusts edge-verified `x-real-ip` / `x-vercel-ip` or rightmost
 *    proxy hops in `x-forwarded-for` to prevent client IP header spoofing.
 * 4. Inserts sanitized feedback into Supabase `contact_messages` table.
 *
 * NOTE ON SERVERLESS RATE LIMITING:
 * The in-memory sliding-window rate limiter bounds abuse per serverless container instance.
 * Because serverless functions execute across ephemeral, autoscaling worker instances without
 * shared memory, in-memory limits are per-instance rather than globally synchronized.
 */

import { validateFeedbackPayload } from "./feedback-validator";
import { supabase } from "@/integrations/supabase/client";
import {
  sendFeedbackNotificationEmail,
  sendFeedbackReplyEmail,
  type EmailSendResult,
} from "./email.server";

export interface FeedbackSubmissionInput {
  name: string;
  email: string;
  subject?: string;
  message: string;
  honeypot?: string;
}

export interface FeedbackSubmissionOutput {
  success: boolean;
  delivered: boolean;
  message: string;
}

export class FeedbackSubmissionError extends Error {
  readonly status: number;
  readonly fieldErrors?: { name?: string; email?: string; message?: string };

  constructor(
    status: number,
    message: string,
    fieldErrors?: { name?: string; email?: string; message?: string },
  ) {
    super(message);
    this.name = "FeedbackSubmissionError";
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

// ─── IP Address Resolution & Anti-Spoofing ──────────────────────────────────

function isValidIpFormat(ip: string): boolean {
  // IPv4 format validation
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(ip)) {
    const octets = ip.split(".").map(Number);
    return octets.every((o) => o >= 0 && o <= 255);
  }
  // IPv6 format validation
  if (/^[a-fA-F0-9:]{2,39}$/.test(ip) && ip.includes(":")) {
    return true;
  }
  return false;
}

/**
 * Resolves a trustworthy client identity string for rate limiting.
 *
 * Security Considerations:
 * - On reverse proxies (such as Vercel Edge), `x-real-ip` and `x-vercel-ip` are injected
 *   by the edge proxy and cannot be spoofed by incoming client request headers.
 * - `x-forwarded-for` can contain client-forged prefixes (e.g. `X-Forwarded-For: 1.1.1.1`).
 *   If x-real-ip is absent, we inspect x-forwarded-for from right to left: the rightmost
 *   entry is the one appended by the immediate trusted ingress proxy.
 */
export function resolveClientIp(headers: {
  get: (name: string) => string | null | undefined;
}): string {
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp && isValidIpFormat(realIp)) {
    return realIp;
  }

  const vercelIp = headers.get("x-vercel-ip")?.trim();
  if (vercelIp && isValidIpFormat(vercelIp)) {
    return vercelIp;
  }

  const forwardedFor = headers.get("x-forwarded-for");
  if (forwardedFor) {
    const parts = forwardedFor.split(",").map((s) => s.trim());
    for (let i = parts.length - 1; i >= 0; i--) {
      if (isValidIpFormat(parts[i])) {
        return parts[i];
      }
    }
  }

  return "127.0.0.1";
}

// ─── Rate Limiter (5 per 10 minutes) ─────────────────────────────────────────

export const FEEDBACK_RATE_LIMIT = 5;
export const FEEDBACK_RATE_WINDOW_MS = 10 * 60_000; // 10 minutes

export class FeedbackRateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    readonly limit: number = FEEDBACK_RATE_LIMIT,
    readonly windowMs: number = FEEDBACK_RATE_WINDOW_MS,
    private readonly now: () => number = Date.now,
  ) {}

  check(identifier: string): boolean {
    const current = this.now();
    const recent = (this.hits.get(identifier) ?? []).filter((t) => current - t < this.windowMs);
    if (recent.length >= this.limit) {
      this.hits.set(identifier, recent);
      return false;
    }
    recent.push(current);
    this.hits.set(identifier, recent);
    if (this.hits.size > 2000) this.prune(current);
    return true;
  }

  private prune(current: number) {
    for (const [key, times] of this.hits) {
      if (times.every((t) => current - t >= this.windowMs)) {
        this.hits.delete(key);
      }
    }
  }

  reset(): void {
    this.hits.clear();
  }
}

export const defaultFeedbackRateLimiter = new FeedbackRateLimiter();

// ─── Main Handler ───────────────────────────────────────────────────────────

export interface FeedbackHandlerDependencies {
  rateLimiter?: FeedbackRateLimiter;
  dbInsert?: (record: {
    name: string;
    email: string;
    subject: string;
    message: string;
    user_id: string | null;
    status: string;
  }) => Promise<{ error: { message: string } | null }>;
  fetchFn?: typeof fetch;
  notifyEmail?: (params: {
    name: string;
    email: string;
    subject: string;
    message: string;
  }) => Promise<EmailSendResult>;
}

export async function handleFeedbackSubmission(
  input: FeedbackSubmissionInput,
  headers: { get: (name: string) => string | null | undefined },
  deps: FeedbackHandlerDependencies = {},
): Promise<FeedbackSubmissionOutput> {
  // 1. Honeypot entrapment — bots that populate hidden honeypots receive fake success
  if (input.honeypot && input.honeypot.trim().length > 0) {
    return {
      success: true,
      delivered: false,
      message: "Feedback submitted successfully.",
    };
  }

  // 2. Client Identity Resolution & Rate Limiting (5 requests per 10 minutes)
  const clientIp = resolveClientIp(headers);
  const limiter = deps.rateLimiter ?? defaultFeedbackRateLimiter;

  if (!limiter.check(clientIp)) {
    throw new FeedbackSubmissionError(
      429,
      "Too many feedback submissions. Please wait a few minutes before submitting again.",
    );
  }

  // 3. Complete Server-Side Input Validation
  const subject = (input.subject || "General Feedback").trim().slice(0, 100);

  const validationResult = validateFeedbackPayload({
    name: input.name ?? "",
    email: input.email ?? "",
    message: input.message ?? "",
  });

  if (!validationResult.ok) {
    const primaryError =
      validationResult.errors.name ??
      validationResult.errors.email ??
      validationResult.errors.message ??
      "Validation failed.";
    throw new FeedbackSubmissionError(400, primaryError, validationResult.errors);
  }

  const safeName = validationResult.normalisedName!;
  const safeEmail = validationResult.normalisedEmail!;
  const safeMessage = validationResult.normalisedMessage!;

  // 4. Resolve authenticated user ID if bearer token was provided
  let callerUserId: string | null = null;
  const authHeader = headers.get("authorization") || headers.get("Authorization");
  if (authHeader && /^Bearer\s+/i.test(authHeader.trim())) {
    try {
      const {
        createGoogleJwksProvider,
        extractBearerToken,
        resolveFirebaseProjectId,
        verifyFirebaseIdToken,
      } = await import("./firebase-token.server");
      const token = extractBearerToken(authHeader);
      if (token) {
        const env = process.env as Record<string, string | undefined>;
        const identity = await verifyFirebaseIdToken(token, {
          projectId: resolveFirebaseProjectId(env),
          getKeys: createGoogleJwksProvider(deps.fetchFn ?? fetch),
        });
        callerUserId = identity.uid;
      }
    } catch {
      // Unauthenticated or expired token — proceed with null user_id (anonymous feedback is permitted by RLS)
      callerUserId = null;
    }
  }

  // 5. Persist to Database (Supabase contact_messages table)
  const recordToInsert = {
    name: safeName,
    email: safeEmail,
    subject,
    message: safeMessage,
    user_id: callerUserId,
    status: "unread",
  };

  if (deps.dbInsert) {
    const dbRes = await deps.dbInsert(recordToInsert);
    if (dbRes.error) {
      console.error("[Feedback] Database persistence failed:", dbRes.error.message);
      throw new FeedbackSubmissionError(500, "Failed to save message. Please try again.");
    }
  } else {
    const { error: dbError } = await supabase.from("contact_messages").insert(recordToInsert);
    if (dbError) {
      console.error("[Feedback] Database persistence failed:", dbError.message);
      throw new FeedbackSubmissionError(500, "Failed to save message. Please try again.");
    }
  }

  // 6. Forward notification email to navneeth.25it@kct.ac.in (non-blocking for DB success)
  try {
    const emailResult = deps.notifyEmail
      ? await deps.notifyEmail({
          name: safeName,
          email: safeEmail,
          subject,
          message: safeMessage,
        })
      : await sendFeedbackNotificationEmail(
          {
            name: safeName,
            email: safeEmail,
            subject,
            message: safeMessage,
          },
          deps.fetchFn ?? fetch,
        );
    if (!emailResult.sent && emailResult.configured) {
      console.warn("[Feedback] Email notification skipped/failed:", emailResult.error);
    }
  } catch (err) {
    console.warn("[Feedback] Email notification error:", err);
  }

  return {
    success: true,
    delivered: true,
    message: "Feedback submitted successfully.",
  };
}

export interface FeedbackReplyInput {
  messageId?: string;
  to: string;
  toName: string;
  subject: string;
  replyText: string;
  originalMessage: string;
}

export interface FeedbackReplyOutput extends EmailSendResult {
  repliedAt?: string;
  repliedBy?: string;
}

export async function handleFeedbackReply(
  input: FeedbackReplyInput,
  headers: { get: (name: string) => string | null | undefined },
): Promise<FeedbackReplyOutput> {
  const authHeader = headers.get("authorization") || headers.get("Authorization");
  const {
    AuthError,
    createGoogleJwksProvider,
    extractBearerToken,
    resolveFirebaseProjectId,
    verifyFirebaseIdToken,
  } = await import("./firebase-token.server");
  const { checkAdminViaSupabase } = await import("./ai-handlers.server");

  let token: string;
  let identity;
  try {
    token = extractBearerToken(authHeader);
    const env = process.env as Record<string, string | undefined>;
    identity = await verifyFirebaseIdToken(token, {
      projectId: resolveFirebaseProjectId(env),
      getKeys: createGoogleJwksProvider(fetch),
    });
  } catch (err) {
    if (err instanceof AuthError) {
      throw new FeedbackSubmissionError(err.status, err.message);
    }
    throw new FeedbackSubmissionError(401, "Authentication required.");
  }

  const isAdmin = await checkAdminViaSupabase(
    process.env as Record<string, string | undefined>,
    token,
    identity,
    fetch,
  );
  if (!isAdmin) {
    throw new FeedbackSubmissionError(403, "Administrator access is required.");
  }

  const to = (input.to || "").trim();
  const replyText = (input.replyText || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    throw new FeedbackSubmissionError(400, "Invalid recipient email address.");
  }
  if (replyText.length < 2 || replyText.length > 5000) {
    throw new FeedbackSubmissionError(400, "Reply message must be between 2 and 5000 characters.");
  }

  const sendRes = await sendFeedbackReplyEmail({
    to,
    toName: (input.toName || "User").trim().slice(0, 120),
    subject: (input.subject || "KCT PULSE Feedback").trim().slice(0, 120),
    replyText,
    originalMessage: (input.originalMessage || "").slice(0, 3000),
  });

  if (!sendRes.sent) {
    return sendRes;
  }

  const repliedAt = new Date().toISOString();
  const repliedBy = (identity.email || "navneeth.25it@kct.ac.in").trim();

  if (input.messageId) {
    try {
      const env = process.env as Record<string, string | undefined>;
      const supabaseUrl = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || "").trim();
      const serviceRoleKey = (env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
      if (supabaseUrl && serviceRoleKey) {
        const { createClient } = await import("@supabase/supabase-js");
        const admin = createClient(supabaseUrl, serviceRoleKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { error: updateErr } = await admin
          .from("contact_messages")
          .update({
            status: "read",
            reply_message: replyText,
            replied_at: repliedAt,
            replied_by: repliedBy,
          } as Record<string, unknown>)
          .eq("id", input.messageId);
        if (updateErr) {
          // If reply columns are not yet migrated, still mark as read
          await admin.from("contact_messages").update({ status: "read" }).eq("id", input.messageId);
        }
      }
    } catch {
      // Non-fatal: email was already sent successfully
    }
  }

  return {
    ...sendRes,
    repliedAt,
    repliedBy,
  };
}
