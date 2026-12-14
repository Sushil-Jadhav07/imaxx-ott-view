/**
 * Optional, READ-ONLY TMDB adapter. Server-side only: the token never reaches the browser, logs or Git.
 * Used only by the optional `npm run tmdb:import` script. The app runs on its fictional seed data when no token is set.
 * Docs: https://developer.themoviedb.org/docs/getting-started (Bearer API Read Access Token, https://api.themoviedb.org/3).
 */

export const TMDB_API = "https://api.themoviedb.org/3";
/** TMDB serves images from this host. Documented sizes: posters w500/w780, backdrops w780/w1280, profiles w185. */
export const TMDB_IMG = "https://image.tmdb.org/t/p/";
export const tmdbImg = (size: string, p?: string | null) => (p ? `${TMDB_IMG}${size}${p}` : undefined);

/** TMDB genre names mapped onto the genres this app uses. Unlisted names are dropped. */
export const GENRE_MAP: Record<string, string> = {
  Action: "Action", Adventure: "Action", Western: "Action", "Action & Adventure": "Action", Animation: "Animation", Comedy: "Comedy", Crime: "Crime", Documentary: "Documentary",
  Drama: "Drama", History: "Drama", War: "Drama", "War & Politics": "Drama", Family: "Family", Kids: "Family", Fantasy: "Sci-Fi", "Sci-Fi & Fantasy": "Sci-Fi", "Science Fiction": "Sci-Fi",
  Horror: "Horror", Music: "Music", Mystery: "Thriller", Thriller: "Thriller", Romance: "Romance", "TV Movie": "Drama", Soap: "Drama", Reality: "Documentary", Talk: "Documentary", News: "Documentary",
};
export const LANG: Record<string, string> = { hi: "Hindi", en: "English", ta: "Tamil", te: "Telugu", bn: "Bengali", mr: "Marathi" };

export const tmdbEnabled = () => !!process.env.TMDB_READ_ACCESS_TOKEN;

export class TmdbError extends Error { constructor(public status: number, msg: string) { super(msg); } }

/** GET a TMDB v3 path. Retries on 429 (respecting Retry-After), 5xx and network errors. */
export async function tmdbGet<T = any>(path: string, params: Record<string, string | number | undefined> = {}, tries = 4): Promise<T> {
  const token = process.env.TMDB_READ_ACCESS_TOKEN;
  if (!token) throw new TmdbError(0, "TMDB_READ_ACCESS_TOKEN is not set");
  const url = new URL(TMDB_API + path);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 12000);
      const res = await fetch(url, { headers: { Authorization: `Bearer ${token}`, accept: "application/json" }, signal: ctl.signal, cache: "no-store" });
      clearTimeout(timer);
      if (res.status === 429 || res.status >= 500) { last = new TmdbError(res.status, `TMDB returned ${res.status}`); await new Promise((r) => setTimeout(r, (Number(res.headers.get("retry-after")) || i + 1) * 1000)); continue; }
      if (res.status === 401) throw new TmdbError(401, "TMDB rejected the token. Check TMDB_READ_ACCESS_TOKEN.");
      if (!res.ok) throw new TmdbError(res.status, `TMDB returned ${res.status} for ${path}`);
      return (await res.json()) as T;
    } catch (e) {
      if (e instanceof TmdbError && e.status !== 429 && e.status < 500) throw e;
      last = e; await new Promise((r) => setTimeout(r, (i + 1) * 600));
    }
  }
  throw last instanceof Error ? last : new TmdbError(0, "Could not reach TMDB");
}

let genreNames: Record<number, string> | undefined;
export async function tmdbGenres(): Promise<Record<number, string>> {
  if (genreNames) return genreNames;
  const [m, t] = await Promise.all([tmdbGet<{ genres: { id: number; name: string }[] }>("/genre/movie/list", { language: "en" }), tmdbGet<{ genres: { id: number; name: string }[] }>("/genre/tv/list", { language: "en" })]);
  genreNames = Object.fromEntries([...m.genres, ...t.genres].map((g) => [g.id, g.name]));
  return genreNames;
}
export const mapGenres = (names: string[]) => [...new Set(names.map((n) => GENRE_MAP[n]).filter(Boolean))];
