import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  Mail,
  MessageSquare,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { DEVELOPER_EMAIL } from "@/components/contact-us-modal";
import { FeedbackForm } from "@/components/feedback-form";

export const Route = createFileRoute("/feedback")({
  component: FeedbackPage,
});

function FeedbackPage() {
  const navigate = useNavigate();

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
              Contact Team →
            </Link>
            <ThemeToggle />
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 max-w-2xl w-full mx-auto p-4 sm:p-8 flex flex-col justify-center">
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

            <FeedbackForm
              onCancel={() => navigate({ to: "/dashboard" })}
              onSuccess={() => {}}
            />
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
