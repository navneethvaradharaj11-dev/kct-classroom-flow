import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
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
import {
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
import { toast } from "sonner";

interface ContactUsModalProps {
  children: React.ReactNode;
}

export const DEVELOPER_EMAIL = "navneeth.25it@kct.ac.in";
export const DEVELOPER_NAME = "Navneeth V";
export const DESIGNER_NAME = "Tharun N E";

export function ContactUsModal({ children }: ContactUsModalProps) {
  const [open, setOpen] = useState(false);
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
  /** Honeypot field — must remain empty for real users. Hidden via CSS. */
  const [honeypot, setHoneypot] = useState("");
  /** Unix timestamp (ms) when the form was opened, for minimum-time guard. */
  const [openedAt, setOpenedAt] = useState<number>(0);

  useEffect(() => {
    if (open) {
      setOpenedAt(Date.now());
      setCopied(false);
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
    }
  }, [open]);

  const resetForm = () => {
    setName("");
    setEmail("");
    setSubject("Developer Inquiry");
    setMessage("");
    setStatus("idle");
    setErrorMsg("");
    setFieldErrors({});
    setHoneypot("");
    setOpenedAt(0);
    setCopied(false);
  };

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

      // 1. Direct browser delivery to Web3Forms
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
            console.log("[ContactUs] Web3Forms message dispatched:", web3Data);
          }
        } catch (clientDeliveryErr) {
          console.warn("[ContactUs] Browser delivery non-fatal error:", clientDeliveryErr);
        }
      }

      // 2. Persist message to database via serverless function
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
    <Dialog
      open={open}
      onOpenChange={(val) => {
        setOpen(val);
        if (!val) resetForm();
      }}
    >
      <DialogTrigger asChild>{children}</DialogTrigger>

      <DialogContent className="sm:max-w-[540px] max-h-[92vh] overflow-y-auto glass rounded-3xl border border-border/80 shadow-2xl p-6 select-none animate-in fade-in zoom-in-95 duration-200">
        {status === "success" ? (
          <div className="flex flex-col items-center justify-center py-8 text-center space-y-4">
            <div className="grid h-16 w-16 place-items-center rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 shadow-inner">
              <CheckCircle2 className="h-10 w-10 animate-bounce" />
            </div>
            <div>
              <DialogTitle className="text-2xl font-black tracking-tight text-foreground">
                Message Dispatched!
              </DialogTitle>
              <DialogDescription className="mt-2 text-sm text-muted-foreground max-w-sm">
                Your direct message has been delivered to developer{" "}
                <span className="font-semibold text-primary">{DEVELOPER_NAME}</span> (
                <span className="text-foreground/90 font-mono text-xs">{DEVELOPER_EMAIL}</span>) and
                logged in platform telemetry. We will get back to you shortly.
              </DialogDescription>
            </div>
            <Button onClick={() => setOpen(false)} className="mt-6 px-8 gradient-bg font-semibold">
              Done
            </Button>
          </div>
        ) : (
          <div className="space-y-5">
            <DialogHeader>
              <div className="flex items-center gap-2 mb-1">
                <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 border border-primary/30 text-primary">
                  <Mail className="h-4 w-4" />
                </div>
                <DialogTitle className="text-xl font-black tracking-tight">
                  Contact Us &amp; Developer Support
                </DialogTitle>
              </div>
              <DialogDescription className="text-xs text-muted-foreground text-left">
                Get in touch directly with the engineering team behind KCT PULSE.
              </DialogDescription>
            </DialogHeader>

            {/* Developer Contact Card */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-card/90 via-primary/5 to-card/90 border border-primary/25 shadow-md space-y-3 text-left">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 rounded-2xl bg-gradient-to-tr from-primary to-cyan-400 p-[1.5px] shadow-sm shrink-0">
                    <div className="h-full w-full bg-background/95 rounded-[14px] flex items-center justify-center text-primary font-black text-sm tracking-tighter">
                      NV
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-black text-foreground tracking-tight">
                        {DEVELOPER_NAME}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/15 text-primary border border-primary/30">
                        Lead Developer
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
                      <Terminal className="h-3 w-3 text-primary" /> Department of Information Technology (25BIT057)
                    </p>
                  </div>
                </div>

                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0">
                  KCT Core
                </span>
              </div>

              {/* Developer Email Row */}
              <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-background/80 border border-border/60">
                <div className="flex items-center gap-2 overflow-hidden">
                  <Mail className="h-4 w-4 text-primary shrink-0" />
                  <span className="font-mono text-xs font-semibold text-foreground truncate select-all">
                    {DEVELOPER_EMAIL}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={handleCopyEmail}
                    className="h-7 px-2 text-xs font-semibold gap-1 text-muted-foreground hover:text-foreground"
                    title="Copy Email"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span className="text-emerald-400">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </Button>
                  <a
                    href={`mailto:${DEVELOPER_EMAIL}?subject=KCT%20PULSE%20Inquiry`}
                    className="inline-flex items-center justify-center h-7 px-2.5 text-xs font-semibold rounded-md bg-primary/15 text-primary hover:bg-primary/25 border border-primary/30 transition-colors gap-1"
                    title="Send Email"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>Email</span>
                  </a>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 text-[11px] text-muted-foreground border-t border-border/40">
                <span className="flex items-center gap-1">
                  <GraduationCap className="h-3.5 w-3.5 text-primary" />
                  Kumaraguru College of Technology, Coimbatore
                </span>
                <span>
                  Founder &amp; Designed by <strong className="text-foreground/80">{DESIGNER_NAME}</strong>
                </span>
              </div>
            </div>

            {/* Direct Contact Form */}
            <form onSubmit={handleSubmit} className="space-y-4 text-left" noValidate>
              <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                <span>Send Direct Inquiry to Developer</span>
              </div>

              {/* Honeypot — visually hidden */}
              <div
                aria-hidden="true"
                style={{ position: "absolute", left: "-9999px", opacity: 0, pointerEvents: "none" }}
              >
                <label htmlFor="contact_dev_url">URL (leave blank)</label>
                <input
                  id="contact_dev_url"
                  name="contact_dev_url"
                  type="text"
                  autoComplete="off"
                  tabIndex={-1}
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Name */}
                <div className="space-y-1.5">
                  <Label
                    htmlFor="contact-dev-name"
                    className="text-xs font-semibold text-muted-foreground flex items-center gap-1"
                  >
                    <User className="h-3 w-3" /> Your Name
                  </Label>
                  <Input
                    id="contact-dev-name"
                    placeholder="Enter your name"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: undefined }));
                    }}
                    className={`h-9 bg-card/50 border-border text-xs${fieldErrors.name ? " border-destructive focus-visible:ring-destructive" : ""}`}
                    disabled={status === "submitting"}
                    autoComplete="name"
                  />
                  {fieldErrors.name && (
                    <p className="text-[11px] text-destructive font-medium" role="alert">
                      {fieldErrors.name}
                    </p>
                  )}
                </div>

                {/* Email */}
                <div className="space-y-1.5">
                  <Label
                    htmlFor="contact-dev-email"
                    className="text-xs font-semibold text-muted-foreground flex items-center gap-1"
                  >
                    <Mail className="h-3 w-3" /> Your Email
                  </Label>
                  <Input
                    id="contact-dev-email"
                    type="email"
                    placeholder="you@kct.ac.in"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
                    }}
                    className={`h-9 bg-card/50 border-border text-xs${fieldErrors.email ? " border-destructive focus-visible:ring-destructive" : ""}`}
                    disabled={status === "submitting"}
                    autoComplete="email"
                  />
                  {fieldErrors.email && (
                    <p className="text-[11px] text-destructive font-medium" role="alert">
                      {fieldErrors.email}
                    </p>
                  )}
                </div>
              </div>

              {/* Subject */}
              <div className="space-y-1.5">
                <Label htmlFor="contact-dev-subject" className="text-xs font-semibold text-muted-foreground">
                  Subject / Topic
                </Label>
                <Select
                  value={subject}
                  onValueChange={setSubject}
                  disabled={status === "submitting"}
                >
                  <SelectTrigger id="contact-dev-subject" className="h-9 bg-card/50 border-border text-xs">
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

              {/* Message */}
              <div className="space-y-1.5">
                <Label htmlFor="contact-dev-message" className="text-xs font-semibold text-muted-foreground">
                  Your Message
                </Label>
                <Textarea
                  id="contact-dev-message"
                  placeholder="How can developer Navneeth assist you? (min. 10 characters)..."
                  value={message}
                  onChange={(e) => {
                    setMessage(e.target.value);
                    if (fieldErrors.message)
                      setFieldErrors((prev) => ({ ...prev, message: undefined }));
                  }}
                  className={`min-h-[85px] bg-card/50 border-border resize-none text-xs${fieldErrors.message ? " border-destructive focus-visible:ring-destructive" : ""}`}
                  disabled={status === "submitting"}
                />
                {fieldErrors.message && (
                  <p className="text-[11px] text-destructive font-medium" role="alert">
                    {fieldErrors.message}
                  </p>
                )}
              </div>

              {errorMsg && (
                <p className="text-xs font-semibold text-destructive text-center" role="alert">
                  {errorMsg}
                </p>
              )}

              <div className="flex gap-2 justify-end pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setOpen(false)}
                  disabled={status === "submitting"}
                  className="h-8 text-xs font-medium text-muted-foreground hover:bg-accent"
                >
                  Close
                </Button>
                <Button
                  type="submit"
                  disabled={status === "submitting"}
                  className="h-8 text-xs gradient-bg font-semibold gap-1.5"
                >
                  {status === "submitting" ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Dispatching...
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" /> Send Message
                    </>
                  )}
                </Button>
              </div>
            </form>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
