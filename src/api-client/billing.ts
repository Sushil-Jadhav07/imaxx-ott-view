/**
 * Real plans, entitlements and payments: API shapes mapped, field by field, into what the Plans, Checkout, Billing and My Titles screens show.
 * Prices are rupees everywhere (the API's unit), so nothing here converts money.
 */
import { ApiClientError } from "./core";
import type { ApiAutopay, ApiEntitlements, ApiPayment, ApiPeriod, ApiPlan, ApiQuality } from "./real";

export const PERIODS: { key: ApiPeriod; label: string; per: string; months: number }[] = [
  { key: "monthly", label: "Monthly", per: "month", months: 1 },
  { key: "quarterly", label: "Quarterly", per: "3 months", months: 3 },
  { key: "yearly", label: "Yearly", per: "year", months: 12 },
];
export const periodInfo = (p: ApiPeriod) => PERIODS.find((x) => x.key === p) ?? PERIODS[0];

/** One plan as the screens show it. */
export interface PlanView {
  id: string; name: string; description: string; features: string[]; period: ApiPeriod; per: string; months: number;
  price: number; /** The struck-through price, only when it is higher than the real one. */ was?: number; perMonth: number;
  screens: number; quality: ApiQuality; downloads: boolean; maxDownloads: number; ads: boolean;
}
export const toPlanView = (p: ApiPlan): PlanView => {
  const per = periodInfo(p.period);
  return {
    id: p.id, name: p.name, description: p.description ?? "", features: p.features ?? [], period: p.period, per: per.per, months: per.months,
    price: p.price, was: p.originalPrice != null && p.originalPrice > p.price ? p.originalPrice : undefined, perMonth: Math.round(p.price / per.months),
    screens: p.maxScreens, quality: p.maxQuality, downloads: p.downloadsAllowed, maxDownloads: p.maxDownloads, ads: p.hasAds,
  };
};

/** GET /plans answers with the plan array itself (the demo server wrapped it in { items }). Backend order is kept. */
export function toPlanList(data: unknown): PlanView[] {
  if (!Array.isArray(data)) throw new ApiClientError(200, "api_mismatch", "GET /plans did not return a list of plans.");
  return (data as ApiPlan[]).map(toPlanView);
}

export const planTitle = (p: { name: string; period: string }) => `${p.name} · ${periodInfo(p.period as ApiPeriod).label}`;

/** The viewer's access, in the shapes the screens use. */
export interface OwnedTitle { id: string; slug: string; name: string; type: string; poster?: string; at: string; expiresAt?: string }
export interface EntitlementsView {
  plan?: { view: PlanView; startsAt: string; endsAt?: string; source: string; autoRenew: boolean; active: boolean };
  upcoming?: { view: PlanView; startsAt: string; autoRenew: boolean };
  rentals: OwnedTitle[]; purchases: OwnedTitle[];
}
const owned = (t: { id: string; slug: string; title: string; type: string; posterUrl: string | null }, at: string, expiresAt?: string): OwnedTitle =>
  ({ id: t.id, slug: t.slug, name: t.title, type: t.type, poster: t.posterUrl ?? undefined, at, expiresAt });

export function toEntitlements(e: ApiEntitlements, now = Date.now()): EntitlementsView {
  const s = e.subscription;
  return {
    plan: s ? { view: toPlanView(s.plan), startsAt: s.startsAt, endsAt: s.endsAt ?? undefined, source: s.source, autoRenew: s.autoRenew, active: !s.endsAt || Date.parse(s.endsAt) > now } : undefined,
    upcoming: e.upcoming ? { view: toPlanView(e.upcoming.plan), startsAt: e.upcoming.startsAt, autoRenew: e.upcoming.autoRenew } : undefined,
    rentals: (e.rentals ?? []).map((r) => owned(r.title, r.rentedAt, r.expiresAt)),
    purchases: (e.purchases ?? []).map((p) => owned(p.title, p.purchasedAt)),
  };
}
export const rentalActive = (r: OwnedTitle, now = Date.now()) => !!r.expiresAt && Date.parse(r.expiresAt) > now;
/** Does this viewer own, or actively rent, the title? The server still decides when they press Play. */
export const ownsTitle = (e: EntitlementsView | undefined, id: string, now = Date.now()) =>
  !!e && (e.purchases.some((p) => p.id === id) || e.rentals.some((r) => r.id === id && rentalActive(r, now)));

export const PAYMENT_STATUS: Record<ApiPayment["status"], { label: string; tone: "ok" | "bad" | "warn" | "neutral" }> = {
  created: { label: "Not completed", tone: "neutral" }, paid: { label: "Paid", tone: "ok" }, failed: { label: "Failed", tone: "bad" },
  refunded: { label: "Refunded", tone: "warn" }, partially_refunded: { label: "Partly refunded", tone: "warn" },
};
export const PURPOSE: Record<ApiPayment["purpose"], string> = { new: "New", renewal: "Renewal", trial: "Free trial", upgrade: "Upgrade", downgrade: "Downgrade" };
export const KIND: Record<ApiPayment["kind"], string> = { subscription: "Plan", rental: "Rental", purchase: "Purchase" };

export const autopayLive = (a: ApiAutopay | null | undefined) => !!a && a.renews;

/** Messages for the documented error codes of checkout, verify and plan changes. Anything else keeps the server's own text. */
export function payError(e: unknown): { message: string; code?: string; reason?: string } {
  if (!(e instanceof ApiClientError)) return { message: e instanceof Error ? e.message : "Something went wrong. Try again." };
  const reason = typeof e.details?.reason === "string" ? (e.details.reason as string) : undefined;
  const coupon: Record<string, string> = {
    not_found: "That coupon code does not exist.", not_started: "That coupon is not active yet.", expired: "That coupon has expired.", wrong_plan: "That coupon does not apply to this plan.",
    used_up: "That coupon has been used up.", already_used: "You have already used that coupon.", not_first_time: "That coupon is only for first-time subscribers.",
  };
  const by: Record<string, string> = {
    COUPON_INVALID: (reason && coupon[reason]) || e.message,
    SUBSCRIPTION_ACTIVE: "You already have an active plan. Use Change plan to switch.",
    AUTOPAY_ACTIVE: "AutoPay is already set up for your plan. Use Change plan to switch.",
    ALREADY_OWNED: "You already own this title.", ALREADY_RENTED: "You are already renting this title.", NOT_FOR_SALE: "This title is not available for that option.",
    PAYMENTS_NOT_CONFIGURED: "Payments are not switched on yet. Nothing was charged.",
    INVALID_PAYMENT_SIGNATURE: "We could not confirm that payment. Nothing was activated. If money left your account it will be returned; contact support with your payment id.",
    PAYMENT_MISMATCH: "That payment does not match this order. Nothing was activated.",
    PAYMENT_NOT_COMPLETED: "The payment has not completed yet.",
    NO_SUBSCRIPTION: "You do not have a plan to change.", SAME_PLAN: "That is your current plan.", PLAN_NOT_FOUND: "That plan is no longer available.",
    CHANGE_ALREADY_SCHEDULED: "A plan change is already scheduled. It happens at the end of your current period.",
    MANAGED_BY_STORE: "This plan was bought on Google Play or the App Store. Change it there.",
    PLAN_CHANGE_NOT_AVAILABLE: "This plan was given by support and cannot be changed here.",
    AUTOPAY_NOT_FOUND: "There is no AutoPay to cancel.", INVOICE_NOT_FOUND: "There is no invoice for this payment.",
  };
  return { message: by[e.code] ?? e.message, code: e.code, reason };
}

/** Rupees with paise only when there are some: ₹199, ₹199.50. */
export const rupees = (n: number) => `₹${(Number.isInteger(n) ? n : Number(n.toFixed(2))).toLocaleString("en-IN", Number.isInteger(n) ? undefined : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * The invoice endpoint is documented as `application/pdf` in its description but as a JSON `{ data: string }` in its schema.
 * Accept both: a file stream, or a JSON string holding a link, a base64 PDF or a ready-made document.
 */
export type InvoiceFile = { blob: Blob } | { url: string };
export function toInvoiceFile(raw: Blob | string): InvoiceFile {
  if (typeof raw !== "string") return { blob: raw };
  const s = raw.trim();
  if (/^https?:\/\//i.test(s)) return { url: s };
  const b64 = /^data:application\/pdf;base64,(.+)$/i.exec(s)?.[1] ?? (/^JVBERi/.test(s) ? s : null);
  if (b64) { const bin = atob(b64); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); return { blob: new Blob([bytes], { type: "application/pdf" }) }; }
  return { blob: new Blob([s], { type: /^\s*</.test(s) ? "text/html" : "text/plain" }) };
}
