/**
 * NEXT_PUBLIC_REAL_AUTH=true: account, profile, PIN, device and TV calls go to the real API.
 * The catalogue stays on the demo server (anonymously). Everything that needed a demo login is refused here,
 * so no screen can reach the demo server with it by accident.
 */
import type { ProfileInput } from "../contracts";
import { toDevice, toMe, toProfile, toProfileBody, ratingToAge, type RealMeExtra } from "./adapter";
import { ApiClientError } from "./core";
import { getDevice } from "./device";
import { realApi, realClient } from "./real";
import { SESSION_END } from "./realCore";
import { allowed, restrictHome, type Restriction } from "./restrict";
import type { MeResponse, ViewerApi } from "./viewer";

const activeKey = (userId: string) => `imaxx.activeProfile.${userId}`;
const soon = (what: string) => (): Promise<never> => Promise.reject(new ApiClientError(501, "coming_soon", `Coming soon: ${what}.`));

export function withRealAccount(demo: ViewerApi): ViewerApi {
  let last: RealMeExtra | undefined;
  const polls = new Map<string, string>(); // TV code -> pollToken. Memory only: it is a secret.

  const getMe = async (): Promise<MeResponse> => {
    // `last` is only cleared once we know nobody is signed in, so a refetch in flight never lifts a Kids filter.
    if (!realClient.getTokens()) { last = undefined; return { signedIn: false }; }
    try {
      const [user, list] = await Promise.all([realApi.me(), realApi.profiles()]);
      const me = toMe(user, list, window.localStorage.getItem(activeKey(user.id)), getDevice().deviceId);
      last = me.real;
      return { signedIn: true, ...me };
    } catch (e) {
      if (e instanceof ApiClientError && SESSION_END.has(e.code) && e.code !== "ACCOUNT_BLOCKED") { last = undefined; return { signedIn: false }; }
      throw e;
    }
  };

  /** Limits of the active profile, or undefined when there is nothing to hide. */
  const restriction = async (): Promise<Restriction | undefined> => {
    if (!realClient.getTokens()) return undefined;
    if (!last) await getMe();
    if (!last) return undefined;
    const id = window.localStorage.getItem(activeKey(last.user.id));
    const p = last.profiles.find((x) => x.id === id);
    if (!p) return undefined;
    const r = { kids: p.isKids, maxAge: ratingToAge(p.maxAgeRating, p.isKids) };
    return r.kids || r.maxAge < 18 ? r : undefined;
  };
  const allowedTitles = async (r: Restriction, q: Parameters<ViewerApi["listTitles"]>[0] = {}) => (await demo.listTitles({ ...q, page: 1, limit: 200 })).items.filter((c) => allowed(r, c));

  return {
    ...demo,

    // ── account ─────────────────────────────────────
    getMe,
    logout: async () => { await realApi.logout(); last = undefined; return { ok: true as const }; },
    updateMe: async (b) => {
      const user = await realApi.patchMe({ name: b.name, language: b.language });
      return { user: toMe(user, last ?? { accountHasPin: false, maxProfiles: 5, profiles: [] }, null, "").user };
    },
    deleteAccount: async () => { await realApi.deleteMe(); return { ok: true as const }; },

    // ── profiles and PIN ────────────────────────────
    createProfile: async (b: Partial<ProfileInput>) => toProfile(await realApi.createProfile(toProfileBody(b)), last?.user.id ?? ""),
    updateProfile: async (id, b) => toProfile(await realApi.updateProfile(id, toProfileBody(b)), last?.user.id ?? ""),
    deleteProfile: async (id, pin) => { await realApi.deleteProfile(id, pin); return { ok: true as const }; },
    /** There is no "active profile" on the server: it is remembered in this browser, per account. */
    selectProfile: async (id, pin) => {
      const [user, list] = await Promise.all([realApi.me(), realApi.profiles()]);
      const p = list.profiles.find((x) => x.id === id);
      if (!p) throw new ApiClientError(404, "PROFILE_NOT_FOUND", "That profile no longer exists.");
      if (pin) await realApi.verifyProfilePin(id, pin);
      else if (p.requiresPin) throw new ApiClientError(403, "PROFILE_LOCKED", "Enter the parental PIN to open this profile.");
      window.localStorage.setItem(activeKey(user.id), id);
      last = { ...list, user };
      return { ok: true as const };
    },
    verifyPin: async (b) => {
      if (b.scope !== "profile" || !b.profileId) return soon("Playback")();
      await realApi.verifyProfilePin(b.profileId, b.pin);
      return { ok: true as const };
    },

    // ── devices ─────────────────────────────────────
    getDevices: async () => {
      const list = await realApi.devices();
      // The API publishes no device or screen limit, so none is invented here.
      return { devices: list.map((d) => toDevice(d, last?.user.id ?? "")), limits: { devices: list.length, screens: 0 }, screensInUse: 0 };
    },
    removeDevice: async (id) => { const r = await realApi.removeDevice(id); return { ok: true as const, signedOut: r.wasCurrentDevice }; },

    // ── TV sign-in ──────────────────────────────────
    tvCreatePairing: async () => {
      const t = await realApi.tvCode();
      polls.set(t.code, t.pollToken);
      return { id: t.code, code: t.code, ttlSec: t.expiresIn, expiresAt: new Date(Date.now() + t.expiresIn * 1000).toISOString(), qrPayload: t.qrPayload, pollSec: t.pollInterval };
    },
    tvPoll: async (id) => {
      const pollToken = polls.get(id);
      if (!pollToken) return { status: "expired" as const };
      try {
        const r = await realApi.tvStatus(id, pollToken);
        if (r.status !== "pending") polls.delete(id);
        return { status: r.status };
      } catch (e) {
        if (e instanceof ApiClientError && (e.code === "TV_POLL_TOKEN_INVALID" || e.code === "TV_CODE_INVALID")) return { status: "expired" as const };
        throw e;
      }
    },
    tvActivate: async (code) => {
      const r = await realApi.tvApprove(code.trim());
      return { ok: true as const, message: `${r.deviceName || "Your TV"} is signing in now.` };
    },
    tvExpire: async () => ({ ok: true as const }),

    // ── demo catalogue, filtered for the active profile ──
    getHome: async () => {
      const [h, r] = await Promise.all([demo.getHome(), restriction()]);
      return r ? restrictHome(h, r) : h;
    },
    listTitles: async (q) => {
      const r = await restriction();
      if (!r) return demo.listTitles(q);
      const items = await allowedTitles(r, q);
      const page = q.page ?? 1, size = q.limit ?? 48;
      return { items: items.slice((page - 1) * size, page * size), total: items.length, page, pageSize: size };
    },
    getTitle: async (id) => {
      const [d, r] = await Promise.all([demo.getTitle(id), restriction()]);
      if (!r) return d;
      if (!allowed(r, d.card)) throw new ApiClientError(403, "profile_restricted", "This title is not available on this profile.");
      return { ...d, similar: d.similar.filter((c) => allowed(r, c)) };
    },
    suggest: async (q) => {
      const r = await restriction();
      if (!r) return demo.suggest(q);
      const items = await allowedTitles(r, q.trim() ? { q } : {});
      return { titles: items.slice(0, 6).map((c) => ({ id: c.id, name: c.name, poster: c.poster, year: c.year })), people: [], genres: [] };
    },
    getReels: async () => {
      const [reels, r] = await Promise.all([demo.getReels(), restriction()]);
      if (!r) return reels;
      const ids = new Set((await allowedTitles(r)).map((c) => c.id));
      return { items: reels.items.filter((x) => ids.has(x.titleId)) };
    },

    // ── no real API yet: never call the demo server with a login ──
    signup: soon("Demo sign-up"), login: soon("Demo login"), verifyOtp: soon("Demo codes"), resendOtp: soon("Demo codes"), recover: soon("Demo recovery"),
    resetPassword: soon("Demo recovery"), googleDemo: soon("Demo Google sign-in"),
    getProfileActivity: soon("Watch activity"),
    getWatchlist: soon("My List"), setWatchlist: soon("My List"), getHistory: soon("Watch history"), setReminder: soon("Reminders"),
    getReviews: soon("Reviews"), postReview: soon("Reviews"), postReport: soon("Reporting"),
    startPlayback: soon("Playback"), heartbeat: soon("Playback"), stopPlayback: soon("Playback"), stopPlaybackBeacon: () => {},
    getDownloads: soon("Downloads"), startDownload: soon("Downloads"), deleteDownload: soon("Downloads"), expireDownload: soon("Downloads"),
    likeReel: soon("Liking reels"), getLive: soon("Live"), getLiveList: soon("Live"),
    getPlans: soon("Plans"), getBilling: soon("Billing"), previewPrice: soon("Checkout"), startCheckout: soon("Checkout"), getCheckout: soon("Checkout"),
    confirmCheckout: soon("Checkout"), retryCheckout: soon("Checkout"), downgradePlan: soon("Plans"), mandate: soon("AutoPay"), invoiceUrl: () => "#",
    getRewards: soon("Rewards"), checkIn: soon("Rewards"), redeem: soon("Rewards"), getReferrals: soon("Referrals"),
    getTickets: soon("Support tickets"), createTicket: soon("Support tickets"), replyTicket: soon("Support tickets"), chat: soon("Help chat"),
    getNotifications: soon("Notifications"), markNotificationsRead: soon("Notifications"),
    devExpireRental: soon("Demo tools"), devFailNextRenewal: soon("Demo tools"), devForceRenewal: soon("Demo tools"), devReset: soon("Demo tools"),
  };
}
