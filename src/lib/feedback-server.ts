/**
 * feedback-server.ts
 * TanStack Start server function for feedback submissions.
 *
 * This module is imported by browser code, which receives only the RPC stub.
 * All logic and database interaction execute server-side in `feedback-handler.server.ts`.
 */

import { createServerFn } from "@tanstack/react-start";
import type {
  FeedbackReplyInput,
  FeedbackReplyOutput,
  FeedbackSubmissionInput,
  FeedbackSubmissionOutput,
} from "./feedback-handler.server";
import type { EmailSendResult } from "./email.server";

export const submitFeedbackServerFn = createServerFn({ method: "POST" })
  .validator((data: FeedbackSubmissionInput) => data)
  .handler(async ({ data }): Promise<FeedbackSubmissionOutput> => {
    const [{ getRequestHeader, setResponseStatus }, handlerModule, { logServerEvent, resolveRequestId }] =
      await Promise.all([
        import("@tanstack/react-start/server"),
        import("./feedback-handler.server"),
        import("./server-logger.server"),
      ]);

    try {
      const headers = {
        get: (name: string) => getRequestHeader(name),
      };
      return await handlerModule.handleFeedbackSubmission(data, headers);
    } catch (err) {
      if (err instanceof handlerModule.FeedbackSubmissionError) {
        setResponseStatus(err.status);
        throw err;
      }
      logServerEvent("error", "feedback.handler_unexpected_failure", {
        requestId: resolveRequestId(getRequestHeader),
        error: err,
      });
      setResponseStatus(500);
      throw new Error("Failed to process feedback submission.");
    }
  });

export const sendFeedbackReplyServerFn = createServerFn({ method: "POST" })
  .validator((data: FeedbackReplyInput & { authToken: string }) => data)
  .handler(async ({ data }): Promise<FeedbackReplyOutput> => {
    const [{ setResponseStatus }, handlerModule] = await Promise.all([
      import("@tanstack/react-start/server"),
      import("./feedback-handler.server"),
    ]);

    try {
      const headers = {
        get: (name: string) =>
          name.toLowerCase() === "authorization" ? `Bearer ${data.authToken}` : null,
      };
      return await handlerModule.handleFeedbackReply(data, headers);
    } catch (err) {
      if (err instanceof handlerModule.FeedbackSubmissionError) {
        setResponseStatus(err.status);
        throw err;
      }
      setResponseStatus(500);
      throw new Error("Failed to send reply email.");
    }
  });
