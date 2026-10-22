/**
 * developer-access-policy.ts
 * Pure decision logic for the developer portal UI gate.
 *
 * This is a usability gate only. The database enforces the same rule in
 * public.is_platform_admin(): a verified @kct.ac.in Firebase identity whose UID has the
 * 'admin' role. No shared passkey is accepted anywhere.
 *
 * The access checks below take the Firebase user and the role lookup as arguments, so
 * they stay free of Firebase and Supabase imports and can be tested directly.
 */

import { refreshEmailVerification, type VerifiableUser } from "./email-verification";

export type DeveloperAccessReason =
  "signed_out" | "email_domain" | "email_unverified" | "not_admin" | "check_failed";

export type DeveloperAccessDecision =
  { allowed: true } | { allowed: false; reason: DeveloperAccessReason };

export interface DeveloperAccessInput {
  signedIn: boolean;
  email: string | null | undefined;
  emailVerified: boolean;
  /** null means the admin-role lookup failed. */
  isAdmin: boolean | null;
}

const KCT_EMAIL = /^[^@\s]+@kct\.ac\.in$/;

export function isKctEmail(email: string | null | undefined): boolean {
  return KCT_EMAIL.test((email ?? "").trim().toLowerCase());
}

export function evaluateDeveloperAccess(input: DeveloperAccessInput): DeveloperAccessDecision {
  if (!input.signedIn) return { allowed: false, reason: "signed_out" };
  if (!isKctEmail(input.email)) return { allowed: false, reason: "email_domain" };
  if (!input.emailVerified) return { allowed: false, reason: "email_unverified" };
  if (input.isAdmin === null) return { allowed: false, reason: "check_failed" };
  if (!input.isAdmin) return { allowed: false, reason: "not_admin" };
  return { allowed: true };
}

export const DEVELOPER_ACCESS_MESSAGES: Record<DeveloperAccessReason, string> = {
  signed_out: "Sign in with your @kct.ac.in administrator account to open the developer portal.",
  email_domain: "Only official @kct.ac.in administrator accounts can open the developer portal.",
  email_unverified: "Verify your @kct.ac.in email address before opening the developer portal.",
  not_admin: "Your account does not have the administrator role.",
  check_failed: "Could not verify administrator access. Please try again.",
};

// ─── Access checks ───────────────────────────────────────────────────────────

/** The parts of a Firebase User the access checks use. */
export interface AccessCheckUser extends VerifiableUser {
  readonly uid: string;
  readonly email: string | null;
}

export interface DeveloperAccessDeps {
  user: AccessCheckUser | null;
  /** Reads the caller's own admin row: true or false, or null when the lookup failed. */
  lookupAdminRole: (uid: string) => Promise<boolean | null>;
}

/**
 * Applies the policy for a known verification state. The policy denies unverified and
 * non-KCT emails before it looks at the role, so the role lookup runs only for a
 * verified @kct.ac.in identity.
 */
async function decideAccess(
  user: AccessCheckUser,
  emailVerified: boolean,
  lookupAdminRole: DeveloperAccessDeps["lookupAdminRole"],
): Promise<DeveloperAccessDecision> {
  const base = { signedIn: true, email: user.email, emailVerified };
  if (!emailVerified || !isKctEmail(user.email)) {
    return evaluateDeveloperAccess({ ...base, isAdmin: null });
  }
  let isAdmin: boolean | null;
  try {
    isAdmin = await lookupAdminRole(user.uid);
  } catch {
    isAdmin = null;
  }
  return evaluateDeveloperAccess({ ...base, isAdmin });
}

/**
 * Checks portal access on page load or on demand. Reads the cached token first; if it
 * says the email is unverified, reloads the user and force-refreshes the token once to
 * pick up a verification completed elsewhere. A failed refresh counts as unverified.
 */
export async function runDeveloperAccessCheck({
  user,
  lookupAdminRole,
}: DeveloperAccessDeps): Promise<DeveloperAccessDecision> {
  if (!user) {
    return evaluateDeveloperAccess({
      signedIn: false,
      email: null,
      emailVerified: false,
      isAdmin: false,
    });
  }

  let emailVerified: boolean;
  try {
    const token = await user.getIdTokenResult();
    emailVerified = token.claims.email_verified === true;
  } catch {
    // Without a readable token neither verification nor the role can be confirmed.
    return evaluateDeveloperAccess({
      signedIn: true,
      email: user.email,
      emailVerified: user.emailVerified,
      isAdmin: null,
    });
  }

  if (!emailVerified) {
    try {
      emailVerified = await refreshEmailVerification(user);
    } catch {
      emailVerified = false;
    }
  }
  return decideAccess(user, emailVerified, lookupAdminRole);
}

export type VerificationRecheck =
  | { status: "signed_out" }
  | { status: "refresh_failed" }
  | { status: "unverified" }
  | { status: "verified"; decision: DeveloperAccessDecision };

export const VERIFICATION_RECHECK_MESSAGES: Record<
  Exclude<VerificationRecheck["status"], "verified">,
  string
> = {
  signed_out: DEVELOPER_ACCESS_MESSAGES.signed_out,
  refresh_failed:
    "Could not refresh your verification status. Check your connection and try again.",
  unverified:
    "Your email is still unverified. Open the link in the verification email first, then choose Re-check verification.",
};

/**
 * Explicit re-check after the user follows the verification link. Always reloads the
 * user and force-refreshes the token, and runs the policy and role lookup only once
 * Firebase reports the email as verified.
 */
export async function recheckDeveloperVerification({
  user,
  lookupAdminRole,
}: DeveloperAccessDeps): Promise<VerificationRecheck> {
  if (!user) return { status: "signed_out" };
  let verified: boolean;
  try {
    verified = await refreshEmailVerification(user);
  } catch {
    return { status: "refresh_failed" };
  }
  if (!verified) return { status: "unverified" };
  return { status: "verified", decision: await decideAccess(user, true, lookupAdminRole) };
}

/** Legacy browser-storage keys from the retired passkey gate. Cleared on load. */
export const LEGACY_DEVELOPER_STORAGE_KEYS = [
  "kct_dev_auth",
  "kct_dev_auth_time",
  "kct_dev_auth_hash",
  "kct_dev_passkey",
] as const;
