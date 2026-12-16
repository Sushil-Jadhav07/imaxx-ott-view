import type { AccessDecision, Banner, MediaAsset, Creator, Episode, HomeConfig, HomePayload, Plan, Profile, Progress, Review, Session, Title, TitleCard, TitleDetail, User } from "../../contracts";
import { evaluateAccess, isLiveTitle, restrictionFor, sweepScheduled } from "./access";
import { store } from "./store";
import { ApiError, notFound } from "./util";

export interface Viewer { user?: User; profile?: Profile; session?: Session }

export function ratingOf(titleId: string, fallback = 0) {
  const rs = store.where<Review>("reviews", (r) => r.titleId === titleId && r.status === "visible");
  if (!rs.length) return { rating: fallback, count: 0 };
  return { rating: Math.round((rs.reduce((a, r) => a + r.rating, 0) / rs.length) * 10) / 10, count: rs.length };
}

const progressId = (profileId: string, titleId: string, ep?: string) => `${profileId}:${titleId}:${ep ?? ""}`;
export const progressFor = (profileId: string | undefined, titleId: string) =>
  profileId ? store.where<Progress>("progress", (p) => p.profileId === profileId && p.titleId === titleId).sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)) : [];

export function card(t: Title, v: Viewer = {}, extra: Partial<TitleCard> = {}): TitleCard {
  const { rating } = ratingOf(t.id, 4.1 + (t.popularity % 9) / 10);
  const c: TitleCard = {
    id: t.id, type: t.type, name: t.name, year: t.year, ageRating: t.ageRating, genres: t.genres, language: t.language, poster: t.poster, backdrop: t.backdrop,
    kids: t.kids, access: t.access, comingSoon: t.comingSoon, releaseDate: t.releaseDate, rating, top10Rank: t.top10Rank, tagline: t.tagline, runtimeMin: t.runtimeMin,
  };
  if (v.profile) {
    c.inWatchlist = !!store.get("watchlist", `${v.profile.id}:${t.id}`);
    if (t.comingSoon && v.user) c.reminder = !!store.get("reminders", `${v.user.id}:${t.id}`);
  }
  return Object.assign(c, extra);
}

/** Titles that discovery may show: published, released and allowed on the active profile. */
export function discoverable(v: Viewer, opts: { includeUpcoming?: boolean } = {}): Title[] {
  sweepScheduled();
  return store.where<Title>("titles", (t) => isLiveTitle(t) && (opts.includeUpcoming ? t.comingSoon : !t.comingSoon) && !restrictionFor(v.profile, t).restricted);
}

export interface ListOpts { type?: string; genre?: string; language?: string; year?: string; sort?: string; q?: string; kids?: boolean; collection?: string; limit?: number; page?: number }
export function listTitles(v: Viewer, o: ListOpts) {
  let items = discoverable(v);
  if (o.type === "movie" || o.type === "series") items = items.filter((t) => t.type === o.type);
  if (o.genre) items = items.filter((t) => t.genres.includes(o.genre!));
  if (o.language) items = items.filter((t) => t.language === o.language || t.audioLanguages.includes(o.language!));
  if (o.year) items = items.filter((t) => String(t.year) === o.year);
  if (o.collection === "new") items = items.filter((t) => t.year >= 2025).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 12);
  if (o.collection === "top10") items = items.filter((t) => t.top10Rank).sort((a, b) => a.top10Rank! - b.top10Rank!).slice(0, 10);
  if (o.collection === "trending") items = items.sort((a, b) => b.popularity - a.popularity).slice(0, 12);
  if (o.q) items = searchTitles(items, o.q);
  else if (!o.collection) {
    const s = o.sort ?? "popular";
    items = [...items].sort(s === "newest" ? (a, b) => b.year - a.year || b.popularity - a.popularity : s === "az" ? (a, b) => a.name.localeCompare(b.name) : (a, b) => b.popularity - a.popularity);
  }
  const page = o.page ?? 1, size = Math.min(o.limit ?? 48, 200);
  const out = items.slice((page - 1) * size, page * size).map((t) => card(t, v));
  if (out.some((c) => c.type === "series")) { // season counts for series cards, from one episode read
    const eps = store.all<Episode>("episodes").filter((e) => e.status === "published");
    for (const c of out) if (c.type === "series") c.seasons = new Set(eps.filter((e) => e.titleId === c.id).map((e) => e.season)).size || undefined;
  }
  return { items: out, total: items.length, page, pageSize: size };
}

const norm = (s: string) => s.toLowerCase().normalize("NFKD");
export function searchTitles(pool: Title[], q: string): Title[] {
  const n = norm(q.trim());
  if (!n) return pool;
  const creators = store.all<Creator>("creators");
  const score = (t: Title) => {
    let s = 0;
    const name = norm(t.name);
    if (name === n) s += 100; else if (name.startsWith(n)) s += 60; else if (name.includes(n)) s += 40;
    if (t.cast.some((c) => norm(c.name).includes(n))) s += 30;
    if (norm(t.director).includes(n)) s += 25;
    const cr = creators.find((c) => c.id === t.creatorId);
    if (cr && norm(cr.name).includes(n)) s += 25;
    if (t.genres.some((g) => norm(g).includes(n))) s += 20;
    if (norm(t.language).includes(n) || t.audioLanguages.some((l) => norm(l).includes(n))) s += 20;
    if (t.tags.some((g) => norm(g).includes(n))) s += 10;
    return s;
  };
  return pool.map((t) => [t, score(t)] as const).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1] || b[0].popularity - a[0].popularity).map(([t]) => t);
}

export function suggest(v: Viewer, q: string) {
  const pool = discoverable(v);
  const n = norm(q.trim());
  if (!n) return { titles: pool.sort((a, b) => b.popularity - a.popularity).slice(0, 5).map((t) => ({ id: t.id, name: t.name, kind: "title" as const })), people: [], genres: [] };
  const titles = searchTitles(pool, q).slice(0, 6).map((t) => ({ id: t.id, name: t.name, kind: "title" as const, poster: t.poster, year: t.year }));
  const people = new Map<string, string>();
  pool.forEach((t) => t.cast.forEach((c) => norm(c.name).includes(n) && people.set(c.name, "Cast")));
  pool.forEach((t) => norm(t.director).includes(n) && people.set(t.director, "Director"));
  const genres = [...new Set(pool.flatMap((t) => t.genres))].filter((g) => norm(g).includes(n));
  const langs = [...new Set(pool.map((t) => t.language))].filter((g) => norm(g).includes(n));
  return { titles, people: [...people].slice(0, 4).map(([name, role]) => ({ name, role })), genres: [...genres, ...langs].slice(0, 4) };
}

export function recommend(v: Viewer, limit = 12): Title[] {
  const pool = discoverable(v);
  const hist = v.profile ? store.where<Progress>("progress", (p) => p.profileId === v.profile!.id) : [];
  const seen = new Set(hist.filter((p) => p.completed).map((p) => p.titleId));
  const weights = new Map<string, number>();
  (v.profile?.interests ?? []).forEach((g) => weights.set(g, (weights.get(g) ?? 0) + 2));
  for (const p of hist) { const t = store.get<Title>("titles", p.titleId); t?.genres.forEach((g) => weights.set(g, (weights.get(g) ?? 0) + 1.5)); }
  return pool.filter((t) => !seen.has(t.id)).map((t) => [t, t.genres.reduce((a, g) => a + (weights.get(g) ?? 0), 0) + t.popularity / 40] as const)
    .sort((a, b) => b[1] - a[1]).slice(0, limit).map(([t]) => t);
}

export function continueWatching(v: Viewer): TitleCard[] {
  if (!v.profile) return [];
  const best = new Map<string, Progress>();
  for (const p of store.where<Progress>("progress", (x) => x.profileId === v.profile!.id && !x.completed && x.positionSec > 2)) {
    const cur = best.get(p.titleId);
    if (!cur || Date.parse(p.updatedAt) > Date.parse(cur.updatedAt)) best.set(p.titleId, p);
  }
  const out: TitleCard[] = [];
  for (const p of [...best.values()].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))) {
    const t = store.get<Title>("titles", p.titleId);
    if (!isLiveTitle(t) || restrictionFor(v.profile, t).restricted) continue;
    const ep = p.episodeId ? store.get<Episode>("episodes", p.episodeId) : undefined;
    out.push(card(t, v, { progressPct: Math.min(99, Math.round((p.positionSec / Math.max(1, p.durationSec)) * 100)), episodeLabel: ep ? `S${ep.season}:E${ep.number}` : undefined }));
  }
  return out;
}

export function home(v: Viewer): HomePayload {
  sweepScheduled();
  const cfg = store.get<HomeConfig>("settings", "homeConfig")!;
  const pool = discoverable(v);
  const banners = store.where<Banner>("banners", (b) => b.active && b.kind === "hero").sort((a, b) => a.order - b.order);
  const hero = banners.map((b) => {
    const t = b.titleId ? store.get<Title>("titles", b.titleId) : undefined;
    if (b.titleId && (!isLiveTitle(t) || restrictionFor(v.profile, t).restricted)) return null;
    return { ...b, title: t ? card(t, v) : undefined };
  }).filter(Boolean) as HomePayload["hero"];
  // A profile that cannot see any configured hero (a kids profile, say) still gets a hero from what it can watch.
  if (!hero.length) pool.filter((t) => t.backdrop && !t.comingSoon).sort((a, b) => b.popularity - a.popularity).slice(0, 3).forEach((t, i) => hero.push({
    id: `auto-${t.id}`, kind: "hero", titleId: t.id, headline: t.name, subtitle: t.tagline || t.synopsis.slice(0, 90).replace(/\s+\S*$/, "…"), ctaLabel: "Watch now", ctaHref: `/title/${t.id}`,
    image: t.backdrop, artHue: t.artHue, artStyle: t.artStyle, order: i, active: true, title: card(t, v),
  }));
  let feat = store.get<Title>("titles", cfg.discover.featureTitleId);
  if (!isLiveTitle(feat) || restrictionFor(v.profile, feat).restricted) feat = pool.filter((t) => t.type === "movie").sort((a, b) => b.popularity - a.popularity)[0];
  const newest = listTitles(v, { collection: "new" }).items;
  const top = listTitles(v, { collection: "top10" }).items;
  const discover: HomePayload["discover"] = {
    feature: isLiveTitle(feat) && !restrictionFor(v.profile, feat).restricted ? card(feat, v) : undefined, featureLabel: cfg.discover.featureLabel,
    shortcuts: cfg.discover.shortcuts.map((s) => ({ ...s, covers: (s.kind === "new" ? newest : top).slice(0, 3).map((c) => c.poster) })),
  };
  const rows: HomePayload["rows"] = [];
  for (const r of [...cfg.rows].filter((x) => x.visible).sort((a, b) => a.order - b.order)) {
    let items: TitleCard[] = []; let link: string | undefined;
    if (r.kind === "continue") items = continueWatching(v);
    else if (r.kind === "recommended") items = recommend(v).map((t) => card(t, v));
    else if (r.kind === "trending") items = listTitles(v, { collection: "trending" }).items;
    else if (r.kind === "new") { items = newest; link = "/browse/new"; }
    else if (r.kind === "top10") { items = top; link = "/browse/top10"; }
    else if (r.kind === "upcoming") { items = discoverable(v, { includeUpcoming: true }).map((t) => card(t, v)); link = "/coming-soon"; }
    else if (r.kind === "category") { items = pool.filter((t) => t.genres.includes(r.genre ?? "")).sort((a, b) => b.popularity - a.popularity).map((t) => card(t, v)); link = `/browse?genre=${encodeURIComponent(r.genre ?? "")}`; }
    else if (r.kind === "banner") { rows.push({ id: r.id, kind: "banner", title: r.title, items: [] }); continue; }
    if (items.length || r.kind === "continue") { if (r.kind === "continue" && !items.length) continue; rows.push({ id: r.id, kind: r.kind, title: r.title, genre: r.genre, items, link }); }
  }
  const genres = [...new Set(pool.flatMap((t) => t.genres))].sort();
  const promos = store.where<Banner>("banners", (b) => b.active && b.kind === "promo").sort((a, b) => a.order - b.order);
  return { hero, promos, discover, genres, rows };
}

export function titleDetail(id: string, v: Viewer): TitleDetail {
  sweepScheduled();
  const t = store.get<Title>("titles", id);
  if (!isLiveTitle(t)) throw notFound("Title");
  const rs = restrictionFor(v.profile, t);
  const progressList = progressFor(v.profile?.id, t.id);
  if (rs.restricted && (v.profile?.kids || !v.profile?.pin)) throw new ApiError(403, "profile_restricted", rs.reason, { code: rs.code });
  const episodes = t.type === "series" ? store.where<Episode>("episodes", (e) => e.titleId === t.id && e.status === "published").sort((a, b) => a.season - b.season || a.number - b.number) : [];
  const resumeEp = progressList[0];
  const access: AccessDecision = evaluateAccess({ title: t, user: v.user, profile: v.profile, session: v.session, progress: progressList.find((p) => !p.completed) });
  const { rating, count } = ratingOf(t.id, 4.1 + (t.popularity % 9) / 10);
  const similar = discoverable(v).filter((x) => x.id !== t.id).map((x) => [x, x.genres.filter((g) => t.genres.includes(g)).length * 10 + (x.language === t.language ? 3 : 0) + x.popularity / 50] as const)
    .filter(([, s]) => s > 4).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([x]) => card(x, v));
  let nextUp: TitleDetail["nextUp"];
  if (t.type === "series" && episodes.length) {
    const inProg = progressList.find((p) => !p.completed && p.episodeId);
    const lastDone = progressList.find((p) => p.completed && p.episodeId);
    const target = inProg ? episodes.find((e) => e.id === inProg.episodeId) : lastDone ? episodes[episodes.findIndex((e) => e.id === lastDone.episodeId) + 1] : episodes[0];
    const ep = target ?? episodes[0];
    nextUp = { episodeId: ep.id, label: `S${ep.season}:E${ep.number} ${ep.name}` };
  }
  const myReview = v.user ? store.first<Review>("reviews", (r) => r.titleId === t.id && r.userId === v.user!.id) : undefined;
  const cheapest = store.all<Plan>("plans").filter((p) => p.active).sort((a, b) => a.price - b.price)[0];
  void resumeEp;
  return {
    title: { ...t, rating, ratingCount: count }, card: card(t, v), episodes, similar, access, inWatchlist: !!(v.profile && store.get("watchlist", `${v.profile.id}:${t.id}`)),
    reminder: !!(v.user && store.get("reminders", `${v.user.id}:${t.id}`)), progress: progressList[0], nextUp, myReview,
    rent: t.access === "rent_buy" ? { price: t.rentPrice, hours: t.rentHours } : undefined, trailer: trailerOf(t), plans: { cheapest },
  };
}

function trailerOf(t: Title): TitleDetail["trailer"] {
  if (t.trailerYoutubeKey) return { youtubeKey: t.trailerYoutubeKey };
  const m = t.trailerMediaId ? store.get<MediaAsset>("media", t.trailerMediaId) : undefined;
  const r = m?.renditions.find((x) => x.label === "480p") ?? m?.renditions[0];
  return r ? { url: r.url } : undefined;
}

export { progressId };
