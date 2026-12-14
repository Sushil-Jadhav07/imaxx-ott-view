"use client";
import { useQuery } from "@tanstack/react-query";
import { Bell, BookmarkX, History } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { buttonClass, EmptyState, ErrorState, Skeleton } from "@/ui";
import { api, errMsg, fmtDate, useMe } from "@/lib/client";
import { RequireAuth } from "./Guard";
import { PosterCard, PosterGrid, RemindButton } from "./TitleCard";

export function MyList() {
  return <RequireAuth profile><MyListInner /></RequireAuth>;
}
function MyListInner() {
  const { profile } = useMe();
  const [tab, setTab] = useState<"list" | "history">("list");
  const wl = useQuery({ queryKey: ["watchlist", profile?.id], queryFn: api.getWatchlist });
  const hi = useQuery({ queryKey: ["history", profile?.id], queryFn: api.getHistory, enabled: tab === "history" });
  const q = tab === "list" ? wl : hi;
  return (
    <div className="mx-auto max-w-[1500px] px-4 py-8 sm:px-6 lg:px-10">
      <h1 className="font-display text-5xl sm:text-6xl">My List</h1>
      <p className="mt-1 text-sm text-muted">Saved titles and history belong to the {profile?.name} profile only.</p>
      <div role="tablist" aria-label="My List sections" className="mt-5 flex gap-2">
        {([["list", "Saved"], ["history", "Watch history"]] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`h-10 rounded-full border px-4 text-sm font-medium ${tab === k ? "border-amber bg-amber/15 text-amber" : "border-line text-muted hover:text-white"}`}>{l}</button>)}
      </div>
      <div className="mt-6">
        {q.isLoading ? <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="aspect-[2/3]" />)}</div>
          : q.error ? <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} />
          : tab === "list" ? (wl.data!.items.length ? <PosterGrid items={wl.data!.items} /> : <EmptyState icon={<BookmarkX className="size-8" />} title="Your list is empty" action={<Link href="/browse" className={buttonClass()}>Find something to save</Link>}>Tap the bookmark on any title to keep it here.</EmptyState>)
          : (hi.data!.items.length ? <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-4 lg:grid-cols-6">{hi.data!.items.map((h) => <li key={h.id + (h.episodeId ?? "")}><PosterCard card={h} className="!w-full" /><p className="mt-1 text-xs text-dim">{h.completed ? "Finished" : `${h.progressPct}% watched`} · {fmtDate(h.watchedAt)}</p></li>)}</ul> : <EmptyState icon={<History className="size-8" />} title="Nothing watched yet">Titles you play on this profile show up here.</EmptyState>)}
      </div>
    </div>
  );
}

export function ComingSoon() {
  const { me } = useMe();
  const q = useQuery({ queryKey: ["titles", me?.activeProfileId ?? "guest", "upcoming"], queryFn: () => api.getHome(), select: (h) => h.rows.find((r) => r.kind === "upcoming")?.items ?? [] });
  return (
    <div className="mx-auto max-w-[1500px] px-4 py-8 sm:px-6 lg:px-10">
      <h1 className="font-display text-5xl sm:text-6xl">Coming soon</h1>
      <p className="mt-1 text-sm text-muted">Tap Remind me and the reminder appears in your notifications. Demo: no push is sent.</p>
      {q.isLoading ? <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-48" />)}</div>
        : q.error ? <div className="mt-6"><ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} /></div>
        : !q.data?.length ? <div className="mt-6"><EmptyState icon={<Bell className="size-8" />} title="No upcoming releases">Check back soon.</EmptyState></div>
        : <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{q.data.map((c) => (
          <li key={c.id} className="flex gap-4 rounded-xl border border-line bg-surface p-3">
            <Link href={`/title/${c.id}`}><img src={c.poster} alt="" className="aspect-[2/3] w-28 rounded-lg object-cover" /></Link>
            <div className="grid min-w-0 flex-1 content-between gap-3"><div><Link href={`/title/${c.id}`} className="font-semibold hover:text-amber">{c.name}</Link><p className="text-sm text-muted">{c.genres.join(" · ")}</p><p className="mt-1 text-sm text-amber">Releases {fmtDate(c.releaseDate)}</p><p className="mt-1 line-clamp-2 text-xs text-dim">{c.tagline}</p></div><div><RemindButton card={c} /></div></div>
          </li>))}</ul>}
    </div>
  );
}
