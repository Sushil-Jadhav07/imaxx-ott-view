/** Maps real API shapes onto the shapes the existing screens already use (`Me`, `Profile`, `Device`, the catalogue). */
import { QUALITIES, type AccessType, type Device, type Episode, type HomePayload, type Me, type PlaybackSource, type Profile, type ProfileInput, type Quality, type TitleCard, type TitleDetail, type User } from "../contracts";
import type { AgeRating, ApiCard, ApiDevice, ApiHome, ApiPlay, ApiProfile, ApiSeason, ApiTitle, ApiUser, ProfileBody, ProfileList } from "./real";

const QRANK: Record<Quality, number> = { "360p": 1, "480p": 2, "720p": 3, "1080p": 4 };

/** avatar_01 … avatar_12, in order. The first six are the colours the demo already used. */
export const AVATAR_COLORS = ["#FFB33C", "#3CC7FF", "#7DD87F", "#FF7A8A", "#B28CFF", "#FF9F5A", "#F2D14E", "#4FD1C5", "#F687B3", "#90CDF4", "#B7E36B", "#D9B38C"];

export const avatarColor = (avatar: string | null | undefined) => {
  const n = Number(/^avatar_(\d+)$/.exec(avatar ?? "")?.[1] ?? 1);
  return AVATAR_COLORS[(Math.max(1, n) - 1) % AVATAR_COLORS.length];
};
export const colorAvatar = (color: string) => `avatar_${String(Math.max(0, AVATAR_COLORS.indexOf(color)) + 1).padStart(2, "0")}`;

const AGE_BY_RATING: Record<AgeRating, number> = { U: 0, UA7: 7, UA13: 13, UA16: 16, A: 18 };
export const ratingToAge = (r: AgeRating, kids: boolean) => AGE_BY_RATING[r] ?? (kids ? 7 : 18);
export const ageToRating = (age: number): AgeRating => (age <= 0 ? "U" : age <= 7 ? "UA7" : age <= 13 ? "UA13" : age <= 16 ? "UA16" : "A");

export const toProfile = (p: ApiProfile, userId: string): Profile => ({
  id: p.id, userId, name: p.name, color: avatarColor(p.avatar), kids: p.isKids, maxAge: ratingToAge(p.maxAgeRating, p.isKids), pinLocked: p.isLocked,
  blockedTitleIds: [], language: p.language, interests: [], createdAt: p.createdAt,
});

export const toUser = (u: ApiUser): User => ({
  id: u.id, email: u.email ?? "", name: u.name, phone: u.phone ?? undefined, status: "active", verified: u.emailVerified, language: u.language,
  google: u.googleLinked, referralCode: "", notifications: { email: u.notificationPrefs.email, push: u.notificationPrefs.push, releases: u.notificationPrefs.newReleases, renewals: false, whatsapp: false },
  downloads: { quality: "720p", wifiOnly: true }, dataSaver: false, purchasePinRequired: false, createdAt: u.createdAt,
});

/** What the real screens need and the old `Me` shape has no room for. */
export interface RealMeExtra extends ProfileList { user: ApiUser }

export function toMe(user: ApiUser, list: ProfileList, storedProfileId: string | null | undefined, deviceId: string): Me & { real: RealMeExtra } {
  const active = list.profiles.find((p) => p.id === storedProfileId);
  return {
    user: toUser(user), profiles: list.profiles.map((p) => toProfile(p, user.id)),
    // A profile that needs the PIN again is not "active": the picker will ask for it.
    activeProfileId: active && !active.requiresPin ? active.id : undefined,
    deviceId, kind: "web", unreadNotifications: 0, pinGrants: {}, deviceBlocked: false,
    real: { ...list, user },
  };
}

/** Form values (demo-shaped) → request body. Only fields that are present are sent. */
export function toProfileBody(b: Partial<ProfileInput>): ProfileBody {
  const out: ProfileBody = {};
  if (b.name !== undefined) out.name = b.name;
  if (b.color !== undefined) out.avatar = colorAvatar(b.color);
  if (b.kids !== undefined) out.isKids = b.kids;
  if (b.maxAge !== undefined) out.maxAgeRating = ageToRating(b.maxAge);
  if (b.language !== undefined) out.language = b.language;
  if (b.pinLocked !== undefined) out.isLocked = b.pinLocked;
  if (b.pin) out.pin = b.pin;
  return out;
}

/* ───────────── catalogue ───────────── */
// Cards may carry genres, language, runtime and rating (added 29 Dec); older answers do not, and then those stay empty/0 and the screens leave them out.
const toAccess = (types: string[]): AccessType => (types.includes("free") ? "free" : types.includes("subscription") || !types.length ? "subscription" : "rent_buy");
const minutes = (seconds: number | null) => (seconds ? Math.max(1, Math.round(seconds / 60)) : 0);

/** Movies only: `runtimeMinutes`, else the length in seconds. A series has no single runtime. */
const cardRuntime = (c: ApiCard) => (c.type !== "movie" ? 0 : typeof c.runtimeMinutes === "number" && c.runtimeMinutes > 0 ? Math.round(c.runtimeMinutes) : minutes(c.durationSeconds ?? null));

export const toCard = (c: ApiCard, comingSoon = false): TitleCard => ({
  id: c.id, type: c.type, name: c.title, year: c.releaseYear ?? 0, ageRating: ratingToAge(c.ageRating, false),
  genres: (c.genres ?? []).map((g) => g.name).filter(Boolean), language: c.language?.name ?? "",
  avgRating: typeof c.rating?.average === "number" ? c.rating.average : null, ratingTotal: c.rating?.count ?? 0,
  poster: c.posterUrl ?? "", backdrop: c.bannerUrl ?? c.thumbnailUrl ?? "", logo: c.logoUrl ?? undefined, thumbnail: c.thumbnailUrl ?? undefined, kids: false, access: toAccess(c.accessTypes),
  comingSoon, releaseDate: comingSoon ? c.publishAt ?? undefined : undefined, rating: 0, tagline: c.shortSynopsis ?? "", runtimeMin: cardRuntime(c),
  seasons: c.type === "series" && typeof c.seasonCount === "number" && c.seasonCount > 0 ? c.seasonCount : undefined,
  episodes: c.type === "series" && typeof c.episodeCount === "number" && c.episodeCount > 0 ? c.episodeCount : undefined,
});

const ROW_NAMES: Record<string, string> = { top10: "Top 10", new_releases: "New releases", coming_soon: "Coming soon", watchlist: "My List" };
const ROW_KINDS: Record<string, HomePayload["rows"][number]["kind"]> = { top10: "top10", new_releases: "new", coming_soon: "upcoming" };
const ROW_LINKS: Record<string, string> = { top10: "/browse/top10", new_releases: "/browse/new", coming_soon: "/coming-soon" };

/** Rows stay in the order the admin arranged them. The hero banner row becomes the carousel. */
export function toHome(h: ApiHome, genres: string[]): HomePayload {
  const hero: HomePayload["hero"] = [];
  const rows: HomePayload["rows"] = [];
  for (const r of h.rows) {
    if (r.type === "continue_watching") continue; // needs playback, which is not wired yet
    const cards = r.items.map((c) => toCard(c, r.type === "coming_soon"));
    if (!cards.length) continue;
    if (r.type === "hero_banner") {
      hero.push(...cards.map((c, i) => ({
        id: c.id, kind: "hero" as const, titleId: c.id, headline: c.name, subtitle: c.tagline, ctaLabel: "View", ctaHref: `/title/${c.id}`,
        image: c.backdrop || c.poster, artHue: 0, artStyle: "abstract" as const, order: i, active: true, title: c,
      })));
      continue;
    }
    rows.push({
      id: r.id, cardStyle: r.cardStyle, kind: ROW_KINDS[r.type] ?? "category", title: r.title ?? ROW_NAMES[r.type] ?? "More to watch", link: ROW_LINKS[r.type],
      items: r.type === "top10" ? cards.map((c, i) => ({ ...c, top10Rank: i + 1 })) : cards,
    });
  }
  return {
    hero, rows, genres, promos: [],
    discover: { featureLabel: "Featured", shortcuts: [{ kind: "new", label: "New Releases", sub: "Just added", covers: [] }, { kind: "top10", label: "Top 10", sub: "Chosen by IMAXX TV", covers: [] }] },
  };
}

export const toEpisodes = (s: ApiSeason): Episode[] => s.episodes.map((e) => ({
  id: e.id, titleId: s.titleId, season: s.seasonNumber, number: e.episodeNumber, name: e.title, synopsis: e.synopsis ?? "",
  durationMin: minutes(e.durationSeconds), thumbnail: e.thumbnailUrl ?? undefined, status: "published",
}));

/** A title page. Playing, My List and renting are not wired yet, so access is "not allowed" and the screens say "coming soon". */
export function toTitleDetail(d: ApiTitle, episodes: Episode[], similar: TitleCard[]): TitleDetail {
  const card: TitleCard = {
    ...toCard(d, d.isComingSoon), genres: d.genres.map((g) => g.name), language: d.originalLanguage?.name ?? d.language?.name ?? "",
    runtimeMin: d.type === "movie" ? cardRuntime(d) : 0, releaseDate: d.releaseDate ?? d.publishAt ?? undefined,
  };
  return {
    card, episodes, similar,
    title: {
      ...card, synopsis: d.synopsis ?? d.shortSynopsis ?? "", audioLanguages: d.audioLanguages.map((l) => l.name), subtitleLanguages: d.playback?.subtitles.map((s) => s.label) ?? [],
      cast: d.cast.map((c) => ({ name: c.name, role: c.characterName ?? "Cast", photo: c.photoUrl ?? undefined, personId: c.personId })),
      director: d.crew.filter((c) => c.role === "director").map((c) => c.name).join(", "),
      directors: d.crew.filter((c) => c.role === "director").map((c) => ({ name: c.name, role: "Director", photo: c.photoUrl ?? undefined, personId: c.personId })),
      crew: d.crew.filter((c) => c.role !== "director").map((c) => ({ name: c.name, role: c.role, job: c.role, photo: c.photoUrl ?? undefined, personId: c.personId })),
      contentWarnings: d.contentWarnings ?? [], spokenLanguages: (d.languages ?? []).map((l) => l.name), resolutions: d.playback?.resolutions ?? [],
      rentPrice: d.access.rentPrice ?? undefined, buyPrice: d.access.buyPrice ?? undefined, rentHours: d.access.rentWindowHours ?? 0,
      downloadable: d.downloadsAllowed, status: "published", artHue: 0, artStyle: "abstract", aspectRatios: [], audioTypes: [], tags: [], popularity: 0,
      ratingCount: 0, createdAt: d.publishedAt ?? "", updatedAt: d.publishedAt ?? "",
    },
    access: { allowed: false, action: "blocked" }, inWatchlist: false, reminder: false, plans: {}, hasTrailer: d.hasTrailer, accessTypes: d.access.types,
  };
}

/** Scheduled titles appear in the Coming Soon row but have no title page on the server (404), so one is built from the card. */
/** One play response, as the Player shows it. The stream is a single signed HLS link; the renditions are only the qualities this viewer may pick. */
export function toPlayback(p: ApiPlay): PlaybackSource {
  const cap = QRANK[p.stream.maxQuality] ?? 4;
  const labels = (p.stream.resolutions ?? []).filter((r): r is Quality => (QUALITIES as readonly string[]).includes(r) && QRANK[r as Quality] <= cap);
  const list: Quality[] = labels.length ? labels : [p.stream.maxQuality];
  const ep = p.episode; const nx = p.nextEpisode;
  return {
    sessionId: p.sessionId,
    title: { id: p.title.id, name: p.title.title, type: p.title.type === "series" ? "series" : "movie", backdrop: p.stream.thumbnailUrl || p.title.posterUrl || "" },
    episode: ep ? { id: ep.id, name: ep.title, season: ep.seasonNumber, number: ep.episodeNumber } : undefined,
    renditions: list.map((label) => ({ label, height: parseInt(label, 10), url: p.stream.hlsUrl, bytes: 0 })),
    unavailableQualities: [],
    audioTracks: p.audioTracks.map((a, i) => ({ id: String(i), label: a.name || a.language || `Track ${i + 1}`, lang: a.language ?? "" })),
    subtitles: p.subtitles.map((s) => ({ id: s.languageCode, lang: s.languageCode, label: s.label, url: s.url, ai: false })),
    introStartSec: p.markers.introStartSeconds ?? undefined, introEndSec: p.markers.introEndSeconds ?? undefined,
    resumeSec: p.resume?.positionSeconds ?? 0, durationSec: p.durationSeconds ?? 0,
    next: nx ? { titleId: p.title.id, episodeId: nx.id, name: nx.title, label: `S${nx.seasonNumber}:E${nx.episodeNumber}` } : undefined,
    maxQuality: p.stream.maxQuality, expiresAt: p.access.via === "rental" ? p.access.rentalExpiresAt ?? undefined : undefined,
    watchedTodaySec: 0,
    hls: { url: p.stream.hlsUrl, expiresAt: p.stream.expiresAt, heartbeatSeconds: p.heartbeatIntervalSeconds, ads: { enabled: p.ads.enabled, reason: p.ads.reason, config: p.ads.config } },
  };
}

export const toComingSoonDetail = (c: ApiCard): TitleDetail => toTitleDetail({
  ...c, synopsis: null, releaseDate: null, durationSeconds: null, contentWarnings: [], originalLanguage: null, genres: [], categories: [], languages: [], audioLanguages: [],
  cast: [], crew: [], access: { types: c.accessTypes, rentPrice: null, rentWindowHours: null, buyPrice: null }, downloadsAllowed: false,
  isComingSoon: true, hasTrailer: false, playback: null, seasons: [], publishedAt: null,
}, [], []);

export const toDevice = (d: ApiDevice, userId: string): Device => ({
  id: d.id, userId, name: d.deviceName || d.platform, kind: d.platform === "web" ? "web" : /tv|stb/.test(d.platform) ? "tv" : "mobile",
  createdAt: d.loggedInAt, lastActive: d.lastSeenAt, current: d.isCurrent,
});
