/**
 * Typed calls to the real IMAXX API. Account endpoints are from docs/api/USER_API.md, catalogue endpoints from the
 * API's OpenAPI document (/docs). Do not add anything they do not list.
 */
import { API_BASE_URL } from "../lib/flags";
import { ApiClientError, qs } from "./core";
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
export interface ApiLanguage { code: string; name: string; nativeName?: string }

// ── catalogue (public: a Bearer token is sent when there is one, never required) ──
export type HomePageName = "home" | "movies" | "series" | "kids";
export interface ApiCard {
  id: string; type: "movie" | "series"; title: string; slug: string; shortSynopsis: string | null; ageRating: AgeRating;
  releaseYear: number | null; accessTypes: string[]; posterUrl: string | null; thumbnailUrl: string | null; bannerUrl: string | null; logoUrl: string | null;
  /** Sent by the server on cards but not in the OpenAPI schema; used only for the Coming Soon date. */
  publishAt?: string | null;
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
export interface TvCode { code: string; pollToken: string; qrPayload: string; expiresIn: number; pollInterval: number }
export type TvStatus = { status: "pending" } | { status: "expired" } | ({ status: "approved" } & AuthResult);
export type PinProof = { currentPin?: string; password?: string; otp?: string };

export function createRealApi(c: RealClient, store?: KeyStore) {
  const open = <T,>(method: string, path: string, body?: unknown, headers?: Record<string, string>) => c.request<T>(method, path, { body, headers, auth: false });
  const authed = <T,>(method: string, path: string, body?: unknown, headers?: Record<string, string>) => c.request<T>(method, path, { body, headers });
  /** Public catalogue read. Signed in: the token goes along, plus the profile in use for its age limit. */
  const read = <T,>(path: string, profileId?: string) => c.request<T>("GET", path, { auth: !!c.getTokens(), headers: profileId ? { "x-profile-id": profileId } : undefined });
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

    // TV
    tvCode: () => {
      const { deviceId, platform, deviceName } = device("android_tv");
      return open<TvCode>("POST", "/auth/tv/code", { device: { deviceId, platform, deviceName } });
    },
    tvStatus: async (code: string, pollToken: string) => {
      const r = await open<TvStatus>("GET", `/auth/tv/code/${encodeURIComponent(code)}/status`, undefined, { "X-Poll-Token": pollToken });
      if (r.status === "approved") c.setTokens(r); // tokens are returned only once
      return r;
    },
    tvApprove: (code: string) => authed<{ approved: boolean; platform: string; deviceName: string | null }>("POST", "/auth/tv/approve", { code }),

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
