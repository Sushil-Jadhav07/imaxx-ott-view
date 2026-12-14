"use client";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Radio } from "lucide-react";
import Link from "next/link";
import { Badge, EmptyState, ErrorState, Notice, Skeleton } from "@/ui";
import { api, errMsg, fmtDateTime } from "@/lib/client";
import { RequireAuth } from "./Guard";

export function LiveList() { return <RequireAuth profile><ListInner /></RequireAuth>; }
function ListInner() {
  const q = useQuery({ queryKey: ["live"], queryFn: api.getLiveList, refetchInterval: 15000 });
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <h1 className="font-display text-5xl sm:text-6xl">Live</h1>
      <p className="mt-1 text-sm text-muted">Streams are scheduled and run by approved creators. You can watch; broadcast controls live in the Admin dashboard.</p>
      <div className="mt-6">{q.isLoading ? <Skeleton className="h-48" /> : q.error ? <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} />
        : !q.data!.items.length ? <EmptyState icon={<Radio className="size-8" />} title="Nothing scheduled">Live streams show up here when a creator schedules one.</EmptyState>
        : <ul className="grid gap-4 sm:grid-cols-2">{q.data!.items.map((l) => (
          <li key={l.id}><Link href={`/live/${l.id}`} className="group block overflow-hidden rounded-xl border border-line bg-surface focus-visible:outline-offset-2">
            <div className="relative aspect-video"><img src={l.poster} alt="" className="size-full object-cover" /><span className="absolute left-3 top-3"><Badge tone={l.status === "live" ? "bad" : "neutral"}>{l.status === "live" ? "LIVE" : l.status}</Badge></span></div>
            <div className="p-3"><p className="font-medium group-hover:text-amber">{l.title}</p><p className="text-sm text-muted">{l.creatorName} · {l.status === "live" ? "On air now" : l.status === "ended" ? "Ended" : fmtDateTime(l.scheduledAt)}</p></div></Link></li>))}</ul>}</div>
    </div>
  );
}

export function LiveWatch({ id }: { id: string }) { return <RequireAuth profile><WatchInner id={id} /></RequireAuth>; }
function WatchInner({ id }: { id: string }) {
  const q = useQuery({ queryKey: ["live", id], queryFn: () => api.getLive(id), refetchInterval: 8000, retry: false });
  if (q.isLoading) return <div className="p-6"><Skeleton className="mx-auto aspect-video max-w-4xl" /></div>;
  if (q.error) return <div className="mx-auto max-w-xl p-6"><ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} /></div>;
  const l = q.data!;
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
      <Link href="/live" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-white"><ArrowLeft className="size-4" aria-hidden />All live streams</Link>
      <div className="aspect-video overflow-hidden rounded-xl border border-line bg-black">
        {l.sourceUrl ? <video src={l.sourceUrl} autoPlay muted loop playsInline controls className="size-full" data-testid="live-video" />
          : <div className="relative size-full"><img src={l.poster} alt="" className="size-full object-cover opacity-50" /><div className="absolute inset-0 grid place-items-center text-center"><div><Badge>{l.status}</Badge><p className="mt-3 text-lg font-medium">{l.status === "scheduled" ? `Starts ${fmtDateTime(l.scheduledAt)}` : l.status === "ended" ? "This stream has ended" : "The creator is offline right now"}</p></div></div></div>}
      </div>
      <div className="mt-4 flex items-center gap-2"><h1 className="font-display text-4xl">{l.title}</h1>{l.status === "live" && <Badge tone="bad">LIVE</Badge>}</div>
      <p className="text-sm text-muted">{l.creatorName}</p><p className="mt-3 max-w-prose text-muted">{l.description}</p>
      <Notice tone="info" className="mt-4">Viewers watch only. Start, stop and scheduling controls are available to creators in the Admin dashboard. The demo stream loops a bundled sample clip.</Notice>
    </div>
  );
}
