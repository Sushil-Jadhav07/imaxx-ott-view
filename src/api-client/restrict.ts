/**
 * In real mode the demo catalogue is fetched anonymously (the demo server has never heard of the real profile),
 * so the active profile's Kids and age limits are applied here, the same way the demo server applies its own.
 */
import type { HomePayload, TitleCard } from "../contracts";

export interface Restriction { kids: boolean; maxAge: number }
export const allowed = (r: Restriction, c: Pick<TitleCard, "kids" | "ageRating">) => (!r.kids || c.kids) && c.ageRating <= r.maxAge;

export function restrictHome(h: HomePayload, r: Restriction): HomePayload {
  const ok = (c: TitleCard) => allowed(r, c);
  const rows = h.rows.map((row) => ({ ...row, items: row.items.filter(ok) })).filter((row) => row.kind === "banner" || row.items.length);
  const pool = [...new Map(rows.flatMap((row) => (row.kind === "upcoming" ? [] : row.items)).map((c) => [c.id, c])).values()];
  let hero = h.hero.filter((b) => (b.title ? ok(b.title) : !b.titleId));
  if (!hero.length) hero = pool.filter((c) => c.backdrop).slice(0, 3).map((c, i) => ({
    id: `auto-${c.id}`, kind: "hero" as const, titleId: c.id, headline: c.name, subtitle: c.tagline, ctaLabel: "View", ctaHref: `/title/${c.id}`,
    image: c.backdrop, artHue: 0, artStyle: "abstract" as const, order: i, active: true, title: c,
  }));
  const feature = h.discover.feature && ok(h.discover.feature) ? h.discover.feature : pool.find((c) => c.type === "movie");
  const covers = (kind: string) => (rows.find((row) => row.kind === kind)?.items ?? pool).slice(0, 3).map((c) => c.poster);
  return {
    ...h, hero, rows, genres: h.genres.filter((g) => pool.some((c) => c.genres.includes(g))),
    discover: { ...h.discover, feature, shortcuts: h.discover.shortcuts.map((s) => ({ ...s, covers: covers(s.kind) })) },
  };
}
