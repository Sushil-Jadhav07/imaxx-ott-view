import type {
  AccessDecision, BillingOverview, Checkout, CheckoutInput, Device, HomePayload, LiveEvent, Me, Notification, Paged, PlaybackSource, Plan, Profile, ProfileInput, ReferralOverview, RatingSummary, Review, ReviewInput,
  RewardsOverview, Ticket, TitleCard, TitleDetail, TicketInput, User, Quality, ReportInput,
} from "../contracts";
import { REAL_AUTH } from "../lib/flags";
import type { RealMeExtra } from "./adapter";
import { makeRequester, qs, type ClientOptions } from "./core";
import { withRealAccount } from "./realViewer";

export interface OtpChallenge { challengeId: string; email: string; purpose: string; expiresInSec: number; demoCode?: string; notice: string }
export interface DownloadRow { id: string; titleId: string; episodeId?: string; titleName: string; poster: string; episodeLabel?: string; quality: Quality; createdAt: string; expiresAt: string; sizeMb: number; expired: boolean; simulated: true; type: string }
export interface ReelRow { id: string; titleId: string; titleName: string; caption: string; mediaUrl: string; poster: string; likes: number; liked: boolean; hue: number }
export interface LiveRow extends LiveEvent { creatorName: string; sourceUrl?: string }
export interface HistoryRow extends TitleCard { watchedAt: string; positionSec: number; completed: boolean; episodeId?: string }
export interface PublicConfig { optional: Record<string, boolean>; optionalMeta: { id: string; label: string; dependsOn: string }[]; whatsappSupportNumber?: string; demo: { otpTtlSec: number; tvCodeTtlSec: number } }
export interface PricePreview { name: string; list: number; discount: number; amount: number; trial: boolean; intro: boolean; change: string; credit: number; couponCode?: string }
export type MeResponse = ({ signedIn: true; real?: RealMeExtra } & Me) | { signedIn: false };

/** Typed feature methods the Viewer UI depends on. With the real-auth flag on, account calls go to the real API. */
export function createViewerApi(o: ClientOptions = {}): ViewerApi {
  // In real mode the demo server only serves app config, so no demo cookie is sent.
  return REAL_AUTH ? withRealAccount(createDemoApi({ ...o, credentials: "omit" })) : createDemoApi(o);
}

function createDemoApi(o: ClientOptions) {
  const r = makeRequester(o);
  const base = (o.baseUrl ?? "") + "/api/demo";
  return {
    getConfig: () => r<PublicConfig>("GET", "config"),
    // auth
    signup: (b: { name: string; email: string; password: string; referralCode?: string }) => r<OtpChallenge>("POST", "auth/signup", b),
    login: (b: { email: string; password: string }) => r<OtpChallenge>("POST", "auth/login", b),
    verifyOtp: (b: { challengeId: string; code: string }) => r<{ verified: true; next: "home" | "reset" }>("POST", "auth/verify-otp", b),
    resendOtp: (challengeId: string) => r<OtpChallenge>("POST", "auth/resend-otp", { challengeId }),
    recover: (email: string) => r<OtpChallenge>("POST", "auth/recover", { email }),
    resetPassword: (b: { challengeId: string; password: string }) => r<{ ok: true }>("POST", "auth/reset-password", b),
    googleDemo: () => r<{ ok: true }>("POST", "auth/google"),
    logout: () => r<{ ok: true }>("POST", "auth/logout"),
    getMe: () => r<MeResponse>("GET", "me"),
    updateMe: (b: Partial<User>) => r<{ user: User }>("PATCH", "me", b),
    deleteAccount: (confirmEmail: string) => r<{ ok: true }>("DELETE", "me", { confirmEmail }),
    createProfile: (b: Partial<ProfileInput>) => r<Profile>("POST", "profiles", b),
    updateProfile: (id: string, b: Partial<ProfileInput>) => r<Profile>("PATCH", `profiles/${id}`, b),
    // `pin` is the real API's parental PIN; the demo server checks PINs through verifyPin instead.
    deleteProfile: (id: string, _pin?: string) => r<{ ok: true }>("DELETE", `profiles/${id}`),
    selectProfile: (id: string, pin?: string) => r<{ ok: true }>("POST", `profiles/${id}/select`, { pin }),
    getProfileActivity: (id: string) => r<{ days: { date: string; minutes: number }[]; recent: { titleId: string; name: string; at: string; completed: boolean }[]; todayMinutes: number; limitMin: number | null }>("GET", `profiles/${id}/activity`),
    verifyPin: (b: { scope: "profile" | "title" | "purchase"; pin: string; profileId?: string }) => r<{ ok: true }>("POST", "pin/verify", b),
    getDevices: () => r<{ devices: Device[]; limits: { devices: number; screens: number }; screensInUse: number }>("GET", "devices"),
    removeDevice: (id: string) => r<{ ok: true; signedOut: boolean }>("DELETE", `devices/${id}`),
    // discovery
    getHome: () => r<HomePayload>("GET", "home"),
    /** Real catalogue only: the admin's rows for the Movies and Series pages. The demo has none. */
    getPageRows: async (_page: "movies" | "series"): Promise<HomePayload["rows"]> => [],
    /** Real catalogue only: demo titles carry their trailer URL in the title itself. */
    getTrailer: async (_id: string): Promise<{ url: string; poster?: string } | undefined> => undefined,
    listTitles: (q: { type?: string; category?: string; genre?: string; language?: string; year?: string; sort?: string; q?: string; collection?: string; page?: number; limit?: number }) => r<Paged<TitleCard>>("GET", `titles${qs(q)}`),
    getTitle: (id: string) => r<TitleDetail>("GET", `titles/${id}`),
    suggest: (q: string) => r<{ titles: { id: string; name: string; poster?: string; year?: number }[]; people: { name: string; role: string }[]; genres: string[] }>("GET", `search/suggest${qs({ q })}`),
    getFilters: () => r<{ genres: string[]; languages: string[]; /** Real API: each language with its native name and picture, when it has them. */ languageTiles?: { name: string; nativeName?: string; thumbnailUrl?: string }[]; years: number[]; categories?: { value: string; label: string }[] }>("GET", "meta/filters"),
    getWatchlist: () => r<{ items: TitleCard[] }>("GET", "watchlist"),
    setWatchlist: (id: string, on: boolean) => r<{ inWatchlist: boolean }>(on ? "PUT" : "DELETE", `watchlist/${id}`),
    getHistory: () => r<{ items: HistoryRow[] }>("GET", "history"),
    setReminder: (id: string, on: boolean) => r<{ reminder: boolean }>(on ? "POST" : "DELETE", `reminders/${id}`),
    /** Real catalogue adds the star summary and the total; the demo sends the list only. */
    getReviews: (id: string) => r<{ items: Review[]; summary?: RatingSummary; total?: number }>("GET", `reviews/${id}`),
    postReview: (b: ReviewInput) => r<{ review: Review; message: string; summary?: RatingSummary }>("POST", "reviews", b),
    /** Real catalogue only: take back my rating and review. The demo has no such call. */
    deleteReview: undefined as ((titleId: string) => Promise<{ ok: true; summary?: RatingSummary }>) | undefined,
    /** Real catalogue only: drop a title from watch history (and Continue watching). */
    removeHistory: undefined as ((titleId: string) => Promise<{ ok: true }>) | undefined,
    postReport: (b: ReportInput) => r<{ message: string }>("POST", "reports", b),
    // playback
    startPlayback: (b: { titleId: string; episodeId?: string; downloadId?: string }) => r<PlaybackSource>("POST", "playback/start", b),
    heartbeat: (b: { sessionId: string; positionSec: number; durationSec: number; deltaSec?: number; /** pause, end or exit: save the position now */ force?: boolean }) =>
      r<{ ok: boolean; revoked?: string; message?: string; watchedTodaySec?: number; completed?: boolean; warnScreenTime?: boolean }>("POST", "playback/heartbeat", b),
    stopPlayback: (b: { sessionId: string; positionSec?: number; durationSec?: number }) => r<{ ok: true }>("POST", "playback/stop", b),
    stopPlaybackBeacon: (b: { sessionId: string; positionSec?: number; durationSec?: number }) => { try { navigator.sendBeacon(`${base}/playback/stop`, new Blob([JSON.stringify(b)], { type: "application/json" })); } catch { /* ignore */ } },
    getDownloads: () => r<{ items: DownloadRow[] }>("GET", "downloads"),
    startDownload: (b: { titleId: string; episodeId?: string; quality?: Quality; network?: "wifi" | "cellular" }) => r<DownloadRow>("POST", "downloads", b),
    deleteDownload: (id: string) => r<{ ok: true }>("DELETE", `downloads/${id}`),
    expireDownload: (id: string) => r<{ ok: true }>("POST", `downloads/${id}/expire`),
    // reels & live
    getReels: () => r<{ items: ReelRow[] }>("GET", "reels"),
    likeReel: (id: string) => r<{ liked: boolean; likes: number }>("POST", `reels/${id}/like`),
    getLiveList: () => r<{ items: LiveRow[] }>("GET", "live"),
    getLive: (id: string) => r<LiveRow>("GET", `live/${id}`),
    // billing
    getPlans: () => r<{ items: Plan[] }>("GET", "plans"),
    getBilling: () => r<BillingOverview>("GET", "billing"),
    previewPrice: (b: { kind: "plan" | "rent" | "buy"; targetId: string; couponCode?: string }) => r<PricePreview>("POST", "billing/preview", b),
    startCheckout: (b: CheckoutInput) => r<Checkout>("POST", "checkout", b),
    getCheckout: (id: string) => r<Checkout>("GET", `checkout/${id}`),
    confirmCheckout: (id: string, outcome: "success" | "failure") => r<{ checkout: Checkout; duplicate: boolean }>("POST", `checkout/${id}/confirm`, { outcome }),
    retryCheckout: (id: string) => r<Checkout>("POST", `checkout/${id}/retry`),
    downgradePlan: (planId: string) => r<{ ok: true }>("POST", "subscription/downgrade", { planId }),
    mandate: (action: "consent" | "pause" | "resume" | "cancel") => r<{ ok: true }>("POST", "mandate", { action }),
    invoiceUrl: (id: string) => `${base}/invoices/${encodeURIComponent(id)}`,
    // rewards & referrals
    getRewards: () => r<RewardsOverview>("GET", "rewards"),
    checkIn: () => r<{ granted: number; bonus: number; streak: number; capped: boolean }>("POST", "rewards/checkin"),
    redeem: (optionId: string) => r<{ ok: true; code?: string; message: string }>("POST", "rewards/redeem", { optionId }),
    getReferrals: () => r<ReferralOverview>("GET", "referrals"),
    // support
    getHelp: () => r<{ faqs: { q: string; a: string; cat: string }[] }>("GET", "help"),
    getTickets: () => r<{ items: Ticket[] }>("GET", "tickets"),
    createTicket: (b: TicketInput) => r<Ticket>("POST", "tickets", b),
    replyTicket: (id: string, body: string) => r<Ticket>("POST", `tickets/${id}/replies`, { body }),
    chat: (message: string) => r<{ reply: string; handoff: boolean; ticketId?: string }>("POST", "support/chat", { message }),
    getNotifications: () => r<{ items: Notification[] }>("GET", "notifications"),
    markNotificationsRead: () => r<{ ok: true }>("POST", "notifications/read"),
    // tv
    tvCreatePairing: () => r<{ id: string; code: string; expiresAt: string; ttlSec: number; qrPayload?: string; verificationUrl?: string; pollSec?: number }>("POST", "tv/pairing"),
    tvPoll: (id: string) => r<{ status: "pending" | "approved" | "expired" | "consumed"; secondsLeft?: number; message?: string }>("GET", `tv/pairing/${id}`),
    tvActivate: (code: string) => r<{ ok: true; message: string }>("POST", "tv/activate", { code }),
    tvExpire: (id: string) => r<{ ok: true }>("POST", `tv/pairing/${id}/expire`),
    // demo tools
    devExpireRental: (titleId: string) => r<{ ok: true }>("POST", "dev/expire-rental", { titleId }),
    devFailNextRenewal: () => r<{ ok: true }>("POST", "dev/fail-next-renewal"),
    devForceRenewal: () => r<{ ok: true }>("POST", "dev/force-renewal"),
    devReset: () => r<{ ok: true }>("POST", "dev/reset"),
  };
}
export type ViewerApi = ReturnType<typeof createDemoApi>;
export type { AccessDecision };
