import { Star } from "lucide-react";
import type { TitleCard } from "@/contracts";
import { mins } from "./client";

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
