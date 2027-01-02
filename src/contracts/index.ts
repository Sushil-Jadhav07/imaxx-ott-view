/**
 * Shared types and Zod schemas for the IMAXX TV demo.
 * These are LOCAL demo contracts. They are not the future IMAXX backend API.
 */
import { z } from "zod";

/* ───────────── primitives ───────────── */
export type Id = string;
export type Iso = string;
export const AGE_RATINGS = [0, 7, 13, 16, 18] as const;
export const ageLabel = (age: number) => (age === 0 ? "U" : `${age}+`);
export const LANGUAGES = ["Hindi", "English", "Tamil", "Telugu", "Bengali", "Marathi"] as const;
export const GENRES = [
  "Drama", "Thriller", "Sci-Fi", "Romance", "Action", "Comedy", "Horror", "Animation", "Music", "Documentary", "Crime", "Family",
] as const;
export const QUALITIES = ["360p", "480p", "720p", "1080p"] as const;
export type Quality = (typeof QUALITIES)[number];

/* ───────────── catalog ───────────── */
export type TitleType = "movie" | "series";
export type TitleStatus = "draft" | "submitted" | "scheduled" | "published" | "unpublished" | "rejected";
export type AccessType = "free" | "subscription" | "rent_buy";

export interface CastMember { name: string; role: string; photo?: string; /** Real catalogue only: opens /people/{personId}. */ personId?: string }
export interface Title {
  id: Id;
  type: TitleType;
  name: string;
  tagline: string;
  synopsis: string;
  year: number;
  runtimeMin: number;
  ageRating: number;
  genres: string[];
  language: string;
  audioLanguages: string[];
  subtitleLanguages: string[];
  cast: CastMember[];
  director: string;
  /** Real catalogue only: the director credits as people, so each can open its page. */
  directors?: CastMember[];
  /** Real catalogue only: the rest of the crew (writer, producer, …), content warnings, spoken languages and the resolutions a viewer can stream. */
  crew?: (CastMember & { job: string })[];
  contentWarnings?: string[];
  spokenLanguages?: string[];
  resolutions?: string[];
  creatorId?: Id;
  kids: boolean;
  access: AccessType;
  rentPrice?: number;
  buyPrice?: number;
  rentHours: number;
  downloadable: boolean;
  status: TitleStatus;
  publishAt?: Iso;
  releaseDate?: Iso;
  comingSoon: boolean;
  poster: string;
  backdrop: string;
  artHue: number;
  artStyle: ArtStyle;
  trailerMediaId?: Id;
  mediaId?: Id;
  introStartSec?: number;
  introEndSec?: number;
  aspectRatios: string[];
  audioTypes: string[];
  tags: string[];
  featured?: boolean;
  top10Rank?: number;
  popularity: number;
  moderation?: { by: string; reason: string; at: Iso };
  createdAt: Iso;
  updatedAt: Iso;
}
export type ArtStyle = "rain" | "city" | "desert" | "sea" | "abstract" | "kids" | "noir";

export interface Episode {
  id: Id;
  titleId: Id;
  season: number;
  number: number;
  name: string;
  synopsis: string;
  durationMin: number;
  /** Real catalogue only; the demo shows the series backdrop. */
  thumbnail?: string;
  mediaId?: Id;
  introStartSec?: number;
  introEndSec?: number;
  status: "draft" | "published";
}

export interface Rendition { label: Quality; height: number; url: string; bytes: number }
export interface AudioTrack { id: string; label: string; lang: string }
export interface SubtitleTrack {
  id: Id;
  mediaId: Id;
  lang: string;
  label: string;
  cues: { start: number; end: number; text: string }[];
  status: "draft" | "approved";
  ai: boolean;
  generatedAt?: Iso;
  approvedBy?: string;
}
export interface MediaAsset {
  id: Id;
  name: string;
  kind: "video" | "image";
  renditions: Rendition[];
  audioTracks: AudioTrack[];
  durationSec: number;
  aspectRatio: string;
  validation: { status: "valid" | "invalid" | "pending"; messages: string[] };
  transcoding: { status: "ready" | "simulated_queue" | "simulated_processing" | "none"; note: string };
  source: "sample" | "upload" | "url";
  uploadedBy?: string;
  createdAt: Iso;
}

export interface TitleCard {
  id: Id; type: TitleType; name: string; year: number; ageRating: number; genres: string[]; language: string;
  poster: string; backdrop: string; kids: boolean; access: AccessType; comingSoon: boolean; releaseDate?: Iso;
  rating: number; top10Rank?: number; tagline: string; runtimeMin: number; /** Series only, set on catalogue lists. */ seasons?: number; /** Series only, real API. */ episodes?: number; progressPct?: number; episodeLabel?: string; inWatchlist?: boolean;
  reminder?: boolean;
  /** Real API only: the title's logo image (transparent), and its 16:9 thumbnail (`backdrop` is the banner, else the thumbnail). */ logo?: string; thumbnail?: string;
  /** Real API only: average star rating (null until someone rates) and how many ratings. */ avgRating?: number | null; ratingTotal?: number;
}

/* ───────────── users, profiles, sessions ───────────── */
export interface User {
  id: Id; email: string; name: string; phone?: string; status: "pending" | "active" | "suspended" | "deleted";
  verified: boolean; language: string; google?: boolean; referralCode: string; referredBy?: Id;
  notifications: { email: boolean; push: boolean; whatsapp: boolean; releases: boolean; renewals: boolean };
  whatsappPhone?: string; downloads: { quality: Quality; wifiOnly: boolean }; dataSaver: boolean;
  purchasePinRequired: boolean; createdAt: Iso; lastSeenAt?: Iso; demo?: boolean;
}
export interface Profile {
  id: Id; userId: Id; name: string; color: string; kids: boolean; maxAge: number; pin?: string; pinLocked: boolean;
  blockedTitleIds: Id[]; dailyLimitMin?: number; language: string; interests: string[]; createdAt: Iso;
}
export interface Device { id: Id; userId: Id; name: string; kind: "web" | "tv" | "mobile"; createdAt: Iso; lastActive: Iso; current?: boolean; blocked?: boolean }

export interface Session {
  token: string; userId: Id; profileId?: Id; deviceId: Id; kind: "web" | "tv"; createdAt: Iso;
  pinGrants: Partial<Record<"profile" | "title" | "purchase", number>>;
}
export interface PlaybackSession {
  id: Id; userId: Id; profileId: Id; deviceId: Id; titleId: Id; episodeId?: Id; startedAt: Iso; lastBeat: number; endedAt?: Iso; endReason?: string; demoHold?: boolean; deviceName?: string;
}
export interface Progress {
  id: Id; profileId: Id; titleId: Id; episodeId?: Id; positionSec: number; durationSec: number; updatedAt: Iso; completed: boolean;
}

/* ───────────── billing ───────────── */
export type PlanPeriod = "monthly" | "quarterly" | "yearly";
export interface Plan {
  id: Id; name: string; period: PlanPeriod; price: number; introPrice?: number; introCycles: number; trialDays: number;
  screens: number; devices: number; maxQuality: Quality; downloads: boolean; tier: number; features: string[]; active: boolean;
}
export interface Coupon {
  code: string; kind: "percent" | "flat"; value: number; appliesTo: "plan" | "rent" | "buy" | "all"; maxUses: number; uses: number;
  expiresAt?: Iso; active: boolean; description: string; usedBy: Id[];
}
export interface Subscription {
  id: Id; userId: Id; planId: Id; status: "trialing" | "active" | "cancelled" | "past_due" | "expired";
  startedAt: Iso; renewsAt: Iso; trialEndsAt?: Iso; pendingPlanId?: Id; cyclesPaid: number;
  mandate: { status: "none" | "active" | "paused" | "cancelled"; method: string; consentedAt?: Iso };
  lastFailure?: { at: Iso; reason: string }; cancelledAt?: Iso;
}
export interface Entitlement {
  id: Id; userId: Id; titleId: Id; kind: "rent" | "buy"; grantedAt: Iso; expiresAt?: Iso; checkoutId: Id;
}
export interface Checkout {
  id: Id; userId: Id; profileId?: Id; kind: "plan" | "rent" | "buy"; targetId: Id; targetName: string;
  listAmount: number; discount: number; amount: number; couponCode?: string; trial: boolean; intro: boolean;
  change: "new" | "upgrade" | "downgrade" | "renew";
  status: "created" | "processing" | "succeeded" | "failed"; attempts: number; failureReason?: string;
  createdAt: Iso; updatedAt: Iso; transactionId?: Id; entitlementId?: Id; autopayConsent: boolean; rewardCoinsUsed?: number;
}
export interface Transaction {
  id: Id; userId: Id; checkoutId?: Id; kind: "plan" | "rent" | "buy" | "renewal" | "refund"; targetName: string; amount: number;
  status: "succeeded" | "failed" | "refunded"; invoiceNo: string; createdAt: Iso; refundedAt?: Iso; refundReason?: string; note?: string;
}

/* ───────────── rewards & referrals ───────────── */
export type RewardKind = "signup" | "checkin" | "watch" | "profile" | "streak" | "referral" | "milestone" | "redeem" | "expiry" | "admin";
export interface LedgerEntry {
  id: Id; userId: Id; kind: RewardKind; coins: number; label: string; dedupeKey: string; createdAt: Iso; expiresAt?: Iso; flagged?: boolean;
}
export interface RewardConfig {
  signup: number; checkin: number; watchPer30Min: number; profileComplete: number; streak7Bonus: number; dailyCap: number;
  expiryDays: number; coinValueInr: number;
  redemptions: { id: string; label: string; cost: number; kind: "coupon" | "rental" | "premium_days"; value: number; description: string }[];
}
export interface ReferralConfig {
  qualifyOn: "verified" | "plan"; referrerCoins: number; inviteeCoins: number; milestones: { count: number; bonus: number }[];
}
export interface Referral {
  id: Id; referrerId: Id; inviteeId: Id; inviteeName: string; code: string; status: "signed_up" | "verified" | "qualified"; createdAt: Iso; qualifiedAt?: Iso;
}

/* ───────────── community, support, notifications ───────────── */
export interface Review {
  id: Id; titleId: Id; userId: Id; author: string; rating: number; body: string; status: "visible" | "hidden" | "pending"; createdAt: Iso;
  moderation?: { by: string; reason: string; at: Iso };
  /** Real catalogue only: this review is the viewer's own, and it was edited after posting. */
  isMine?: boolean; edited?: boolean;
}
/** Real catalogue only: the title's star average, as the reviews endpoint reports it. */
export interface RatingSummary { average: number | null; count: number; distribution: Record<string, number> }
export interface Report {
  id: Id; targetKind: "title" | "review"; targetId: Id; userId: Id; reason: string; details: string; status: "open" | "actioned" | "dismissed";
  createdAt: Iso; handledBy?: string; handleReason?: string; handledAt?: Iso;
}
export interface TicketMessage { id: Id; from: "user" | "staff" | "bot"; author: string; body: string; at: Iso }
export interface Ticket {
  id: Id; userId: Id; subject: string; category: "login" | "payments" | "playback" | "other"; status: "open" | "pending" | "resolved" | "closed";
  priority: "low" | "normal" | "high"; messages: TicketMessage[]; createdAt: Iso; updatedAt: Iso; assignee?: string;
}
export interface Notification {
  id: Id; userId: Id; kind: "reminder" | "renewal" | "failure" | "release" | "reward" | "support" | "system"; title: string; body: string;
  createdAt: Iso; read: boolean; simulated: boolean; channel: "in_app" | "whatsapp";
}
export interface Reminder { id: Id; userId: Id; titleId: Id; createdAt: Iso }

/* ───────────── creators, live, reels ───────────── */
export interface Creator {
  id: Id; name: string; status: "pending" | "approved" | "suspended"; bio: string; joinedAt: Iso; color: string;
}
export interface LiveEvent {
  id: Id; title: string; description: string; creatorId: Id; status: "scheduled" | "live" | "offline" | "ended"; scheduledAt: Iso;
  startedAt?: Iso; endedAt?: Iso; poster: string; mediaId: Id; peakViewers: number; ageRating: number;
}
export interface Reel { id: Id; titleId: Id; caption: string; creatorId?: Id; mediaUrl: string; poster: string; likes: number; status: "published" | "hidden"; hue: number }

/* ───────────── home page configuration (read by the Viewer) ───────────── */
export interface Banner {
  id: Id; kind: "hero" | "promo"; titleId?: Id; headline: string; subtitle: string; ctaLabel: string; ctaHref: string; image: string; artHue: number;
  artStyle: ArtStyle; order: number; active: boolean;
}
export interface HomeRow {
  id: Id; kind: "continue" | "recommended" | "trending" | "new" | "top10" | "upcoming" | "category" | "banner" | "genres";
  title: string; genre?: string; order: number; visible: boolean;
}
export interface HomeConfig {
  discover: { featureTitleId: Id; featureLabel: string; shortcuts: { kind: "new" | "top10"; label: string; sub: string }[] };
  rows: HomeRow[];
}
/** Raised by the rewards rules when activity looks abnormal; a backend or review tool can pick it up later. */
export interface SuspiciousFlag {
  id: Id; userId: Id; userName: string; reason: string; coins: number; at: Iso; status: "open" | "cleared" | "revoked"; handledBy?: string;
}

/* ───────────── API envelopes ───────────── */
export interface ApiErrorBody { error: { code: string; message: string; details?: unknown } }
export interface Paged<T> { items: T[]; total: number; page: number; pageSize: number }

/* ───────────── access / playback ───────────── */
export type AccessAction = "play" | "resume" | "subscribe" | "rent" | "buy" | "login" | "pin" | "blocked" | "unavailable" | "limit";
export interface AccessDecision {
  allowed: boolean;
  action: AccessAction;
  reason?: string;
  code?: string;
  entitlement?: { kind: "free" | "subscription" | "rent" | "buy"; expiresAt?: Iso };
  needsPin?: "profile" | "title";
  rentCountdownMs?: number;
}
export interface PlaybackSource {
  sessionId: Id;
  title: { id: Id; name: string; type: TitleType; backdrop: string };
  episode?: { id: Id; name: string; season: number; number: number };
  renditions: Rendition[];
  unavailableQualities: Quality[];
  audioTracks: AudioTrack[];
  subtitles: { id: Id; lang: string; label: string; url: string; ai: boolean }[];
  introStartSec?: number;
  introEndSec?: number;
  resumeSec: number;
  durationSec: number;
  next?: { titleId: Id; episodeId: Id; name: string; label: string };
  maxQuality: Quality;
  expiresAt?: Iso;
  watchedTodaySec: number;
  dailyLimitSec?: number;
  /** Real catalogue only: the stream is one signed HLS playlist (the renditions above only name the qualities on offer). */
  /** A live event or its replay: no playback session or resume point; `isLive` hides the seek bar. */
  live?: { isLive: boolean };
  hls?: { url: string; expiresAt: string; heartbeatSeconds: number; ads: { enabled: boolean; reason: string | null; config: Record<string, unknown> | null } };
}

/* ───────────── input schemas (forms + server validation) ───────────── */
const email = z.string().trim().toLowerCase().email("Enter a valid email address");
export const SignupInput = z.object({
  name: z.string().trim().min(2, "Enter your name"), email, password: z.string().min(8, "Use at least 8 characters"),
  referralCode: z.string().trim().optional(),
});
export const LoginInput = z.object({ email, password: z.string().min(1, "Enter your password") });
export const OtpInput = z.object({ challengeId: z.string(), code: z.string().trim().length(6, "Enter the 6-digit code") });
export const ProfileInput = z.object({
  name: z.string().trim().min(1, "Enter a name").max(24), kids: z.boolean().default(false), maxAge: z.number().int().min(0).max(18).default(18),
  color: z.string().default("#FFB33C"), language: z.string().default("English"), pin: z.string().regex(/^\d{4}$/, "PIN must be 4 digits").optional().or(z.literal("")),
  pinLocked: z.boolean().default(false), dailyLimitMin: z.number().int().min(0).max(720).nullable().optional(), blockedTitleIds: z.array(z.string()).optional(),
  interests: z.array(z.string()).optional(),
});
export const ReviewInput = z.object({ titleId: z.string(), rating: z.number().int().min(1).max(5), body: z.string().trim().min(3, "Write at least a few words").max(600) });
export const ReportInput = z.object({
  targetKind: z.enum(["title", "review"]), targetId: z.string(), reason: z.string().min(1, "Choose a reason"), details: z.string().max(500).default(""),
});
export const TicketInput = z.object({
  subject: z.string().trim().min(4, "Add a short subject"), category: z.enum(["login", "payments", "playback", "other"]), body: z.string().trim().min(5, "Describe the problem"),
});
export const CheckoutInput = z.object({
  kind: z.enum(["plan", "rent", "buy"]), targetId: z.string(), couponCode: z.string().trim().optional(), autopay: z.boolean().optional(), useCoins: z.number().int().min(0).optional(),
});
export type SignupInput = z.infer<typeof SignupInput>;
export type LoginInput = z.infer<typeof LoginInput>;
export type ProfileInput = z.infer<typeof ProfileInput>;
export type ReviewInput = z.infer<typeof ReviewInput>;
export type ReportInput = z.infer<typeof ReportInput>;
export type TicketInput = z.infer<typeof TicketInput>;
export type CheckoutInput = z.infer<typeof CheckoutInput>;

/* ───────────── composite response shapes ───────────── */
export interface Me {
  user: User; profiles: Profile[]; activeProfileId?: Id; deviceId: Id; kind: "web" | "tv";
  plan?: Plan; subscription?: Subscription; unreadNotifications: number; pinGrants: Session["pinGrants"]; deviceBlocked?: boolean;
}
export interface HomePayload {
  hero: (Banner & { title?: TitleCard })[];
  promos: Banner[];
  discover: { feature?: TitleCard; featureLabel: string; shortcuts: { kind: "new" | "top10"; label: string; sub: string; covers: string[] }[] };
  genres: string[];
  rows: { id: Id; kind: HomeRow["kind"]; title: string; genre?: string; items: TitleCard[]; link?: string; /** Real API: the shape the admin chose for the row ("poster", "landscape", "numbered"). */ cardStyle?: string }[];
}
export interface TitleDetail {
  title: Title & { rating: number; ratingCount: number };
  card: TitleCard;
  episodes: Episode[];
  similar: TitleCard[];
  access: AccessDecision;
  inWatchlist: boolean;
  reminder: boolean;
  progress?: Progress;
  nextUp?: { episodeId?: Id; label: string };
  myReview?: Review;
  rent?: { price?: number; hours: number };
  trailer?: { url?: string };
  /** Real catalogue only: a trailer can be asked for with getTrailer. */
  hasTrailer?: boolean;
  /** Real catalogue only: how the title is sold, as the API lists it (free, subscription, rent, buy). */
  accessTypes?: string[];
  plans: { cheapest?: Plan };
}
export interface BillingOverview {
  subscription?: Subscription; plan?: Plan; plans: Plan[]; entitlements: (Entitlement & { titleName: string; poster: string; active: boolean })[];
  transactions: Transaction[]; notifications: Notification[]; coinBalance: number;
}
export interface RewardsOverview {
  balance: number; ledger: LedgerEntry[]; expiring: { coins: number; at?: Iso }; streak: number; checkedInToday: boolean; badges: { id: string; label: string; earned: boolean; hint: string }[];
  earnedToday: number; dailyCap: number; config: RewardConfig; coinValueInr: number;
}
export interface ReferralOverview {
  code: string; link: string; config: ReferralConfig; referrals: Referral[]; earned: number; qualified: number; nextMilestone?: { count: number; bonus: number };
}
export interface Rendered<T> { data: T }
