/**
 * email-verification.ts
 * Pure helpers for requesting and re-reading Firebase email verification.
 *
 * Verification is only ever read from Firebase. Nothing here marks an email verified
 * locally or changes token claims. The Firebase user and the send function are passed
 * in, so this logic runs in tests without a Firebase app.
 */

import { isAllowedOrigin } from "./cors-policy";

/** The parts of a Firebase User these helpers use. */
export interface VerifiableUser {
  readonly emailVerified: boolean;
  reload(): Promise<void>;
  getIdTokenResult(forceRefresh?: boolean): Promise<{ claims: Record<string, unknown> }>;
}

/**
 * Reloads the user from Firebase and force-refreshes the ID token.
 * Returns true only when both the reloaded user record and the fresh token report a
 * verified email. Throws if either call fails; callers must treat that as unverified.
 */
export async function refreshEmailVerification(user: VerifiableUser): Promise<boolean> {
  await user.reload();
  const token = await user.getIdTokenResult(true);
  return token.claims.email_verified === true && user.emailVerified === true;
}

// ─── Sending the verification email ──────────────────────────────────────────

export type SendVerificationFailure =
  | "signed_out"
  | "already_verified"
  | "session_expired"
  | "too_many_requests"
  | "network"
  | "unavailable";

export type SendVerificationResult = { ok: true } | { ok: false; reason: SendVerificationFailure };

export const SEND_VERIFICATION_MESSAGES: Record<SendVerificationFailure, string> = {
  signed_out: "Sign in with your @kct.ac.in account before requesting a verification email.",
  already_verified: "Your email is already verified. Choose Re-check verification to continue.",
  session_expired:
    "Your sign-in has expired. Sign in again, then request a new verification email.",
  too_many_requests:
    "Too many verification emails were requested. Wait a few minutes, then try again.",
  network: "Could not reach the sign-in service. Check your connection and try again.",
  unavailable: "The verification email could not be sent. Please try again later.",
};

export const VERIFICATION_EMAIL_SENT_MESSAGE =
  "Verification email sent. Open the link in your @kct.ac.in inbox, then choose Re-check verification.";

function errorCode(err: unknown): string {
  return typeof err === "object" && err !== null && "code" in err
    ? String((err as { code: unknown }).code)
    : "";
}

/** Firebase rejects the return link when the site address isn't an authorized domain. */
const RETURN_LINK_REJECTED = new Set([
  "auth/unauthorized-continue-uri",
  "auth/invalid-continue-uri",
  "auth/missing-continue-uri",
]);

/** Maps a Firebase error to a fixed reason. The raw error, which may echo account details, is never returned. */
function classifySendError(err: unknown): SendVerificationFailure {
  switch (errorCode(err)) {
    case "auth/too-many-requests":
      return "too_many_requests";
    case "auth/network-request-failed":
      return "network";
    case "auth/user-token-expired":
    case "auth/user-disabled":
    case "auth/user-not-found":
    case "auth/requires-recent-login":
      return "session_expired";
    default:
      return "unavailable";
  }
}

/**
 * Asks Firebase to email a verification link to the signed-in user's own address.
 * `send` is Firebase's sendEmailVerification bound to the caller's return link.
 * `sendWithoutReturnLink` is used once if Firebase rejects that link because the site
 * address isn't an authorized domain (for example a preview deployment): the email is
 * still sent, and Firebase shows its own confirmation page instead of redirecting.
 */
export async function sendVerificationEmail<U extends VerifiableUser>(
  user: U | null,
  send: (user: U) => Promise<void>,
  sendWithoutReturnLink?: (user: U) => Promise<void>,
): Promise<SendVerificationResult> {
  if (!user) return { ok: false, reason: "signed_out" };
  if (user.emailVerified) return { ok: false, reason: "already_verified" };
  try {
    await send(user);
    return { ok: true };
  } catch (err) {
    if (!sendWithoutReturnLink || !RETURN_LINK_REJECTED.has(errorCode(err))) {
      return { ok: false, reason: classifySendError(err) };
    }
  }
  try {
    await sendWithoutReturnLink(user);
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: classifySendError(err) };
  }
}

// ─── Return link ─────────────────────────────────────────────────────────────

/** Where the verification link returns to after Firebase applies it. */
export const VERIFICATION_RETURN_PATH = "/developer";

/**
 * Action-code settings for the verification email. The return link is the developer
 * portal on this site's own origin, and only when that origin is on the existing
 * allowlist (src/lib/cors-policy.ts). Nothing comes from user input, and Firebase also
 * rejects origins missing from the project's authorized domains. Without a trusted
 * origin, no return link is set and Firebase shows its own confirmation page.
 */
export function verificationActionCodeSettings(
  origin: string,
): { url: string; handleCodeInApp: false } | undefined {
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return undefined;
  }
  const isLocal = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  if (parsed.protocol !== "https:" && !isLocal) return undefined;
  if (!isAllowedOrigin(parsed.origin)) return undefined;
  return { url: `${parsed.origin}${VERIFICATION_RETURN_PATH}`, handleCodeInApp: false };
}
