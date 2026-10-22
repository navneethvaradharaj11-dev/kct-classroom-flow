/**
 * auth-errors.ts
 * Maps Firebase Authentication errors to messages that are safe and useful to show users.
 *
 * The raw Firebase message is never returned: it is written for developers, and some
 * errors carry account details in `customData`. Only the `auth/...` code is read.
 */

/** Returns the Firebase `auth/...` error code, or an empty string for anything else. */
export function authErrorCode(err: unknown): string {
  if (typeof err !== "object" || err === null || !("code" in err)) return "";
  const code = String((err as { code: unknown }).code);
  return /^auth\/[a-z0-9-]+$/.test(code) ? code : "";
}

const SITE_NOT_AUTHORIZED =
  "Sign-in isn't enabled on this site address yet. Use the main KCT PULSE site, or ask an administrator to authorize this address in Firebase.";

const MESSAGES: Record<string, string> = {
  "auth/unauthorized-domain": SITE_NOT_AUTHORIZED,
  "auth/unauthorized-continue-uri": SITE_NOT_AUTHORIZED,
  "auth/invalid-continue-uri": SITE_NOT_AUTHORIZED,
  "auth/missing-continue-uri": SITE_NOT_AUTHORIZED,
  "auth/popup-closed-by-user": "The sign-in window was closed before sign-in finished.",
  "auth/cancelled-popup-request": "The sign-in window was closed before sign-in finished.",
  "auth/popup-blocked":
    "Your browser blocked the sign-in window. Allow pop-ups for this site, then try again.",
  "auth/account-exists-with-different-credential":
    "An account already exists for this email with a different sign-in method. Sign in the way you did before.",
  "auth/network-request-failed":
    "Could not reach the sign-in service. Check your connection and try again.",
  "auth/too-many-requests": "Too many attempts. Wait a few minutes, then try again.",
  "auth/user-disabled": "This account has been disabled. Contact the administrator.",
  "auth/invalid-credential": "Incorrect email or password.",
  "auth/invalid-login-credentials": "Incorrect email or password.",
  "auth/wrong-password": "Incorrect email or password.",
  "auth/user-not-found": "Incorrect email or password.",
  "auth/invalid-email": "Enter a valid email address.",
  "auth/email-already-in-use":
    "This email can't be used to create a new account. Try signing in instead.",
  "auth/weak-password": "Choose a stronger password.",
  "auth/operation-not-allowed": "This sign-in method isn't enabled. Contact the administrator.",
  "auth/expired-action-code":
    "This sign-in link has expired or was already used. Request a new one.",
  "auth/invalid-action-code":
    "This sign-in link has expired or was already used. Request a new one.",
};

/**
 * Describes a sign-in failure for the user. Known Firebase codes get a specific message;
 * anything else gets `fallback`, with the `auth/...` code appended when there is one so
 * the user can quote it when asking for help.
 */
export function describeAuthError(err: unknown, fallback: string): string {
  const code = authErrorCode(err);
  if (code && MESSAGES[code]) return MESSAGES[code];
  return code ? `${fallback} (${code})` : fallback;
}
