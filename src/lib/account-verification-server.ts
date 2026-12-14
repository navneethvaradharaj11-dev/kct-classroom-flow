/**
 * account-verification-server.ts
 * TanStack Start server functions for cross-browser account verification sync.
 */

import { createServerFn } from "@tanstack/react-start";
import type { AccountVerificationRecord } from "./account-verification";

export const getAccountVerificationsServerFn = createServerFn({ method: "POST" })
  .validator((data: { uid?: string } | undefined) => data ?? {})
  .handler(async ({ data }): Promise<AccountVerificationRecord[]> => {
    const [{ getRequestHeader, setResponseStatus }, handler] = await Promise.all([
      import("@tanstack/react-start/server"),
      import("./account-verification-handler.server"),
    ]);
    try {
      return await handler.handleGetAccountVerifications(getRequestHeader("authorization"), data);
    } catch (err) {
      if (err instanceof handler.VerificationRequestError) {
        setResponseStatus(err.status);
        throw new Error(err.message);
      }
      setResponseStatus(500);
      throw new Error("Failed to load account verification status.");
    }
  });

export const setAccountVerificationServerFn = createServerFn({ method: "POST" })
  .validator(
    (data: { uid: string; email?: string; verified: boolean; verifiedBy?: string }) => data,
  )
  .handler(async ({ data }): Promise<{ ok: true }> => {
    const [{ getRequestHeader, setResponseStatus }, handler] = await Promise.all([
      import("@tanstack/react-start/server"),
      import("./account-verification-handler.server"),
    ]);
    try {
      return await handler.handleSetAccountVerification(getRequestHeader("authorization"), data);
    } catch (err) {
      if (err instanceof handler.VerificationRequestError) {
        setResponseStatus(err.status);
        throw new Error(err.message);
      }
      const { logServerEvent, resolveRequestId } = await import("./server-logger.server");
      logServerEvent("error", "verification.update_unexpected_failure", {
        requestId: resolveRequestId(getRequestHeader),
        error: err,
      });
      setResponseStatus(500);
      throw new Error(err instanceof Error ? err.message : "Failed to update account verification status.");
    }
  });
