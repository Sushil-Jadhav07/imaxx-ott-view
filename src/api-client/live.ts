/**
 * Live events, the people pages, downloads and ad settings on the real API: view models and plain-words messages.
 * The live event page and the people page are read defensively: the API description and its response schema disagree
 * (both are declared as a paged list although they describe one event / one person), so a single object and a list
 * holding that one entry are both accepted. Only public fields are ever picked, so anything staff-only that a response
 * might carry (encoder keys, ingest and preview links, stats) is dropped here and never reaches a screen.
 */
import type { PlaybackSource } from "@/contracts";
import { ApiClientError } from "./core";
import type { ApiAdsConfig, ApiDownload, ApiLiveCard, ApiLiveEvent, ApiLiveHome, ApiLivePlay, ApiPerson, LiveViewerReason } from "./real";

const rec = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

const STATUS = ["scheduled", "live", "ended", "cancelled"] as const;

/** One card, from either the lists or the event page. Returns null for something that is not an event. */
export function pickLiveCard(raw: unknown): ApiLiveCard | null {
  const r = rec(raw); if (!r) return null;
  const id = str(r.id), title = str(r.title), status = STATUS.find((s) => s === r.status), scheduledAt = str(r.scheduledAt);
  if (!id || !title || !status || !scheduledAt) return null;
  const c = rec(r.creator);
  return {
    id, slug: str(r.slug) ?? id, title, description: str(r.description), posterUrl: str(r.posterUrl), bannerUrl: str(r.bannerUrl),
    creator: c && str(c.id) && str(c.name) ? { id: c.id as string, name: c.name as string, logoUrl: str(c.logoUrl) } : null,
    ageRating: str(r.ageRating) ?? "", access: r.access === "subscription" ? "subscription" : "free", status, scheduledAt,
    startedAt: str(r.startedAt), endedAt: str(r.endedAt),
    onAir: typeof r.onAir === "boolean" ? r.onAir : status === "live",
    hasReplay: typeof r.hasReplay === "boolean" ? r.hasReplay : typeof r.replayEnabled === "boolean" ? r.replayEnabled : undefined,
    replaySeconds: typeof r.replaySeconds === "number" ? r.replaySeconds : null,
  };
}

/** GET /live, whatever the lists hold. A card the API sends wrongly is skipped, never shown half-empty. */
export function pickLiveHome(raw: unknown): ApiLiveHome {
  const r = rec(raw);
  if (!r) throw new ApiClientError(200, "api_mismatch", "GET /live did not return the live, upcoming and replays lists.");
  const list = (k: string) => arr(r[k]).map(pickLiveCard).filter((c): c is ApiLiveCard => !!c && c.status !== "cancelled");
  return { live: list("live"), upcoming: list("upcoming"), replays: list("replays") };
}

const REASONS: LiveViewerReason[] = ["not_started", "ended", "sign_in", "subscription_required"];

/** GET /live/{idOrSlug}: one event, or a list holding it. Never guesses between several unrelated events. */
export function pickLiveEvent(raw: unknown, idOrSlug: string): ApiLiveEvent {
  const r = rec(raw);
  let one: unknown = r;
  if (r && Array.isArray(r.items)) {
    const items = r.items;
    one = items.find((x) => { const o = rec(x); return o && (o.id === idOrSlug || o.slug === idOrSlug); }) ?? (items.length === 1 ? items[0] : null);
  }
  const card = pickLiveCard(one);
  if (!card) throw new ApiClientError(200, "api_mismatch", "The live event page came back in a shape this site does not understand.");
  const v = rec(rec(one)?.viewer);
  return { ...card, viewer: v ? { reason: str(v.reason), canWatch: typeof v.canWatch === "boolean" ? v.canWatch : undefined, reminded: typeof v.reminded === "boolean" ? v.reminded : undefined } : null };
}

/** Why Watch is unavailable: the server's `viewer.reason` when it sends one, else read from the status. `null` = Watch is offered. */
export function liveReason(e: ApiLiveEvent, signedIn: boolean): LiveViewerReason | null {
  const given = REASONS.find((r) => r === e.viewer?.reason);
  // `viewer.canWatch: true` is the server's yes. (Only a signed-in answer counts: one fetched before the login says "sign_in" and is out of date.)
  if (e.viewer?.canWatch === true && signedIn) return null;
  if (given && !(given === "sign_in" && signedIn)) return given;
  if (e.status === "scheduled") return "not_started";
  if (e.status === "cancelled") return "ended";
  if (e.status === "ended" && e.hasReplay === false) return "ended";
  if (!signedIn) return "sign_in";
  return e.viewer?.canWatch === false ? "subscription_required" : null; // the server said no without a reason we know
}
/** GET /live answers 503 LIVE_NOT_CONFIGURED when live streaming is not switched on: not an error to retry, an honest "not available". */
export const liveUnavailable = (e: unknown) => e instanceof ApiClientError && e.code === "LIVE_NOT_CONFIGURED";

/** The HLS link as a source for the existing player. A live event has no session, resume point or ads. */
export function toLiveSource(p: ApiLivePlay, poster: string): PlaybackSource {
  return {
    sessionId: `live-${p.eventId}`, title: { id: p.eventId, name: p.title, type: "movie", backdrop: poster },
    renditions: [{ label: "1080p", height: 1080, url: p.hlsUrl, bytes: 0 }], unavailableQualities: [], audioTracks: [], subtitles: [],
    resumeSec: 0, durationSec: p.isLive ? 0 : p.durationSeconds ?? 0, maxQuality: "1080p", watchedTodaySec: 0,
    live: { isLive: p.isLive }, hls: { url: p.hlsUrl, expiresAt: p.expiresAt, heartbeatSeconds: 0, ads: { enabled: false, reason: null, config: null } },
  };
}

/** A person's page, from an object or a list holding it. The live API answers with one object plus a `titles` list; credits are shown only when the response carries them. */
export interface PersonPage { person: ApiPerson; credits: { id: string; title: string; slug: string; posterUrl: string | null; type: string; role: string | null; characterName: string | null }[] | null }
export function pickPerson(raw: unknown, id: string): PersonPage {
  const r = rec(raw); let one: Record<string, unknown> | null = r;
  if (r && Array.isArray(r.items)) one = rec(r.items.find((x) => rec(x)?.id === id) ?? (r.items.length === 1 ? r.items[0] : null));
  const pid = str(one?.id), name = str(one?.name);
  if (!one || !pid || !name) throw new ApiClientError(200, "api_mismatch", "The person page came back in a shape this site does not understand.");
  const creditsRaw = [one.titles, one.credits, one.filmography, r?.titles, r?.credits].find((x) => Array.isArray(x)) as unknown[] | undefined;
  const credits = creditsRaw ? creditsRaw.map((c) => { const t = rec(rec(c)?.title) ?? rec(c); const tid = str(t?.id), tt = str(t?.title); const c0 = rec(c); return tid && tt ? { id: tid, title: tt, slug: str(t?.slug) ?? tid, posterUrl: str(t?.posterUrl), type: str(t?.type) ?? "movie", role: str(c0?.role), characterName: str(c0?.characterName) } : null; }).filter((c): c is NonNullable<typeof c> => !!c) : null;
  return { person: { id: pid, name, photoUrl: str(one.photoUrl), bio: str(one.bio), creditCount: typeof one.creditCount === "number" ? one.creditCount : undefined }, credits };
}

/** Download licences for the list. Files stay with the native apps, so only licence facts are shown. */
export function downloadLabel(d: ApiDownload) {
  return { name: d.title.title, episode: d.episode ? `S${d.episode.seasonNumber}:E${d.episode.episodeNumber} ${d.episode.title}` : null, expired: d.isExpired || Date.parse(d.expiresAt) <= Date.now() };
}

/** What the ad settings allow on this web build. No ad network is loaded here: only a placement the response names for the web would change that. */
export function adsAllowed(a: ApiAdsConfig | undefined): { enabled: boolean; note: string } {
  if (!a) return { enabled: false, note: "" };
  if (!a.enabled) return { enabled: false, note: a.reason === "plan_without_ads" ? "Your plan has no ads." : "" };
  return { enabled: true, note: "Your plan shows ads. Ads are not shown on the web yet, so you will not see any here." };
}

const MESSAGES: Record<string, string> = {
  LIVE_NOT_CONFIGURED: "Live is not available right now.",
  LIVE_NOT_FOUND: "This live event was not found. It may have been removed.",
  LIVE_NOT_STARTED: "This event has not started yet.",
  LIVE_ENDED: "This stream has ended and there is no replay.",
  LIVE_NOT_UPCOMING: "This event has already started, so there is nothing to be reminded about.",
  STREAM_OFFLINE: "The broadcaster is not sending video yet. Hang on, it can take a moment.",
  PAYMENT_REQUIRED: "A subscription is needed to watch this.",
  DOWNLOADS_NOT_ALLOWED: "This title cannot be downloaded.",
  DOWNLOADS_REQUIRE_PLAN: "Your plan does not include downloads.",
  DOWNLOAD_LIMIT_REACHED: "You have reached the download limit. Delete one to make room.",
  PERSON_NOT_FOUND: "This person was not found.",
  PROFILE_REQUIRED: "Choose who is watching first.",
};
export function liveError(e: unknown): unknown {
  if (!(e instanceof ApiClientError)) return e;
  const message = MESSAGES[e.code] ?? e.message;
  return message === e.message ? e : new ApiClientError(e.status, e.code, message, e.details);
}
/** Seconds to wait before asking again, from STREAM_OFFLINE's details (kept between 3 and 60). */
export function retryAfter(e: unknown): number {
  const n = e instanceof ApiClientError ? Number((e.details as { retryAfterSeconds?: unknown } | undefined)?.retryAfterSeconds) : NaN;
  return Number.isFinite(n) ? Math.min(60, Math.max(3, Math.round(n))) : 10;
}
export function scheduledAtOf(e: unknown): string | undefined {
  const v = e instanceof ApiClientError ? (e.details as { scheduledAt?: unknown } | undefined)?.scheduledAt : undefined;
  return typeof v === "string" ? v : undefined;
}
