/**
 * developer-access.ts
 * Browser-side developer portal gate based on the signed-in Firebase identity and the
 * caller's own row in public.user_roles (readable through the existing
 * "Users can view own roles" policy, keyed on public.auth_uid()).
 *
 * This only decides what the UI shows. Every privileged developer RPC re-checks
 * public.is_platform_admin() in the database.
 */

import { sendEmailVerification } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { supabase } from "@/integrations/supabase/client";
import {
  LEGACY_DEVELOPER_STORAGE_KEYS,
  recheckDeveloperVerification,
  runDeveloperAccessCheck,
  type DeveloperAccessDecision,
  type VerificationRecheck,
} from "./developer-access-policy";
import {
  sendVerificationEmail,
  verificationActionCodeSettings,
  type SendVerificationResult,
} from "./email-verification";

export {
  DEVELOPER_ACCESS_MESSAGES,
  VERIFICATION_RECHECK_MESSAGES,
  evaluateDeveloperAccess,
  type DeveloperAccessDecision,
  type DeveloperAccessReason,
  type VerificationRecheck,
} from "./developer-access-policy";

/** Removes any value left by the retired passkey gate from browser storage. */
export function clearLegacyDeveloperStorage(): void {
  if (typeof window === "undefined") return;
  for (const key of LEGACY_DEVELOPER_STORAGE_KEYS) {
    try {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    } catch {
      // Storage may be unavailable (private mode); nothing to clear.
    }
  }
}

/** Reads the caller's own admin row. Returns null when the lookup fails. */
async function lookupOwnAdminRole(uid: string): Promise<boolean | null> {
  try {
    const { data, error } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", uid)
      .eq("role", "admin")
      .maybeSingle();
    return error ? null : !!data;
  } catch {
    return null;
  }
}

/** Checks whether the current Firebase user may open the developer portal UI. */
export function checkDeveloperAccess(): Promise<DeveloperAccessDecision> {
  return runDeveloperAccessCheck({ user: auth.currentUser, lookupAdminRole: lookupOwnAdminRole });
}

/**
 * Re-reads verification from Firebase after the user follows the verification link, then
 * re-runs the access policy. Never treats the email as verified on its own.
 */
export function recheckEmailVerification(): Promise<VerificationRecheck> {
  return recheckDeveloperVerification({
    user: auth.currentUser,
    lookupAdminRole: lookupOwnAdminRole,
  });
}

/** Asks Firebase to send a verification link to the signed-in user's own email address. */
export function sendDeveloperVerificationEmail(): Promise<SendVerificationResult> {
  const settings =
    typeof window === "undefined"
      ? undefined
      : verificationActionCodeSettings(window.location.origin);
  return sendVerificationEmail(
    auth.currentUser,
    (user) => sendEmailVerification(user, settings),
    settings ? (user) => sendEmailVerification(user) : undefined,
  );
}
