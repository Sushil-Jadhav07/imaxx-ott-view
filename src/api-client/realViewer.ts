/**
 * NEXT_PUBLIC_REAL_AUTH=true: account, profile, PIN, device, TV, catalogue and search calls go to the real API.
 * What has no real call yet is refused here, so no screen can reach the demo server with a login or a real title id.
 */
import type { HomePayload, ProfileInput, TitleCard } from "../contracts";
import { toCard, toComingSoonDetail, toDevice, toEpisodes, toHome, toMe, toPlayback, toProfile, toProfileBody, toTitleDetail, type RealMeExtra } from "./adapter";
import { ApiClientError } from "./core";
import { PROBLEM_REASONS, REVIEW_REPORT_REASONS, engageError, toContinueCard, toHistoryRow, toMyReview, toReview, toTitleProgress, toWatchlistCard } from "./engage";
import { getDevice } from "./device";
import { pushSignOut } from "@/lib/push";
import { realApi, realClient } from "./real";
import { SESSION_END } from "./realCore";
import type { MeResponse, ViewerApi } from "./viewer";

const activeKey = (userId: string) => `imaxx.activeProfile.${userId}`;
const soon = (what: string) => (): Promise<never> => Promise.reject(new ApiClientError(501, "coming_soon", `Coming soon: ${what}.`));

/** The largest page each endpoint accepts. */
const BROWSE_MAX = 60, SEARCH_MAX = 50;
const SORTS = ["newest", "title", "release"] as const;

/** Menu lists change rarely: keep them for a minute, forget a failed load. */
function cached<T>(load: () => Promise<T>) {
  let at = 0, value: Promise<T> | undefined;
  return () => {
    if (!value || Date.now() - at > 60_000) {
      at = Date.now();
      value = load();
      value.catch(() => { value = undefined; });
    }
    return value;
  };
}

/** One page as asked, or as many pages as it takes to reach `want` when that is more than the endpoint gives at once. */
async function collect<P extends { items: unknown[]; total: number }>(load: (page: number, limit: number) => Promise<P>, want: number, max: number, page: number): Promise<P> {
  if (want <= max) return load(page, want);
  const first = await load(1, max);
  const items = [...first.items];
  for (let p = 2; items.length < Math.min(want, first.total); p++) {
    const next = (await load(p, max)).items;
    if (!next.length) break;
    items.push(...next);
  }
  return { ...first, items: items.slice(0, want) } as P;
}
/** My List and watch history are read whole (the screens filter and group them), up to this many titles. */
const KEPT_MAX = 600, HISTORY_MAX = 300, KEPT_PAGE = 60;

/** What is known about a playing session, so heartbeats and the final stop can be sent without asking the Player. */
interface Session { titleId: string; episodeId?: string; profileId: string; nextBeat: number; lastProgress: number }
const SESSION_ENDED_MESSAGE = "Your viewing session ended. It may have expired, or this account started playing on this device somewhere else. Play again to carry on from where you stopped.";
const PROGRESS_EVERY_MS = 15_000; // PUT /me/progress: "every ~15 s while playing, and on pause / exit"

export function withRealAccount(demo: ViewerApi): ViewerApi {
  let last: RealMeExtra | undefined;
  const sessions = new Map<string, Session>();
  const polls = new Map<string, string>(); // TV code shown on screen -> deviceCode. Memory only: the deviceCode is a secret.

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

  /** The profile in use, sent as `x-profile-id`. Signed out, or none picked: the general catalogue. */
  const profileId = async (): Promise<string | undefined> => {
    if (!realClient.getTokens()) return undefined;
    if (!last) await getMe();
    if (!last) return undefined;
    const id = window.localStorage.getItem(activeKey(last.user.id));
    const p = last.profiles.find((x) => x.id === id);
    if (!p) return undefined;
    // An unrestricted profile waiting for its PIN counts as not picked. A restricted one is still sent, so its limits are never lifted.
    return p.requiresPin && !p.isKids && p.maxAgeRating === "A" ? undefined : p.id;
  };

  /** Player closed: save where it stopped, then free the screen. Safe to call twice. */
  const release = async (sessionId: string, at: { positionSec?: number; durationSec?: number }, keepalive: boolean) => {
    const s = sessions.get(sessionId);
    if (!s) return;
    sessions.delete(sessionId);
    if (at.positionSec !== undefined && at.durationSec && at.durationSec > 0) {
      realApi.saveProgress({ titleId: s.titleId, episodeId: s.episodeId, positionSeconds: Math.floor(at.positionSec), durationSeconds: Math.floor(at.durationSec) }, s.profileId, keepalive).catch(() => {});
    }
    await realApi.stopSession(sessionId, keepalive).catch(() => {}); // the server also frees a screen that stops sending heartbeats
  };

  const genres = cached(() => realApi.genres());
  const languages = cached(() => realApi.contentLanguages());
  const categories = cached(() => realApi.categories());
  /** The screens filter by name (`?genre=Drama`); the API wants a slug or code. */
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

  const homeRows = async (page: "home" | "movies" | "series", pid?: string) => toHome(await realApi.home(page, pid), []).rows;
  const top10 = async (pid?: string): Promise<TitleCard[]> => (await homeRows("home", pid)).find((r) => r.kind === "top10")?.items ?? [];

  const listTitles: ViewerApi["listTitles"] = async (q) => {
    const page = q.page ?? 1, want = q.limit ?? 48;
    const result = (items: TitleCard[], total = items.length) => ({ items, total, page, pageSize: want });
    const pid = await profileId();
    if (q.collection === "top10") return result(await top10(pid));

    const genre = q.genre ? (await genres()).find((g) => same(g.name, q.genre!) || g.slug === q.genre)?.slug : undefined;
    const language = q.language ? (await languages()).find((l) => same(l.name, q.language!) || l.code === q.language)?.code : undefined;
    if ((q.genre && !genre) || (q.language && !language)) return result([]);

    const filter = { type: q.type === "movie" || q.type === "series" ? q.type : undefined, genre, language, year: q.year } as const;
    const text = q.q?.trim().slice(0, 100);
    if (text && text.length < 2) return result([]); // the search endpoint needs two characters
    try {
      const r = text
        ? await collect((p, limit) => realApi.search({ q: text, ...filter, page: p, limit }, pid), want, SEARCH_MAX, page)
        : await collect((p, limit) => realApi.browse({ ...filter, category: q.category, sort: SORTS.find((s) => s === q.sort) ?? "newest", page: p, limit }, pid), want, BROWSE_MAX, page);
      return result(r.items.map((c) => toCard(c)), r.total);
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 404) return result([]); // unknown category, genre or language
      throw e;
    }
  };

  return {
    ...demo,

    // ── account ─────────────────────────────────────
    getMe,
    logout: async () => { await Promise.race([pushSignOut(), new Promise((r) => setTimeout(r, 3000))]).catch(() => {}); await realApi.logout(); last = undefined; return { ok: true as const }; },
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
      const t = await realApi.deviceCode();
      polls.set(t.userCode, t.deviceCode);
      return { id: t.userCode, code: t.userCode, ttlSec: t.expiresIn, expiresAt: new Date(Date.now() + t.expiresIn * 1000).toISOString(), qrPayload: t.verificationUrlComplete, verificationUrl: t.verificationUrl, pollSec: t.interval };
    },
    tvPoll: async (id) => {
      const deviceCode = polls.get(id);
      if (!deviceCode) return { status: "expired" as const };
      try {
        const r = await realApi.deviceToken(deviceCode);
        if (r.status !== "pending") polls.delete(id);
        return { status: r.status };
      } catch (e) {
        if (e instanceof ApiClientError && (e.status === 400 || e.status === 403)) polls.delete(id); // this code will never work: the screen shows the reason and offers a new one
        throw e;
      }
    },
    tvActivate: async (code) => {
      const r = await realApi.tvApprove(code.trim());
      return { ok: true as const, message: `${r.deviceName || "Your TV"} is signing in now.` };
    },
    tvExpire: async () => ({ ok: true as const }),

    // ── catalogue and search ────────────────────────
    getHome: async () => {
      const pid = await profileId();
      const [home, names, cont, reco] = await Promise.all([
        realApi.home("home", pid), genres().then((g) => g.map((x) => x.name), () => [] as string[]),
        // The personal rows are extras: when one cannot load, the rest of the page still shows.
        pid ? realApi.continueWatching(20, pid).catch(() => undefined) : undefined,
        pid ? realApi.recommendations(20, pid).catch(() => undefined) : undefined,
      ]);
      const page = toHome(home, names);
      const resumable = (Array.isArray(cont) ? cont : []).filter((i) => i.resume);
      const lead: HomePayload["rows"] = resumable.length ? [{ id: "continue-watching", kind: "continue", title: "Continue watching", items: resumable.map(toContinueCard) }] : [];
      const tail: HomePayload["rows"] = Array.isArray(reco?.items) && reco.items.length ? [{ id: "recommended", kind: "recommended", title: reco.basedOn === "history" ? "Recommended for you" : "New on IMAXX TV", items: reco.items.map((c) => toCard(c)) }] : [];
      // Continue watching leads; the recommendations close the page, after the rows the admin arranged.
      return { ...page, rows: [...lead, ...page.rows, ...tail] };
    },
    getPageRows: async (page): Promise<HomePayload["rows"]> => homeRows(page, await profileId()),
    listTitles,
    getTitle: async (id) => {
      const pid = await profileId();
      let d;
      try {
        d = await realApi.title(id, pid);
      } catch (e) {
        if (!(e instanceof ApiClientError) || e.code !== "TITLE_NOT_FOUND") throw e;
        const home = await realApi.home("home", pid).catch(() => undefined);
        const card = home?.rows.filter((r) => r.type === "coming_soon").flatMap((r) => r.items).find((c) => c.id === id || c.slug === id);
        if (!card) throw e;
        return toComingSoonDetail(card);
      }
      const titleId = d.id;
      const [seasons, similar, resume] = await Promise.all([
        Promise.all((d.type === "series" ? d.seasons : []).map((s) => realApi.episodes(titleId, s.seasonNumber, pid).then(toEpisodes, (e) => {
          if (e instanceof ApiClientError && e.status === 404) return [];
          throw e;
        }))),
        realApi.similar(titleId, pid).then((list) => list.map((c) => toCard(c)), () => [] as TitleCard[]), // the page works without it
        // Where this profile stopped, for the Resume button. Without it the button simply says Play.
        pid && !d.isComingSoon ? realApi.continueWatching(50, pid).then((list) => list.find((i) => i.id === titleId), () => undefined) : undefined,
      ]);
      const detail = toTitleDetail(d, seasons.flat(), similar);
      return pid && resume ? { ...detail, ...toTitleProgress(resume, pid) } : detail;
    },
    // ── playback: the server decides access, screens and the stream ──
    startPlayback: async (b) => {
      if (!realClient.getTokens()) throw new ApiClientError(401, "UNAUTHORIZED", "Please log in to watch.");
      const pid = await profileId();
      if (!pid) throw new ApiClientError(400, "PROFILE_REQUIRED", "Choose who is watching first.");
      const p = b.episodeId ? await realApi.playEpisode(b.episodeId, pid) : await realApi.playTitle(b.titleId, pid);
      sessions.set(p.sessionId, { titleId: p.title.id, episodeId: p.episode?.id, profileId: pid, nextBeat: Date.now() + (p.heartbeatIntervalSeconds || 60) * 1000, lastProgress: Date.now() });
      return toPlayback(p);
    },
    /** The Player calls this every few seconds. The resume point goes every ~15 s and the session keep-alive at the interval the server asked for. */
    heartbeat: async (b) => {
      const s = sessions.get(b.sessionId);
      if (!s) return { ok: false, revoked: "session_ended", message: SESSION_ENDED_MESSAGE };
      const now = Date.now();
      if (b.durationSec > 0 && (b.force || now - s.lastProgress >= PROGRESS_EVERY_MS)) {
        s.lastProgress = now;
        realApi.saveProgress({ titleId: s.titleId, episodeId: s.episodeId, positionSeconds: Math.floor(b.positionSec), durationSeconds: Math.floor(b.durationSec) }, s.profileId).catch(() => {}); // a missed save is retried at the next beat
      }
      if (now >= s.nextBeat) {
        try {
          const r = await realApi.heartbeat(b.sessionId);
          s.nextBeat = Date.now() + Math.max(5, r.nextHeartbeatSeconds || 60) * 1000;
        } catch (e) {
          if (e instanceof ApiClientError && (e.status === 410 || e.code === "SESSION_ENDED")) {
            sessions.delete(b.sessionId);
            return { ok: false, revoked: "session_ended", message: SESSION_ENDED_MESSAGE };
          }
          throw e;
        }
      }
      return { ok: true };
    },
    stopPlayback: async (b) => { await release(b.sessionId, b, false); return { ok: true as const }; },
    /** Runs while the page is closing as well, so the calls are allowed to finish after it. */
    stopPlaybackBeacon: (b) => { void release(b.sessionId, b, true); },

    /** Signed and short-lived, so it is asked for when the trailer is opened. */
    getTrailer: async (id) => {
      const t = await realApi.trailer(id, await profileId());
      return { url: t.hlsUrl, poster: t.thumbnailUrl };
    },
    suggest: async (q) => {
      const text = q.trim().slice(0, 100);
      const pid = await profileId();
      // Nothing typed yet: the admin's Top 10 is offered as suggestions.
      if (!text) return { titles: (await top10(pid)).slice(0, 6).map((c) => ({ id: c.id, name: c.name, poster: c.poster, year: c.year || undefined })), people: [], genres: [] };
      const [s, g, l] = await Promise.all([realApi.suggest(text, pid), genres().catch(() => []), languages().catch(() => [])]);
      const matches = text.length < 2 ? [] : [...g, ...l].map((x) => x.name).filter((n) => n.toLowerCase().includes(text.toLowerCase()));
      return {
        titles: s.titles.map((t) => ({ id: t.id, name: t.title, poster: t.posterUrl ?? undefined, year: t.releaseYear ?? undefined })),
        people: [...new Set(s.people.map((p) => p.name))].map((name) => ({ name, role: "Cast and crew" })),
        genres: matches,
      };
    },
    getFilters: async () => {
      const pid = await profileId();
      const [g, l, c, all] = await Promise.all([genres(), languages(), categories(), collect((p, limit) => realApi.browse({ page: p, limit }, pid), 300, BROWSE_MAX, 1)]);
      // There is no list of years: offer the ones the catalogue has.
      const years = [...new Set(all.items.map((t) => t.releaseYear).filter((y): y is number => !!y))].sort((a, b) => b - a);
      return { genres: g.map((x) => x.name), languages: l.map((x) => x.name), languageTiles: l.map((x) => ({ name: x.name, nativeName: x.nativeName || undefined, thumbnailUrl: x.thumbnailUrl || undefined })), categories: c.map((x) => ({ value: x.slug, label: x.name })), years };
    },

    // ── what this profile keeps: My List, history, ratings and reports ──
    getWatchlist: async () => {
      const pid = await profileId();
      try {
        const r = await collect((p, limit) => realApi.watchlist(p, limit, pid), KEPT_MAX, KEPT_PAGE, 1);
        return { items: r.items.map(toWatchlistCard) };
      } catch (e) { throw engageError(e); }
    },
    setWatchlist: async (id, on) => {
      const pid = await profileId();
      try { return on ? await realApi.addToWatchlist(id, pid) : await realApi.removeFromWatchlist(id, pid); } catch (e) { throw engageError(e); }
    },
    getHistory: async () => {
      const pid = await profileId();
      try {
        const [h, cont] = await Promise.all([
          collect((p, limit) => realApi.history(p, limit, pid), HISTORY_MAX, KEPT_PAGE, 1),
          pid ? realApi.continueWatching(50, pid).catch(() => []) : [], // only adds the resume point; history still shows without it
        ]);
        return { items: h.items.map((i) => toHistoryRow(i, cont.find((c) => c.id === i.id))) };
      } catch (e) { throw engageError(e); }
    },
    removeHistory: async (id) => {
      const pid = await profileId();
      try { await realApi.removeFromHistory(id, pid); return { ok: true as const }; } catch (e) { throw engageError(e); }
    },
    /** Public, but the own review is marked when the call carries the login and the profile. Star-only ratings are listed too; the screen shows the ones with words. */
    getReviews: async (id) => {
      const pid = await profileId();
      try {
        const r = await realApi.reviews(id, { sort: "recent", withText: false, limit: 100 }, pid);
        return { items: r.items.map((i) => toReview(i, id)), summary: r.summary, total: r.total };
      } catch (e) { throw engageError(e); }
    },
    /** One rating per profile and title: sending again edits it. The words are optional. */
    postReview: async (b) => {
      const pid = await profileId();
      try {
        const r = await realApi.putReview(b.titleId, { rating: b.rating, body: b.body.trim() || undefined }, pid);
        return { review: toMyReview(r.review, b.titleId, "You"), message: r.review.body ? "Your review is saved." : "Your rating is saved.", summary: r.summary };
      } catch (e) { throw engageError(e); }
    },
    deleteReview: async (id) => {
      const pid = await profileId();
      try { const r = await realApi.deleteReview(id, pid); return { ok: true as const, summary: r.summary }; } catch (e) { throw engageError(e); }
    },
    /** A review is reported through its own call; anything else is a problem with the title. */
    postReport: async (b) => {
      try {
        if (b.targetKind === "review") {
          const reason = REVIEW_REPORT_REASONS.find((r) => r.label === b.reason)?.value ?? "other";
          await realApi.reportReview(b.targetId, { reason, note: b.details.trim() || undefined });
          return { message: "Thanks. We will check this review." };
        }
        const reason = PROBLEM_REASONS.find((r) => r.label === b.reason)?.value ?? "other";
        await realApi.reportProblem({ titleId: b.targetId, reason, message: b.details.trim() || undefined });
        return { message: "Thanks. Your report reached the IMAXX team." };
      } catch (e) { throw engageError(e); }
    },

    // ── no real API yet: never call the demo server with a login ──
    signup: soon("Demo sign-up"), login: soon("Demo login"), verifyOtp: soon("Demo codes"), resendOtp: soon("Demo codes"), recover: soon("Demo recovery"),
    resetPassword: soon("Demo recovery"), googleDemo: soon("Demo Google sign-in"),
    getProfileActivity: soon("Watch activity"),
    setReminder: soon("Reminders"),
    getDownloads: soon("Downloads"), startDownload: soon("Downloads"), deleteDownload: soon("Downloads"), expireDownload: soon("Downloads"),
    getReels: soon("Reels"), likeReel: soon("Liking reels"), getLive: soon("Live"), getLiveList: soon("Live"),
    // Plans, checkout and billing have their own real screens (components/real) that call realApi directly. These demo shapes have no real counterpart.
    getPlans: soon("Plans"), getBilling: soon("Billing"), previewPrice: soon("Checkout"), startCheckout: soon("Checkout"), getCheckout: soon("Checkout"),
    confirmCheckout: soon("Checkout"), retryCheckout: soon("Checkout"), downgradePlan: soon("Plans"), mandate: soon("AutoPay"), invoiceUrl: () => "#",
    getRewards: soon("Rewards"), checkIn: soon("Rewards"), redeem: soon("Rewards"), getReferrals: soon("Referrals"),
    getHelp: async () => ({ faqs: [] }), // the bundled answers describe the demo
    getTickets: soon("Support tickets"), createTicket: soon("Support tickets"), replyTicket: soon("Support tickets"), chat: soon("Help chat"),
    getNotifications: soon("Notifications"), markNotificationsRead: soon("Notifications"),
    devExpireRental: soon("Demo tools"), devFailNextRenewal: soon("Demo tools"), devForceRenewal: soon("Demo tools"), devReset: soon("Demo tools"),
  };
}
