import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CheckCircle2, Loader2, Mail, MessageSquare, Send, Sparkles, User } from "lucide-react";
import { toast } from "sonner";

interface FeedbackFormProps {
  onSuccess?: () => void;
  onCancel?: () => void;
}

export function FeedbackForm({ onSuccess, onCancel }: FeedbackFormProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("General Feedback");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    email?: string;
    message?: string;
  }>({});
  /** Honeypot field — must remain empty for real users. Hidden via CSS. */
  const [honeypot, setHoneypot] = useState("");
  /** Unix timestamp (ms) when the form was opened, for minimum-time guard. */
  const [openedAt, setOpenedAt] = useState<number>(() => Date.now());

  useEffect(() => {
    setOpenedAt(Date.now());
    import("@/lib/firebase")
      .then(({ auth }) => {
        const user = auth.currentUser;
        if (user) {
          if (user.displayName) setName(user.displayName);
          if (user.email) setEmail(user.email);
        }
      })
      .catch((err) => {
        console.error("Failed to load Firebase auth dynamically:", err);
      });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (status === "submitting") return;

    if (honeypot) {
      setStatus("success");
      onSuccess?.();
      return;
    }

    const elapsedSec = (Date.now() - openedAt) / 1000;
    if (openedAt > 0 && elapsedSec < 3) {
      toast.error("Submission too fast. Please review your feedback and try again.");
      return;
    }

    const { validateFeedbackPayload } = await import("@/lib/feedback-validator");
    const result = validateFeedbackPayload({ name, email, message });

    if (!result.ok) {
      setFieldErrors(result.errors);
      const firstError = result.errors.name ?? result.errors.email ?? result.errors.message;
      if (firstError) toast.error(firstError);
      return;
    }

    setFieldErrors({});
    setStatus("submitting");
    setErrorMsg("");

    const safeNme = result.normalisedName!;
    const safeEmail = result.normalisedEmail!;
    const safeMsg = result.normalisedMessage!;

    try {
      const clientKey =
        (import.meta.env.VITE_WEB3FORMS_ACCESS_KEY as string | undefined) ||
        "82d71e4b-1a8d-4aa4-8170-db1899442e91";

      // 1. Direct browser delivery to Web3Forms
      if (typeof window !== "undefined" && clientKey) {
        try {
          const formData = new FormData();
          formData.append("access_key", clientKey);
          formData.append("name", safeNme);
          formData.append("email", safeEmail);
          formData.append(
            "subject",
            `[KCT PULSE - Feedback] ${subject || "General Feedback"} from ${safeNme}`,
          );
          formData.append("message", safeMsg);

          const web3Res = await fetch("https://api.web3forms.com/submit", {
            method: "POST",
            body: formData,
          });
          const web3Data = await web3Res.json().catch(() => null);
          if (web3Data?.success) {
            console.log("[Feedback] Web3Forms dispatched successfully:", web3Data);
          }
        } catch (clientDeliveryErr) {
          console.warn("[Feedback] Browser delivery non-fatal error:", clientDeliveryErr);
        }
      }

      // 2. Persist message to database via serverless function
      const { submitFeedbackServerFn } = await import("@/lib/feedback-server");
      const res = await submitFeedbackServerFn({
        data: {
          name: safeNme,
          email: safeEmail,
          subject: `[Feedback] ${subject}`,
          message: safeMsg,
          honeypot,
        },
      });

      if (!res.success) {
        throw new Error(res.message || "Failed to submit feedback.");
      }

      setStatus("success");
      toast.success("Feedback submitted successfully! Thank you for helping us improve.");
      onSuccess?.();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "An unexpected error occurred. Please try again.";
      setStatus("error");
      setErrorMsg(msg);
      toast.error(msg || "Failed to send feedback. Please try again.");
    }
  };

  if (status === "success") {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-center space-y-4">
        <div className="grid h-16 w-16 place-items-center rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 shadow-inner">
          <CheckCircle2 className="h-10 w-10 animate-bounce" />
        </div>
        <div>
          <h3 className="text-2xl font-black tracking-tight text-foreground">
            Feedback Received!
          </h3>
          <p className="mt-2 text-sm text-muted-foreground max-w-sm">
            Thank you for your valuable feedback. Your input helps us make KCT PULSE better for all
            students and faculty across campus.
          </p>
        </div>
        {onCancel && (
          <Button onClick={onCancel} className="mt-4 px-8 gradient-bg font-semibold">
            Done
          </Button>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 text-left" noValidate>
      {/* Honeypot — visually hidden */}
      <div
        aria-hidden="true"
        style={{ position: "absolute", left: "-9999px", opacity: 0, pointerEvents: "none" }}
      >
        <label htmlFor="fb_inline_url">URL</label>
        <input
          id="fb_inline_url"
          name="fb_inline_url"
          type="text"
          autoComplete="off"
          tabIndex={-1}
          value={honeypot}
          onChange={(e) => setHoneypot(e.target.value)}
        />
      </div>

      <div className="space-y-3.5">
        {/* Name */}
        <div className="space-y-1.5">
          <Label
            htmlFor="fb-form-name"
            className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5"
          >
            <User className="h-3.5 w-3.5" /> Full Name
          </Label>
          <Input
            id="fb-form-name"
            placeholder="Enter your name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: undefined }));
            }}
            className={`bg-card/50 border-border${fieldErrors.name ? " border-destructive focus-visible:ring-destructive" : ""}`}
            disabled={status === "submitting"}
            autoComplete="name"
          />
          {fieldErrors.name && (
            <p className="text-xs text-destructive font-medium" role="alert">
              {fieldErrors.name}
            </p>
          )}
        </div>

        {/* Email */}
        <div className="space-y-1.5">
          <Label
            htmlFor="fb-form-email"
            className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5"
          >
            <Mail className="h-3.5 w-3.5" /> Email Address
          </Label>
          <Input
            id="fb-form-email"
            type="email"
            placeholder="Enter your @kct.ac.in email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
            }}
            className={`bg-card/50 border-border${fieldErrors.email ? " border-destructive focus-visible:ring-destructive" : ""}`}
            disabled={status === "submitting"}
            autoComplete="email"
          />
          {fieldErrors.email && (
            <p className="text-xs text-destructive font-medium" role="alert">
              {fieldErrors.email}
            </p>
          )}
        </div>

        {/* Category */}
        <div className="space-y-1.5">
          <Label
            htmlFor="fb-form-subject"
            className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5"
          >
            <Sparkles className="h-3.5 w-3.5" /> Category
          </Label>
          <Select value={subject} onValueChange={setSubject} disabled={status === "submitting"}>
            <SelectTrigger id="fb-form-subject" className="bg-card/50 border-border">
              <SelectValue placeholder="Select a category" />
            </SelectTrigger>
            <SelectContent className="glass border-border">
              <SelectItem value="General Feedback">💡 General Feedback</SelectItem>
              <SelectItem value="Bug Report">🐛 Bug Report</SelectItem>
              <SelectItem value="Feature Request">✨ Feature Request</SelectItem>
              <SelectItem value="UI/UX Experience">🎨 UI / UX Experience</SelectItem>
              <SelectItem value="Session Issue">📡 Session / Live Issue</SelectItem>
              <SelectItem value="Other">💬 Other Comment</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Message */}
        <div className="space-y-1.5">
          <Label htmlFor="fb-form-message" className="text-xs font-semibold text-muted-foreground">
            Your Feedback
          </Label>
          <Textarea
            id="fb-form-message"
            placeholder="Share your thoughts, suggestions, or describe an issue (min. 10 characters)..."
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              if (fieldErrors.message) setFieldErrors((prev) => ({ ...prev, message: undefined }));
            }}
            className={`min-h-[95px] bg-card/50 border-border resize-none${fieldErrors.message ? " border-destructive focus-visible:ring-destructive" : ""}`}
            disabled={status === "submitting"}
          />
          {fieldErrors.message && (
            <p className="text-xs text-destructive font-medium" role="alert">
              {fieldErrors.message}
            </p>
          )}
        </div>
      </div>

      {errorMsg && (
        <p className="text-xs font-semibold text-destructive text-center" role="alert">
          {errorMsg}
        </p>
      )}

      <div className="flex gap-2 justify-end pt-1">
        {onCancel && (
          <Button
            type="button"
            variant="ghost"
            onClick={onCancel}
            disabled={status === "submitting"}
            className="font-medium text-muted-foreground hover:bg-accent h-9 text-xs"
          >
            Cancel
          </Button>
        )}
        <Button
          type="submit"
          disabled={status === "submitting"}
          className="gradient-bg font-semibold gap-1.5 h-9 text-xs"
        >
          {status === "submitting" ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Submitting...
            </>
          ) : (
            <>
              <Send className="h-3.5 w-3.5" /> Submit Feedback
            </>
          )}
        </Button>
      </div>
    </form>
  );
}

