/**
 * account-verification-handler.server.ts
 * Server-only handler for reading and persisting institutional account verification
 * in Supabase using supabaseAdmin after cryptographic Firebase ID token verification.
 */

import {
  AuthError,
  createGoogleJwksProvider,
  extractBearerToken,
  resolveFirebaseProjectId,
  verifyFirebaseIdToken,
  type FirebaseIdentity,
} from "./firebase-token.server";
import { checkAdminViaSupabase } from "./ai-handlers.server";
import type { AccountVerificationRecord } from "./account-verification";

export class VerificationRequestError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "VerificationRequestError";
    this.status = status;
  }
}

function isKctInstitutionalIdentity(identity: FirebaseIdentity): boolean {
  const email = (identity.email ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@kct\.ac\.in$/.test(email)) return false;
  if (identity.emailVerified) return true;
  const firebaseClaim = identity.claims?.firebase as { sign_in_provider?: unknown } | undefined;
  const provider =
    typeof firebaseClaim?.sign_in_provider === "string"
      ? firebaseClaim.sign_in_provider.toLowerCase()
      : "";
  return provider === "microsoft.com" || provider === "google.com";
}

async function verifyCaller(authorization: string | null | undefined): Promise<{
  identity: FirebaseIdentity;
  token: string;
}> {
  const env = process.env as Record<string, string | undefined>;
  let token: string;
  let identity: FirebaseIdentity;
  try {
    token = extractBearerToken(authorization);
    identity = await verifyFirebaseIdToken(token, {
      projectId: resolveFirebaseProjectId(env),
      getKeys: createGoogleJwksProvider(fetch),
    });
  } catch (err) {
    if (err instanceof AuthError) {
      throw new VerificationRequestError(err.status, err.message);
    }
    throw new VerificationRequestError(401, "Authentication required.");
  }

  if (!isKctInstitutionalIdentity(identity)) {
    throw new VerificationRequestError(403, "A verified @kct.ac.in account is required.");
  }

  return { identity, token };
}

const SUPERADMIN_EMAILS = new Set(["navneeth.25it@kct.ac.in", "tharun.25ei@kct.ac.in"]);

async function isAuthorizedAdmin(
  token: string,
  identity: FirebaseIdentity,
): Promise<boolean> {
  const email = (identity.email ?? "").trim().toLowerCase();
  if (isKctInstitutionalIdentity(identity) && SUPERADMIN_EMAILS.has(email)) {
    return true;
  }
  const env = process.env as Record<string, string | undefined>;
  return checkAdminViaSupabase(env, token, identity, fetch);
}

export async function handleGetAccountVerifications(
  authorization: string | null | undefined,
  input: { uid?: string } = {},
): Promise<AccountVerificationRecord[]> {
  const { identity, token } = await verifyCaller(authorization);
  const isAdmin = await isAuthorizedAdmin(token, identity);
  const targetUid = isAdmin ? input.uid : identity.uid;

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const query = supabaseAdmin
    .from("account_verifications")
    .select("uid, email, verified, verified_at, verified_by, source");

  const { data, error } = targetUid ? await query.eq("uid", targetUid) : await query;
  if (error) {
    throw new VerificationRequestError(500, error.message);
  }

  return (data ?? []).map((row) => ({
    uid: row.uid,
    email: row.email,
    verified: row.verified,
    verifiedAt: row.verified_at,
    verifiedBy: row.verified_by,
    source: (row.source as AccountVerificationRecord["source"]) || "admin_override",
  }));
}

export async function handleSetAccountVerification(
  authorization: string | null | undefined,
  input: {
    uid: string;
    email?: string;
    verified: boolean;
    verifiedBy?: string;
  },
): Promise<{ ok: true }> {
  const { identity, token } = await verifyCaller(authorization);
  const isAdmin = await isAuthorizedAdmin(token, identity);
  if (!isAdmin) {
    throw new VerificationRequestError(403, "Administrator access is required.");
  }

  const uid = (input.uid ?? "").trim();
  if (!uid) {
    throw new VerificationRequestError(400, "Target user ID is required.");
  }

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  if (input.verified) {
    const { error } = await supabaseAdmin.from("account_verifications").upsert({
      uid,
      email: (input.email ?? "").trim().toLowerCase(),
      verified: true,
      verified_at: new Date().toISOString(),
      verified_by: (input.verifiedBy ?? "Developer Administrator").trim(),
      source: "admin_override",
    });
    if (error) throw new VerificationRequestError(500, error.message);
  } else {
    const { error } = await supabaseAdmin.from("account_verifications").delete().eq("uid", uid);
    if (error) throw new VerificationRequestError(500, error.message);
  }

  return { ok: true };
}
