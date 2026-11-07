import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { MessageSquare } from "lucide-react";
import { FeedbackForm } from "./feedback-form";

interface FeedbackModalProps {
  children: React.ReactNode;
}

export function FeedbackModal({ children }: FeedbackModalProps) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>

      <DialogContent className="sm:max-w-[500px] overflow-hidden glass rounded-3xl border border-border/80 shadow-2xl p-6 select-none animate-in fade-in zoom-in-95 duration-200">
        <div className="space-y-4">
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
            onCancel={() => setOpen(false)}
            onSuccess={() => {}}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
