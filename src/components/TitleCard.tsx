"use client";
import type { TitleCard as Card } from "@/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Bookmark, BookmarkCheck, Star } from "lucide-react";
import Link from "next/link";
import { useToast } from "@/ui";
import { SafeImg } from "./home/parts";
import { ageText, api, errCode, errMsg, useMe } from "@/lib/client";
import { REAL_AUTH } from "@/lib/flags";
import { metaParts, RealRating } from "@/lib/meta";

type Saved = { items: Card[] };

/**
 * Is this title in the profile's My List? The real catalogue's cards do not say, so the list itself is the answer: it is read once per
 * profile and every button on the page shares it. The demo's cards carry the flag.
 */
export function useInMyList(card: Card): boolean {
  const { profile } = useMe();
  const saved = useQuery({ queryKey: ["watchlist", profile?.id], queryFn: api.getWatchlist, enabled: REAL_AUTH && !!profile, staleTime: 30_000 });
  return REAL_AUTH ? !!saved.data?.items.some((c) => c.id === card.id) : !!card.inWatchlist;
}

export function SaveButton({ card, className = "", label }: { card: Card; className?: string; label?: boolean }) {
  const { profile } = useMe();
  const qc = useQueryClient();
  const { toast } = useToast();
  const inList = useInMyList(card);
  const key = ["watchlist", profile?.id];
  const m = useMutation({
    mutationFn: (on: boolean) => api.setWatchlist(card.id, on),
    // The button flips at once; if the server says no, it flips back and says why.
    onMutate: async (on) => {
      if (!REAL_AUTH) return undefined;
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData<Saved>(key);
      qc.setQueryData<Saved>(key, (old) => old && { ...old, items: on ? [{ ...card, inWatchlist: true }, ...old.items.filter((c) => c.id !== card.id)] : old.items.filter((c) => c.id !== card.id) });
      return { before };
    },
    onSuccess: (r) => {
      toast(r.inWatchlist ? `Added ${card.name} to My List` : `Removed ${card.name} from My List`);
      if (!REAL_AUTH) { qc.invalidateQueries({ queryKey: ["home"] }); qc.invalidateQueries({ queryKey: ["titles"] }); qc.invalidateQueries({ queryKey: ["title", card.id] }); }
    },
    onError: (e, _on, ctx) => { if (ctx?.before) qc.setQueryData(key, ctx.before); toast(errMsg(e), "bad"); },
    onSettled: () => { qc.invalidateQueries({ queryKey: ["watchlist"] }); },
  });
  if (!profile) return null;
  return (
    <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); m.mutate(!inList); }} disabled={m.isPending} aria-pressed={inList} aria-label={inList ? `Remove ${card.name} from My List` : `Add ${card.name} to My List`}
      className={`grid size-9 place-items-center rounded-full bg-black/60 text-white backdrop-blur transition hover:bg-white hover:text-black ${className}`}>
      {inList ? <BookmarkCheck className="size-4" /> : <Bookmark className="size-4" />}
      {label && <span className="hidden text-[15px] font-semibold sm:inline">{inList ? "In My List" : "Add to My List"}</span>}
    </button>
  );
}

export function RemindButton({ card, variant = "default", next = "/coming-soon" }: { card: Card; variant?: "default" | "solid"; next?: string }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { signedIn } = useMe();
  const m = useMutation({
    mutationFn: () => api.setReminder(card.id, !card.reminder),
    onSuccess: (r) => { toast(r.reminder ? `We will remind you about ${card.name}` : "Reminder removed"); qc.invalidateQueries(); },
    onError: (e) => toast(errMsg(e), errCode(e) === "coming_soon" ? "info" : "bad"),
  });
  if (variant === "solid") {
    // Homepage Coming Soon card: a full-size button. Signed-out visitors are sent to log in first, as before.
    const cls = `inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-md px-4 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-60 ${card.reminder ? "border border-amber bg-amber/15 text-amber" : "bg-amber text-[#14110b] hover:bg-[#f2d584]"}`;
    if (!signedIn && !REAL_AUTH) return <Link href={`/login?next=${encodeURIComponent(next)}`} className={cls}><Bell className="size-4" aria-hidden />Remind Me</Link>;
    return <button onClick={() => m.mutate()} disabled={m.isPending} aria-pressed={!!card.reminder} className={cls}><Bell className={`size-4 ${card.reminder ? "fill-current" : ""}`} aria-hidden />{card.reminder ? "Reminder set" : "Remind Me"}</button>;
  }
  if (!signedIn && !REAL_AUTH) return <Link href={`/login?next=${encodeURIComponent(next)}`} className="text-xs text-amber hover:underline">Sign in to get reminded</Link>;
  return (
    <button onClick={() => m.mutate()} disabled={m.isPending} aria-pressed={!!card.reminder} className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold ${card.reminder ? "border-amber bg-amber/15 text-amber" : "border-line text-muted hover:text-white"}`}>
      <Bell className="size-3.5" aria-hidden />{card.reminder ? "Reminder set" : "Remind me"}
    </button>
  );
}

export function PosterCard({ card, rank, className = "", alwaysSave, replace }: { card: Card; rank?: number; className?: string; alwaysSave?: boolean; /** Inside the title popup: open the next title in place of this one, so one Close still closes the popup. */ replace?: boolean }) {
  return (
    <div className={`group relative shrink-0 ${rank ? "w-[200px] sm:w-[230px]" : "w-[138px] sm:w-[168px] lg:w-[184px]"} snap-start ${className}`}>
      <Link href={`/title/${card.id}`} replace={replace} className="relative flex items-end" aria-label={`${card.name}${card.comingSoon ? ", coming soon" : ""}`}>
        {rank && <span aria-hidden className="font-display -mr-5 mb-[-6px] w-[92px] shrink-0 select-none text-right text-[150px] leading-[0.78] text-transparent [-webkit-text-stroke:2px_var(--color-amber)]">{rank}</span>}
        <span className={`relative block aspect-[2/3] overflow-hidden rounded-md bg-surface-2 transition-transform duration-150 ease-main [@media(hover:hover)]:group-hover:-translate-y-2 ${rank ? "w-[120px] sm:w-[140px]" : "w-full"}`}>
          <SafeImg src={card.poster} className="size-full" />
          <span className="absolute left-1.5 top-1.5 flex gap-1">
            {card.access === "rent_buy" && <span className="rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-amber">RENT</span>}
            {card.comingSoon && <span className="rounded bg-amber px-1.5 py-0.5 text-[10px] font-bold text-black">SOON</span>}
          </span>
          {card.progressPct !== undefined && <span className="absolute inset-x-0 bottom-0 h-1 bg-black/60"><span className="block h-full bg-amber" style={{ width: `${card.progressPct}%` }} /></span>}
        </span>
      </Link>
      {!rank && <SaveButton card={card} className={`absolute right-1.5 top-1.5 opacity-100 focus-visible:opacity-100 ${alwaysSave ? "" : "sm:opacity-0 sm:group-hover:opacity-100"}`} />}
      {!rank && (
        <div className="mt-2 px-0.5">
          <p className="truncate text-sm font-medium">{card.name}</p>
          <p className="flex items-center gap-1.5 text-xs text-dim">
            {card.episodeLabel ? <span className="min-w-0 truncate text-amber" data-testid="episode-label">{card.episodeLabel}</span> : !REAL_AUTH && card.type === "series" && card.seasons ? <span>{card.seasons} Season{card.seasons > 1 ? "s" : ""}</span> : <span>{card.year || null}</span>}
            {card.type === "movie" && <><span aria-hidden>·</span><span>{ageText(card.ageRating)}</span>{!REAL_AUTH && <><span aria-hidden>·</span><span className="inline-flex items-center gap-0.5"><Star className="size-3 fill-amber text-amber" aria-hidden />{card.rating.toFixed(1)}</span></>}</>}
            {REAL_AUTH && typeof card.avgRating === "number" && <><span aria-hidden>·</span><RealRating card={card} className="size-3" /></>}
          </p>
          {REAL_AUTH && !card.episodeLabel && metaParts(card).length > 0 && <p className="truncate text-xs text-dim" data-testid="card-meta">{metaParts(card).join(" · ")}</p>}
        </div>
      )}
    </div>
  );
}

export function PosterGrid({ items, dense }: { items: Card[]; dense?: boolean }) {
  return <div className={`grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 ${dense ? "xl:grid-cols-7" : "xl:grid-cols-6"} [&>div]:w-full`}>{items.map((c) => <PosterCard key={c.id} card={c} />)}</div>;
}
