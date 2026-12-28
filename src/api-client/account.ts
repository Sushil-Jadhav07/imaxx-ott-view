/**
 * Notifications, support requests, referral and coins for the real API: plain-words labels and messages for the documented
 * values and error codes. Nothing is made up: a value the API does not describe is shown as it was sent.
 */
import { ApiClientError } from "./core";
import type { ApiAppConfig, ApiNotification, TicketCategory, TicketStatus } from "./real";

export const TICKET_CATEGORIES: { value: TicketCategory; label: string }[] = [
  { value: "playback", label: "Playback" }, { value: "payment", label: "Payments" }, { value: "account", label: "Account and login" },
  { value: "content", label: "A title or its details" }, { value: "device", label: "Devices" }, { value: "other", label: "Something else" },
];
export const categoryLabel = (c: string) => TICKET_CATEGORIES.find((x) => x.value === c)?.label ?? c;

export const TICKET_STATUS: Record<TicketStatus, { label: string; tone: "ok" | "warn" | "neutral" | "bad" }> = {
  open: { label: "Open", tone: "warn" }, in_progress: { label: "In progress", tone: "warn" }, waiting_on_user: { label: "Waiting for you", tone: "bad" },
  resolved: { label: "Resolved", tone: "ok" }, closed: { label: "Closed", tone: "neutral" },
};

export const NOTIFICATION_KIND: Record<ApiNotification["type"], string> = { campaign: "Offer", support: "Support", account: "Account", payment: "Payment", content: "New on IMAXX TV" };

/** Where a notification leads on the web. Only places this site has; `null` means it is just a message. */
export type NotificationTarget = { kind: "internal"; href: string } | { kind: "external"; href: string } | null;
export function notificationTarget(d: ApiNotification["deepLink"]): NotificationTarget {
  if (!d?.value) return null;
  const v = d.value.trim();
  switch (d.type) {
    case "title": return /^[\w-]+$/.test(v) ? { kind: "internal", href: `/title/${encodeURIComponent(v)}` } : null;
    case "live": return /^[\w-]+$/.test(v) ? { kind: "internal", href: `/live/${encodeURIComponent(v)}` } : null;
    case "url": return /^https?:\/\//i.test(v) ? { kind: "external", href: v } : null;
    // An app screen path: followed only when it is a path on this site.
    case "screen": return /^\/(?!\/)[\w\-/?=&.%]*$/.test(v) ? { kind: "internal", href: v } : null;
    default: return null;
  }
}

/** Lines of the support entry the server publishes, as links where they look like an email, a phone number or a web address. */
export function supportContacts(support: ApiAppConfig["support"] | undefined): { key: string; label: string; value: string; href?: string }[] {
  const out: { key: string; label: string; value: string; href?: string }[] = [];
  for (const [key, raw] of Object.entries(support ?? {})) {
    if (typeof raw !== "string" || !raw.trim()) continue;
    const value = raw.trim();
    const label = key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").replace(/^./, (c) => c.toUpperCase());
    const href = /^https?:\/\//i.test(value) ? value : /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value) ? `mailto:${value}` : /^\+?[\d\s()-]{7,}$/.test(value) ? `tel:${value.replace(/[^\d+]/g, "")}` : undefined;
    out.push({ key, label, value, href });
  }
  return out;
}

const MESSAGES: Record<string, string> = {
  UNAUTHORIZED: "Please log in to do that.",
  TICKET_CLOSED: "This request is closed. Start a new one.",
  INVALID_CODE: "That referral code does not exist. Check it and try again.",
  OWN_CODE: "That is your own code. Ask a friend for theirs.",
  ALREADY_REFERRED: "You have already added a referral code.",
  REFERRALS_DISABLED: "Referrals are switched off right now.",
  TOO_LATE: "It is too late to add a code. It has to be added soon after signing up.",
  MAINTENANCE: "IMAXX TV is down for maintenance. Try again shortly.",
  PAGE_NOT_FOUND: "This page is not published.",
};

/** The same error with a plain message for the documented codes. The status and code stay as the server sent them. */
export function accountError(e: unknown): unknown {
  if (!(e instanceof ApiClientError)) return e;
  const message = MESSAGES[e.code] ?? e.message;
  return message === e.message ? e : new ApiClientError(e.status, e.code, message, e.details);
}

/** Version strings like 1.10.2, compared part by part. Missing parts count as 0. */
export function versionBefore(a: string, b: string): boolean {
  const pa = a.split(".").map(Number), pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) { const x = pa[i] ?? 0, y = pb[i] ?? 0; if (x !== y) return x < y; }
  return false;
}
