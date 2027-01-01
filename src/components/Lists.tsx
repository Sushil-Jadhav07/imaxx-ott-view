"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, BookmarkX, Check, History, Play, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { buttonClass, EmptyState, ErrorState, Skeleton, useToast } from "@/ui";
import type { HistoryRow } from "@/api-client";
import { api, errMsg, fmtDate, mins, useMe } from "@/lib/client";
import { REAL_AUTH } from "@/lib/flags";
import { PageBand, PillTabs, SafeImg, WRAP } from "./home/parts";
import { RequireAuth } from "./Guard";
import { PosterCard, RemindButton } from "./TitleCard";

export function MyList() {
  return <RequireAuth profile><MyListInner /></RequireAuth>;
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
function dayGroup(iso: string) {
  const days = Math.floor((startOfDay(new Date()) - startOfDay(new Date(iso))) / 864e5);
  return days <= 0 ? "Today" : days === 1 ? "Yesterday" : days < 7 ? "Earlier this week" : "Earlier";
}
const watchedAt = (iso: string) => { const g = dayGroup(iso); const t = new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }); return g === "Today" || g === "Yesterday" ? `Watched ${g}, ${t}` : `Watched ${fmtDate(iso)}`; };

function HistoryList({ items }: { items: HistoryRow[] }) {
  const qc = useQueryClient(); const { toast } = useToast();
  // Real API only: dropping a title from history also drops it from Continue watching.
  const remove = useMutation({
    mutationFn: (h: HistoryRow) => api.removeHistory!(h.id),
    onSuccess: (_r, h) => { toast(`Removed ${h.name} from your history`); qc.invalidateQueries({ queryKey: ["history"] }); qc.invalidateQueries({ queryKey: ["home"] }); qc.invalidateQueries({ queryKey: ["title", h.id] }); },
    onError: (e) => toast(errMsg(e), "bad"),
  });
  const groups: [string, HistoryRow[]][] = [];
  for (const h of items) { const g = dayGroup(h.watchedAt); const last = groups[groups.length - 1]; if (last && last[0] === g) last[1].push(h); else groups.push([g, [h]]); }
  return (
    <div className="grid gap-8">
      {groups.map(([g, rows]) => (
        <section key={g} aria-label={g}>
          <div className="mb-3 flex items-center gap-4"><h2 className="shrink-0 text-xl font-semibold">{g}</h2><span aria-hidden className="h-px flex-1 bg-line" /></div>
          <ul className="grid gap-3">
            {rows.map((h) => (
              <li key={h.id + (h.episodeId ?? "") + h.watchedAt} className="grid grid-cols-[120px_1fr] items-center gap-x-4 gap-y-3 overflow-hidden rounded-xl border border-line bg-surface p-2.5 sm:grid-cols-[200px_minmax(0,1fr)_minmax(0,1.1fr)_auto] sm:gap-x-6">
                <Link href={`/title/${h.id}`} aria-hidden tabIndex={-1} className="block aspect-video overflow-hidden rounded-lg bg-surface-3"><SafeImg src={h.backdrop || h.poster} className="size-full" /></Link>
                <div className="min-w-0">
                  <Link href={`/title/${h.id}`} className="block truncate font-display text-2xl leading-tight tracking-wide hover:text-amber sm:text-[1.7rem]">{h.name}</Link>
                  <p className="truncate text-[13px] text-dim">{[h.type === "movie" ? "Movie" : "Series", h.episodeLabel, String(h.year), h.type === "movie" ? mins(h.runtimeMin) : ""].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="col-span-2 min-w-0 sm:col-span-1">
                  <p className="text-[13px] text-muted">{watchedAt(h.watchedAt)}</p>
                  <div className="mt-1.5 flex items-center gap-3"><span className="h-1.5 flex-1 overflow-hidden rounded-full bg-text/15"><span className="block h-full bg-amber" style={{ width: `${h.completed ? 100 : Math.min(100, h.progressPct ?? 0)}%` }} /></span><span className="w-10 text-right text-xs text-muted">{h.completed ? 100 : Math.min(100, h.progressPct ?? 0)}%</span></div>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  {h.completed
                    ? <span className={buttonClass("outline", "md", "pointer-events-none w-full min-w-28 border-line text-muted sm:w-auto")}><Check className="size-4" aria-hidden />Watched</span>
                    : <Link href={REAL_AUTH && h.type === "series" && !h.episodeId ? `/title/${h.id}` : `/watch/${h.id}${h.episodeId ? `?ep=${h.episodeId}` : ""}`} className={buttonClass("primary", "md", "w-full min-w-28 sm:w-auto")}><Play className="size-4 fill-current" aria-hidden />Resume</Link>}
                  {api.removeHistory && <button type="button" onClick={() => remove.mutate(h)} disabled={remove.isPending && remove.variables?.id === h.id} aria-label={`Remove ${h.name} from history`} className="mt-2 inline-flex items-center gap-1 text-xs text-dim hover:text-text disabled:opacity-50"><X className="size-3.5" aria-hidden />Remove</button>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function MyListInner() {
  const { profile } = useMe();
  const [tab, setTab] = useState<"list" | "history">("list");
  const wl = useQuery({ queryKey: ["watchlist", profile?.id], queryFn: api.getWatchlist });
  const hi = useQuery({ queryKey: ["history", profile?.id], queryFn: api.getHistory, enabled: tab === "history" });
  const q = tab === "list" ? wl : hi;
  const band = (tab === "list" ? wl.data?.items : hi.data?.items)?.find((x) => x.backdrop)?.backdrop;
  return (
    <>
      <PageBand title="My List" image={band} sub={<>Saved titles and history belong to the {profile?.name} profile only.</>}>
        <div className="mt-5"><PillTabs label="My List sections" value={tab} onChange={setTab} items={[{ key: "list", label: "Saved" }, { key: "history", label: "Watch History" }]} /></div>
      </PageBand>
      <div className={`${WRAP} py-6 sm:py-8`}>
        {q.isLoading ? <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="aspect-[2/3]" />)}</div>
          : q.error ? <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} />
          : tab === "list" ? (wl.data!.items.length
            ? <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 [&>div]:w-full">{wl.data!.items.map((c) => <PosterCard key={c.id} card={c} alwaysSave />)}</div>
            : <EmptyState icon={<BookmarkX className="size-8" />} title="Your list is empty" action={<Link href="/movies" className={buttonClass()}>Browse Movies</Link>}>Tap the bookmark on any title to keep it here.</EmptyState>)
          : (hi.data!.items.length ? <HistoryList items={hi.data!.items} /> : <EmptyState icon={<History className="size-8" />} title="Nothing watched yet" action={<Link href="/movies" className={buttonClass()}>Find something to watch</Link>}>Titles you play on this profile show up here.</EmptyState>)}
      </div>
    </>
  );
}

export function ComingSoon() {
  const { me } = useMe();
  const q = useQuery({ queryKey: ["titles", me?.activeProfileId ?? "guest", "upcoming"], queryFn: () => api.getHome(), select: (h) => h.rows.find((r) => r.kind === "upcoming")?.items ?? [] });
  return (
    <div className="mx-auto max-w-[1500px] px-4 pb-8 pt-20 sm:px-6 lg:px-10 lg:pt-16">
      <h1 className="text-[32px] font-bold leading-tight tracking-[-1px] sm:text-[40px]">Coming soon</h1>
      <p className="mt-1 text-sm text-muted">{REAL_AUTH ? "Upcoming titles on IMAXX TV. Reminders are coming soon." : "Tap Remind me and the reminder appears in your notifications. Demo: no push is sent."}</p>
      {q.isLoading ? <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-48" />)}</div>
        : q.error ? <div className="mt-6"><ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} /></div>
        : !q.data?.length ? <div className="mt-6"><EmptyState icon={<Bell className="size-8" />} title="No upcoming releases">Check back soon.</EmptyState></div>
        : <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{q.data.map((c) => (
          <li key={c.id} className="flex gap-4 rounded-xl border border-line bg-surface p-3">
            <Link href={`/title/${c.id}`}><SafeImg src={c.poster} className="aspect-[2/3] w-28 rounded-lg" /></Link>
            <div className="grid min-w-0 flex-1 content-between gap-3"><div><Link href={`/title/${c.id}`} className="font-semibold hover:text-amber">{c.name}</Link><p className="text-sm text-muted">{c.genres.join(" · ")}</p>{c.releaseDate && <p className="mt-1 text-sm text-amber">Releases {fmtDate(c.releaseDate)}</p>}<p className="mt-1 line-clamp-2 text-xs text-dim">{c.tagline}</p></div><div><RemindButton card={c} /></div></div>
          </li>))}</ul>}
    </div>
  );
}
