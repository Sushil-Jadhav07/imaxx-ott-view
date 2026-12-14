import type { LiveEvent, MediaAsset, Notification, Profile, Progress, Reel, Report, ReportInput, Review, ReviewInput, Session, Ticket, TicketInput, Title, TitleCard, User } from "../../contracts";
import { restrictionFor, isLiveTitle } from "./access";
import { createSession, type Auth } from "./auth";
import type { Ctx } from "./http";
import { card, discoverable } from "./catalog";
import { notify } from "./notify";
import { store } from "./store";
import { ApiError, badRequest, forbidden, newId, notFound, nowIso, nowMs, otpCode } from "./util";

/* ───────────── watchlist, reminders, notifications, history ───────────── */
export function toggleWatchlist(a: Auth, titleId: string, on: boolean) {
  if (!a.profile) throw new ApiError(409, "profile_required", "Choose a profile first.");
  const t = store.get<Title>("titles", titleId);
  if (!isLiveTitle(t) || restrictionFor(a.profile, t).restricted) throw notFound("Title");
  const id = `${a.profile.id}:${titleId}`;
  if (on) store.put("watchlist", { id, profileId: a.profile.id, titleId, createdAt: nowIso() });
  else store.del("watchlist", id);
  return { inWatchlist: on };
}
export function watchlist(a: Auth): TitleCard[] {
  if (!a.profile) return [];
  const rows = store.where<{ profileId: string; titleId: string; createdAt: string }>("watchlist", (w) => w.profileId === a.profile!.id).sort((x, y) => Date.parse(y.createdAt) - Date.parse(x.createdAt));
  return rows.map((w) => store.get<Title>("titles", w.titleId)).filter((t): t is Title => isLiveTitle(t) && !restrictionFor(a.profile, t)?.restricted).map((t) => card(t, a));
}
export function history(a: Auth) {
  if (!a.profile) return [];
  return store.where<Progress>("progress", (p) => p.profileId === a.profile!.id).sort((x, y) => Date.parse(y.updatedAt) - Date.parse(x.updatedAt)).map((p) => {
    const t = store.get<Title>("titles", p.titleId);
    if (!isLiveTitle(t) || restrictionFor(a.profile, t).restricted) return null;
    return { ...card(t, a), watchedAt: p.updatedAt, positionSec: p.positionSec, completed: p.completed, progressPct: Math.round((p.positionSec / Math.max(1, p.durationSec)) * 100), episodeId: p.episodeId };
  }).filter(Boolean);
}
/** Parent view: last 7 days of watch time and recent titles for one of the account's profiles. */
export function profileActivity(a: Auth, profileId: string) {
  const p = store.get<Profile>("profiles", profileId);
  if (!p || p.userId !== a.user.id) throw forbidden();
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(Date.now() - (6 - i) * 864e5).toISOString().slice(0, 10); return { date: d, minutes: Math.round((store.get<{ seconds: number }>("activity", `${profileId}:${d}`)?.seconds ?? 0) / 60) }; });
  const recent = store.where<Progress>("progress", (x) => x.profileId === profileId).sort((x, y) => Date.parse(y.updatedAt) - Date.parse(x.updatedAt)).slice(0, 6)
    .map((x) => ({ titleId: x.titleId, name: store.get<Title>("titles", x.titleId)?.name ?? x.titleId, at: x.updatedAt, completed: x.completed }));
  return { days, recent, todayMinutes: days[6].minutes, limitMin: p.dailyLimitMin ?? null };
}
export function setReminder(a: Auth, titleId: string, on: boolean) {
  const t = store.get<Title>("titles", titleId);
  if (!isLiveTitle(t) || !t.comingSoon) throw badRequest("Reminders are only for upcoming titles.");
  const id = `${a.user.id}:${titleId}`;
  if (on) {
    store.put("reminders", { id, userId: a.user.id, titleId, createdAt: nowIso() });
    notify(a.user.id, "reminder", `Reminder set: ${t.name}`, `We will remind you when it releases${t.releaseDate ? " on " + new Date(t.releaseDate).toLocaleDateString("en-IN") : ""}. (Demo: no real push is sent.)`);
  } else store.del("reminders", id);
  return { reminder: on };
}
export const notifications = (a: Auth) => store.where<Notification>("notifications", (n) => n.userId === a.user.id).sort((x, y) => Date.parse(y.createdAt) - Date.parse(x.createdAt)).slice(0, 50);
export function markRead(a: Auth) { for (const n of store.where<Notification>("notifications", (x) => x.userId === a.user.id && !x.read)) store.put("notifications", { ...n, read: true }); return { ok: true }; }

/* ───────────── reviews and reports ───────────── */
export function listReviews(titleId: string) { return store.where<Review>("reviews", (r) => r.titleId === titleId && r.status === "visible").sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)); }
export function submitReview(a: Auth, input: ReviewInput) {
  const t = store.get<Title>("titles", input.titleId);
  if (!isLiveTitle(t)) throw notFound("Title");
  if (a.profile?.kids) throw forbidden("Kids profiles cannot post reviews.");
  const prev = store.first<Review>("reviews", (r) => r.titleId === input.titleId && r.userId === a.user.id);
  const hasLink = /https?:\/\/|bit\.ly|www\./i.test(input.body);
  const r: Review = { id: prev?.id ?? newId("rev"), titleId: input.titleId, userId: a.user.id, author: a.profile?.name ?? a.user.name, rating: input.rating, body: input.body, status: hasLink ? "pending" : "visible", createdAt: nowIso() };
  store.put("reviews", r);
  return { review: r, message: hasLink ? "Thanks. Reviews with links are checked by a moderator before they appear." : "Review posted." };
}
export function submitReport(a: Auth, input: ReportInput) {
  const exists = input.targetKind === "title" ? store.get("titles", input.targetId) : store.get("reviews", input.targetId);
  if (!exists) throw notFound("Content");
  const dup = store.first<Report>("reports", (r) => r.userId === a.user.id && r.targetId === input.targetId && r.status === "open");
  if (dup) throw new ApiError(409, "already_reported", "You already reported this. A moderator will review it.");
  const r: Report = { id: newId("rep"), targetKind: input.targetKind, targetId: input.targetId, userId: a.user.id, reason: input.reason, details: input.details, status: "open", createdAt: nowIso() };
  store.put("reports", r);
  return { report: r, message: "Report sent to the moderation team." };
}

/* ───────────── reels & live ───────────── */
export function listReels(a: { profile?: Profile; user?: User }) {
  return store.where<Reel>("reels", (r) => r.status === "published").filter((r) => { const t = store.get<Title>("titles", r.titleId); return isLiveTitle(t) && !restrictionFor(a.profile, t).restricted; })
    .map((r) => ({ ...r, titleName: store.get<Title>("titles", r.titleId)!.name, liked: !!(a.profile && store.get("reelLikes", `${a.profile.id}:${r.id}`)) }));
}
export function likeReel(a: Auth, id: string) {
  if (!a.profile) throw new ApiError(409, "profile_required", "Choose a profile first.");
  const key = `${a.profile.id}:${id}`;
  const liked = !!store.get("reelLikes", key);
  const r = store.update<Reel>("reels", id, (x) => { x.likes = Math.max(0, x.likes + (liked ? -1 : 1)); });
  if (!r) throw notFound("Reel");
  if (liked) store.del("reelLikes", key); else store.put("reelLikes", { id: key });
  return { liked: !liked, likes: r.likes };
}
export function listLive(a: { profile?: Profile }) {
  return store.all<LiveEvent>("live").filter((l) => !a.profile || l.ageRating <= a.profile.maxAge).map((l) => ({
    ...l, creatorName: store.get<{ name: string }>("creators", l.creatorId)?.name ?? "Creator",
  })).sort((x, y) => (x.status === "live" ? -1 : 0) - (y.status === "live" ? -1 : 0) || Date.parse(x.scheduledAt) - Date.parse(y.scheduledAt));
}
export function getLive(a: Auth, id: string) {
  const l = store.get<LiveEvent>("live", id);
  if (!l) throw notFound("Live stream");
  if (a.profile && l.ageRating > a.profile.maxAge) throw forbidden("This stream is above this profile's age limit.");
  const media = store.get<MediaAsset>("media", l.mediaId);
  const r = media?.renditions.find((x) => x.label === "480p") ?? media?.renditions[0];
  // Viewers only watch. No chat, reactions or broadcast controls exist in the viewer.
  return { ...l, creatorName: store.get<{ name: string }>("creators", l.creatorId)?.name ?? "Creator", sourceUrl: l.status === "live" ? r?.url : undefined };
}

/* ───────────── support ───────────── */
export const FAQS = [
  { q: "I did not receive my sign-in code", a: "In this demo the code appears on screen. In production, check spam and tap Resend after 20 seconds. Codes expire in 5 minutes.", cat: "login" },
  { q: "How many devices and screens can I use?", a: "Devices are the browsers and TVs you signed in on. Screens are streams playing at the same time. Basic allows 2 devices and 1 screen, Premium 6 devices and 4 screens.", cat: "login" },
  { q: "How does AutoPay work?", a: "You approve a recurring mandate once. You can pause or cancel it any time in Billing. In this demo no real mandate is created.", cat: "payments" },
  { q: "When does my rental start and end?", a: "The rental clock starts when payment succeeds and lasts the hours shown on the title. After it ends you can rent again or buy.", cat: "payments" },
  { q: "Why is 1080p missing?", a: "Quality depends on the uploaded video and your plan. Auto picks the best available.", cat: "playback" },
  { q: "Video keeps buffering", a: "Turn on Data saver, choose a lower quality, or check your connection. Downloads let you watch offline.", cat: "playback" },
  { q: "How do coins and referrals work?", a: "Earn coins for check-ins, watching and completing your profile. Refer a friend: both of you get coins when they verify.", cat: "other" },
];
export function userTickets(a: Auth) { return store.where<Ticket>("tickets", (t) => t.userId === a.user.id).sort((x, y) => Date.parse(y.updatedAt) - Date.parse(x.updatedAt)); }
export function createTicket(a: Auth, input: TicketInput) {
  const now = nowIso();
  const t: Ticket = { id: newId("tk"), userId: a.user.id, subject: input.subject, category: input.category, status: "open", priority: input.category === "payments" ? "high" : "normal", createdAt: now, updatedAt: now,
    messages: [{ id: newId("m"), from: "user", author: a.user.name, body: input.body, at: now }] };
  store.put("tickets", t);
  return t;
}
export function replyTicket(a: Auth, id: string, body: string) {
  const t = store.get<Ticket>("tickets", id);
  if (!t || t.userId !== a.user.id) throw notFound("Ticket");
  if (!body.trim()) throw badRequest("Write a reply first.");
  t.messages.push({ id: newId("m"), from: "user", author: a.user.name, body: body.trim(), at: nowIso() });
  t.status = "open"; t.updatedAt = nowIso();
  return store.put("tickets", t);
}
const BOT: [RegExp, string][] = [
  [/otp|code|login|sign ?in|password/i, "For sign-in codes: wait 20 seconds and tap Resend. Codes expire after 5 minutes. Forgot your password? Use Recover account on the login page."],
  [/pay|autopay|renew|refund|invoice|bill/i, "Billing lives in Account > Billing: renewal date, AutoPay pause or cancel, and invoices. Refunds are handled by a support agent."],
  [/buffer|quality|slow|play|video|subtitle/i, "Try Data saver, pick a lower quality in the player settings, or download for offline. Captions are in the player's CC menu."],
  [/device|screen|limit/i, "Remove old devices in Account > Devices. Streams that stop heart-beating free their screen within a minute."],
  [/coin|reward|referral|refer/i, "Coins and referrals are in Account > Rewards. Referral rewards are credited once the friend verifies their account."],
];
/** DEMO: scripted WhatsApp-style assistant. No WhatsApp API is called. */
export function chat(a: Auth, message: string) {
  const text = message.trim();
  if (!text) throw badRequest("Type a message first.");
  const handoff = /agent|human|person|support team|talk to/i.test(text);
  if (handoff) {
    const t = createTicket(a, { subject: "WhatsApp chat handoff (demo)", category: "other", body: `User asked for a person. Last message: "${text}"` });
    return { reply: "I am connecting you to a support person. A ticket was created so you can track it.", handoff: true, ticketId: t.id };
  }
  const hit = BOT.find(([re]) => re.test(text));
  return { reply: hit ? hit[1] : "I can help with sign-in, payments, playback, devices and rewards. Type 'agent' to reach a person.", handoff: false };
}

/* ───────────── TV pairing ───────────── */
interface Pairing { id: string; code: string; createdAt: number; expiresAt: number; status: "pending" | "approved" | "expired" | "consumed"; userId?: string }
export const PAIR_TTL_MS = Number(process.env.IMAXX_TV_CODE_TTL_SEC ?? 120) * 1000;
const fmtCode = () => `${otpCode().slice(0, 3)}-${otpCode().slice(0, 3)}`.replace(/\d/g, (d) => d);
export function createPairing() {
  const p: Pairing = { id: newId("tvp"), code: fmtCode(), createdAt: nowMs(), expiresAt: nowMs() + PAIR_TTL_MS, status: "pending" };
  store.put("tvPairings", p);
  return { id: p.id, code: p.code, expiresAt: new Date(p.expiresAt).toISOString(), ttlSec: Math.round(PAIR_TTL_MS / 1000) };
}
const fresh = (p: Pairing): Pairing => (p.status === "pending" && nowMs() > p.expiresAt ? { ...p, status: "expired" } : p);
export function pollPairing(c: Ctx, id: string) {
  const p0 = store.get<Pairing>("tvPairings", id);
  if (!p0) throw notFound("Pairing");
  const p = fresh(p0);
  if (p.status === "expired") { if (p0.status !== "expired") store.put("tvPairings", p); return { status: "expired" as const, message: "This code expired. Get a new code." }; }
  if (p.status === "approved" && p.userId) {
    const user = store.get<User>("users", p.userId)!;
    createSession(c, user, "tv", "TV browser preview");
    store.put("tvPairings", { ...p, status: "consumed" });
    return { status: "approved" as const };
  }
  return { status: p.status, secondsLeft: Math.max(0, Math.round((p.expiresAt - nowMs()) / 1000)) };
}
export function activatePairing(a: Auth, code: string) {
  const norm = code.replace(/\s/g, "").toUpperCase();
  const p = store.first<Pairing>("tvPairings", (x) => x.code.replace("-", "") === norm.replace("-", "") && x.status === "pending");
  if (!p) throw new ApiError(404, "code_invalid", "That code was not found or was already used. Check the TV screen.");
  if (fresh(p).status === "expired") throw new ApiError(410, "code_expired", "That code expired. Ask the TV for a new one.");
  store.put("tvPairings", { ...p, status: "approved", userId: a.user.id });
  return { ok: true, message: "TV approved. It will sign in within a few seconds." };
}
/** DEMO tool: expire a pairing code now. */
export function expirePairing(id: string) {
  store.update<Pairing>("tvPairings", id, (p) => { p.expiresAt = nowMs() - 1000; });
  return { ok: true };
}
export type { Session };
export { discoverable };
