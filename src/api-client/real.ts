/**
 * Typed calls to the real IMAXX API. Account endpoints are from docs/api/USER_API.md, catalogue endpoints from the
 * API's OpenAPI document (/docs). Do not add anything they do not list.
 */
import { API_BASE_URL } from "../lib/flags";
import { ApiClientError, qs } from "./core";
import { toInvoiceFile } from "./billing";
import { getDevice, type DevicePlatform } from "./device";
import { createRealClient, type KeyStore, type RealClient, type Tokens } from "./realCore";

export interface NotificationPrefs { push: boolean; email: boolean; newReleases: boolean; offers: boolean }
export interface ApiUser {
  id: string; email: string | null; phone: string | null; name: string; avatarUrl: string | null; language: string;
  notificationPrefs: NotificationPrefs; status: string; emailVerified: boolean; phoneVerified: boolean;
  hasPassword: boolean; hasParentalPin: boolean; googleLinked: boolean; deletionRequestedAt: string | null; createdAt: string;
}
export interface AuthResult extends Tokens { user: ApiUser; isNewUser?: boolean; emailVerificationSent?: boolean }
export interface CodeSent { expiresIn: number; resendAfter: number }
export type AgeRating = "U" | "UA7" | "UA13" | "UA16" | "A";
export interface ApiProfile {
  id: string; name: string; avatar: string; isKids: boolean; maxAgeRating: AgeRating; language: string;
  isPrimary: boolean; isLocked: boolean; requiresPin: boolean; createdAt: string;
}
export interface ProfileList { accountHasPin: boolean; maxProfiles: number; profiles: ApiProfile[] }
export interface ProfileBody { name?: string; avatar?: string; isKids?: boolean; maxAgeRating?: AgeRating; language?: string; isLocked?: boolean; pin?: string }
export interface ApiDevice { id: string; deviceId: string; platform: string; deviceName: string | null; appVersion: string | null; lastSeenAt: string; loggedInAt: string; isCurrent: boolean }
export interface ApiLanguage { code: string; name: string; nativeName?: string; thumbnailUrl?: string | null }

// ── catalogue (public: a Bearer token is sent when there is one, never required) ──
export type HomePageName = "home" | "movies" | "series" | "kids";
export interface ApiCard {
  id: string; type: "movie" | "series"; title: string; slug: string; shortSynopsis: string | null; ageRating: AgeRating;
  releaseYear: number | null; accessTypes: string[]; posterUrl: string | null; thumbnailUrl: string | null; bannerUrl: string | null; logoUrl: string | null;
  /** Sent by the server on cards but not in the OpenAPI schema; used only for the Coming Soon date. */
  publishAt?: string | null;
  /** Added 29 Dec. All optional: older responses do not carry them. `average` is null until the first rating. */
  rating?: { average: number | null; count: number } | null;
  genres?: { id?: string; name: string; slug: string }[];
  language?: { code: string; name: string } | null;
  durationSeconds?: number | null;
  /** Movies only; null for series. */
  runtimeMinutes?: number | null;
  /** Series: seasons with a published episode, and published episodes. Null for movies. */
  seasonCount?: number | null;
  episodeCount?: number | null;
}
export interface ApiHomeRow { id: string; type: string; title: string | null; subtitle: string | null; cardStyle: string; personal: boolean; items: ApiCard[] }
export interface ApiHome { page: HomePageName; platform: string | null; rows: ApiHomeRow[] }
export interface ApiNamed { name: string; slug: string }
export interface ApiSpoken { code: string; name: string; nativeName: string | null }
export interface ApiCredit { personId: string; name: string; photoUrl: string | null }
export interface ApiTitle extends ApiCard {
  synopsis: string | null; releaseDate: string | null; durationSeconds: number | null; contentWarnings: string[];
  originalLanguage: { code: string; name: string } | null; genres: ApiNamed[]; categories: ApiNamed[]; languages: ApiSpoken[]; audioLanguages: ApiSpoken[];
  cast: (ApiCredit & { characterName: string | null })[]; crew: (ApiCredit & { role: string })[];
  /** Prices are in rupees. */
  access: { types: string[]; rentPrice: number | null; rentWindowHours: number | null; buyPrice: number | null };
  downloadsAllowed: boolean; isComingSoon: boolean; hasTrailer: boolean;
  playback: { subtitles: { languageCode: string; label: string }[]; resolutions: string[] } | null;
  seasons: { seasonNumber: number; name: string | null; episodeCount: number }[];
  publishedAt: string | null;
}
export interface ApiEpisode { id: string; episodeNumber: number; title: string; synopsis: string | null; durationSeconds: number | null; thumbnailUrl: string | null }
export interface ApiSeason { titleId: string; seasonNumber: number; episodes: ApiEpisode[] }
export interface ApiPage { items: ApiCard[]; page: number; limit: number; total: number }
export interface ApiSuggestions {
  titles: { id: string; type: string; title: string; slug: string; releaseYear: number | null; posterUrl: string | null }[];
  people: { id: string; name: string; photoUrl: string | null }[];
}
export interface ApiTrailer { hlsUrl: string; thumbnailUrl: string; durationSeconds: number | null; expiresAt: string }
export interface ApiCategory { id: string; name: string; slug: string }
export interface ApiGenre { id: string; name: string; slug: string }
export interface CatalogueQuery { category?: string; genre?: string; language?: string; type?: "movie" | "series"; year?: string; page?: number; limit?: number }
// ── plans, entitlements, checkout, billing (OpenAPI document, "Plans", "Checkout", "Billing" and "Playback" groups) ──
export type ApiPeriod = "monthly" | "quarterly" | "yearly";
export type ApiQuality = "480p" | "720p" | "1080p";
/** Prices are in rupees. */
export interface ApiPlan {
  id: string; code: string; name: string; description: string | null; features: string[]; period: ApiPeriod; price: number; originalPrice: number | null;
  maxScreens: number; maxQuality: ApiQuality; downloadsAllowed: boolean; maxDownloads: number; hasAds: boolean;
}
export interface ApiTitleRef { id: string; type: string; title: string; slug: string; posterUrl: string | null }
export interface ApiEntitlements {
  subscription: { plan: ApiPlan; startsAt: string; endsAt: string | null; source: string; autoRenew: boolean } | null;
  upcoming: { plan: ApiPlan; startsAt: string; autoRenew: boolean } | null;
  rentals: { title: ApiTitleRef; rentedAt: string; expiresAt: string }[];
  purchases: { title: ApiTitleRef; purchasedAt: string }[];
}
export interface ApiCouponQuote {
  code: string; type: "percent" | "amount" | "free_trial"; description: string | null; plan: ApiPlan;
  originalPrice: number; discount: number; finalPrice: number; trialDays: number; message: string;
}
export interface ApiBreakdown { listPrice: number; discount: number; tax: number; total: number; gstRate: number; pricesIncludeGst: boolean }
/** What Razorpay Checkout is opened with. `order_id` for a one-time payment, `subscription_id` for AutoPay. */
export interface ApiRazorpayOptions {
  key: string; order_id?: string; subscription_id?: string; amount?: number; currency: string; name: string; description: string;
  prefill: { name: string; email: string; contact: string }; notes: Record<string, unknown>;
}
export interface ApiPlanChange {
  type: "upgrade" | "downgrade"; currentPlan: { id: string; name: string; period: string }; newPlan: { id: string; name: string; period: string };
  credit: number; chargeNow: number; effectiveAt: string; autoRenew: boolean; newPlanUntil: string | null; nextChargeAt: string | null; renewalAmount: number | null; message: string;
}
export interface ApiCheckout {
  paymentId: string; status: "pending" | "granted"; amount: number; breakdown: ApiBreakdown; autoRenew: boolean; trialDays: number;
  nextChargeAt?: string; renewalAmount?: number; coinsUsed?: number; coinDiscount?: number; /** Null when there is nothing to pay in the Razorpay window (status "granted"). */ checkout: ApiRazorpayOptions | null;
  /** Only on a plan change. */
  change?: ApiPlanChange;
}
// ── pay on the phone for something started on the TV (public, no login: the short code is the key) ──
export interface ApiPayInfo {
  code: string; status: "opened" | "paying" | "paid"; kind: "subscription" | "change" | "rent" | "buy";
  /** Masked by the server, for example "an***@gmail.com". */
  account: { name: string | null; email: string | null; phone: string | null };
  plan: { id: string; name: string; period: string; price: number } | null;
  title: { id: string; slug: string; title: string; posterUrl: string | null; price: number | null; rentHours: number | null } | null;
  currentPlan: { id: string; name: string } | null; couponCode: string | null;
  /** True when the TV did not pick a plan: the person picks one here. */
  choosePlan: boolean; expiresIn: number;
}
export interface ApiPayCheckoutBody { planId?: string; couponCode?: string; autoRenew?: boolean; useCoins?: boolean }
export interface ApiVerifyBody { paymentId: string; razorpayPaymentId: string; razorpaySignature: string; razorpayOrderId?: string; razorpaySubscriptionId?: string }
export interface ApiPayment {
  id: string; kind: "subscription" | "rental" | "purchase"; purpose: "new" | "renewal" | "trial" | "upgrade" | "downgrade"; item: string;
  status: "created" | "paid" | "failed" | "refunded" | "partially_refunded"; amount: number; tax: number; discount: number; refunded: number; currency: string;
  method: string | null; invoiceNumber: string | null; hasInvoice: boolean; failureReason: string | null; paidAt: string | null; createdAt: string;
}
export interface ApiBillingPage { items: ApiPayment[]; page: number; limit: number; total: number }
export interface ApiAutopay {
  id: string; plan?: { id: string; name: string }; status: string; renews: boolean; nextChargeAt: string | null; accessUntil: string | null; renewalAmount?: number; cancelledAt?: string | null;
}
export interface ApiAds { platform: string; enabled: boolean; reason: "plan_without_ads" | "disabled" | "unknown_platform" | null; config: Record<string, unknown> | null }
export interface ApiPlay {
  sessionId: string; heartbeatIntervalSeconds: number;
  title: ApiTitleRef; episode: { id: string; seasonNumber: number; episodeNumber: number; title: string } | null;
  stream: { hlsUrl: string; thumbnailUrl: string; expiresAt: string; maxQuality: ApiQuality; resolutions: string[] };
  durationSeconds: number | null; audioTracks: { language: string | null; name: string | null; isDefault: boolean }[];
  subtitles: { languageCode: string; label: string; url: string }[];
  markers: { introStartSeconds: number | null; introEndSeconds: number | null; creditsStartSeconds: number | null };
  resume: { positionSeconds: number } | null; nextEpisode: { id: string; seasonNumber: number; episodeNumber: number; title: string } | null;
  access: { via: "free" | "subscription" | "rental" | "purchase"; planName: string | null; rentalExpiresAt: string | null }; ads: ApiAds;
}
// ── what the viewer keeps: My List, history, resume points, recommendations, ratings (all per profile) ──
export interface ApiListPage<T> { items: T[]; page: number; limit: number; total: number }
export interface ApiWatchlistItem extends ApiCard { addedAt: string }
export interface ApiHistoryItem extends ApiCard { lastWatchedAt: string; completed: boolean }
/** Where to continue. For a finished episode this is the next episode at 0 s. */
export interface ApiResume {
  episodeId: string | null; seasonNumber?: number; episodeNumber?: number; episodeTitle?: string;
  positionSeconds: number; durationSeconds: number | null; progressPercent?: number;
}
export interface ApiContinueItem extends ApiCard { resume: ApiResume | null; lastWatchedAt: string }
export interface ApiRecommendations { basedOn: "history" | "newest"; items: ApiCard[] }
export interface ApiRatingSummary { average: number | null; count: number; distribution: Record<string, number> }
export interface ApiReview { id: string; rating: number; body: string | null; createdAt: string; edited: boolean; author: { name: string; avatar: string | null }; isMine: boolean }
export interface ApiReviewPage extends ApiListPage<ApiReview> { summary: ApiRatingSummary }
export interface ApiMyReview { id: string; rating: number; body: string | null; status: "published" | "hidden"; createdAt: string; updatedAt: string }
export type ReviewReportReason = "spam" | "offensive" | "spoiler" | "other";
export type ProblemReason = "not_playing" | "buffering" | "audio_out_of_sync" | "wrong_subtitles" | "wrong_audio_language" | "poor_quality" | "inappropriate_content" | "wrong_information" | "other";

// ── start-up, pages, help, support, notifications, referral and coins ──
export interface ApiAppConfig {
  maintenance: { enabled: boolean; message: string; endsAt: string | null };
  update: { minVersion: string | null; latestVersion: string | null; storeUrl: string | null; required: boolean; available: boolean } | null;
  /** Free-form: what the server lists (email, phone, WhatsApp…). Shown as it comes. */
  support: Record<string, unknown>; legal: Record<string, unknown>;
  pages: ApiPageRef[]; serverTime: string;
}
export interface ApiPageRef { slug: string; title: string; version: number; updatedAt: string }
export interface ApiPageDoc extends ApiPageRef { body: string; format: "markdown" }
export interface ApiFaqGroup { category: string; items: { id: string; question: string; answer: string }[] }
export type TicketCategory = "playback" | "payment" | "account" | "content" | "device" | "other";
export type TicketStatus = "open" | "in_progress" | "waiting_on_user" | "resolved" | "closed";
export interface ApiTicketMessage { id: string; author: "user" | "staff" | "system"; body: string; createdAt: string; staff: { id?: string; name: string | null } | null }
export interface ApiTicket {
  id: string; number: number; category: TicketCategory; subject: string; status: TicketStatus; priority: "low" | "normal" | "high" | "urgent";
  lastReplyBy: "user" | "staff"; lastMessageAt: string; createdAt: string; resolvedAt: string | null; titleId: string | null; paymentId: string | null;
}
export interface ApiTicketThread extends ApiTicket { messages: ApiTicketMessage[] }
export interface ApiNotification {
  id: string; type: "campaign" | "support" | "account" | "payment" | "content"; title: string; body: string; imageUrl: string | null;
  deepLink: { type: string; value: string } | null; read: boolean; createdAt: string;
}
export interface ApiNotificationPage extends ApiListPage<ApiNotification> { unread: number }
export interface ApiReferral {
  code: string; shareUrl: string; enabled: boolean;
  rules: { referrerCoins: number; refereeCoins: number; qualifyOn: string; rupeesPerCoin: number };
  stats: { invited: number; verified: number; rewarded: number; coinsEarned: number };
  referredBy: { status: string } | null;
}
export interface ApiCoins {
  balance: number; rupeeValue: number; expiringIn30Days: number; page: number; limit: number; total: number;
  items: { id: string; amount: number; kind: string; note: string | null; ref: string | null; expiresAt: string | null; createdAt: string }[];
}

// ── live, downloads, people, ads, device-code sign-in ──
export interface ApiLiveCard {
  id: string; slug: string; title: string; description: string | null; posterUrl: string | null; bannerUrl: string | null;
  creator: { id: string; name: string; logoUrl?: string | null } | null; ageRating: string; access: "free" | "subscription";
  status: "scheduled" | "live" | "ended"; scheduledAt: string; startedAt: string | null; endedAt: string | null;
  onAir?: boolean; hasReplay?: boolean; replaySeconds?: number | null;
}
export interface ApiLiveHome { live: ApiLiveCard[]; upcoming: ApiLiveCard[]; replays: ApiLiveCard[] }
/** Why Watch is not offered, as the event page words it. Anything else is treated as "no reason given". */
export type LiveViewerReason = "not_started" | "ended" | "sign_in" | "subscription_required";
export interface ApiLiveEvent extends ApiLiveCard { viewer?: { reason?: string | null; canWatch?: boolean; reminded?: boolean } | null }
export interface ApiLivePlay { eventId: string; title: string; isLive: boolean; hlsUrl: string; expiresAt: string; startedAt: string | null; durationSeconds: number | null }
export interface ApiDownload {
  id: string; title: { id: string; type: string; title: string; slug: string; posterUrl: string | null };
  episode: { id: string; seasonNumber: number; episodeNumber: number; title: string } | null;
  quality: string; expiresAt: string; isExpired: boolean; deviceId: string; createdAt: string;
}
export interface ApiDownloadLicence extends ApiDownload { downloadUrl: string; downloadUrlExpiresAt: string; fileName: string; audioTracks: unknown[] }
export interface ApiPerson { id: string; name: string; photoUrl: string | null; bio: string | null }
export interface ApiAdsConfig { platform: string; enabled: boolean; reason: "plan_without_ads" | "disabled" | "unknown_platform" | null; config: Record<string, unknown> | null }
export interface DeviceCode { deviceCode: string; userCode: string; verificationUrl: string; verificationUrlComplete: string; expiresIn: number; interval: number }

export type TvStatus = { status: "pending" } | { status: "expired" } | ({ status: "approved" } & AuthResult);
export type PinProof = { currentPin?: string; password?: string; otp?: string };

export function createRealApi(c: RealClient, store?: KeyStore) {
  const open = <T,>(method: string, path: string, body?: unknown, headers?: Record<string, string>) => c.request<T>(method, path, { body, headers, auth: false });
  const authed = <T,>(method: string, path: string, body?: unknown, headers?: Record<string, string>) => c.request<T>(method, path, { body, headers });
  /** Public catalogue read. Signed in: the token goes along, plus the profile in use for its age limit. */
  const read = <T,>(path: string, profileId?: string) => c.request<T>("GET", path, { auth: !!c.getTokens(), headers: profileId ? { "x-profile-id": profileId } : undefined });
  /** A call for one profile. Without a profile the server would answer PROFILE_REQUIRED, so say so without the round trip. */
  const mine = <T,>(method: string, path: string, profileId: string | undefined, body?: unknown) => {
    if (!profileId) return Promise.reject(new ApiClientError(400, "PROFILE_REQUIRED", "Choose who is watching first."));
    return c.request<T>(method, path, { body, headers: { "x-profile-id": profileId } });
  };
  const title = (idOrSlug: string) => `/titles/${encodeURIComponent(idOrSlug)}`;
  const device = (platform: DevicePlatform = "web") => (store ? getDevice(platform, store) : getDevice(platform));
  /** Any call that signs in: send the device, keep the token pair. */
  const signIn = async (path: string, body: object) => {
    const r = await open<AuthResult>("POST", path, { ...body, device: device() });
    if (!r?.accessToken || !r.refreshToken) throw new ApiClientError(200, "api_mismatch", `The server did not return a login on ${path}.`);
    c.setTokens(r);
    return r;
  };

  return {
    // sign-in and sign-up
    otpSend: (email: string) => open<CodeSent>("POST", "/auth/otp/send", { email }),
    otpResend: (email: string) => open<CodeSent>("POST", "/auth/otp/resend", { email }),
    otpVerify: (email: string, otp: string) => signIn("/auth/otp/verify", { email, otp }),
    register: (b: { name: string; email?: string; phone?: string; password: string }) => signIn("/auth/register", b),
    passwordLogin: (b: { email?: string; phone?: string; password: string }) => signIn("/auth/login", b),
    google: (idToken: string) => signIn("/auth/google", { idToken }),
    forgotPassword: (email: string) => open<unknown>("POST", "/auth/password/forgot", { email }),
    verifyResetOtp: (email: string, otp: string) => open<{ resetToken: string; expiresIn: number }>("POST", "/auth/password/verify-otp", { email, otp }),
    resetPassword: (resetToken: string, newPassword: string) => open<{ passwordReset: boolean; signedOutDevices: number }>("POST", "/auth/password/reset", { resetToken, newPassword }),
    recover: (email: string) => open<unknown>("POST", "/auth/recover", { email }),
    recoverVerify: (email: string, otp: string) => signIn("/auth/recover/verify", { email, otp }),
    /** Signs out locally even when the server cannot be reached. */
    logout: async () => {
      try { if (c.getTokens()) await c.request("POST", "/auth/logout", { quiet: true }); } catch { /* the local tokens go either way */ } finally { c.clearTokens(); }
    },

    // web push (Firebase token of this browser)
    registerPushToken: (token: string, profileId?: string) => authed<{ registered: boolean; pushConfigured: boolean }>("PUT", "/me/push-token", { token }, profileId ? { "x-profile-id": profileId } : undefined),
    removePushToken: (profileId?: string) => authed<{ removed: boolean }>("DELETE", "/me/push-token", undefined, profileId ? { "x-profile-id": profileId } : undefined),

    // account
    me: () => authed<ApiUser>("GET", "/me"),
    patchMe: (b: { name?: string; phone?: string; avatarUrl?: string; language?: string; notificationPrefs?: Partial<NotificationPrefs> }) => authed<ApiUser>("PATCH", "/me", b),
    deleteMe: async () => {
      const r = await authed<{ deletionRequestedAt: string; purgeAfter: string }>("DELETE", "/me");
      c.clearTokens();
      return r;
    },
    setPassword: (b: { currentPassword?: string; newPassword: string }) => authed<{ passwordUpdated: boolean; signedOutDevices: number }>("PUT", "/me/password", b),
    emailVerifySend: () => authed<CodeSent>("POST", "/me/email/verify/send"),
    emailVerify: (otp: string) => authed<ApiUser>("POST", "/me/email/verify", { otp }),
    devices: () => authed<ApiDevice[]>("GET", "/me/devices"),
    removeDevice: async (id: string) => {
      const r = await authed<{ loggedOut: boolean; wasCurrentDevice: boolean }>("DELETE", `/me/devices/${encodeURIComponent(id)}`);
      if (r.wasCurrentDevice) c.clearTokens();
      return r;
    },

    // profiles
    profiles: () => authed<ProfileList>("GET", "/profiles"),
    createProfile: (b: ProfileBody) => authed<ApiProfile>("POST", "/profiles", b),
    updateProfile: (id: string, b: ProfileBody) => authed<ApiProfile>("PATCH", `/profiles/${encodeURIComponent(id)}`, b),
    deleteProfile: (id: string, pin?: string) => authed<{ deleted: boolean }>("DELETE", `/profiles/${encodeURIComponent(id)}`, undefined, pin ? { "X-Parental-Pin": pin } : undefined),
    verifyProfilePin: (id: string, pin: string) => authed<{ unlocked: boolean; expiresIn: number }>("POST", `/profiles/${encodeURIComponent(id)}/verify-pin`, { pin }),

    // parental PIN (one per account)
    setPin: (b: { newPin: string } & PinProof) => authed<{ pinSet: boolean; changed: boolean }>("PUT", "/me/pin", b),
    forgotPin: () => authed<unknown>("POST", "/me/pin/forgot"),
    removePin: (b: PinProof) => authed<{ pinRemoved: boolean }>("POST", "/me/pin/remove", b),

    // TV (phone / web side): approve the code shown on the TV
    tvApprove: (code: string) => authed<{ approved: boolean; platform: string; deviceName: string | null }>("POST", "/auth/tv/approve", { code }),

    /** Recommended TV sign-in: show `userCode`, poll `deviceToken` every `interval` seconds until it is approved or expires. */
    deviceCode: () => {
      const { deviceId, platform, deviceName } = device("android_tv");
      return open<DeviceCode>("POST", "/auth/device/code", { device: { deviceId, platform, deviceName } });
    },
    deviceToken: async (deviceCode: string) => {
      const r = await open<TvStatus>("POST", "/auth/device/token", { deviceCode });
      if (r.status === "approved") c.setTokens(r); // tokens are returned only once
      return r;
    },

    // live: public lists (the age limit applies when a profile is sent), the event page, the HLS link and reminders
    live: (profileId?: string) => read<ApiLiveHome>("/live", profileId),
    liveEvent: (idOrSlug: string, profileId?: string) => read<unknown>(`/live/${encodeURIComponent(idOrSlug)}`, profileId),
    livePlay: (idOrSlug: string, profileId: string) => mine<ApiLivePlay>("GET", `/live/${encodeURIComponent(idOrSlug)}/play`, profileId),
    liveRemind: (idOrSlug: string, profileId: string) => mine<{ reminded: boolean }>("POST", `/live/${encodeURIComponent(idOrSlug)}/remind`, profileId),
    liveUnremind: (idOrSlug: string, profileId: string) => mine<{ reminded: boolean }>("DELETE", `/live/${encodeURIComponent(idOrSlug)}/remind`, profileId),

    // downloads: licences and a signed file link. The file itself is only for the native apps to keep.
    downloads: () => authed<ApiDownload[]>("GET", "/me/downloads"),
    startDownload: (b: { titleId: string; episodeId?: string; quality?: "480p" | "720p" | "1080p" }, profileId: string) => mine<ApiDownloadLicence>("POST", "/me/downloads", profileId, b),
    renewDownload: (id: string, profileId: string) => mine<{ id: string; expiresAt: string }>("POST", `/me/downloads/${encodeURIComponent(id)}/renew`, profileId),
    deleteDownload: (id: string) => authed<{ deleted: boolean }>("DELETE", `/me/downloads/${encodeURIComponent(id)}`),

    // people and ads
    person: (id: string, profileId?: string) => read<unknown>(`/people/${encodeURIComponent(id)}`, profileId),
    adsConfig: () => c.request<ApiAdsConfig>("GET", "/ads/config" + qs({ platform: "web" }), { auth: !!c.getTokens() }),

    // catalogue
    home: (page: HomePageName, profileId?: string) => read<ApiHome>(`/home${qs({ page, platform: "web" })}`, profileId),
    title: (idOrSlug: string, profileId?: string) => read<ApiTitle>(title(idOrSlug), profileId),
    episodes: (idOrSlug: string, season: number, profileId?: string) => read<ApiSeason>(`${title(idOrSlug)}/seasons/${season}/episodes`, profileId),
    similar: (idOrSlug: string, profileId?: string) => read<ApiCard[]>(`${title(idOrSlug)}/similar`, profileId),
    trailer: (idOrSlug: string, profileId?: string) => read<ApiTrailer>(`${title(idOrSlug)}/trailer`, profileId),
    browse: (q: CatalogueQuery & { sort?: "newest" | "title" | "release" }, profileId?: string) => read<ApiPage>(`/browse${qs({ ...q })}`, profileId),
    search: (q: Omit<CatalogueQuery, "category"> & { q: string }, profileId?: string) => read<ApiPage>(`/search${qs({ ...q })}`, profileId),
    suggest: (q: string, profileId?: string) => read<ApiSuggestions>(`/search/suggest${qs({ q })}`, profileId),
    categories: () => read<ApiCategory[]>("/categories"),
    genres: () => read<ApiGenre[]>("/genres"),
    contentLanguages: () => read<ApiLanguage[]>("/languages?type=content"),

    // My List, history, resume points and recommendations: all need the profile in use (PROFILE_REQUIRED without it)
    watchlist: (page: number, limit: number, profileId?: string) => mine<ApiListPage<ApiWatchlistItem>>("GET", `/me/watchlist${qs({ page, limit })}`, profileId),
    addToWatchlist: (titleId: string, profileId?: string) => mine<{ inWatchlist: boolean }>("PUT", `/me/watchlist/${encodeURIComponent(titleId)}`, profileId),
    removeFromWatchlist: (titleId: string, profileId?: string) => mine<{ inWatchlist: boolean }>("DELETE", `/me/watchlist/${encodeURIComponent(titleId)}`, profileId),
    continueWatching: (limit: number, profileId?: string) => mine<ApiContinueItem[]>("GET", `/me/continue-watching${qs({ limit })}`, profileId),
    history: (page: number, limit: number, profileId?: string) => mine<ApiListPage<ApiHistoryItem>>("GET", `/me/history${qs({ page, limit })}`, profileId),
    removeFromHistory: (titleId: string, profileId?: string) => mine<{ removed: boolean }>("DELETE", `/me/history/${encodeURIComponent(titleId)}`, profileId),
    recommendations: (limit: number, profileId?: string) => mine<ApiRecommendations>("GET", `/me/recommendations${qs({ limit })}`, profileId),

    // ratings, reviews and reports. Reading is public; `isMine` is filled when the call carries the login and the profile.
    reviews: (idOrSlug: string, q: { sort?: "recent" | "highest" | "lowest"; withText?: boolean; page?: number; limit?: number }, profileId?: string) =>
      read<ApiReviewPage>(`${title(idOrSlug)}/reviews${qs({ ...q, withText: q.withText === undefined ? undefined : String(q.withText) })}`, profileId),
    putReview: (idOrSlug: string, b: { rating: number; body?: string | null }, profileId?: string) =>
      mine<{ review: ApiMyReview; summary: ApiRatingSummary }>("PUT", `${title(idOrSlug)}/review`, profileId, b),
    deleteReview: (idOrSlug: string, profileId?: string) => mine<{ deleted: boolean; summary: ApiRatingSummary }>("DELETE", `${title(idOrSlug)}/review`, profileId),
    reportReview: (id: string, b: { reason: ReviewReportReason; note?: string }) => authed<{ reported: boolean }>("POST", `/reviews/${encodeURIComponent(id)}/report`, b),
    reportProblem: (b: { titleId: string; episodeId?: string; reason: ProblemReason; message?: string }) => authed<{ id: string; received: boolean }>("POST", "/reports", b),

    // start-up and content pages (no login)
    appConfig: (version: string) => open<ApiAppConfig>("GET", `/app/config${qs({ platform: "web", version })}`),
    pages: () => open<ApiPageRef[]>("GET", "/pages"),
    page: (slug: string) => open<ApiPageDoc>("GET", `/pages/${encodeURIComponent(slug)}`),
    faqs: (q?: string) => open<ApiFaqGroup[]>("GET", `/faqs${qs({ q: q?.trim().slice(0, 100) })}`),

    // support requests
    tickets: (page = 1, limit = 20, status?: "open" | "closed") => authed<ApiListPage<ApiTicket>>("GET", `/support/tickets${qs({ status, page, limit })}`),
    ticket: (id: string) => authed<ApiTicketThread>("GET", `/support/tickets/${encodeURIComponent(id)}`),
    createTicket: (b: { category: TicketCategory; subject: string; message: string; titleId?: string; paymentId?: string }) => authed<ApiTicketThread>("POST", "/support/tickets", b),
    replyTicket: (id: string, message: string) => authed<ApiTicketThread>("POST", `/support/tickets/${encodeURIComponent(id)}/messages`, { message }),
    closeTicket: (id: string) => authed<ApiTicketThread>("POST", `/support/tickets/${encodeURIComponent(id)}/close`),

    // in-app inbox
    notifications: (page = 1, limit = 20) => authed<ApiNotificationPage>("GET", `/me/notifications${qs({ page, limit })}`),
    markNotificationRead: (id: string) => authed<{ read: boolean }>("POST", `/me/notifications/${encodeURIComponent(id)}/read`),
    markAllNotificationsRead: () => authed<{ marked: number }>("POST", "/me/notifications/read-all"),

    // referral code and coins
    referral: () => authed<ApiReferral>("GET", "/me/referral"),
    applyReferral: (code: string) => authed<{ applied: boolean; status: string; refereeCoins: number; qualifyOn: string }>("POST", "/me/referral/apply", { code }),
    coins: (page = 1, limit = 20) => authed<ApiCoins>("GET", `/me/coins${qs({ page, limit })}`),

    // plans and what the viewer owns
    plans: () => open<ApiPlan[]>("GET", "/plans"),
    payInfo: (code: string) => open<ApiPayInfo>("GET", `/pay/${encodeURIComponent(code)}`),
    payCheckout: (code: string, b: ApiPayCheckoutBody) => open<ApiCheckout>("POST", `/pay/${encodeURIComponent(code)}/checkout`, b),
    payVerify: (code: string, b: ApiVerifyBody) => open<ApiPayment>("POST", `/pay/${encodeURIComponent(code)}/verify`, b),
    entitlements: () => authed<ApiEntitlements>("GET", "/me/entitlements"),
    validateCoupon: (code: string, planId: string) => authed<ApiCouponQuote>("POST", "/coupons/validate", { code, planId }),

    // checkout: create the order, open Razorpay with it, then verify what Razorpay returns
    checkoutSubscription: (b: { planId: string; couponCode?: string; autoRenew?: boolean; useCoins?: boolean }) => authed<ApiCheckout>("POST", "/checkout/subscription", b),
    checkoutRent: (titleId: string, useCoins?: boolean) => authed<ApiCheckout>("POST", "/checkout/rent", { titleId, ...(useCoins ? { useCoins: true } : {}) }),
    checkoutBuy: (titleId: string, useCoins?: boolean) => authed<ApiCheckout>("POST", "/checkout/buy", { titleId, ...(useCoins ? { useCoins: true } : {}) }),
    verifyPayment: (b: ApiVerifyBody) => authed<ApiPayment>("POST", "/checkout/verify", b),
    planChangePreview: (planId: string, autoRenew: boolean) => authed<ApiPlanChange>("GET", `/subscriptions/change/preview${qs({ planId, autoRenew: String(autoRenew) })}`),
    changePlan: (b: { planId: string; autoRenew?: boolean }) => authed<ApiCheckout>("POST", "/subscriptions/change", b),

    // billing
    billing: (page = 1, limit = 20) => authed<ApiBillingPage>("GET", `/me/billing${qs({ page, limit })}`),
    invoice: async (id: string) => toInvoiceFile(await c.request<Blob | string>("GET", `/me/billing/${encodeURIComponent(id)}/invoice`, { blob: true })),
    autopay: () => authed<ApiAutopay | null>("GET", "/me/autopay"),
    cancelAutopay: () => authed<ApiAutopay>("POST", "/me/autopay/cancel"),

    // playback: the server decides who may watch. A profile is required.
    playTitle: (idOrSlug: string, profileId: string) => c.request<ApiPlay>("GET", `${title(idOrSlug)}/play`, { headers: { "x-profile-id": profileId } }),
    playEpisode: (id: string, profileId: string) => c.request<ApiPlay>("GET", `/episodes/${encodeURIComponent(id)}/play`, { headers: { "x-profile-id": profileId } }),
    heartbeat: (sessionId: string) => authed<{ active: true; nextHeartbeatSeconds: number }>("POST", `/playback/sessions/${encodeURIComponent(sessionId)}/heartbeat`),
    stopSession: (sessionId: string, keepalive = false) => c.request<{ stopped: true }>("DELETE", `/playback/sessions/${encodeURIComponent(sessionId)}`, { keepalive, quiet: true }),
    stopDevicePlayback: (deviceId: string) => authed<unknown>("DELETE", `/playback/devices/${encodeURIComponent(deviceId)}`),
    saveProgress: (b: { titleId: string; episodeId?: string; positionSeconds: number; durationSeconds: number }, profileId: string, keepalive = false) =>
      c.request<{ saved: true; completed: boolean }>("PUT", "/me/progress", { body: b, headers: { "x-profile-id": profileId }, keepalive, quiet: true }),

    // public
    languages: async () => {
      const r = await open<ApiLanguage[]>("GET", "/languages");
      if (!Array.isArray(r)) throw new ApiClientError(200, "api_mismatch", "GET /languages did not return a list.");
      return r;
    },
  };
}
export type RealApi = ReturnType<typeof createRealApi>;

/** A dead session sends the viewer to /login, keeping where they were. The TV screen just starts over. */
function goToLogin(code: string) {
  if (typeof window === "undefined") return;
  const { pathname, search } = window.location;
  if (pathname.startsWith("/tv")) { window.location.reload(); return; }
  if (["/login", "/signup", "/recover"].includes(pathname)) return;
  // A full load on purpose: it also throws away everything the old session had cached.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`/login?next=${encodeURIComponent(pathname + search)}&reason=${code}`);
}

export const realClient = createRealClient({ baseUrl: API_BASE_URL, onSessionEnd: goToLogin });
export const realApi = createRealApi(realClient);
