import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  GraduationCap,
  Loader2,
  Mail,
  Send,
  Sparkles,
  Terminal,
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
import { DEVELOPER_EMAIL, DEVELOPER_NAME, DESIGNER_NAME } from "@/components/contact-us-modal";

export const Route = createFileRoute("/contact")({
  component: ContactPage,
});

function ContactPage() {
  const [copied, setCopied] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("Developer Inquiry");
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

  const handleCopyEmail = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(DEVELOPER_EMAIL);
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = DEVELOPER_EMAIL;
        textArea.style.position = "fixed";
        textArea.style.opacity = "0";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        document.execCommand("copy");
        document.body.removeChild(textArea);
      }
      setCopied(true);
      toast.success(`Copied developer email: ${DEVELOPER_EMAIL}`);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error(`Please manually copy: ${DEVELOPER_EMAIL}`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (status === "submitting") return;

    if (honeypot) {
      setStatus("success");
      return;
    }

    const elapsedSec = (Date.now() - openedAt) / 1000;
    if (openedAt > 0 && elapsedSec < 3) {
      toast.error("Submission too fast. Please review your message and try again.");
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
            `[KCT PULSE - Contact Developer ${DEVELOPER_EMAIL}] ${subject || "Developer Inquiry"} from ${safeNme}`,
          );
          formData.append(
            "message",
            `Recipient: Developer Navneeth V (${DEVELOPER_EMAIL})\nFrom: ${safeNme} <${safeEmail}>\nTopic: ${subject}\n\nMessage:\n${safeMsg}`,
          );

          const web3Res = await fetch("https://api.web3forms.com/submit", {
            method: "POST",
            body: formData,
          });
          const web3Data = await web3Res.json().catch(() => null);
          if (web3Data?.success) {
            console.log("[ContactPage] Web3Forms message dispatched:", web3Data);
          }
        } catch (clientDeliveryErr) {
          console.warn("[ContactPage] Browser delivery non-fatal error:", clientDeliveryErr);
        }
      }

      const { submitFeedbackServerFn } = await import("@/lib/feedback-server");
      const res = await submitFeedbackServerFn({
        data: {
          name: safeNme,
          email: safeEmail,
          subject: `[Contact Developer: ${DEVELOPER_EMAIL}] ${subject}`,
          message: safeMsg,
          honeypot,
        },
      });

      if (!res.success) {
        throw new Error(res.message || "Failed to submit contact request.");
      }

      setStatus("success");
      toast.success(`Message sent to developer (${DEVELOPER_EMAIL})!`);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "An unexpected error occurred. Please try again.";
      setStatus("error");
      setErrorMsg(msg);
      toast.error(msg || "Failed to send message. Please try again.");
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
              to="/feedback"
              className="text-xs font-semibold text-muted-foreground hover:text-foreground px-3 py-1.5 rounded-xl transition-colors"
            >
              Give Feedback
            </Link>
            <ThemeToggle />
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 max-w-4xl w-full mx-auto p-4 sm:p-8 flex flex-col justify-center">
          <div className="glass rounded-3xl border border-border/80 shadow-2xl p-6 sm:p-10 space-y-8 animate-in fade-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="space-y-2 text-center sm:text-left">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/30 text-primary text-xs font-bold uppercase tracking-wider mb-2">
                <Mail className="h-3.5 w-3.5" /> Direct Developer Contact
              </div>
              <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-foreground">
                Contact Developer &amp; Platform Support
              </h1>
              <p className="text-sm text-muted-foreground max-w-2xl">
                Need urgent technical assistance, want to report a critical bug, or discuss platform
                integrations for your classroom? Reach out directly to the developer of KCT PULSE.
              </p>
            </div>

            {/* Developer Contact Card */}
            <div className="p-6 rounded-2xl bg-gradient-to-br from-card/90 via-primary/5 to-card/90 border border-primary/30 shadow-lg space-y-4">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="h-14 w-14 rounded-2xl bg-gradient-to-tr from-primary to-cyan-400 p-[2px] shadow-md shrink-0">
                    <div className="h-full w-full bg-background/95 rounded-[14px] flex items-center justify-center text-primary font-black text-lg tracking-tighter">
                      NV
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-lg font-black text-foreground tracking-tight">
                        {DEVELOPER_NAME}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary/15 text-primary border border-primary/30">
                        Lead Developer &amp; Architect
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground flex items-center gap-1.5 mt-1">
                      <Terminal className="h-3.5 w-3.5 text-primary" /> Department of Information Technology (25BIT057)
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                    ● Platform Core Active
                  </span>
                </div>
              </div>

              {/* Developer Email Banner */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 rounded-xl bg-background/85 border border-border/80 shadow-inner">
                <div className="flex items-center gap-3 overflow-hidden">
                  <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary shrink-0">
                    <Mail className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                      Developer Institutional Email
                    </div>
                    <div className="font-mono text-sm sm:text-base font-bold text-foreground select-all">
                      {DEVELOPER_EMAIL}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleCopyEmail}
                    className="flex-1 sm:flex-none text-xs font-bold gap-1.5"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span className="text-emerald-400">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy Email</span>
                      </>
                    )}
                  </Button>
                  <a
                    href={`mailto:${DEVELOPER_EMAIL}?subject=KCT%20PULSE%20Inquiry`}
                    className="inline-flex items-center justify-center h-9 px-4 text-xs font-bold rounded-md gradient-bg text-primary-foreground hover:opacity-90 transition-opacity gap-1.5 shadow-sm"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Send Email</span>
                  </a>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between pt-2 text-xs text-muted-foreground border-t border-border/40 gap-2">
                <span className="flex items-center gap-1.5">
                  <GraduationCap className="h-4 w-4 text-primary" />
                  Kumaraguru College of Technology, Chinnavedampatti, Coimbatore - 641049
                </span>
                <span>
                  Founder &amp; Designed by <strong className="text-foreground">{DESIGNER_NAME}</strong>
                </span>
              </div>
            </div>

            {/* Direct Contact Form */}
            {status === "success" ? (
              <div className="flex flex-col items-center justify-center py-10 text-center space-y-4 rounded-2xl bg-card/40 border border-emerald-500/20">
                <div className="grid h-16 w-16 place-items-center rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 shadow-inner">
                  <CheckCircle2 className="h-10 w-10 animate-bounce" />
                </div>
                <div>
                  <h3 className="text-2xl font-black text-foreground">Message Dispatched!</h3>
                  <p className="mt-2 text-sm text-muted-foreground max-w-md">
                    Your inquiry has been delivered directly to developer{" "}
                    <strong className="text-primary">{DEVELOPER_NAME}</strong> at{" "}
                    <span className="font-mono text-xs">{DEVELOPER_EMAIL}</span>. You will receive a
                    response via email.
                  </p>
                </div>
                <Button
                  onClick={() => setStatus("idle")}
                  variant="outline"
                  className="mt-4 font-semibold text-xs"
                >
                  Send Another Message
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                  <Sparkles className="h-4 w-4 text-primary" />
                  <span>Send a Direct Message from this Portal</span>
                </div>

                <div
                  aria-hidden="true"
                  style={{ position: "absolute", left: "-9999px", opacity: 0, pointerEvents: "none" }}
                >
                  <label htmlFor="contact_page_url">URL</label>
                  <input
                    id="contact_page_url"
                    name="contact_page_url"
                    type="text"
                    autoComplete="off"
                    tabIndex={-1}
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="contact-pg-name" className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                      <User className="h-3.5 w-3.5" /> Full Name
                    </Label>
                    <Input
                      id="contact-pg-name"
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
                    <Label htmlFor="contact-pg-email" className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5" /> Email Address
                    </Label>
                    <Input
                      id="contact-pg-email"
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
                  <Label htmlFor="contact-pg-subject" className="text-xs font-semibold text-muted-foreground">
                    Inquiry Topic
                  </Label>
                  <Select value={subject} onValueChange={setSubject} disabled={status === "submitting"}>
                    <SelectTrigger id="contact-pg-subject" className="bg-card/50 border-border">
                      <SelectValue placeholder="Select topic" />
                    </SelectTrigger>
                    <SelectContent className="glass border-border">
                      <SelectItem value="Developer Inquiry">Developer Inquiry</SelectItem>
                      <SelectItem value="Technical Support">Technical Support &amp; Integration</SelectItem>
                      <SelectItem value="Faculty Assistance">Faculty Classroom Assistance</SelectItem>
                      <SelectItem value="Feature Collaboration">Feature Collaboration / Request</SelectItem>
                      <SelectItem value="Security or Urgent Issue">Security or Urgent Platform Issue</SelectItem>
                      <SelectItem value="General Contact">General Contact</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="contact-pg-message" className="text-xs font-semibold text-muted-foreground">
                    Message
                  </Label>
                  <Textarea
                    id="contact-pg-message"
                    placeholder="Provide details about your query or requirement (min. 10 characters)..."
                    value={message}
                    onChange={(e) => {
                      setMessage(e.target.value);
                      if (fieldErrors.message) setFieldErrors((p) => ({ ...p, message: undefined }));
                    }}
                    className={`min-h-[110px] bg-card/50 border-border resize-none${fieldErrors.message ? " border-destructive" : ""}`}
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
                        <Loader2 className="h-4 w-4 animate-spin" /> Dispatching...
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" /> Send Direct Message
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
          <div className="mt-1 flex items-center justify-center gap-3">
            <span>Developer: <strong className="text-foreground">{DEVELOPER_NAME}</strong> ({DEVELOPER_EMAIL})</span>
            <span>·</span>
            <span>Founder &amp; Designer: <strong className="text-foreground">{DESIGNER_NAME}</strong></span>
          </div>
        </footer>
      </div>
    </div>
  );
}
