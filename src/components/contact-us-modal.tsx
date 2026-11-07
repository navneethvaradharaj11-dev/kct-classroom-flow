import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  GraduationCap,
  Linkedin,
  Mail,
  MessageSquare,
  Palette,
  Terminal,
} from "lucide-react";
import { toast } from "sonner";
import { FeedbackForm } from "./feedback-form";

interface ContactUsModalProps {
  children: React.ReactNode;
  defaultView?: "contact" | "feedback";
}

export const DEVELOPER_EMAIL = "navneeth.25it@kct.ac.in";
export const DEVELOPER_NAME = "Navneeth V";
export const DEVELOPER_ROLL = "25BIT057";
export const DEVELOPER_LINKEDIN = "https://www.linkedin.com/in/navneeth-varadharaj-539081380/";
export const DESIGNER_EMAIL = "tharun.25ei@kct.ac.in";
export const DESIGNER_NAME = "Tharun N E";
export const DESIGNER_ROLL = "25BEI057";
export const DESIGNER_LINKEDIN = "https://www.linkedin.com/in/tharunmtbracer21/";

export function ContactUsModal({ children, defaultView = "contact" }: ContactUsModalProps) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"contact" | "feedback">(defaultView);
  const [copiedDev, setCopiedDev] = useState(false);
  const [copiedDesigner, setCopiedDesigner] = useState(false);

  const handleCopy = async (email: string, isDesigner: boolean) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(email);
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = email;
        textArea.style.position = "fixed";
        textArea.style.opacity = "0";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        document.execCommand("copy");
        document.body.removeChild(textArea);
      }
      if (isDesigner) {
        setCopiedDesigner(true);
        setTimeout(() => setCopiedDesigner(false), 2500);
      } else {
        setCopiedDev(true);
        setTimeout(() => setCopiedDev(false), 2500);
      }
      toast.success(`Copied email to clipboard: ${email}`);
    } catch {
      toast.error(`Please manually copy: ${email}`);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(val) => {
        setOpen(val);
        if (!val) setView(defaultView);
      }}
    >
      <DialogTrigger asChild>{children}</DialogTrigger>

      <DialogContent className="sm:max-w-[540px] max-h-[92vh] overflow-y-auto glass rounded-3xl border border-border/80 shadow-2xl p-6 select-none animate-in fade-in zoom-in-95 duration-200">
        {view === "feedback" ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-border/50 pb-3">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setView("contact")}
                className="h-8 px-2.5 text-xs font-semibold gap-1 text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Contact Info</span>
              </Button>
              <span className="text-[11px] font-semibold text-primary px-2 py-0.5 rounded-md bg-primary/10">
                Feedback Mode
              </span>
            </div>

            <DialogHeader>
              <div className="flex items-center gap-2 mb-1">
                <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 border border-primary/30 text-primary">
                  <MessageSquare className="h-4 w-4" />
                </div>
                <DialogTitle className="text-xl font-black tracking-tight">
                  Share Your Feedback
                </DialogTitle>
              </div>
              <DialogDescription className="text-xs text-muted-foreground text-left">
                Help us improve KCT PULSE. Share your thoughts, report an issue, or suggest a new feature.
              </DialogDescription>
            </DialogHeader>

            <FeedbackForm
              onCancel={() => setView("contact")}
              onSuccess={() => {}}
            />
          </div>
        ) : (
          <div className="space-y-5">
            <DialogHeader>
              <div className="flex items-center gap-2 mb-1">
                <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 border border-primary/30 text-primary">
                  <Mail className="h-4 w-4" />
                </div>
                <DialogTitle className="text-xl font-black tracking-tight">
                  Contact Team &amp; Creators
                </DialogTitle>
              </div>
              <DialogDescription className="text-xs text-muted-foreground text-left">
                Official institutional contacts for the creators and architects of KCT PULSE.
              </DialogDescription>
            </DialogHeader>

            {/* Founder & Designer Card */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-card/90 via-emerald-500/5 to-card/90 border border-emerald-500/25 shadow-md space-y-3 text-left">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 p-[1.5px] shadow-sm shrink-0">
                    <div className="h-full w-full bg-background/95 rounded-[14px] flex items-center justify-center text-emerald-400 font-black text-sm tracking-tighter">
                      TN
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-black text-foreground tracking-tight">
                        {DESIGNER_NAME}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                        Founder &amp; Designer
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
                      <Palette className="h-3 w-3 text-emerald-400" /> Department of Electronics &amp; Instrumentation ({DESIGNER_ROLL})
                    </p>
                  </div>
                </div>

                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0">
                  Creator
                </span>
              </div>

              {/* Email Row */}
              <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-background/80 border border-border/60">
                <div className="flex items-center gap-2 overflow-hidden">
                  <Mail className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span className="font-mono text-xs font-semibold text-foreground truncate select-all">
                    {DESIGNER_EMAIL}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => handleCopy(DESIGNER_EMAIL, true)}
                    className="h-7 px-2 text-xs font-semibold gap-1 text-muted-foreground hover:text-foreground"
                    title="Copy Email"
                  >
                    {copiedDesigner ? (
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
                    href={`mailto:${DESIGNER_EMAIL}?subject=KCT%20PULSE%20Design%20Inquiry`}
                    className="inline-flex items-center justify-center h-7 px-2.5 text-xs font-semibold rounded-md bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 border border-emerald-500/30 transition-colors gap-1"
                    title="Send Email"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>Email</span>
                  </a>
                  <a
                    href={DESIGNER_LINKEDIN}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center h-7 px-2.5 text-xs font-semibold rounded-md bg-[#0A66C2]/15 text-[#0A66C2] dark:text-[#38bdf8] hover:bg-[#0A66C2]/25 border border-[#0A66C2]/30 transition-colors gap-1"
                    title="Visit LinkedIn Profile"
                  >
                    <Linkedin className="h-3 w-3" />
                    <span>LinkedIn</span>
                  </a>
                </div>
              </div>
            </div>

            {/* Lead Developer Card */}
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
                      <Terminal className="h-3 w-3 text-primary" /> Department of Information Technology ({DEVELOPER_ROLL})
                    </p>
                  </div>
                </div>

                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary/10 text-primary border border-primary/20 shrink-0">
                  Core Engineer
                </span>
              </div>

              {/* Email Row */}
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
                    onClick={() => handleCopy(DEVELOPER_EMAIL, false)}
                    className="h-7 px-2 text-xs font-semibold gap-1 text-muted-foreground hover:text-foreground"
                    title="Copy Email"
                  >
                    {copiedDev ? (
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
                    href={`mailto:${DEVELOPER_EMAIL}?subject=KCT%20PULSE%20Developer%20Inquiry`}
                    className="inline-flex items-center justify-center h-7 px-2.5 text-xs font-semibold rounded-md bg-primary/15 text-primary hover:bg-primary/25 border border-primary/30 transition-colors gap-1"
                    title="Send Email"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>Email</span>
                  </a>
                  <a
                    href={DEVELOPER_LINKEDIN}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center h-7 px-2.5 text-xs font-semibold rounded-md bg-[#0A66C2]/15 text-[#0A66C2] dark:text-[#38bdf8] hover:bg-[#0A66C2]/25 border border-[#0A66C2]/30 transition-colors gap-1"
                    title="Visit LinkedIn Profile"
                  >
                    <Linkedin className="h-3 w-3" />
                    <span>LinkedIn</span>
                  </a>
                </div>
              </div>
            </div>

            {/* Institution Footer & Direct Feedback Switch */}
            <div className="p-3.5 rounded-2xl bg-card/40 border border-border/60 text-center space-y-2">
              <p className="text-[11px] text-muted-foreground flex items-center justify-center gap-1.5">
                <GraduationCap className="h-3.5 w-3.5 text-primary" />
                Kumaraguru College of Technology, Coimbatore - 641049
              </p>
              <div className="text-xs text-muted-foreground pt-0.5">
                Have feedback, a bug report, or a feature suggestion?{" "}
                <button
                  type="button"
                  onClick={() => setView("feedback")}
                  className="font-bold text-primary hover:underline cursor-pointer transition-colors"
                >
                  Open Feedback Form →
                </button>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                className="h-8 text-xs font-semibold"
              >
                Close
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
