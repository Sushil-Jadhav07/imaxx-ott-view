"use client";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, ChevronRight, Clock, Play, Radio, VideoOff } from "lucide-react";
import Link from "next/link";
import { EmptyState, ErrorState, Skeleton } from "@/ui";
import { api, errMsg } from "@/lib/client";
import type { LiveRow } from "@/api-client";
import { RequireAuth } from "./Guard";
import { goldBtn, PageBand, SafeImg, WRAP } from "./home/parts";

export const dShort = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "");
export const tShort = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }).toLowerCase() : "");

/** Red is reserved for the real Live status. Everything else uses gold or neutral outlines. */
export function Status({ s }: { s: LiveRow["status"] }) {
  if (s === "live") return <span className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-2.5 py-1 text-xs font-bold tracking-wide text-white"><span className="size-1.5 rounded-full bg-white" aria-hidden />LIVE</span>;
  const cls = s === "scheduled" ? "border-amber/70 text-amber" : "border-line text-muted";
  return <span className={`inline-flex rounded-md border px-2.5 py-1 text-xs font-semibold ${cls}`}>{s === "scheduled" ? "Scheduled" : s === "ended" ? "Ended" : "Offline"}</span>;
}

export function EventCard({ l }: { l: LiveRow }) {
  return (
    <Link href={`/live/${l.id}`} className="group grid grid-cols-[38%_1fr] overflow-hidden rounded-xl border border-line bg-surface transition hover:border-amber/70 focus-visible:outline-offset-2">
      <span className="relative block min-h-[120px] bg-surface-3"><SafeImg src={l.poster} className="absolute inset-0 size-full transition duration-500 group-hover:scale-105" /></span>
      <span className="flex min-w-0 flex-col gap-1 p-3.5 sm:p-4">
        <span className="truncate font-display text-2xl leading-tight tracking-wide group-hover:text-amber sm:text-[1.7rem]">{l.title}</span>
        <span className="text-[13px] text-amber/90">{l.creatorName}</span>
        <span className="line-clamp-2 text-sm text-muted">{l.description}</span>
        <span className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 text-sm text-text/85">
          <span className="inline-flex items-center gap-1.5"><CalendarDays className="size-4 text-muted" aria-hidden />{dShort(l.status === "live" ? l.startedAt ?? l.scheduledAt : l.scheduledAt)}</span>
          <span className="inline-flex items-center gap-1.5"><Clock className="size-4 text-muted" aria-hidden />{tShort(l.status === "live" ? l.startedAt ?? l.scheduledAt : l.scheduledAt)}</span>
          <span className="ml-auto"><Status s={l.status} /></span>
        </span>
      </span>
    </Link>
  );
}

export function LiveList() { return <RequireAuth profile><ListInner /></RequireAuth>; }
function ListInner() {
  const q = useQuery({ queryKey: ["live"], queryFn: api.getLiveList, refetchInterval: 15000 });
  if (q.isLoading) return <div className="p-6"><Skeleton className="h-[360px]" /></div>;
  if (q.error) return <div className="mx-auto max-w-xl p-6"><ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} /></div>;
  return <LiveListView items={q.data!.items} />;
}
/** The Live screen for a list of events, shared by the demo and the real API. */
export function LiveListView({ items }: { items: LiveRow[] }) {
  const live = items.filter((l) => l.status === "live");
  const upcoming = items.filter((l) => l.status === "scheduled").sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt));
  const past = items.filter((l) => l.status === "ended" || l.status === "offline").sort((a, b) => Date.parse(b.scheduledAt) - Date.parse(a.scheduledAt));
  const feat = live[0]; const next = upcoming[0];
  if (!items.length) return <div className={`${WRAP} py-10`}><EmptyState icon={<Radio className="size-8" />} title="Nothing scheduled">Live streams show up here when a creator schedules one.</EmptyState></div>;
  return (
    <>
      {feat ? (
        <section aria-label="On air now" className="relative isolate overflow-hidden border-b border-line-soft">
          <SafeImg src={feat.poster} fit="object-cover object-[65%_30%]" className="absolute inset-0 -z-10 size-full" />
          <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-bg via-bg/75 via-35% to-transparent" />
          <span aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-1/3 bg-gradient-to-t from-bg to-transparent" />
          <div className={`${WRAP} flex min-h-[360px] flex-col justify-center gap-3 py-10 sm:min-h-[400px]`}>
            <div className="self-start"><Status s="live" /></div>
            <h1 className="hero-title max-w-2xl text-[clamp(2.8rem,6vw,5.2rem)] font-normal">{feat.title}</h1>
            <p className="max-w-lg text-base text-text/85">{feat.description}</p>
            <p className="text-sm text-amber">{feat.creatorName}</p>
            <div><Link href={`/live/${feat.id}`} className={`${goldBtn} mt-1 h-12 px-7 text-base`}><Play className="size-5 fill-current" aria-hidden />Watch Live</Link></div>
          </div>
        </section>
      ) : (
        <PageBand title="Live" sub={next ? <>No stream is on air right now. Next up: <Link href={`/live/${next.id}`} className="font-semibold text-amber hover:underline">{next.title}</Link>, {dShort(next.scheduledAt)} at {tShort(next.scheduledAt)}.</> : "No stream is on air right now. Check back soon."} image={upcoming[0]?.poster ?? past[0]?.poster} />
      )}
      <div className={`${WRAP} py-8 sm:py-10`}>
        {live.length > 1 && <section aria-labelledby="also-h" className="mb-10"><h2 id="also-h" className="mb-4 text-2xl font-semibold">Also live</h2><ul className="grid gap-4 lg:grid-cols-2">{live.slice(1).map((l) => <li key={l.id}><EventCard l={l} /></li>)}</ul></section>}
        <section aria-labelledby="up-h"><h2 id="up-h" className="mb-4 text-2xl font-semibold">Upcoming Streams</h2>
          {upcoming.length ? <ul className="grid gap-4 lg:grid-cols-2">{upcoming.map((l) => <li key={l.id}><EventCard l={l} /></li>)}</ul> : <p className="rounded-xl border border-line-soft bg-surface p-5 text-sm text-muted">No streams are scheduled yet.</p>}</section>
        {past.length > 0 && <section aria-labelledby="past-h" className="mt-10"><h2 id="past-h" className="mb-4 text-2xl font-semibold">Past Streams</h2><ul className="grid gap-4 lg:grid-cols-2">{past.map((l) => <li key={l.id}><EventCard l={l} /></li>)}</ul></section>}
      </div>
    </>
  );
}

export function LiveWatch({ id }: { id: string }) { return <RequireAuth profile><WatchInner id={id} /></RequireAuth>; }
function WatchInner({ id }: { id: string }) {
  const q = useQuery({ queryKey: ["live", id], queryFn: () => api.getLive(id), refetchInterval: 8000, retry: false });
  const all = useQuery({ queryKey: ["live"], queryFn: api.getLiveList });
  if (q.isLoading) return <div className={`${WRAP} py-6`}><Skeleton className="aspect-video max-w-4xl" /></div>;
  if (q.error) return <div className="mx-auto max-w-xl p-6"><ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} /></div>;
  const l = q.data!;
  const others = (all.data?.items ?? []).filter((x) => x.id !== l.id);
  const same = others.filter((x) => x.creatorId === l.creatorId);
  const more = same.length ? same : others;
  const when = l.status === "live" ? "On air now" : l.status === "scheduled" ? `Scheduled for ${dShort(l.scheduledAt)}, ${tShort(l.scheduledAt)}` : l.status === "ended" ? `Ended ${dShort(l.endedAt ?? l.scheduledAt)}` : "Offline right now";
  return (
    <div className={`${WRAP} py-5 sm:py-8`}>
      <Link href="/live" className="mb-4 inline-flex items-center gap-1.5 text-sm text-text/85 transition hover:text-amber"><ArrowLeft className="size-4" aria-hidden />Back to Live</Link>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:gap-8">
        <div className="relative aspect-video overflow-hidden rounded-xl border border-line bg-black">
          {l.sourceUrl ? <video src={l.sourceUrl} autoPlay muted loop playsInline controls className="size-full" data-testid="live-video" />
            : <div className="relative size-full"><SafeImg src={l.poster} className="absolute inset-0 size-full opacity-40" /><div className="absolute inset-0 grid place-items-center p-6 text-center"><div><VideoOff className="mx-auto size-9 text-amber" aria-hidden /><p className="mt-3 text-lg font-semibold">{l.status === "scheduled" ? `Starts ${dShort(l.scheduledAt)} at ${tShort(l.scheduledAt)}` : l.status === "ended" ? "This stream has ended" : "The creator is offline right now"}</p><p className="mt-1 text-sm text-muted">{l.status === "scheduled" ? "The player opens here when the stream starts." : "No replay is available for this event."}</p></div></div></div>}
          {l.status === "live" && <span className="absolute left-3 top-3"><Status s="live" /></span>}
        </div>
        <div className="min-w-0">
          <p className="text-[15px] font-semibold text-amber">{l.creatorName}</p>
          <h1 className="mt-1 font-display text-4xl leading-[1] tracking-wide sm:text-5xl">{l.title}</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-text/85">{l.description}</p>
          <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm"><span className="inline-flex items-center gap-2 font-medium text-amber"><CalendarDays className="size-4" aria-hidden />{when}</span>{l.status !== "live" && <Status s={l.status} />}</p>
          {more.length > 0 && (
            <section aria-labelledby="more-h" className="mt-7 border-t border-line-soft pt-5"><h2 id="more-h" className="mb-3 text-xl font-semibold">{same.length ? `More from ${l.creatorName}` : "More live events"}</h2>
              <ul className="grid gap-3">{more.slice(0, 4).map((x) => (
                <li key={x.id}><Link href={`/live/${x.id}`} className="group grid grid-cols-[7.5rem_1fr_auto] items-center gap-3 overflow-hidden rounded-xl border border-line bg-surface p-2 transition hover:border-amber/70"><span className="relative block aspect-video overflow-hidden rounded-lg bg-surface-3"><SafeImg src={x.poster} className="size-full" /></span>
                  <span className="min-w-0"><span className="block truncate font-semibold group-hover:text-amber">{x.title}</span><span className="mt-0.5 flex items-center gap-1.5 text-[13px] text-muted"><CalendarDays className="size-3.5" aria-hidden />{x.status === "live" ? "On air now" : `${dShort(x.scheduledAt)}, ${tShort(x.scheduledAt)}`}</span></span><ChevronRight className="size-4 text-muted" aria-hidden /></Link></li>))}</ul></section>
          )}
        </div>
      </div>
    </div>
  );
}
