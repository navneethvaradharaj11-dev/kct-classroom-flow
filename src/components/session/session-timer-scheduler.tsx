import { useState, useEffect, useMemo, useRef } from "react";
import {
  Timer,
  Calendar,
  Clock,
  Play,
  Pause,
  RotateCcw,
  Plus,
  AlertCircle,
  CheckCircle2,
  Zap,
  Sparkles,
  ArrowRight,
  ShieldAlert,
  Radio,
  Volume2,
  VolumeX,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import type { Session } from "@/types/session.types";

interface SessionTimerSchedulerProps {
  session: Session;
  sessionId: string;
  updateSession: (patch: Partial<Session>) => Promise<void>;
  onNavigateToQuiz?: () => void;
}

const TIMER_PRESETS = [
  { label: "5m", minutes: 5 },
  { label: "10m", minutes: 10 },
  { label: "15m", minutes: 15 },
  { label: "20m", minutes: 20 },
  { label: "30m", minutes: 30 },
  { label: "45m", minutes: 45 },
  { label: "60m", minutes: 60 },
];

function formatTimeRemaining(totalSeconds: number): string {
  if (totalSeconds <= 0) return "00:00";
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours.toString().padStart(2, "0")}:${minutes
      .toString()
      .padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
  }
  return `${minutes.toString().padStart(2, "0")}:${seconds
    .toString()
    .padStart(2, "0")}`;
}

export function SessionTimerScheduler({
  session,
  sessionId,
  updateSession,
  onNavigateToQuiz,
}: SessionTimerSchedulerProps) {
  // Live Countdown State
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [customMinutes, setCustomMinutes] = useState("15");
  const [isUpdating, setIsUpdating] = useState(false);

  // Sound chime on timer complete
  const [soundEnabled, setSoundEnabled] = useState(true);
  const hasAlertedRef = useRef(false);

  // Scheduling Inputs
  const [scheduledDateTime, setScheduledDateTime] = useState("");
  const [examDurationMinutes, setExamDurationMinutes] = useState(30);
  const [autoLaunchOnTime, setAutoLaunchOnTime] = useState(true);

  // Determine if session is in scheduled mode vs active timer mode
  const isScheduled = useMemo(() => {
    if (session.status !== "draft" || !session.expires_at) return false;
    const diff = new Date(session.expires_at).getTime() - Date.now();
    return diff > 0;
  }, [session.status, session.expires_at]);

  const isTimerActive = useMemo(() => {
    if (session.status !== "live" || !session.expires_at) return false;
    const diff = new Date(session.expires_at).getTime() - Date.now();
    return diff > 0;
  }, [session.status, session.expires_at]);

  // Real-time ticking interval
  useEffect(() => {
    if (!session.expires_at) {
      setSecondsLeft(null);
      hasAlertedRef.current = false;
      return;
    }

    const checkTime = () => {
      const diff = new Date(session.expires_at!).getTime() - Date.now();
      const secs = Math.max(0, Math.floor(diff / 1000));
      setSecondsLeft(secs);

      // Check if scheduled time has arrived while autoLaunch is on
      if (session.status === "draft" && secs <= 0 && isScheduled) {
        if (!hasAlertedRef.current) {
          hasAlertedRef.current = true;
          toast.info("Scheduled start time reached! Launching test to Live now...");
          const newExpiresAt = new Date(
            Date.now() + examDurationMinutes * 60 * 1000,
          ).toISOString();
          updateSession({
            status: "live",
            expires_at: newExpiresAt,
          });
        }
      }

      // Check if active session timer has hit zero
      if (session.status === "live" && secs <= 0) {
        if (!hasAlertedRef.current) {
          hasAlertedRef.current = true;
          toast.warning("Session timer has expired! Students have been notified.");
        }
      }
    };

    checkTime();
    const interval = setInterval(checkTime, 1000);
    return () => clearInterval(interval);
  }, [session.expires_at, session.status, isScheduled, examDurationMinutes, updateSession]);

  // Set Session Quiz Timer
  const handleStartTimer = async (minutes: number) => {
    if (minutes <= 0) {
      toast.error("Please enter a valid duration greater than 0");
      return;
    }

    setIsUpdating(true);
    hasAlertedRef.current = false;
    try {
      const expiresAt = new Date(Date.now() + minutes * 60 * 1000).toISOString();
      await updateSession({
        status: "live",
        expires_at: expiresAt,
      });
      toast.success(`Session timer set for ${minutes} minutes and broadcasted to students!`);
    } catch (err: any) {
      console.error(err);
      toast.error("Failed to update session timer");
    } finally {
      setIsUpdating(false);
    }
  };

  // Add extra time (+5 or +10 min)
  const handleAddMinutes = async (extraMins: number) => {
    setIsUpdating(true);
    try {
      const currentExpiryMs = session.expires_at
        ? Math.max(Date.now(), new Date(session.expires_at).getTime())
        : Date.now();
      const newExpiresAt = new Date(currentExpiryMs + extraMins * 60 * 1000).toISOString();

      await updateSession({
        status: "live",
        expires_at: newExpiresAt,
      });
      hasAlertedRef.current = false;
      toast.success(`Added +${extraMins} minutes to session timer!`);
    } catch (err: any) {
      console.error(err);
      toast.error("Failed to extend timer");
    } finally {
      setIsUpdating(false);
    }
  };

  // Stop / Clear Timer
  const handleStopTimer = async () => {
    setIsUpdating(true);
    try {
      await updateSession({
        expires_at: null,
      });
      setSecondsLeft(null);
      toast.info("Session timer cleared. Session will remain open until manually ended.");
    } catch (err: any) {
      console.error(err);
      toast.error("Failed to clear timer");
    } finally {
      setIsUpdating(false);
    }
  };

  // Schedule Test Launch
  const handleScheduleTest = async (dateStr?: string) => {
    const target = dateStr || scheduledDateTime;
    if (!target) {
      toast.error("Please select a date and time to schedule the test.");
      return;
    }

    const scheduledTimestamp = new Date(target).getTime();
    if (isNaN(scheduledTimestamp)) {
      toast.error("Invalid date/time format.");
      return;
    }

    if (scheduledTimestamp <= Date.now()) {
      toast.error("Scheduled time must be in the future.");
      return;
    }

    setIsUpdating(true);
    hasAlertedRef.current = false;
    try {
      const expiresAt = new Date(scheduledTimestamp).toISOString();
      await updateSession({
        status: "draft",
        expires_at: expiresAt,
      });
      toast.success(
        `Test successfully scheduled for ${new Date(scheduledTimestamp).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          day: "numeric",
          month: "short",
        })}!`,
      );
    } catch (err: any) {
      console.error(err);
      toast.error("Failed to schedule test");
    } finally {
      setIsUpdating(false);
    }
  };

  // Quick Schedule Presets
  const scheduleInMinutes = (mins: number) => {
    const target = new Date(Date.now() + mins * 60 * 1000);
    // Format to YYYY-MM-DDTHH:mm for datetime-local input
    const localIso = new Date(target.getTime() - target.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
    setScheduledDateTime(localIso);
    handleScheduleTest(localIso);
  };

  // Schedule for tomorrow 9 AM
  const scheduleTomorrowMorning = () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(9, 0, 0, 0);
    const localIso = new Date(tomorrow.getTime() - tomorrow.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
    setScheduledDateTime(localIso);
    handleScheduleTest(localIso);
  };

  // Cancel Schedule
  const handleCancelSchedule = async () => {
    setIsUpdating(true);
    try {
      await updateSession({
        status: "draft",
        expires_at: null,
      });
      setScheduledDateTime("");
      setSecondsLeft(null);
      toast.info("Test schedule has been cancelled.");
    } catch (err: any) {
      console.error(err);
      toast.error("Failed to cancel schedule");
    } finally {
      setIsUpdating(false);
    }
  };

  // Start Test Immediately (Override Schedule)
  const handleStartNow = async () => {
    setIsUpdating(true);
    try {
      const expiresAt = new Date(Date.now() + examDurationMinutes * 60 * 1000).toISOString();
      await updateSession({
        status: "live",
        expires_at: expiresAt,
      });
      toast.success("Test launched to LIVE! Timer started.");
      if (onNavigateToQuiz) onNavigateToQuiz();
    } catch (err: any) {
      console.error(err);
      toast.error("Failed to start test");
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="rounded-2xl border border-primary/20 bg-gradient-to-r from-primary/10 via-accent/5 to-transparent p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary/20 text-primary border border-primary/30">
                <Timer className="h-4 w-4" />
              </span>
              <h2 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
                Session Timer & Test Scheduler
                <span className="rounded-full bg-primary/20 px-2.5 py-0.5 text-[10px] font-extrabold text-primary border border-primary/30">
                  REALTIME CLOCK
                </span>
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground max-w-2xl">
              Control the live quiz countdown timer broadcasted to student screens and schedule test
              start times with automatic live unlocking.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onNavigateToQuiz && (
              <Button
                variant="outline"
                size="sm"
                onClick={onNavigateToQuiz}
                className="text-xs border-border/60"
              >
                Back to Quiz Controller
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Grid of 2 Main Control Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* PANEL 1: Live Quiz / Session Countdown Timer */}
        <div className="rounded-2xl border border-border/60 bg-card p-5 sm:p-6 space-y-5 shadow-sm flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border/40">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold font-mono">
                  <Clock className="h-3.5 w-3.5" />
                </span>
                <h3 className="text-sm font-bold text-foreground">Live Session Quiz Timer</h3>
              </div>
              <div className="flex items-center gap-1.5">
                {isTimerActive ? (
                  <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-bold text-emerald-400 animate-pulse">
                    <Radio className="h-3 w-3 text-emerald-400" />
                    LIVE TICKING
                  </span>
                ) : (
                  <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground border border-border/50">
                    Untimed / Inactive
                  </span>
                )}
              </div>
            </div>

            {/* Big Countdown Display */}
            <div className="rounded-2xl border border-border/70 bg-muted/20 p-6 flex flex-col items-center justify-center text-center space-y-2 relative overflow-hidden">
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-muted-foreground">
                Time Remaining
              </span>

              <div
                className={cn(
                  "font-mono text-5xl sm:text-6xl font-black tracking-tight transition-all",
                  isTimerActive
                    ? (secondsLeft ?? 0) <= 60
                      ? "text-rose-500 animate-pulse"
                      : (secondsLeft ?? 0) <= 300
                        ? "text-amber-500"
                        : "text-primary"
                    : "text-muted-foreground/50",
                )}
              >
                {isTimerActive && secondsLeft !== null
                  ? formatTimeRemaining(secondsLeft)
                  : `${customMinutes}:00`}
              </div>

              <div className="text-xs text-muted-foreground flex items-center gap-1.5 pt-1">
                {isTimerActive ? (
                  <span className="text-emerald-400 font-medium flex items-center gap-1">
                    <Zap className="h-3 w-3" />
                    Broadcasted to all student screens on /join
                  </span>
                ) : (
                  <span>Select a duration below to start countdown</span>
                )}
              </div>
            </div>

            {/* Quick Duration Presets */}
            <div className="space-y-2">
              <Label className="text-xs font-bold text-foreground">Duration Presets</Label>
              <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                {TIMER_PRESETS.map((p) => (
                  <button
                    key={p.minutes}
                    type="button"
                    onClick={() => {
                      setCustomMinutes(p.minutes.toString());
                      handleStartTimer(p.minutes);
                    }}
                    className={cn(
                      "rounded-xl py-2 text-xs font-bold border transition",
                      customMinutes === p.minutes.toString()
                        ? "bg-primary text-primary-foreground border-primary shadow-sm"
                        : "bg-muted/40 text-muted-foreground border-border/60 hover:text-foreground hover:bg-muted/80",
                    )}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Minutes Input */}
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground">Custom Minutes</Label>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  min="1"
                  max="300"
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(e.target.value)}
                  placeholder="e.g. 25"
                  className="h-10 text-sm bg-muted/30 border-border/60 rounded-xl"
                />
                <Button
                  disabled={isUpdating || !customMinutes}
                  onClick={() => handleStartTimer(Number(customMinutes))}
                  className="h-10 gradient-bg font-bold px-4 shrink-0"
                >
                  <Play className="h-3.5 w-3.5 mr-1.5" /> Start Timer
                </Button>
              </div>
            </div>
          </div>

          {/* Quick Extensions (+5m, +10m) & Stop */}
          <div className="pt-4 border-t border-border/40 flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                disabled={isUpdating || !isTimerActive}
                onClick={() => handleAddMinutes(5)}
                className="h-8 text-xs font-bold border-border/60 gap-1"
              >
                <Plus className="h-3 w-3" /> 5 Min
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={isUpdating || !isTimerActive}
                onClick={() => handleAddMinutes(10)}
                className="h-8 text-xs font-bold border-border/60 gap-1"
              >
                <Plus className="h-3 w-3" /> 10 Min
              </Button>
            </div>

            {isTimerActive && (
              <Button
                variant="ghost"
                size="sm"
                disabled={isUpdating}
                onClick={handleStopTimer}
                className="h-8 text-xs text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 font-bold"
              >
                <RotateCcw className="h-3 w-3 mr-1" /> Clear Timer
              </Button>
            )}
          </div>
        </div>

        {/* PANEL 2: Schedule Test for Future */}
        <div className="rounded-2xl border border-border/60 bg-card p-5 sm:p-6 space-y-5 shadow-sm flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border/40">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-cyan-500/10 text-cyan-400 text-xs font-bold font-mono">
                  <Calendar className="h-3.5 w-3.5" />
                </span>
                <h3 className="text-sm font-bold text-foreground">Schedule Test Launch</h3>
              </div>
              <div className="flex items-center gap-1.5">
                {isScheduled ? (
                  <span className="flex items-center gap-1 rounded-full bg-cyan-500/15 border border-cyan-500/30 px-2.5 py-0.5 text-[11px] font-bold text-cyan-400 animate-pulse">
                    <Calendar className="h-3 w-3 text-cyan-400" />
                    SCHEDULED
                  </span>
                ) : (
                  <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground border border-border/50">
                    Not Scheduled
                  </span>
                )}
              </div>
            </div>

            {/* Scheduled Status Alert if Active */}
            {isScheduled ? (
              <div className="rounded-2xl border border-cyan-500/30 bg-cyan-500/5 p-5 space-y-4 animate-in fade-in-50 duration-200">
                <div className="space-y-1">
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-cyan-400">
                    Test Scheduled To Start At
                  </span>
                  <div className="text-xl font-bold text-foreground font-mono">
                    {new Date(session.expires_at!).toLocaleString([], {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </div>
                </div>

                <div className="rounded-xl border border-border/60 bg-background/80 p-4 text-center space-y-1">
                  <span className="text-[10px] uppercase font-bold text-muted-foreground">
                    Starting In
                  </span>
                  <div className="font-mono text-3xl font-extrabold text-cyan-400">
                    {secondsLeft !== null ? formatTimeRemaining(secondsLeft) : "--:--"}
                  </div>
                  <p className="text-[11px] text-muted-foreground pt-1">
                    Students on /join currently see this countdown waiting screen.
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <Button
                    size="sm"
                    disabled={isUpdating}
                    onClick={handleStartNow}
                    className="flex-1 gradient-bg font-bold text-xs h-9 gap-1.5"
                  >
                    <Play className="h-3.5 w-3.5" /> Start Test Now
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isUpdating}
                    onClick={handleCancelSchedule}
                    className="text-xs h-9 text-muted-foreground border-border/60 hover:text-foreground"
                  >
                    Cancel Schedule
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Date & Time Picker */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-foreground">
                    Target Start Date & Time
                  </Label>
                  <Input
                    type="datetime-local"
                    value={scheduledDateTime}
                    onChange={(e) => setScheduledDateTime(e.target.value)}
                    className="h-10 text-sm bg-muted/30 border-border/60 rounded-xl font-mono"
                  />
                </div>

                {/* Quick Presets */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">
                    Quick Schedule Options
                  </Label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      onClick={() => scheduleInMinutes(5)}
                      className="rounded-xl py-2 px-2 text-xs font-semibold bg-muted/40 hover:bg-muted border border-border/60 text-muted-foreground hover:text-foreground transition"
                    >
                      In 5 Mins
                    </button>
                    <button
                      type="button"
                      onClick={() => scheduleInMinutes(15)}
                      className="rounded-xl py-2 px-2 text-xs font-semibold bg-muted/40 hover:bg-muted border border-border/60 text-muted-foreground hover:text-foreground transition"
                    >
                      In 15 Mins
                    </button>
                    <button
                      type="button"
                      onClick={() => scheduleInMinutes(30)}
                      className="rounded-xl py-2 px-2 text-xs font-semibold bg-muted/40 hover:bg-muted border border-border/60 text-muted-foreground hover:text-foreground transition"
                    >
                      In 30 Mins
                    </button>
                    <button
                      type="button"
                      onClick={() => scheduleTomorrowMorning()}
                      className="rounded-xl py-2 px-2 text-xs font-semibold bg-muted/40 hover:bg-muted border border-border/60 text-muted-foreground hover:text-foreground transition"
                    >
                      Tomorrow 9 AM
                    </button>
                  </div>
                </div>

                {/* Exam Duration setting */}
                <div className="space-y-1.5 pt-1">
                  <Label className="text-xs font-medium text-muted-foreground">
                    Quiz Duration Once Started (Minutes)
                  </Label>
                  <Input
                    type="number"
                    min="5"
                    max="180"
                    value={examDurationMinutes}
                    onChange={(e) => setExamDurationMinutes(Number(e.target.value))}
                    className="h-10 text-sm bg-muted/30 border-border/60 rounded-xl"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Schedule Button when not scheduled */}
          {!isScheduled && (
            <div className="pt-4 border-t border-border/40">
              <Button
                disabled={isUpdating || !scheduledDateTime}
                onClick={() => handleScheduleTest()}
                className="w-full gradient-bg font-bold h-10 gap-2 shadow-md"
              >
                <Calendar className="h-4 w-4" />
                <span>Schedule Test for Selected Time</span>
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

