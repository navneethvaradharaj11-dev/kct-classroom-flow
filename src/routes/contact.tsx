import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  GraduationCap,
  Linkedin,
  Mail,
  Palette,
  Terminal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { toast } from "sonner";
import {
  DEVELOPER_EMAIL,
  DEVELOPER_LINKEDIN,
  DEVELOPER_NAME,
  DEVELOPER_ROLL,
  DESIGNER_EMAIL,
  DESIGNER_LINKEDIN,
  DESIGNER_NAME,
  DESIGNER_ROLL,
} from "@/components/contact-us-modal";

export const Route = createFileRoute("/contact")({
  component: ContactPage,
});

function ContactPage() {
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
              className="text-xs font-semibold text-primary hover:underline px-3 py-1.5 rounded-xl transition-colors"
            >
              Feedback &amp; Bug Reports →
            </Link>
            <ThemeToggle />
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 max-w-3xl w-full mx-auto p-4 sm:p-8 flex flex-col justify-center">
          <div className="glass rounded-3xl border border-border/80 shadow-2xl p-6 sm:p-10 space-y-6 animate-in fade-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="space-y-2 text-center sm:text-left">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/30 text-primary text-xs font-bold uppercase tracking-wider mb-2">
                <Mail className="h-3.5 w-3.5" /> Team Contact &amp; Support
              </div>
              <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-foreground">
                Contact KCT PULSE Creators
              </h1>
              <p className="text-sm text-muted-foreground max-w-2xl">
                Official institutional email addresses of the product creator and lead developer of KCT PULSE.
              </p>
            </div>

            {/* Founder & Designer Card */}
            <div className="p-5 rounded-2xl bg-gradient-to-br from-card/90 via-emerald-500/5 to-card/90 border border-emerald-500/25 shadow-md space-y-3 text-left">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 p-[1.5px] shadow-sm shrink-0">
                    <div className="h-full w-full bg-background/95 rounded-[14px] flex items-center justify-center text-emerald-400 font-black text-base tracking-tighter">
                      TN
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-base font-black text-foreground tracking-tight">
                        {DESIGNER_NAME}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                        Founder &amp; Designer
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                      <Palette className="h-3.5 w-3.5 text-emerald-400" /> Department of Electronics &amp; Instrumentation ({DESIGNER_ROLL})
                    </p>
                  </div>
                </div>

                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0">
                  Creator
                </span>
              </div>

              {/* Email Row */}
              <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-background/85 border border-border/70">
                <div className="flex items-center gap-2.5 overflow-hidden">
                  <Mail className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span className="font-mono text-xs sm:text-sm font-semibold text-foreground truncate select-all">
                    {DESIGNER_EMAIL}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => handleCopy(DESIGNER_EMAIL, true)}
                    className="h-8 px-2.5 text-xs font-semibold gap-1 text-muted-foreground hover:text-foreground"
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
                    className="inline-flex items-center justify-center h-8 px-3 text-xs font-semibold rounded-md bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 border border-emerald-500/30 transition-colors gap-1"
                    title="Send Email"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Email</span>
                  </a>
                  <a
                    href={DESIGNER_LINKEDIN}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center h-8 px-3 text-xs font-semibold rounded-md bg-[#0A66C2]/15 text-[#0A66C2] dark:text-[#38bdf8] hover:bg-[#0A66C2]/25 border border-[#0A66C2]/30 transition-colors gap-1.5"
                    title="Visit LinkedIn Profile"
                  >
                    <Linkedin className="h-3.5 w-3.5" />
                    <span>LinkedIn</span>
                  </a>
                </div>
              </div>
            </div>

            {/* Lead Developer Card */}
            <div className="p-5 rounded-2xl bg-gradient-to-br from-card/90 via-primary/5 to-card/90 border border-primary/25 shadow-md space-y-3 text-left">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-primary to-cyan-400 p-[1.5px] shadow-sm shrink-0">
                    <div className="h-full w-full bg-background/95 rounded-[14px] flex items-center justify-center text-primary font-black text-base tracking-tighter">
                      NV
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-base font-black text-foreground tracking-tight">
                        {DEVELOPER_NAME}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-primary/15 text-primary border border-primary/30">
                        Lead Developer
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                      <Terminal className="h-3.5 w-3.5 text-primary" /> Department of Information Technology ({DEVELOPER_ROLL})
                    </p>
                  </div>
                </div>

                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-primary/10 text-primary border border-primary/20 shrink-0">
                  Core Engineer
                </span>
              </div>

              {/* Email Row */}
              <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-background/85 border border-border/70">
                <div className="flex items-center gap-2.5 overflow-hidden">
                  <Mail className="h-4 w-4 text-primary shrink-0" />
                  <span className="font-mono text-xs sm:text-sm font-semibold text-foreground truncate select-all">
                    {DEVELOPER_EMAIL}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => handleCopy(DEVELOPER_EMAIL, false)}
                    className="h-8 px-2.5 text-xs font-semibold gap-1 text-muted-foreground hover:text-foreground"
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
                    className="inline-flex items-center justify-center h-8 px-3 text-xs font-semibold rounded-md bg-primary/15 text-primary hover:bg-primary/25 border border-primary/30 transition-colors gap-1"
                    title="Send Email"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Email</span>
                  </a>
                  <a
                    href={DEVELOPER_LINKEDIN}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center h-8 px-3 text-xs font-semibold rounded-md bg-[#0A66C2]/15 text-[#0A66C2] dark:text-[#38bdf8] hover:bg-[#0A66C2]/25 border border-[#0A66C2]/30 transition-colors gap-1.5"
                    title="Visit LinkedIn Profile"
                  >
                    <Linkedin className="h-3.5 w-3.5" />
                    <span>LinkedIn</span>
                  </a>
                </div>
              </div>
            </div>

            {/* Institution Footer */}
            <div className="p-4 rounded-2xl bg-card/40 border border-border/60 text-center space-y-2">
              <p className="text-xs text-muted-foreground flex items-center justify-center gap-1.5">
                <GraduationCap className="h-4 w-4 text-primary" />
                Kumaraguru College of Technology, Chinnavedampatti, Coimbatore - 641049
              </p>
              <div className="text-xs text-muted-foreground">
                Found a bug or have a suggestion?{" "}
                <Link to="/feedback" className="font-bold text-primary hover:underline">
                  Go to Feedback Form →
                </Link>
              </div>
            </div>
          </div>
        </main>

        {/* Footer */}
        <footer className="border-t border-border/40 py-6 text-center text-xs text-muted-foreground backdrop-blur-md bg-background/50">
          <div>© {new Date().getFullYear()} KCT PULSE · Kumaraguru College of Technology</div>
          <div className="mt-1 flex items-center justify-center gap-3">
            <span>
              Founder &amp; Designer: <strong className="text-foreground">{DESIGNER_NAME}</strong> ({DESIGNER_EMAIL})
            </span>
            <span>·</span>
            <span>
              Developer: <strong className="text-foreground">{DEVELOPER_NAME}</strong> ({DEVELOPER_EMAIL})
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}
