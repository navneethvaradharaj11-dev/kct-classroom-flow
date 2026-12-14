/**
 * alerts.server.ts
 * Non-blocking, deduplicated outbound alert dispatcher for critical backend events
 * (500 SSR/API errors, AI provider outages, and high-severity WAF blocks).
 *
 * Reads ALERT_WEBHOOK_URL from server environment variables. No-ops safely if unset.
 */

export type AlertSeverity = "warning" | "critical";

export interface AlertPayload {
  severity: AlertSeverity;
  category: "server_error" | "ai_outage" | "waf_critical";
  title: string;
  requestId?: string;
  details?: Record<string, unknown>;
}

const ALERT_COOLDOWN_MS = 60_000;
const lastSentByKey = new Map<string, number>();

function shouldSendAlert(dedupeKey: string, now: number): boolean {
  const prev = lastSentByKey.get(dedupeKey);
  if (prev !== undefined && now - prev < ALERT_COOLDOWN_MS) {
    return false;
  }
  lastSentByKey.set(dedupeKey, now);
  if (lastSentByKey.size > 500) {
    for (const [k, ts] of lastSentByKey) {
      if (now - ts >= ALERT_COOLDOWN_MS) lastSentByKey.delete(k);
    }
  }
  return true;
}

/**
 * Dispatches an alert to ALERT_WEBHOOK_URL (Slack/Discord/generic JSON webhook).
 * Strictly non-blocking and never throws.
 */
export async function dispatchAlert(
  payload: AlertPayload,
  dedupeKey: string = `${payload.category}:${payload.title}`,
): Promise<void> {
  try {
    const webhookUrl = (process.env.ALERT_WEBHOOK_URL || "").trim();
    if (!webhookUrl) return;

    if (!shouldSendAlert(dedupeKey, Date.now())) return;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const badge = payload.severity === "critical" ? "[CRITICAL]" : "[WARNING]";
    const text = `${badge} ${payload.title}${payload.requestId ? ` (req: ${payload.requestId})` : ""}`;

    try {
      await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          severity: payload.severity,
          category: payload.category,
          title: payload.title,
          requestId: payload.requestId,
          details: payload.details ?? {},
          timestamp: new Date().toISOString(),
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Alert delivery must never impact request handling.
  }
}
