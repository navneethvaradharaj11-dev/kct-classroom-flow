/**
 * email-verification-panel.tsx
 * Shown on the developer portal gates when Firebase reports the signed-in email as
 * unverified. The user can request Firebase's verification email and re-check after
 * following the link. Access is still decided by the policy, the admin-role lookup and
 * the database; this panel never treats an email as verified on its own.
 */

import { useEffect, useState } from "react";
import { Loader2, Mail, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  recheckEmailVerification,
  sendDeveloperVerificationEmail,
  VERIFICATION_RECHECK_MESSAGES,
  type DeveloperAccessDecision,
} from "@/lib/developer-access";
import {
  SEND_VERIFICATION_MESSAGES,
  VERIFICATION_EMAIL_SENT_MESSAGE,
} from "@/lib/email-verification";

// Firebase throttles verification emails; this keeps the button from inviting retries.
const RESEND_COOLDOWN_MS = 60_000;

type Busy = "idle" | "sending" | "checking";
type Feedback = { tone: "info" | "error"; text: string } | null;

interface EmailVerificationPanelProps {
  /** Receives the access decision once Firebase reports the email as verified. */
  onVerified: (decision: DeveloperAccessDecision) => void;
}

export function EmailVerificationPanel({ onVerified }: EmailVerificationPanelProps) {
  const [busy, setBusy] = useState<Busy>("idle");
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [cooldown, setCooldown] = useState(false);
  const [sentOnce, setSentOnce] = useState(false);

  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => setCooldown(false), RESEND_COOLDOWN_MS);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const handleSend = async () => {
    if (busy !== "idle" || cooldown) return;
    setBusy("sending");
    setFeedback(null);
    try {
      const result = await sendDeveloperVerificationEmail();
      if (result.ok) {
        setSentOnce(true);
        setCooldown(true);
        setFeedback({ tone: "info", text: VERIFICATION_EMAIL_SENT_MESSAGE });
      } else {
        setFeedback({ tone: "error", text: SEND_VERIFICATION_MESSAGES[result.reason] });
      }
    } catch {
      setFeedback({ tone: "error", text: SEND_VERIFICATION_MESSAGES.unavailable });
    } finally {
      setBusy("idle");
    }
  };

  const handleRecheck = async () => {
    if (busy !== "idle") return;
    setBusy("checking");
    setFeedback(null);
    try {
      const result = await recheckEmailVerification();
      if (result.status === "verified") {
        onVerified(result.decision);
      } else {
        setFeedback({
          tone: result.status === "unverified" ? "info" : "error",
          text: VERIFICATION_RECHECK_MESSAGES[result.status],
        });
      }
    } catch {
      setFeedback({ tone: "error", text: VERIFICATION_RECHECK_MESSAGES.refresh_failed });
    } finally {
      setBusy("idle");
    }
  };

  const sendLabel =
    busy === "sending"
      ? "Sending…"
      : cooldown
        ? "Verification email sent"
        : sentOnce
          ? "Resend verification email"
          : "Send verification email";

  return (
    <div className="rounded-xl border border-border/60 bg-muted/30 p-3 space-y-3 text-left">
      <p className="text-xs text-muted-foreground">
        Your sign-in method has not confirmed that you own this email address. Firebase can send a
        verification link to your @kct.ac.in inbox.
      </p>
      <div className="flex flex-col sm:flex-row gap-2">
        <Button
          type="button"
          variant="outline"
          className="flex-1 gap-2"
          onClick={handleSend}
          disabled={busy !== "idle" || cooldown}
          aria-busy={busy === "sending"}
        >
          {busy === "sending" ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Mail className="h-4 w-4" aria-hidden="true" />
          )}
          {sendLabel}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="flex-1 gap-2"
          onClick={handleRecheck}
          disabled={busy !== "idle"}
          aria-busy={busy === "checking"}
        >
          {busy === "checking" ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
          )}
          {busy === "checking" ? "Checking…" : "Re-check verification"}
        </Button>
      </div>
      <p role="status" aria-live="polite" className="text-xs text-muted-foreground empty:hidden">
        {feedback?.tone === "info" ? feedback.text : ""}
      </p>
      {feedback?.tone === "error" && (
        <p role="alert" className="text-xs font-semibold text-destructive">
          {feedback.text}
        </p>
      )}
    </div>
  );
}
