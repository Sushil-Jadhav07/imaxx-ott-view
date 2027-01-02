import { Star } from "lucide-react";
import type { TitleCard } from "@/contracts";
import { mins } from "./client";
import { REAL_AUTH } from "./flags";

/** "Drama · Hindi · 2h 1m" for a movie, "Drama · Hindi · 2 Seasons" for a series. Anything the API did not send is left out. */
export function metaParts(c: Pick<TitleCard, "type" | "genres" | "language" | "runtimeMin" | "seasons">, seasons?: number): string[] {
  const n = seasons ?? c.seasons;
  return [
    c.genres.slice(0, 2).join(", "), c.language,
    c.type === "movie" ? (c.runtimeMin ? mins(c.runtimeMin) : "") : n ? `${n} Season${n > 1 ? "s" : ""}` : "",
  ].filter(Boolean);
}

/** "★ 4.3 (128)". Nothing at all until the first rating (average null). */
export function RealRating({ card, className = "size-3.5" }: { card: Pick<TitleCard, "avgRating" | "ratingTotal">; className?: string }) {
  if (typeof card.avgRating !== "number") return null;
  return (
    <span className="inline-flex items-center gap-1" data-testid="avg-rating" aria-label={`Rated ${card.avgRating.toFixed(1)} out of 5${card.ratingTotal ? `, ${card.ratingTotal} ratings` : ""}`}>
      <Star className={`${className} fill-amber text-amber`} aria-hidden />{card.avgRating.toFixed(1)}{card.ratingTotal ? <span className="text-dim">({card.ratingTotal})</span> : null}
    </span>
  );
}

/**
 * Under every poster: the name (600), then one dim line with the stars (only when there are some), the year and the type.
 * Real API cards carry `avgRating` (null until someone rates); the demo's carry `rating`. Anything missing is left out.
 */
export function CardCaption({ card, className = "" }: { card: Pick<TitleCard, "name" | "year" | "type" | "rating" | "avgRating" | "ratingTotal" | "episodeLabel">; className?: string }) {
  const demoStars = !REAL_AUTH && card.rating > 0;
  const rest = [card.year || "", card.type === "series" ? "Series" : "Movie"].filter(Boolean).join(" · ");
  return (
    <div className={`mt-2.5 min-w-0 px-0.5 ${className}`}>
      <p className="truncate text-[14px] font-semibold leading-snug text-text">{card.name}</p>
      <p className="mt-0.5 flex min-w-0 items-center gap-1.5 truncate text-[12px] leading-snug text-dim">
        {REAL_AUTH && typeof card.avgRating === "number" && <><RealRating card={card} className="size-3" /><span aria-hidden>·</span></>}
        {demoStars && <><span className="inline-flex items-center gap-1"><Star className="size-3 fill-amber text-amber" aria-hidden />{card.rating.toFixed(1)}</span><span aria-hidden>·</span></>}
        {card.episodeLabel ? <span className="min-w-0 truncate text-text/80" data-testid="episode-label">{card.episodeLabel}</span> : <span className="min-w-0 truncate" data-testid="card-meta">{rest}</span>}
      </p>
    </div>
  );
}
