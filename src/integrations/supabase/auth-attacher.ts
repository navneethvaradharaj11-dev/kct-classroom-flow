import { createMiddleware } from "@tanstack/react-start";

// Must be registered as a global `functionMiddleware` in `src/start.ts`; otherwise
// the browser never attaches the bearer token to serverFn RPCs.
export const attachSupabaseAuth = createMiddleware({ type: "function" }).client(
  async ({ next }) => {
    try {
      const { auth } = await import("@/lib/firebase");
      if (!auth.currentUser && typeof auth.authStateReady === "function") {
        await auth.authStateReady();
      }
      const token = await auth.currentUser?.getIdToken();
      let devPasskey: string | null = null;
      if (typeof window !== "undefined") {
        try {
          devPasskey =
            sessionStorage.getItem("kct_dev_passkey") ||
            localStorage.getItem("kct_dev_passkey") ||
            null;
        } catch {
          devPasskey = null;
        }
      }
      return next({
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(devPasskey ? { "x-dev-passkey": devPasskey } : {}),
        },
      });
    } catch (e) {
      console.error("[auth-attacher] Failed to retrieve Firebase ID Token:", e);
      return next({
        headers: {},
      });
    }
  },
);
