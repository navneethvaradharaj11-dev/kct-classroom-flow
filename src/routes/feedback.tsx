import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Mail,
  MessageSquare,
  Send,
  Sparkles,
  User,
} from "lucide-react";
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
import { ThemeToggle } from "@/components/theme-toggle";
import { toast } from "sonner";
import { DEVELOPER_EMAIL, DEVELOPER_NAME } from "@/components/contact-us-modal";

export const Route = createFileRoute("/feedback")({
  component: FeedbackPage,
});

function FeedbackPage() {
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
  const [honeypot, setHoneypot] = useState("");
  const [openedAt, setOpenedAt] = useState<number>(0);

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

      if (typeof window !== "undefined" && clientKey) {
        try {
          const formData = new FormData();
          formData.append("access_key", clientKey);
          formData.append("name", safeNme);
          formData.append("email", safeEmail);
          formData.append(
            "subject",
            `[KCT PULSE - Feedback Page] ${subject || "General Feedback"} from ${safeNme}`,
          );
          formData.append("message", safeMsg);

          const web3Res = await fetch("https://api.web3forms.com/submit", {
            method: "POST",
            body: formData,
          });
          const web3Data = await web3Res.json().catch(() => null);
          if (web3Data?.success) {
            console.log("[FeedbackPage] Web3Forms dispatched successfully:", web3Data);
          }
        } catch (clientDeliveryErr) {
          console.warn("[FeedbackPage] Browser delivery non-fatal error:", clientDeliveryErr);
        }
      }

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
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "An unexpected error occurred. Please try again.";
      setStatus("error");
      setErrorMsg(msg);
      toast.error(msg || "Failed to send feedback. Please try again.");
    }
  };

  return (
    <div
      className="min-h-screen bg-cover bg-center bg-fixed bg-no-repeat relative flex flex-col justify-between"
      style={{ backgroundImage: "url('/kct-landing-bgpp.jpg')" }}
    >
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 bg-background/88 backdrop-blur-[3px] pointer-events-none"
      />

      <div className="relative z-10 flex flex-col min-h-screen">
        {/* Navigation Bar */}
        <header className="p-4 sm:p-6 flex items-center justify-between border-b border-border/40 backdrop-blur-md bg-background/50">
          <div className="flex items-center gap-3">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors px-3 py-1.5 rounded-xl border border-border/60 bg-card/40 hover:bg-card"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Dashboard</span>
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/contact"
              className="text-xs font-semibold text-primary hover:underline px-3 py-1.5 rounded-xl transition-colors"
            >
              Contact Developer
            </Link>
            <ThemeToggle />
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 max-w-3xl w-full mx-auto p-4 sm:p-8 flex flex-col justify-center">
          <div className="glass rounded-3xl border border-border/80 shadow-2xl p-6 sm:p-10 space-y-6 animate-in fade-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="space-y-2 text-center sm:text-left">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/30 text-primary text-xs font-bold uppercase tracking-wider mb-1">
                <MessageSquare className="h-3.5 w-3.5" /> Platform Feedback
              </div>
              <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-foreground">
                Help Us Improve KCT PULSE
              </h1>
              <p className="text-sm text-muted-foreground max-w-2xl">
                Have feedback on your classroom experience, a feature idea, or discovered a glitch?
                Your suggestions directly guide our engineering roadmap.
              </p>
            </div>

            {status === "success" ? (
              <div className="flex flex-col items-center justify-center py-10 text-center space-y-4 rounded-2xl bg-card/40 border border-emerald-500/20">
                <div className="grid h-16 w-16 place-items-center rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 shadow-inner">
                  <CheckCircle2 className="h-10 w-10 animate-bounce" />
                </div>
                <div>
                  <h3 className="text-2xl font-black text-foreground">Feedback Received!</h3>
                  <p className="mt-2 text-sm text-muted-foreground max-w-md">
                    Thank you for your valuable feedback. Your input has been logged in telemetry and
                    forwarded to developer <strong className="text-primary">{DEVELOPER_NAME}</strong>.
                  </p>
                </div>
                <div className="flex items-center gap-3 mt-4">
                  <Button
                    onClick={() => setStatus("idle")}
                    variant="outline"
                    className="font-semibold text-xs"
                  >
                    Send Another Feedback
                  </Button>
                  <Link
                    to="/dashboard"
                    className="inline-flex items-center justify-center h-9 px-4 text-xs font-semibold rounded-md gradient-bg text-primary-foreground"
                  >
                    Go to Dashboard
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                <div
                  aria-hidden="true"
                  style={{ position: "absolute", left: "-9999px", opacity: 0, pointerEvents: "none" }}
                >
                  <label htmlFor="feedback_pg_url">URL</label>
                  <input
                    id="feedback_pg_url"
                    name="feedback_pg_url"
                    type="text"
                    autoComplete="off"
                    tabIndex={-1}
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="fb-pg-name" className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                      <User className="h-3.5 w-3.5" /> Full Name
                    </Label>
                    <Input
                      id="fb-pg-name"
                      placeholder="Your name"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined }));
                      }}
                      className={`bg-card/50 border-border${fieldErrors.name ? " border-destructive" : ""}`}
                      disabled={status === "submitting"}
                    />
                    {fieldErrors.name && (
                      <p className="text-xs text-destructive font-medium" role="alert">{fieldErrors.name}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="fb-pg-email" className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5" /> Email Address
                    </Label>
                    <Input
                      id="fb-pg-email"
                      type="email"
                      placeholder="your.email@kct.ac.in"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                      }}
                      className={`bg-card/50 border-border${fieldErrors.email ? " border-destructive" : ""}`}
                      disabled={status === "submitting"}
                    />
                    {fieldErrors.email && (
                      <p className="text-xs text-destructive font-medium" role="alert">{fieldErrors.email}</p>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="fb-pg-subject" className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5" /> Category
                  </Label>
                  <Select value={subject} onValueChange={setSubject} disabled={status === "submitting"}>
                    <SelectTrigger id="fb-pg-subject" className="bg-card/50 border-border">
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

                <div className="space-y-1.5">
                  <Label htmlFor="fb-pg-message" className="text-xs font-semibold text-muted-foreground">
                    Your Feedback
                  </Label>
                  <Textarea
                    id="fb-pg-message"
                    placeholder="Share your thoughts, suggestions, or describe an issue (min. 10 characters)..."
                    value={message}
                    onChange={(e) => {
                      setMessage(e.target.value);
                      if (fieldErrors.message) setFieldErrors((p) => ({ ...p, message: undefined }));
                    }}
                    className={`min-h-[120px] bg-card/50 border-border resize-none${fieldErrors.message ? " border-destructive" : ""}`}
                    disabled={status === "submitting"}
                  />
                  {fieldErrors.message && (
                    <p className="text-xs text-destructive font-medium" role="alert">{fieldErrors.message}</p>
                  )}
                </div>

                {errorMsg && (
                  <p className="text-xs font-semibold text-destructive text-center" role="alert">{errorMsg}</p>
                )}

                <div className="flex justify-end pt-2">
                  <Button
                    type="submit"
                    disabled={status === "submitting"}
                    className="gradient-bg font-bold px-6 gap-2"
                  >
                    {status === "submitting" ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Submitting...
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" /> Submit Feedback
                      </>
                    )}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </main>

        {/* Footer */}
        <footer className="border-t border-border/40 py-6 text-center text-xs text-muted-foreground backdrop-blur-md bg-background/50">
          <div>© {new Date().getFullYear()} KCT PULSE · Kumaraguru College of Technology</div>
          <div className="mt-1">
            Need direct help? Contact developer at <span className="font-mono text-foreground font-semibold">{DEVELOPER_EMAIL}</span>
          </div>
        </footer>
      </div>
    </div>
  );
}

