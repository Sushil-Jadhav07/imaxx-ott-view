/**
 * Imports a real catalogue from TMDB (read-only): titles, synopsis, cast with photos, posters, backdrops, certifications,
 * official YouTube trailers and season-1 episodes. TMDB has no video streams, so playback still uses the bundled sample clips.
 * Run with `npm run tmdb:import` (replaces the fictional seed catalogue) or `npm run tmdb:import -- --add` (adds alongside).
 */
import type { Banner, Episode, Title } from "../../contracts";
import { LANG, TmdbError, mapGenres, tmdbGenres, tmdbGet, tmdbImg } from "./tmdb";
import { db, store } from "./store";

type Row = Record<string, any>;
type Kind = "movie" | "tv";
interface Pick { kind: Kind; id: number; lang: string; list: string; coming?: boolean; kids?: boolean }
export interface ImportResult { titles: number; episodes: number; mode: "replace" | "add"; withTrailer: number; skipped: number; remapped: number }
type Log = (m: string) => void;

const today = () => new Date().toISOString().slice(0, 10);
const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "title";
async function pool<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}

/** Certification text to this app's age buckets (0, 7, 13, 16, 18). */
export function ageFromCert(cert?: string): number | undefined {
  if (!cert) return undefined;
  const c = cert.toUpperCase().trim(); const num = /(\d{1,2})\s*\+?/.exec(c);
  if (c === "U" || c === "G" || c === "TV-Y" || c === "TV-G" || c === "0") return 0;
  if (c === "TV-Y7" || c === "PG" || c === "TV-PG") return 7;
  if (c === "PG-13") return 13; if (c === "TV-14") return 13; if (c === "R") return 16;
  if (c === "NC-17" || c === "TV-MA" || c === "A" || c === "18+") return 18;
  if (c.startsWith("UA")) return num ? (Number(num[1]) <= 7 ? 7 : Number(num[1]) <= 13 ? 13 : 16) : 13;
  if (num) { const n = Number(num[1]); return n <= 0 ? 0 : n <= 7 ? 7 : n <= 13 ? 13 : n <= 16 ? 16 : 18; }
  return undefined;
}
const certOf = (d: Row, kind: Kind) => {
  if (kind === "movie") {
    const rs: Row[] = d.release_dates?.results ?? [];
    for (const cc of ["IN", "US", "GB"]) { const r = rs.find((x) => x.iso_3166_1 === cc); const c = r?.release_dates?.map((x: Row) => x.certification).find(Boolean); const a = ageFromCert(c); if (a !== undefined) return a; }
  } else {
    const rs: Row[] = d.content_ratings?.results ?? [];
    for (const cc of ["IN", "US", "GB"]) { const a = ageFromCert(rs.find((x) => x.iso_3166_1 === cc)?.rating); if (a !== undefined) return a; }
  }
  return undefined;
};
const bestTrailer = (d: Row): string | undefined => {
  const v: Row[] = (d.videos?.results ?? []).filter((x: Row) => x.site === "YouTube" && x.key);
  return (v.find((x) => x.type === "Trailer" && x.official) ?? v.find((x) => x.type === "Trailer") ?? v.find((x) => x.type === "Teaser"))?.key;
};

async function collect(log: Log): Promise<Pick[]> {
  const picks: Pick[] = []; const seen = new Set<string>();
  const add = (kind: Kind, rows: Row[], n: number, extra: Partial<Pick> = {}) => {
    let c = 0;
    for (const r of rows) {
      const lang = LANG[r.original_language]; const key = `${kind}:${r.id}`;
      if (c >= n || !lang || seen.has(key) || r.adult || !r.poster_path || !r.backdrop_path || !r.overview) continue;
      seen.add(key); c++; picks.push({ kind, id: r.id, lang, list: extra.list ?? "", ...extra });
    }
  };
  const disc = async (kind: Kind, p: Row) => (await tmdbGet<{ results: Row[] }>(`/discover/${kind}`, { include_adult: "false", sort_by: "popularity.desc", "vote_count.gte": 40, language: "en-US", ...p })).results ?? [];
  const lte = (kind: Kind) => (kind === "movie" ? { "primary_release_date.lte": today() } : { "first_air_date.lte": today() });
  const jobs: [string, () => Promise<void>][] = [
    ["Hindi movies", async () => add("movie", [...(await disc("movie", { with_original_language: "hi", ...lte("movie") })), ...(await disc("movie", { with_original_language: "hi", page: 2, ...lte("movie") }))], 14)],
    ["Popular English movies", async () => add("movie", [...(await tmdbGet<{ results: Row[] }>("/movie/popular", { language: "en-US", region: "IN" })).results, ...(await tmdbGet<{ results: Row[] }>("/movie/popular", { language: "en-US", page: 2 })).results], 16)],
    ["Tamil movies", async () => add("movie", await disc("movie", { with_original_language: "ta", ...lte("movie") }), 5)],
    ["Telugu movies", async () => add("movie", await disc("movie", { with_original_language: "te", ...lte("movie") }), 5)],
    ["Bengali movies", async () => add("movie", await disc("movie", { with_original_language: "bn", "vote_count.gte": 10, ...lte("movie") }), 2)],
    ["Marathi movies", async () => add("movie", await disc("movie", { with_original_language: "mr", "vote_count.gte": 5, ...lte("movie") }), 2)],
    ["Kids movies", async () => add("movie", await disc("movie", { with_original_language: "en", with_genres: "16,10751", ...lte("movie") }), 8, { kids: true })],
    ["Upcoming", async () => add("movie", (await tmdbGet<{ results: Row[] }>("/movie/upcoming", { language: "en-US", region: "IN" })).results.filter((r) => r.release_date > today()), 5, { coming: true })],
    ["Popular series", async () => add("tv", (await tmdbGet<{ results: Row[] }>("/tv/popular", { language: "en-US" })).results, 8)],
    ["Hindi series", async () => add("tv", await disc("tv", { with_original_language: "hi", "vote_count.gte": 5, ...lte("tv") }), 4)],
    ["Tamil series", async () => add("tv", await disc("tv", { with_original_language: "ta", "vote_count.gte": 3, ...lte("tv") }), 2)],
    ["Kids series", async () => add("tv", await disc("tv", { with_original_language: "en", with_genres: "16", "vote_count.gte": 100, ...lte("tv") }), 4, { kids: true })],
  ];
  // Sequential per list keeps the "first list wins" de-duplication deterministic.
  for (const [name, job] of jobs) { try { await job(); log(`  found ${name}`); } catch (e) { if (e instanceof TmdbError && e.status === 401) throw e; log(`  skipped ${name}: ${(e as Error).message}`); } }
  return picks;
}

interface Built { title: Title; episodes: Episode[] }
async function build(p: Pick, i: number, genreById: Record<number, string>): Promise<Built | null> {
  const d = await tmdbGet<Row>(`/${p.kind}/${p.id}`, { language: "en-US", append_to_response: p.kind === "movie" ? "credits,release_dates,videos" : "credits,content_ratings,videos", include_video_language: "en,hi,ta,te,null" });
  const name = (p.kind === "movie" ? d.title : d.name) as string; if (!name || !d.overview || !d.poster_path) return null;
  const date: string = (p.kind === "movie" ? d.release_date : d.first_air_date) || `${today().slice(0, 4)}-01-01`;
  const genres = mapGenres((d.genres ?? []).map((g: Row) => g.name ?? genreById[g.id]).filter(Boolean)); if (!genres.length) genres.push("Drama");
  let age = certOf(d, p.kind); const animated = genres.includes("Animation") || genres.includes("Family");
  if (age === undefined) age = p.kind === "tv" || !animated ? 13 : 7;
  const kids = !!p.kids ? age <= 7 : false;
  if (p.kids && !kids) return null; // a "kids" pick with an adult certification stays out of the kids shelf
  const creators: Row[] = p.kind === "movie" ? (d.credits?.crew ?? []).filter((c: Row) => c.job === "Director") : (d.created_by ?? []);
  const cast = (d.credits?.cast ?? []).slice(0, 8).map((c: Row) => ({ name: c.name as string, role: (c.character as string) || "Cast", photo: tmdbImg("w185", c.profile_path) }));
  const id = `${slug(name)}-t${p.id}${p.kind === "tv" ? "s" : ""}`;
  const hue = (p.id * 47) % 360; const style = (["rain", "city", "desert", "sea", "noir", "abstract"] as const)[p.id % 6];
  const runtime = p.kind === "movie" ? d.runtime || 100 : (d.episode_run_time?.[0] ?? d.last_episode_to_air?.runtime ?? 45);
  const t: Title = {
    id, type: p.kind === "movie" ? "movie" : "series", name, tagline: d.tagline || "", synopsis: d.overview, year: Number(date.slice(0, 4)), runtimeMin: runtime, ageRating: age, genres,
    language: p.lang, audioLanguages: [p.lang], subtitleLanguages: ["English"], cast, director: creators.map((c) => c.name).slice(0, 2).join(", "), kids, access: "subscription", rentHours: 48,
    downloadable: i % 3 !== 1, status: "published", comingSoon: !!p.coming, releaseDate: p.coming ? new Date(date).toISOString() : undefined,
    poster: tmdbImg("w500", d.poster_path)!, backdrop: tmdbImg("w1280", d.backdrop_path ?? d.poster_path)!, artHue: hue, artStyle: style,
    trailerYoutubeKey: bestTrailer(d), mediaId: i % 2 === 0 ? "media-a" : "media-b", trailerMediaId: "media-a", introStartSec: 2, introEndSec: 6, aspectRatios: ["16:9"], audioTypes: ["Stereo"],
    tags: ["tmdb"], popularity: Math.min(100, Math.round(d.popularity ?? 20)), externalSource: "tmdb", externalId: String(p.id), createdAt: new Date(Date.now() - (60 - (i % 60)) * 864e5).toISOString(), updatedAt: new Date().toISOString(),
  };
  const episodes: Episode[] = [];
  if (p.kind === "tv") {
    const n = (d.seasons as Row[] | undefined)?.find((s) => s.season_number === 1)?.season_number ?? 1;
    try {
      const s = await tmdbGet<{ episodes?: Row[] }>(`/tv/${p.id}/season/${n}`, { language: "en-US" });
      (s.episodes ?? []).slice(0, 8).forEach((e, k) => episodes.push({ id: `${id}-s1e${k + 1}`, titleId: id, season: 1, number: k + 1, name: e.name || `Episode ${k + 1}`, synopsis: e.overview || `Season 1, episode ${k + 1}.`, durationMin: e.runtime || runtime, mediaId: k % 2 ? "media-b" : "media-a", introStartSec: 2, introEndSec: 6, status: "published" }));
    } catch { /* season missing: the title is kept only if it has episodes (below) */ }
    if (!episodes.length) return null;
  }
  return { title: t, episodes };
}

export async function importTmdbCatalog(opts: { replace?: boolean; log?: Log } = {}): Promise<ImportResult> {
  const log = opts.log ?? (() => {}); const replace = opts.replace !== false;
  log("Reading genres and lists from TMDB…");
  const genreById = await tmdbGenres();
  const picks = await collect(log);
  log(`Fetching details for ${picks.length} titles (images, cast, certificates, trailers)…`);
  const built = (await pool(picks, 5, (p) => build(p, picks.indexOf(p), genreById).catch((e) => { if (e instanceof TmdbError && e.status === 401) throw e; return null; }))).filter(Boolean) as Built[];
  if (built.length < 10) throw new Error(`Only ${built.length} titles could be built from TMDB. Nothing was changed. Check your connection and token, then retry.`);

  // Merchandising: access mix, Top 10, featured, coming soon.
  const live = built.filter((b) => !b.title.comingSoon).sort((a, b) => b.title.popularity - a.title.popularity);
  live.forEach((b, k) => { const t = b.title; if (k % 7 === 3) { t.access = "free"; } else if (k % 6 === 5) { t.access = "rent_buy"; t.rentPrice = 49 + (k % 4) * 10; t.buyPrice = 199 + (k % 3) * 50; } });
  const movies = live.filter((b) => b.title.type === "movie" && !b.title.kids); const kidMovies = live.filter((b) => b.title.type === "movie" && b.title.kids);
  // Seven grown-up picks plus three kids' picks, so a kids profile still sees a Top 10 row.
  [...movies.slice(0, 7), ...kidMovies.slice(0, 3)].forEach((b, k) => { b.title.top10Rank = k + 1; }); if (movies[0]) movies[0].title.featured = true;

  const d = db(); let remapped = 0;
  d.exec("BEGIN IMMEDIATE");
  try {
    if (replace) remapped = remapAndRemoveOld(built.map((b) => b.title));
    for (const b of built) { store.put("titles", b.title); b.episodes.forEach((e) => store.put("episodes", e)); }
    refreshBanners(built.map((b) => b.title)); seedStats(built.map((b) => b.title));
    d.exec("COMMIT");
  } catch (e) { d.exec("ROLLBACK"); throw e; }
  const t = built.map((b) => b.title);
  return { titles: t.length, episodes: built.reduce((n, b) => n + b.episodes.length, 0), mode: replace ? "replace" : "add", withTrailer: t.filter((x) => x.trailerYoutubeKey).length, skipped: picks.length - built.length, remapped };
}

/**
 * Replace mode: every old title (fictional seed or earlier import) is mapped to a new title of the same kind and access class, and every
 * stored reference (watch history, rentals, reviews, downloads, banners, blocked lists, ids and names inside text) is rewritten, so the demo
 * personas keep their story with real titles. Old creator ownership is carried over to the new title.
 */
function remapAndRemoveOld(fresh: Title[]): number {
  const old = store.all<Title>("titles"); if (!old.length) return 0;
  const cls = (t: Title) => `${t.type}|${t.comingSoon ? "soon" : t.access === "rent_buy" ? "rb" : t.access === "free" ? "free" : "sub"}|${t.kids ? "k" : "a"}`;
  const buckets = new Map<string, Title[]>(); fresh.forEach((t) => buckets.set(cls(t), [...(buckets.get(cls(t)) ?? []), t]));
  const used = new Set<string>(); const idMap = new Map<string, string>(); const nameMap = new Map<string, string>();
  const take = (list: Title[] | undefined) => list?.find((t) => !used.has(t.id));
  for (const o of [...old].sort((a, b) => b.popularity - a.popularity)) {
    const n = take(buckets.get(cls(o))) ?? take(fresh.filter((t) => t.type === o.type && !t.comingSoon === !o.comingSoon && t.kids === o.kids)) ?? take(fresh.filter((t) => t.type === o.type)) ?? fresh.find((t) => t.type === o.type) ?? fresh[0];
    used.add(n.id); idMap.set(o.id, n.id); nameMap.set(o.name, n.name);
    if (o.creatorId && !n.creatorId) n.creatorId = o.creatorId;
  }
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const ids = [...idMap.keys()].sort((a, b) => b.length - a.length); const names = [...nameMap.keys()].sort((a, b) => b.length - a.length);
  const idRe = new RegExp(`(?<![A-Za-z0-9-])(${ids.map(esc).join("|")})(?![A-Za-z0-9-])`, "g");
  const nameRe = new RegExp(names.map((n) => esc(JSON.stringify(n).slice(1, -1))).join("|"), "g");
  const jsonSafe = (s: string) => JSON.stringify(s).slice(1, -1);
  const d = db(); const rows = d.prepare("SELECT coll, id, json FROM docs WHERE coll NOT IN ('titles','episodes')").all() as { coll: string; id: string; json: string }[];
  const upd = d.prepare("UPDATE OR REPLACE docs SET id = ?, json = ? WHERE coll = ? AND id = ?"); let changed = 0;
  for (const r of rows) {
    const json = r.json.replace(idRe, (m) => idMap.get(m) ?? m).replace(nameRe, (m) => jsonSafe(nameMap.get(JSON.parse(`"${m}"`)) ?? m));
    const id = r.id.replace(idRe, (m) => idMap.get(m) ?? m);
    if (json !== r.json || id !== r.id) { upd.run(id, json, r.coll, r.id); changed++; }
  }
  for (const o of old) store.del("titles", o.id);
  for (const e of store.all<Episode>("episodes")) store.del("episodes", e.id);
  return changed;
}

function refreshBanners(titles: Title[]) {
  const byId = new Map(titles.map((t) => [t.id, t]));
  for (const b of store.all<Banner>("banners")) {
    const t = b.titleId ? byId.get(b.titleId) : undefined; if (!t) continue;
    store.put("banners", { ...b, headline: t.name, subtitle: t.tagline || t.synopsis.slice(0, 90).replace(/\s+\S*$/, "…"), image: t.backdrop });
  }
}
function seedStats(titles: Title[]) {
  const have = new Set(store.all<{ titleId: string }>("watchStats").map((w) => w.titleId));
  for (let d = 0; d < 30; d++) {
    const date = new Date(Date.now() - d * 864e5).toISOString().slice(0, 10);
    titles.filter((t) => !t.comingSoon && !have.has(t.id)).forEach((t, i) => { const seconds = Math.round(((i * 53 + d * 31) % 97) * 60 + t.popularity * 40); store.put("watchStats", { id: `${date}:${t.id}`, date, titleId: t.id, seconds, views: Math.round(seconds / 900) + 1 }); });
  }
}
