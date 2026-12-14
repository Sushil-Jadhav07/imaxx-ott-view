import type { Episode, MediaAsset, PlaybackSession, PlaybackSource, Plan, Progress, Quality, SubtitleTrack, Title } from "../../contracts";
import { QUALITIES } from "../../contracts";
import { activeEntitlement, evaluateAccess, subscriptionOf, watchedToday } from "./access";
import { screenLimitFor, type Auth } from "./auth";
import { progressFor, progressId } from "./catalog";
import { awardWatch } from "./rewards";
import { store } from "./store";
import { ApiError, badRequest, clamp, dayKey, newId, notFound, nowIso, nowMs } from "./util";

const STALE_MS = 45_000;
export const liveSessions = (userId: string) => store.where<PlaybackSession>("playback", (s) => s.userId === userId && !s.endedAt && (s.demoHold || nowMs() - s.lastBeat < STALE_MS));

const QRANK: Record<Quality, number> = { "360p": 1, "480p": 2, "720p": 3, "1080p": 4 };

export interface DownloadItem { id: string; userId: string; profileId: string; titleId: string; episodeId?: string; quality: Quality; createdAt: string; expiresAt: string; sizeMb: number; simulated: true }

export function nextEpisode(ep: Episode | undefined): PlaybackSource["next"] {
  if (!ep) return undefined;
  const eps = store.where<Episode>("episodes", (e) => e.titleId === ep.titleId && e.status === "published").sort((a, b) => a.season - b.season || a.number - b.number);
  const n = eps[eps.findIndex((e) => e.id === ep.id) + 1];
  return n ? { titleId: n.titleId, episodeId: n.id, name: n.name, label: `S${n.season}:E${n.number}` } : undefined;
}

function buildSource(a: Auth, title: Title, ep: Episode | undefined, sessionId: string, maxQ: Quality, offlineQuality?: Quality, expiresAt?: string): PlaybackSource {
  const mediaId = ep?.mediaId ?? title.mediaId;
  const media = mediaId ? store.get<MediaAsset>("media", mediaId) : undefined;
  if (!media || media.validation.status === "invalid" || !media.renditions.length) throw new ApiError(422, "no_media", "This title has no playable video yet. It may still be processing.");
  let renditions = media.renditions.filter((r) => QRANK[r.label] <= QRANK[maxQ]);
  if (offlineQuality) renditions = renditions.filter((r) => r.label === offlineQuality);
  if (!renditions.length) renditions = [media.renditions[0]];
  const unavailable = QUALITIES.filter((q) => !renditions.some((r) => r.label === q));
  const prog = progressFor(a.profile!.id, title.id).find((p) => (p.episodeId ?? "") === (ep?.id ?? ""));
  const dur = media.durationSec;
  const subs = store.where<SubtitleTrack>("subtitles", (s) => s.mediaId === media.id && s.status === "approved");
  return {
    sessionId, title: { id: title.id, name: title.name, type: title.type, backdrop: title.backdrop }, episode: ep ? { id: ep.id, name: ep.name, season: ep.season, number: ep.number } : undefined,
    renditions, unavailableQualities: unavailable, audioTracks: media.audioTracks, subtitles: subs.map((s) => ({ id: s.id, lang: s.lang, label: s.label, url: `/api/demo/subtitles/${s.id}.vtt`, ai: s.ai })),
    introStartSec: ep?.introStartSec ?? title.introStartSec, introEndSec: ep?.introEndSec ?? title.introEndSec, resumeSec: prog && !prog.completed ? clamp(prog.positionSec, 0, dur - 2) : 0, durationSec: dur,
    next: nextEpisode(ep), maxQuality: maxQ, expiresAt, watchedTodaySec: watchedToday(a.profile!.id), dailyLimitSec: a.profile!.dailyLimitMin ? a.profile!.dailyLimitMin * 60 : undefined,
  };
}

export function startPlayback(a: Auth, input: { titleId: string; episodeId?: string; downloadId?: string }): PlaybackSource {
  if (!a.profile) throw new ApiError(409, "profile_required", "Choose a profile to continue.");
  const title = store.get<Title>("titles", input.titleId);
  if (!title) throw notFound("Title");
  const ep = input.episodeId ? store.get<Episode>("episodes", input.episodeId) : undefined;
  if (title.type === "series" && !ep) throw badRequest("Pick an episode to play.");
  if (ep && (ep.titleId !== title.id || ep.status !== "published")) throw notFound("Episode");
  const prog = progressFor(a.profile.id, title.id).find((p) => (p.episodeId ?? "") === (ep?.id ?? ""));
  const decision = evaluateAccess({ title, episode: ep, user: a.user, profile: a.profile, session: a.session, forPlayback: true, progress: prog });
  if (!decision.allowed) throw new ApiError(403, decision.code ?? "denied", decision.reason ?? "You cannot play this right now.", { decision });

  const live = liveSessions(a.user.id).filter((s) => s.deviceId !== a.device.id);
  const limit = screenLimitFor(a.user.id);
  if (live.length >= limit) {
    const names = live.map((s) => s.deviceName ?? store.get<{ name: string }>("devices", s.deviceId)?.name ?? "another device");
    throw new ApiError(403, "screen_limit", `Your plan allows ${limit} screen${limit > 1 ? "s" : ""} at a time and ${names.join(", ")} ${names.length > 1 ? "are" : "is"} watching. Stop it there or remove that device in Account > Devices.`,
      { decision: { allowed: false, action: "limit", code: "screen_limit" }, limit, devices: live.map((s) => ({ id: s.deviceId, name: s.deviceName ?? "device" })) });
  }
  // One stream per device: starting a new one ends the old one.
  for (const s of store.where<PlaybackSession>("playback", (x) => x.deviceId === a.device.id && !x.endedAt)) store.update<PlaybackSession>("playback", s.id, (x) => { x.endedAt = nowIso(); x.endReason = "replaced"; });

  const sub = subscriptionOf(a.user.id);
  let maxQ: Quality = (sub.active ? sub.plan?.maxQuality : undefined) ?? "480p";
  let offlineQ: Quality | undefined; let expiresAt = decision.entitlement?.expiresAt && decision.entitlement.kind === "rent" ? decision.entitlement.expiresAt : undefined;
  if (input.downloadId) {
    const d = store.get<DownloadItem>("downloads", input.downloadId);
    if (!d || d.userId !== a.user.id) throw notFound("Download");
    if (Date.parse(d.expiresAt) < nowMs()) throw new ApiError(403, "download_expired", "This download expired. Download it again while online.");
    offlineQ = d.quality; maxQ = d.quality; expiresAt = d.expiresAt;
  }
  const ps: PlaybackSession = { id: newId("pb"), userId: a.user.id, profileId: a.profile.id, deviceId: a.device.id, titleId: title.id, episodeId: ep?.id, startedAt: nowIso(), lastBeat: nowMs(), deviceName: a.device.name };
  store.put("playback", ps);
  return buildSource(a, title, ep, ps.id, maxQ, offlineQ, expiresAt);
}

export function heartbeat(a: Auth, input: { sessionId: string; positionSec: number; durationSec: number; deltaSec?: number }) {
  const ps = store.get<PlaybackSession>("playback", input.sessionId);
  if (!ps || ps.userId !== a.user.id) throw notFound("Playback session");
  if (ps.endedAt) return { ok: false, revoked: ps.endReason ?? "ended", message: revokedMessage(ps.endReason) };
  const title = store.get<Title>("titles", ps.titleId);
  const ep = ps.episodeId ? store.get<Episode>("episodes", ps.episodeId) : undefined;
  const prof = a.profile && a.profile.id === ps.profileId ? a.profile : undefined;
  const d = title ? evaluateAccess({ title, episode: ep, user: a.user, profile: prof ?? a.profile, session: a.session }) : undefined;
  // Re-check access during playback: unpublished, rental expired or screen time reached ends the stream.
  if (!title || !d || (!d.allowed && d.code !== "pin_required")) {
    const reason = !title || d?.code === "not_published" ? "unpublished" : d?.code === "rental_expired" ? "rental_expired" : d?.code === "screen_time" ? "screen_time" : d?.code ?? "denied";
    store.update<PlaybackSession>("playback", ps.id, (x) => { x.endedAt = nowIso(); x.endReason = reason; });
    return { ok: false, revoked: reason, message: d?.reason ?? revokedMessage(reason) };
  }
  const delta = clamp(input.deltaSec ?? 0, 0, 30);
  const dur = input.durationSec || 24;
  const completed = input.positionSec >= dur - 2;
  const pr: Progress = { id: progressId(ps.profileId, ps.titleId, ps.episodeId), profileId: ps.profileId, titleId: ps.titleId, episodeId: ps.episodeId, positionSec: Math.round(input.positionSec * 10) / 10, durationSec: dur, updatedAt: nowIso(), completed };
  store.put("progress", pr);
  store.update<PlaybackSession>("playback", ps.id, (x) => { x.lastBeat = nowMs(); });
  let secondsToday = watchedToday(ps.profileId);
  if (delta > 0) {
    secondsToday += delta;
    store.put("activity", { id: `${ps.profileId}:${dayKey()}`, profileId: ps.profileId, date: dayKey(), seconds: secondsToday });
    const sid = `${dayKey()}:${ps.titleId}`;
    const cur = store.get<{ seconds: number; views: number }>("watchStats", sid);
    store.put("watchStats", { id: sid, date: dayKey(), titleId: ps.titleId, seconds: (cur?.seconds ?? 0) + delta, views: (cur?.views ?? 0) + (cur ? 0 : 1) });
  }
  awardWatch(a.user.id, ps.profileId, ps.titleId, ps.episodeId, completed, secondsToday);
  const limitSec = prof?.dailyLimitMin ? prof.dailyLimitMin * 60 : undefined;
  return { ok: true, watchedTodaySec: secondsToday, completed, warnScreenTime: limitSec ? limitSec - secondsToday <= 120 : false };
}

const revokedMessage = (r?: string) => ({
  device_removed: "This device was signed out remotely.", signed_out: "You were signed out.", replaced: "Playback started on this device in another tab.", unpublished: "This title was taken down.",
  rental_expired: "Your rental has ended.", screen_time: "Daily screen time reached.", account_deleted: "This account was deleted.",
} as Record<string, string>)[r ?? ""] ?? "Playback ended.";

export function stopPlayback(a: Auth, input: { sessionId: string; positionSec?: number; durationSec?: number }) {
  const ps = store.get<PlaybackSession>("playback", input.sessionId);
  if (!ps || ps.userId !== a.user.id) return { ok: true };
  if (!ps.endedAt) store.update<PlaybackSession>("playback", ps.id, (x) => { x.endedAt = nowIso(); x.endReason = "stopped"; });
  if (input.positionSec !== undefined) {
    const dur = input.durationSec || 24;
    store.put("progress", { id: progressId(ps.profileId, ps.titleId, ps.episodeId), profileId: ps.profileId, titleId: ps.titleId, episodeId: ps.episodeId, positionSec: input.positionSec, durationSec: dur, updatedAt: nowIso(), completed: input.positionSec >= dur - 2 } satisfies Progress);
  }
  return { ok: true };
}

/* ───────────── downloads (simulated library) ───────────── */
export function listDownloads(a: Auth) {
  return store.where<DownloadItem>("downloads", (d) => d.userId === a.user.id).map((d) => {
    const t = store.get<Title>("titles", d.titleId);
    const ep = d.episodeId ? store.get<Episode>("episodes", d.episodeId) : undefined;
    return { ...d, titleName: t?.name ?? d.titleId, poster: t?.poster ?? "", episodeLabel: ep ? `S${ep.season}:E${ep.number} ${ep.name}` : undefined, expired: Date.parse(d.expiresAt) < nowMs(), type: t?.type ?? "movie" };
  }).sort((x, y) => Date.parse(y.createdAt) - Date.parse(x.createdAt));
}
export function createDownload(a: Auth, input: { titleId: string; episodeId?: string; quality?: Quality; network?: "wifi" | "cellular" }) {
  if (!a.profile) throw new ApiError(409, "profile_required", "Choose a profile to continue.");
  const title = store.get<Title>("titles", input.titleId);
  if (!title) throw notFound("Title");
  const ep = input.episodeId ? store.get<Episode>("episodes", input.episodeId) : undefined;
  const decision = evaluateAccess({ title, episode: ep, user: a.user, profile: a.profile, session: a.session });
  if (!decision.allowed) throw new ApiError(403, decision.code ?? "denied", decision.reason ?? "You cannot download this.");
  if (!title.downloadable) throw new ApiError(403, "download_not_allowed", "The rights holder has not allowed downloads for this title.");
  const sub = subscriptionOf(a.user.id);
  const owned = decision.entitlement?.kind === "buy" || decision.entitlement?.kind === "rent";
  if (!(sub.active && sub.plan?.downloads) && !owned && title.access !== "free") throw new ApiError(403, "download_plan", "Downloads need a Premium plan, or a rented or bought title.");
  if (a.user.downloads.wifiOnly && input.network === "cellular") throw new ApiError(403, "wifi_only", "Wi-Fi only is on, and the simulated network is mobile data. Switch networks or turn the setting off.");
  const q = input.quality ?? a.user.downloads.quality;
  const media = store.get<MediaAsset>("media", ep?.mediaId ?? title.mediaId ?? "");
  const r = media?.renditions.find((x) => x.label === q) ?? media?.renditions.at(-1);
  if (!r) throw new ApiError(422, "no_media", "No downloadable video for this title yet.");
  const exp = decision.entitlement?.kind === "rent" && decision.entitlement.expiresAt ? decision.entitlement.expiresAt : new Date(nowMs() + 30 * 864e5).toISOString();
  const id = `dl:${a.user.id}:${title.id}:${ep?.id ?? ""}`;
  const d: DownloadItem = { id, userId: a.user.id, profileId: a.profile.id, titleId: title.id, episodeId: ep?.id, quality: r.label, createdAt: nowIso(), expiresAt: exp, sizeMb: Math.round(r.bytes / 1e4) / 100, simulated: true };
  store.put("downloads", d);
  return d;
}
export function deleteDownload(a: Auth, id: string) {
  const d = store.get<DownloadItem>("downloads", id);
  if (d && d.userId === a.user.id) store.del("downloads", id);
  return { ok: true };
}
/** DEMO tool: age a download past its expiry. */
export function expireDownload(a: Auth, id: string) {
  store.update<DownloadItem>("downloads", id, (d) => { if (d.userId === a.user.id) d.expiresAt = new Date(nowMs() - 1000).toISOString(); });
  return { ok: true };
}
export { activeEntitlement, type Plan };
