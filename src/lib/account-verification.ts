/**
 * Account Verification Registry & Synchronization Service
 * 
 * Manages institutional account verification for KCT PULSE.
 * Allows administrators in the Developer Portal Activity Console to verify faculty accounts,
 * and synchronizes the verified status in real-time with the Faculty Profile view.
 */

import { type User, sendEmailVerification } from "firebase/auth";

export interface AccountVerificationRecord {
  uid: string;
  email: string;
  verified: boolean;
  verifiedAt: string;
  verifiedBy: string;
  source: "admin_override" | "email_link" | "institutional_sso";
}

const STORAGE_KEY = "kct_verified_accounts_registry";
const BROADCAST_CHANNEL_NAME = "kct_account_verification_channel";

// In-memory cache for fast lookups
let inMemoryRegistry: Record<string, AccountVerificationRecord> = {};

function getBroadcastChannel(): BroadcastChannel | null {
  if (typeof window !== "undefined" && "BroadcastChannel" in window) {
    try {
      return new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Load the verified accounts registry from localStorage
 */
export function getAccountVerificationRegistry(): Record<string, AccountVerificationRecord> {
  if (typeof window === "undefined") {
    return inMemoryRegistry || {};
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      inMemoryRegistry = {};
      return {};
    }
    const parsed = JSON.parse(raw);
    inMemoryRegistry = typeof parsed === "object" && parsed !== null ? parsed : {};
    return inMemoryRegistry;
  } catch (err) {
    console.warn("[AccountVerification] Failed to parse registry from localStorage:", err);
    return inMemoryRegistry || {};
  }
}

/**
 * Save the verified accounts registry to localStorage and notify listeners
 */
function saveAccountVerificationRegistry(registry: Record<string, AccountVerificationRecord>): void {
  inMemoryRegistry = registry;
  if (typeof window === "undefined") return;

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(registry));
    
    // Dispatch local DOM event for same-tab reactive updates
    window.dispatchEvent(
      new CustomEvent("kct:account-verification-changed", { detail: registry })
    );

    // Broadcast cross-tab updates via BroadcastChannel
    const channel = getBroadcastChannel();
    if (channel) {
      channel.postMessage({ type: "SYNC_REGISTRY", registry });
      channel.close();
    }
  } catch (err) {
    console.error("[AccountVerification] Failed to persist registry:", err);
  }
}

/**
 * Check if a specific account is verified.
 * Evaluates:
 * 1. Administrator override in institutional registry (by UID or normalized email)
 * 2. Firebase user.emailVerified flag
 */
export function isAccountVerified(
  uid?: string | null,
  email?: string | null,
  firebaseEmailVerified?: boolean,
): boolean {
  if (firebaseEmailVerified === true) {
    return true;
  }

  const registry = getAccountVerificationRegistry();

  if (uid && registry[uid]?.verified) {
    return true;
  }

  if (email) {
    const norm = email.toLowerCase().trim();
    // Also check if any record matches this email
    for (const record of Object.values(registry)) {
      if (record.email && record.email.toLowerCase().trim() === norm && record.verified) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Get detailed verification metadata for an account
 */
export function getAccountVerificationDetails(
  uid?: string | null,
  email?: string | null,
): AccountVerificationRecord | null {
  const registry = getAccountVerificationRegistry();
  if (uid && registry[uid]) {
    return registry[uid];
  }
  if (email) {
    const norm = email.toLowerCase().trim();
    for (const record of Object.values(registry)) {
      if (record.email && record.email.toLowerCase().trim() === norm) {
        return record;
      }
    }
  }
  return null;
}

/**
 * Administrator action: Verify an institutional account
 */
export function verifyAccount(
  uid: string,
  email: string = "",
  verifiedBy: string = "Administrator",
): AccountVerificationRecord {
  const registry = getAccountVerificationRegistry();
  const now = new Date().toISOString();

  const record: AccountVerificationRecord = {
    uid,
    email: email.toLowerCase().trim(),
    verified: true,
    verifiedAt: now,
    verifiedBy,
    source: "admin_override",
  };

  registry[uid] = record;
  saveAccountVerificationRegistry(registry);
  return record;
}

/**
 * Administrator action: Revoke verification for an account
 */
export function unverifyAccount(uid: string): void {
  const registry = getAccountVerificationRegistry();
  if (registry[uid]) {
    delete registry[uid];
    saveAccountVerificationRegistry(registry);
  }
}

/**
 * Loads verification record(s) from Supabase `account_verifications` into the local cache
 * and notifies subscribers so Chrome, Edge, and all devices stay in sync.
 */
export async function fetchAccountVerificationFromDb(uid?: string): Promise<void> {
  try {
    let rows: AccountVerificationRecord[] | null = null;
    try {
      const { getAccountVerificationsServerFn } = await import("./account-verification-server");
      rows = await getAccountVerificationsServerFn({ data: { uid } });
    } catch {
      const { supabase } = await import("@/integrations/supabase/client");
      const query = supabase
        .from("account_verifications")
        .select("uid, email, verified, verified_at, verified_by, source");
      const { data, error } = uid ? await query.eq("uid", uid) : await query;
      if (!error && data) {
        rows = data.map((row) => ({
          uid: row.uid,
          email: row.email,
          verified: row.verified,
          verifiedAt: row.verified_at,
          verifiedBy: row.verified_by,
          source: (row.source as AccountVerificationRecord["source"]) || "admin_override",
        }));
      }
    }

    if (!rows) return;

    const registry = { ...getAccountVerificationRegistry() };
    if (uid && rows.length === 0) {
      delete registry[uid];
    } else {
      for (const row of rows) {
        registry[row.uid] = row;
      }
    }
    saveAccountVerificationRegistry(registry);
  } catch (err) {
    console.warn("[AccountVerification] Failed to fetch verification from DB:", err);
  }
}

/**
 * Administrator action: Persist account verification via authenticated server function
 * with direct Supabase RLS fallback.
 */
export async function verifyAccountInDb(
  uid: string,
  email: string = "",
  verifiedBy: string = "Developer Administrator",
): Promise<{ ok: boolean; error?: string }> {
  const record = verifyAccount(uid, email, verifiedBy);
  try {
    const { setAccountVerificationServerFn } = await import("./account-verification-server");
    await setAccountVerificationServerFn({
      data: {
        uid: record.uid,
        email: record.email,
        verified: true,
        verifiedBy: record.verifiedBy,
      },
    });
    return { ok: true };
  } catch (serverErr) {
    try {
      const { supabase } = await import("@/integrations/supabase/client");
      const { error } = await supabase.from("account_verifications").upsert({
        uid: record.uid,
        email: record.email,
        verified: true,
        verified_at: record.verifiedAt,
        verified_by: record.verifiedBy,
        source: record.source,
      });
      if (!error) return { ok: true };
      return { ok: false, error: error.message };
    } catch {
      return { ok: false, error: serverErr instanceof Error ? serverErr.message : "Database error" };
    }
  }
}

/**
 * Administrator action: Remove account verification via authenticated server function
 * with direct Supabase RLS fallback.
 */
export async function unverifyAccountInDb(
  uid: string,
): Promise<{ ok: boolean; error?: string }> {
  unverifyAccount(uid);
  try {
    const { setAccountVerificationServerFn } = await import("./account-verification-server");
    await setAccountVerificationServerFn({
      data: {
        uid,
        verified: false,
      },
    });
    return { ok: true };
  } catch (serverErr) {
    try {
      const { supabase } = await import("@/integrations/supabase/client");
      const { error } = await supabase.from("account_verifications").delete().eq("uid", uid);
      if (!error) return { ok: true };
      return { ok: false, error: error.message };
    } catch {
      return { ok: false, error: serverErr instanceof Error ? serverErr.message : "Database error" };
    }
  }
}

/**
 * Send official Firebase verification email link to the current authenticated user
 */
export async function sendInstitutionalVerificationEmail(
  user: User,
): Promise<{ success: boolean; message: string }> {
  try {
    await sendEmailVerification(user, {
      url: window.location.origin + "/dashboard/profile",
      handleCodeInApp: true,
    });
    return {
      success: true,
      message: `Verification link sent successfully to ${user.email}. Check your inbox!`,
    };
  } catch (err: unknown) {
    const errorMsg =
      err instanceof Error ? err.message : "Failed to dispatch verification email";
    return {
      success: false,
      message: errorMsg,
    };
  }
}

/**
 * Subscribe to account verification changes across tabs and local events
 */
export function subscribeToAccountVerificationChanges(
  callback: (registry: Record<string, AccountVerificationRecord>) => void,
): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const handleCustomEvent = (e: Event) => {
    const customEvent = e as CustomEvent<Record<string, AccountVerificationRecord>>;
    if (customEvent.detail) {
      callback(customEvent.detail);
    } else {
      callback(getAccountVerificationRegistry());
    }
  };

  const handleStorageEvent = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      callback(getAccountVerificationRegistry());
    }
  };

  let channel: BroadcastChannel | null = null;
  if ("BroadcastChannel" in window) {
    try {
      channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      channel.onmessage = (event) => {
        if (event.data?.type === "SYNC_REGISTRY") {
          callback(event.data.registry || getAccountVerificationRegistry());
        }
      };
    } catch {
      channel = null;
    }
  }

  window.addEventListener("kct:account-verification-changed", handleCustomEvent);
  window.addEventListener("storage", handleStorageEvent);

  return () => {
    window.removeEventListener("kct:account-verification-changed", handleCustomEvent);
    window.removeEventListener("storage", handleStorageEvent);
    if (channel) {
      channel.close();
    }
  };
}
