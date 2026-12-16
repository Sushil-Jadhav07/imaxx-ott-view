/**
 * Viewer demo API. Mounted by this app at /api/demo/[...path]. These are LOCAL demo contracts,
 * not the IMAXX backend API. Replace the api-client adapter, then delete this file.
 */
import { CheckoutInput, LoginInput, OtpInput, ProfileInput, ReportInput, ReviewInput, SignupInput, TicketInput, type SubtitleTrack, type Title, type Transaction } from "../../contracts";
import { z } from "zod";
import { getAuth, requireAuth, login, logout, me, recover, resendOtp, resetPassword, signup, verifyOtp, googleDemo, saveProfile, deleteProfile, selectProfile, verifyPin, updateMe, deleteAccount, listDevices, removeDevice, needsPurchasePin } from "./auth";
import * as billing from "./billing";
import { card, home, listTitles, suggest, titleDetail } from "./catalog";
import * as com from "./community";
import { createRouter, type Route } from "./http";
import * as pb from "./playback";
import * as rw from "./rewards";
import { publicConfig } from "./flags";
import { resetStore, store } from "./store";
import { ApiError, badRequest, forbidden, notFound } from "./util";
import { LANGUAGES } from "../../contracts";

const origin = (url: URL) => url.origin;
const asBody = async <T extends z.ZodType>(c: { json(): Promise<any> }, s: T): Promise<z.infer<T>> => s.parse(await c.json());

const routes: Route[] = [
  ["GET", "config", () => publicConfig()],
  /* auth */
  ["POST", "auth/signup", async (c) => signup(await asBody(c, SignupInput))],
  ["POST", "auth/login", async (c) => { const b = await asBody(c, LoginInput); return login(b.email, b.password); }],
  ["POST", "auth/verify-otp", async (c) => { const b = await asBody(c, OtpInput); return verifyOtp(c, b.challengeId, b.code); }],
  ["POST", "auth/resend-otp", async (c) => resendOtp((await asBody(c, z.object({ challengeId: z.string() }))).challengeId)],
  ["POST", "auth/recover", async (c) => recover((await asBody(c, z.object({ email: z.string().email("Enter a valid email address") }))).email)],
  ["POST", "auth/reset-password", async (c) => { const b = await asBody(c, z.object({ challengeId: z.string(), password: z.string().min(8, "Use at least 8 characters") })); return resetPassword(b.challengeId, b.password); }],
  ["POST", "auth/google", (c) => googleDemo(c)],
  ["POST", "auth/logout", (c) => logout(c)],
  ["GET", "me", (c) => { const a = getAuth(c); if (!a.user || !a.session) return { signedIn: false }; return { signedIn: true, ...me(requireAuth(c)) }; }],
  ["PATCH", "me", async (c) => ({ user: updateMe(requireAuth(c), await c.json()) })],
  ["DELETE", "me", async (c) => deleteAccount(c, requireAuth(c), (await c.json()).confirmEmail ?? "")],
  ["POST", "profiles", async (c) => saveProfile(requireAuth(c), await asBody(c, ProfileInput))],
  ["PATCH", "profiles/:id", async (c) => saveProfile(requireAuth(c), await asBody(c, ProfileInput), c.params.id)],
  ["DELETE", "profiles/:id", (c) => deleteProfile(requireAuth(c), c.params.id)],
  ["GET", "profiles/:id/activity", (c) => com.profileActivity(requireAuth(c), c.params.id)],
  ["POST", "profiles/:id/select", async (c) => selectProfile(requireAuth(c), c.params.id, (await c.json()).pin)],
  ["POST", "pin/verify", async (c) => { const b = await asBody(c, z.object({ scope: z.enum(["profile", "title", "purchase"]), pin: z.string().regex(/^\d{4}$/, "PIN is 4 digits"), profileId: z.string().optional() })); return verifyPin(requireAuth(c), b.scope, b.pin, b.profileId); }],
  ["GET", "devices", (c) => { const a = requireAuth(c); return { devices: listDevices(a), limits: { devices: (me(a).plan?.devices ?? 2), screens: me(a).plan?.screens ?? 1 }, screensInUse: pb.liveSessions(a.user.id).length }; }],
  ["DELETE", "devices/:id", (c) => removeDevice(c, requireAuth(c), c.params.id)],

  /* discovery */
  ["GET", "home", (c) => { const a = getAuth(c); return home(a); }],
  ["GET", "titles", (c) => {
    const a = getAuth(c); const q = c.query;
    return listTitles(a, { type: q.get("type") ?? undefined, genre: q.get("genre") ?? undefined, language: q.get("language") ?? undefined, year: q.get("year") ?? undefined, sort: q.get("sort") ?? undefined, q: q.get("q") ?? undefined, collection: q.get("collection") ?? undefined, page: Number(q.get("page") ?? 1), limit: q.get("limit") ? Number(q.get("limit")) : undefined });
  }],
  ["GET", "titles/:id", (c) => titleDetail(c.params.id, getAuth(c))],
  ["GET", "search/suggest", (c) => suggest(getAuth(c), c.query.get("q") ?? "")],
  ["GET", "meta/filters", (c) => {
    const a = getAuth(c);
    const items = listTitles(a, { limit: 500 }).items;
    return { genres: [...new Set(items.flatMap((i) => i.genres))].sort(), languages: [...new Set([...LANGUAGES, ...items.map((i) => i.language)])], years: [...new Set(items.map((i) => i.year))].sort((x, y) => y - x) };
  }],
  ["GET", "watchlist", (c) => ({ items: com.watchlist(requireAuth(c)) })],
  ["PUT", "watchlist/:titleId", (c) => com.toggleWatchlist(requireAuth(c), c.params.titleId, true)],
  ["DELETE", "watchlist/:titleId", (c) => com.toggleWatchlist(requireAuth(c), c.params.titleId, false)],
  ["GET", "history", (c) => ({ items: com.history(requireAuth(c)) })],
  ["POST", "reminders/:titleId", (c) => com.setReminder(requireAuth(c), c.params.titleId, true)],
  ["DELETE", "reminders/:titleId", (c) => com.setReminder(requireAuth(c), c.params.titleId, false)],
  ["GET", "reviews/:titleId", (c) => ({ items: com.listReviews(c.params.titleId) })],
  ["POST", "reviews", async (c) => com.submitReview(requireAuth(c, { profile: true }), await asBody(c, ReviewInput))],
  ["POST", "reports", async (c) => com.submitReport(requireAuth(c), await asBody(c, ReportInput))],

  /* playback & downloads */
  ["POST", "playback/start", async (c) => pb.startPlayback(requireAuth(c, { profile: true }), await asBody(c, z.object({ titleId: z.string(), episodeId: z.string().optional(), downloadId: z.string().optional() })))],
  ["POST", "playback/heartbeat", async (c) => pb.heartbeat(requireAuth(c, { profile: true }), await asBody(c, z.object({ sessionId: z.string(), positionSec: z.number(), durationSec: z.number(), deltaSec: z.number().optional() })))],
  ["POST", "playback/stop", async (c) => pb.stopPlayback(requireAuth(c), await asBody(c, z.object({ sessionId: z.string(), positionSec: z.number().optional(), durationSec: z.number().optional() })))],
  ["GET", "downloads", (c) => ({ items: pb.listDownloads(requireAuth(c)) })],
  ["POST", "downloads", async (c) => pb.createDownload(requireAuth(c, { profile: true }), await asBody(c, z.object({ titleId: z.string(), episodeId: z.string().optional(), quality: z.enum(["360p", "480p", "720p", "1080p"]).optional(), network: z.enum(["wifi", "cellular"]).optional() })))],
  ["DELETE", "downloads/:id", (c) => pb.deleteDownload(requireAuth(c), c.params.id)],
  ["POST", "downloads/:id/expire", (c) => pb.expireDownload(requireAuth(c), c.params.id)],
  ["GET", "subtitles/:file", (c) => {
    const id = c.params.file.replace(/\.vtt$/, "");
    const s = store.get<SubtitleTrack>("subtitles", id);
    if (!s || s.status !== "approved") throw notFound("Subtitle");
    const t = (n: number) => { const h = Math.floor(n / 3600), m = Math.floor((n % 3600) / 60), sec = (n % 60).toFixed(3).padStart(6, "0"); return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${sec}`; };
    const body = "WEBVTT\n\n" + s.cues.map((q) => `${t(q.start)} --> ${t(q.end)}\n${q.text}\n`).join("\n");
    return new Response(body, { headers: { "content-type": "text/vtt; charset=utf-8" } });
  }],

  /* reels & live */
  ["GET", "reels", (c) => ({ items: com.listReels(getAuth(c)) })],
  ["POST", "reels/:id/like", (c) => com.likeReel(requireAuth(c), c.params.id)],
  ["GET", "live", (c) => ({ items: com.listLive(getAuth(c)) })],
  ["GET", "live/:id", (c) => com.getLive(requireAuth(c), c.params.id)],

  /* billing */
  ["GET", "plans", () => ({ items: store.all<any>("plans").filter((p) => p.active).sort((a, b) => a.tier - b.tier || a.price - b.price) })],
  ["GET", "billing", (c) => billing.overview(requireAuth(c).user)],
  ["POST", "billing/preview", async (c) => billing.previewPrice(requireAuth(c).user.id, await asBody(c, CheckoutInput.pick({ kind: true, targetId: true, couponCode: true })))],
  ["POST", "checkout", async (c) => {
    const a = requireAuth(c); const input = await asBody(c, CheckoutInput);
    if (needsPurchasePin(a)) throw new ApiError(403, "pin_required", "Enter your PIN to buy or rent.", { needsPin: "purchase" });
    if (a.profile?.kids) throw forbidden("Purchases are not available on Kids profiles.");
    return billing.startCheckout(a.user, a.profile?.id, input);
  }],
  ["GET", "checkout/:id", (c) => { const a = requireAuth(c); const co = store.get<any>("checkouts", c.params.id); if (!co || co.userId !== a.user.id) throw notFound("Checkout"); return co; }],
  ["POST", "checkout/:id/confirm", async (c) => billing.confirmCheckout(requireAuth(c).user, c.params.id, (await asBody(c, z.object({ outcome: z.enum(["success", "failure"]) }))).outcome)],
  ["POST", "checkout/:id/retry", (c) => billing.retryCheckout(requireAuth(c).user, c.params.id)],
  ["POST", "subscription/downgrade", async (c) => { billing.scheduleDowngrade(requireAuth(c).user, (await asBody(c, z.object({ planId: z.string() }))).planId); return { ok: true }; }],
  ["POST", "mandate", async (c) => { billing.mandateAction(requireAuth(c).user, (await asBody(c, z.object({ action: z.enum(["consent", "pause", "resume", "cancel"]) }))).action); return { ok: true }; }],
  ["GET", "invoices/:id", (c) => {
    const a = requireAuth(c); const tx = billing.assertOwnsTx(a.user, c.params.id);
    const bytes = billing.invoicePdf(tx as Transaction, a.user);
    return new Response(bytes as BodyInit, { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${tx.invoiceNo}-DEMO.pdf"` } });
  }],
  ["POST", "coupons/validate", async (c) => {
    const a = requireAuth(c); const b = await asBody(c, z.object({ code: z.string(), kind: z.enum(["plan", "rent", "buy"]), amount: z.number() }));
    const r = billing.validateCoupon(b.code, b.kind, b.amount, a.user.id); return { code: r.coupon?.code, discount: r.discount, description: r.coupon?.description };
  }],

  /* rewards & referrals */
  ["GET", "rewards", (c) => rw.overview(requireAuth(c).user.id)],
  ["POST", "rewards/checkin", (c) => rw.checkIn(requireAuth(c).user.id)],
  ["POST", "rewards/redeem", async (c) => rw.redeem(requireAuth(c).user.id, (await asBody(c, z.object({ optionId: z.string() }))).optionId)],
  ["GET", "referrals", (c) => rw.referralOverview(requireAuth(c).user, c.req.headers.get("origin") ?? origin(c.url))],

  /* support */
  ["GET", "help", () => ({ faqs: com.FAQS })],
  ["GET", "tickets", (c) => ({ items: com.userTickets(requireAuth(c)) })],
  ["POST", "tickets", async (c) => com.createTicket(requireAuth(c), await asBody(c, TicketInput))],
  ["POST", "tickets/:id/replies", async (c) => com.replyTicket(requireAuth(c), c.params.id, (await asBody(c, z.object({ body: z.string() }))).body)],
  ["POST", "support/chat", async (c) => com.chat(requireAuth(c), (await asBody(c, z.object({ message: z.string() }))).message)],
  ["GET", "notifications", (c) => ({ items: com.notifications(requireAuth(c)) })],
  ["POST", "notifications/read", (c) => com.markRead(requireAuth(c))],

  /* TV */
  ["POST", "tv/pairing", () => com.createPairing()],
  ["GET", "tv/pairing/:id", (c) => com.pollPairing(c, c.params.id)],
  ["POST", "tv/pairing/:id/expire", (c) => com.expirePairing(c.params.id)],
  ["POST", "tv/activate", async (c) => com.activatePairing(requireAuth(c), (await asBody(c, z.object({ code: z.string().min(3, "Enter the code from your TV") }))).code)],

  /* DEMO tools. Not part of any future API. */
  ["POST", "dev/expire-rental", async (c) => { billing.expireRental(requireAuth(c).user.id, (await c.json()).titleId); return { ok: true }; }],
  ["POST", "dev/fail-next-renewal", (c) => { const a = requireAuth(c); store.put("settings", { id: `demo:failRenewal:${a.user.id}` }); return { ok: true }; }],
  ["POST", "dev/force-renewal", (c) => {
    const a = requireAuth(c);
    const sub = store.get<any>("subscriptions", a.user.id); if (!sub) throw badRequest("No plan to renew.");
    store.put("subscriptions", { ...sub, renewsAt: new Date(Date.now() - 60_000).toISOString(), status: sub.status === "past_due" ? "active" : sub.status }, a.user.id);
    billing.tickSubscription(a.user.id); return { ok: true };
  }],
  ["POST", "dev/reset", () => { resetStore(); return { ok: true }; }],
];

export const handleViewer = createRouter(routes);
export type { Title };
export { card };
