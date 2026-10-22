/**
 * feedback-persistence-failure.test.ts
 *
 * When the database rejects a feedback record, the submission must fail with the generic
 * message: never a success result, never a Web3Forms notification for an unsaved message,
 * and never the database error text, which can name tables and policies.
 *
 * Regression for 2026-10-22: a preview deployment pointed at a Supabase project without
 * `public.contact_messages`, and PostgREST answered "Could not find the table
 * 'public.contact_messages' in the schema cache" (PGRST205).
 */

import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import {
  FeedbackRateLimiter,
  FeedbackSubmissionError,
  handleFeedbackSubmission,
  type FeedbackHandlerDependencies,
  type FeedbackSubmissionInput,
} from "../../src/lib/feedback-handler.server";

const validPayload: FeedbackSubmissionInput = {
  name: "Test Faculty",
  email: "test.faculty@kct.ac.in",
  subject: "General Feedback",
  message: "The quiz timer keeps running after the session has ended for my class.",
};

const headers = {
  get: (name: string) => (name.toLowerCase() === "x-real-ip" ? "203.0.113.10" : null),
};

const GENERIC_MESSAGE = "Failed to save message. Please try again.";

const DATABASE_ERRORS = [
  "Could not find the table 'public.contact_messages' in the schema cache",
  'new row violates row-level security policy for table "contact_messages"',
  "permission denied for table contact_messages",
];

describe("feedback submission when the database rejects the record", () => {
  let providerFetch: ReturnType<typeof mock>;
  let consoleError: ReturnType<typeof spyOn>;

  const depsWithDbError = (message: string): FeedbackHandlerDependencies => ({
    rateLimiter: new FeedbackRateLimiter(5, 10 * 60_000),
    dbInsert: mock(() => Promise.resolve({ error: { message } })),
    fetchFn: providerFetch as unknown as typeof fetch,
    getEnvKey: () => "test-server-access-key-not-real",
  });

  beforeEach(() => {
    providerFetch = mock(() =>
      Promise.resolve(new Response(JSON.stringify({ success: true }), { status: 200 })),
    );
    // The handler logs the database error server-side; keep test output quiet.
    consoleError = spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    consoleError.mockRestore();
  });

  for (const dbMessage of DATABASE_ERRORS) {
    test(`fails with the generic 500 message: ${dbMessage.slice(0, 48)}…`, async () => {
      let caught: unknown;
      try {
        await handleFeedbackSubmission(validPayload, headers, depsWithDbError(dbMessage));
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(FeedbackSubmissionError);
      const error = caught as FeedbackSubmissionError;
      expect(error.status).toBe(500);
      expect(error.message).toBe(GENERIC_MESSAGE);
      expect(error.message).not.toContain("contact_messages");
      expect(providerFetch).not.toHaveBeenCalled();
    });
  }

  test("logs the database error server-side for diagnosis", async () => {
    await handleFeedbackSubmission(
      validPayload,
      headers,
      depsWithDbError(DATABASE_ERRORS[0]),
    ).catch(() => {});
    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(String(consoleError.mock.calls[0][0])).toContain(
      "[Feedback] Database persistence failed",
    );
  });

  test("a thrown database client error never reports success or notifies the provider", async () => {
    const deps: FeedbackHandlerDependencies = {
      rateLimiter: new FeedbackRateLimiter(5, 10 * 60_000),
      dbInsert: mock(() => Promise.reject(new Error("fetch failed"))),
      fetchFn: providerFetch as unknown as typeof fetch,
      getEnvKey: () => "test-server-access-key-not-real",
    };
    await expect(handleFeedbackSubmission(validPayload, headers, deps)).rejects.toThrow();
    expect(providerFetch).not.toHaveBeenCalled();
  });
});
