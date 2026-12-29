"use client";
/**
 * Live from the real API: the lists (public, filtered by the profile's age limit), the event page, reminders and playback of the HLS link
 * in the existing player. The Live screens keep the demo's design; only the data and the honest states are new.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, BellOff, BellRing, CalendarDays, ChevronRight, Lock, Play, RotateCw, Tv, VideoOff } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button, buttonClass, EmptyState, ErrorState, Skeleton, useToast } from "@/ui";
import type { LiveRow } from "@/api-client";
import { ApiClientError } from "@/api-client/core";
import { adsAllowed, liveError, liveUnavailable, liveReason, pickLiveEvent, pickLiveHome, retryAfter, scheduledAtOf, toLiveSource } from "@/api-client/live";
import { realApi, type ApiLiveCard } from "@/api-client/real";
import { errMsg, useMe } from "@/lib/client";
import { RequireAuth } from "../Guard";
import { goldBtn, SafeImg, WRAP } from "../home/parts";
import { dShort, LiveListView, Status, tShort } from "../Live";
import { Player } from "../Player";

const secs = (n: number) => { const h = Math.floor(n / 3600), m = Math.floor((n % 3600) / 60); return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`; };

/** The demo's card model, filled from a live card. Fields the API does not have stay empty. */
function toRow(c: ApiLiveCard): LiveRow {
  return {
    id: c.id, title: c.title, description: c.description ?? "", creatorId: c.creator?.id ?? "", creatorName: c.creator?.name ?? "IMAXX TV", status: c.status === "cancelled" ? "offline" : c.status,
    scheduledAt: c.scheduledAt, startedAt: c.startedAt ?? undefined, endedAt: c.endedAt ?? undefined, poster: c.bannerUrl ?? c.posterUrl ?? "", mediaId: "", peakViewers: 0, ageRating: 0,
  };
}

function useLiveProfile() { const { me } = useMe(); return me?.activeProfileId; }

export function RealLiveList() {
  const profileId = useLiveProfile();
  const { loading } = useMe();
  const q = useQuery({ queryKey: ["live", "home", profileId ?? null], queryFn: async () => pickLiveHome(await realApi.live(profileId)), refetchInterval: 15000, enabled: !loading });
  if (loading || q.isLoading) return <div className="p-6"><Skeleton className="h-[360px]" /></div>;
  if (q.error || !q.data) return <div className="mx-auto max-w-xl p-6"><ErrorState title={liveUnavailable(q.error) ? "Live is not available right now" : "Live could not load"} message={errMsg(liveError(q.error))} onRetry={() => q.refetch()} /></div>;
  // An "on air" event whose video has not arrived yet is listed as upcoming, not as LIVE.
  const onAir = q.data.live.filter((c) => c.onAir !== false);
  const waiting = q.data.live.filter((c) => c.onAir === false).map((c) => ({ ...c, status: "scheduled" as const }));
  return <LiveListView items={[...onAir, ...waiting, ...q.data.upcoming, ...q.data.replays].map(toRow)} />;
}

export function RealLiveWatch({ id }: { id: string }) {
  const { signedIn, loading, me } = useMe();
  const profileId = me?.activeProfileId;
  const { toast } = useToast(); const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["live", "event", id, profileId ?? null], queryFn: async () => pickLiveEvent(await realApi.liveEvent(id, profileId), id),
    refetchInterval: (s) => (s.state.data && s.state.data.status !== "ended" ? 10000 : false), retry: (n, e) => !(e instanceof ApiClientError && (e.status === 404 || e.code === "api_mismatch")) && n < 1, enabled: !loading,
  });
  const all = useQuery({ queryKey: ["live", "home", profileId ?? null], queryFn: async () => pickLiveHome(await realApi.live(profileId)), enabled: !loading });
  // Read only: the ad settings are respected, and no ad network is loaded on the web.
  const adsQ = useQuery({ queryKey: ["ads-config", signedIn], queryFn: () => realApi.adsConfig(), enabled: !loading, staleTime: 300_000, retry: false });
  const [reminded, setReminded] = useState<boolean | null>(null);
  const event = q.data;
  useEffect(() => { if (event?.viewer?.reminded !== undefined) setReminded(event.viewer.reminded); }, [event?.viewer?.reminded]);
  const remind = useMutation({
    mutationFn: (on: boolean) => (on ? realApi.liveRemind(id, profileId!) : realApi.liveUnremind(id, profileId!)),
    onSuccess: (r) => { setReminded(r.reminded); toast(r.reminded ? "We will remind you when it starts." : "Reminder cancelled."); },
    onError: (e) => { toast(errMsg(liveError(e)), "bad"); if (e instanceof ApiClientError && e.code === "LIVE_NOT_UPCOMING") void qc.invalidateQueries({ queryKey: ["live"] }); },
  });

  if (loading || q.isLoading) return <div className={`${WRAP} py-6`}><Skeleton className="aspect-video max-w-4xl" /></div>;
  if (q.error || !event) {
    const missing = q.error instanceof ApiClientError && q.error.code === "LIVE_NOT_FOUND";
    return <div className="mx-auto max-w-xl p-6">{missing ? <EmptyState icon={<VideoOff className="size-8" />} title="Live event not found" action={<Link href="/live" className={buttonClass()}>Back to Live</Link>}>{liveError(q.error) instanceof Error ? (liveError(q.error) as Error).message : ""}</EmptyState>
      : <ErrorState title={liveUnavailable(q.error) ? "Live is not available right now" : "This event could not load"} message={errMsg(liveError(q.error))} onRetry={() => q.refetch()} />}</div>;
  }

  const reason = liveReason(event, signedIn);
  const ads = adsAllowed(adsQ.data);
  const others = [...(all.data?.live ?? []), ...(all.data?.upcoming ?? [])].filter((x) => x.id !== event.id);
  const same = others.filter((x) => x.creator?.id && x.creator.id === event.creator?.id); const more = same.length ? same : others;
  const poster = event.bannerUrl ?? event.posterUrl ?? "";
  const row = toRow(event);
  const next = `/live/${encodeURIComponent(id)}`;
  const replay = event.status === "ended" && reason === null;
  const when = event.status === "live" ? "On air now" : event.status === "scheduled" ? `Scheduled for ${dShort(event.scheduledAt)}, ${tShort(event.scheduledAt)}` : event.status === "cancelled" ? "This event was cancelled" : `Ended ${dShort(event.endedAt ?? event.scheduledAt)}`;
  const headline = reason === "not_started" ? `Starts ${dShort(event.scheduledAt)} at ${tShort(event.scheduledAt)}` : reason === "ended" ? (event.status === "cancelled" ? "This event was cancelled" : "This stream has ended") : reason === "sign_in" ? "Sign in to watch" : reason === "subscription_required" ? "A subscription is needed to watch" : replay ? "Watch the replay" : "On air now";
  const sub = reason === "not_started" ? "The player opens here when the stream starts." : reason === "ended" ? "No replay is available for this event." : reason === "sign_in" ? "Live events are for signed-in viewers." : reason === "subscription_required" ? "See plans to start watching." : event.replaySeconds ? `Replay · ${secs(event.replaySeconds)}` : "";
  return (
    <div className={`${WRAP} py-5 sm:py-8`} data-testid="live-event">
      <Link href="/live" className="mb-4 inline-flex items-center gap-1.5 text-sm text-text/85 transition hover:text-amber"><ArrowLeft className="size-4" aria-hidden />Back to Live</Link>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:gap-8">
        <div className="relative aspect-video overflow-hidden rounded-xl border border-line bg-black">
          <SafeImg src={poster} className="absolute inset-0 size-full opacity-40" />
          <div className="absolute inset-0 grid place-items-center p-6 text-center"><div>
            {reason === "sign_in" || reason === "subscription_required" ? <Lock className="mx-auto size-9 text-amber" aria-hidden /> : reason ? <VideoOff className="mx-auto size-9 text-amber" aria-hidden /> : <Tv className="mx-auto size-9 text-amber" aria-hidden />}
            <p className="mt-3 text-lg font-semibold" data-testid="live-headline">{headline}</p>{sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              {reason === null && <Link href={`/watch/live/${encodeURIComponent(id)}`} className={`${goldBtn} h-12 px-7 text-base`} data-testid="live-watch"><Play className="size-5 fill-current" aria-hidden />{replay ? "Watch replay" : "Watch live"}</Link>}
              {reason === "sign_in" && <Link href={`/login?next=${encodeURIComponent(next)}`} className={buttonClass("primary", "lg")}>Sign in</Link>}
              {reason === "subscription_required" && <Link href={`/plans?next=${encodeURIComponent(next)}`} className={buttonClass("primary", "lg")}>See plans</Link>}
              {event.status === "scheduled" && signedIn && (
                <Button size="lg" variant={reminded ? "secondary" : "primary"} loading={remind.isPending} disabled={!profileId} onClick={() => remind.mutate(!reminded)} data-testid="live-remind">
                  {reminded ? <><BellOff className="size-5" aria-hidden />Cancel reminder</> : <><BellRing className="size-5" aria-hidden />Remind me</>}</Button>)}
            </div>
          </div></div>
          {event.status === "live" && event.onAir !== false && <span className="absolute left-3 top-3"><Status s="live" /></span>}
        </div>
        <div className="min-w-0">
          {event.creator && <p className="text-[15px] font-semibold text-amber">{event.creator.name}</p>}
          <h1 className="mt-1 font-display text-4xl leading-[1] tracking-wide sm:text-5xl">{event.title}</h1>
          {event.description && <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-text/85">{event.description}</p>}
          <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm"><span className="inline-flex items-center gap-2 font-medium text-amber"><CalendarDays className="size-4" aria-hidden />{when}</span>{event.status !== "live" && <Status s={row.status} />}</p>
          {ads.enabled && <p className="mt-2 text-xs text-dim" data-testid="ads-note">{ads.note}</p>}
          <p className="mt-2 text-xs text-dim">{event.access === "subscription" ? "Included with a subscription" : "Free to watch"}{event.ageRating ? ` · ${event.ageRating}` : ""}</p>
          {more.length > 0 && (
            <section aria-labelledby="more-h" className="mt-7 border-t border-line-soft pt-5"><h2 id="more-h" className="mb-3 text-xl font-semibold">{same.length ? `More from ${event.creator?.name}` : "More live events"}</h2>
              <ul className="grid gap-3">{more.slice(0, 4).map((x) => (
                <li key={x.id}><Link href={`/live/${x.id}`} className="group grid grid-cols-[7.5rem_1fr_auto] items-center gap-3 overflow-hidden rounded-xl border border-line bg-surface p-2 transition hover:border-amber/70"><span className="relative block aspect-video overflow-hidden rounded-lg bg-surface-3"><SafeImg src={x.bannerUrl ?? x.posterUrl ?? ""} className="size-full" /></span>
                  <span className="min-w-0"><span className="block truncate font-semibold group-hover:text-amber">{x.title}</span><span className="mt-0.5 flex items-center gap-1.5 text-[13px] text-muted"><CalendarDays className="size-3.5" aria-hidden />{x.status === "live" ? "On air now" : `${dShort(x.scheduledAt)}, ${tShort(x.scheduledAt)}`}</span></span><ChevronRight className="size-4 text-muted" aria-hidden /></Link></li>))}</ul></section>
          )}
        </div>
      </div>
    </div>
  );
}

/** /watch/live/{id}: asks for the HLS link and opens the existing player. Each documented refusal gets its own plain screen. */
export function RealLivePlay({ id }: { id: string }) { return <RequireAuth profile><PlayInner id={id} /></RequireAuth>; }
function PlayInner({ id }: { id: string }) {
  const { me } = useMe(); const profileId = me?.activeProfileId;
  const [attempt, setAttempt] = useState(0);
  const q = useQuery({ queryKey: ["live", "play", id, profileId, attempt], queryFn: () => realApi.livePlay(id, profileId!), enabled: !!profileId, retry: false, staleTime: Infinity, gcTime: 0 });
  const err = q.error as ApiClientError | null;
  // The broadcaster is on air but no video has arrived: ask again after the time the server names.
  const [wait, setWait] = useState(0);
  useEffect(() => {
    if (err?.code !== "STREAM_OFFLINE") return;
    const n = retryAfter(err); setWait(n);
    const t = setInterval(() => setWait((w) => { if (w <= 1) { clearInterval(t); setAttempt((a) => a + 1); return 0; } return w - 1; }), 1000);
    return () => clearInterval(t);
  }, [err]);
  const back = `/live/${encodeURIComponent(id)}`;
  const poster = useQuery({ queryKey: ["live", "event", id, profileId ?? null], queryFn: async () => pickLiveEvent(await realApi.liveEvent(id, profileId), id), retry: false, enabled: !!profileId }).data;

  if (q.data) return <Player key={q.data.hlsUrl} source={toLiveSource(q.data, poster?.bannerUrl ?? poster?.posterUrl ?? "")} backHref={back} />;
  if (!err) return <div className="grid h-dvh place-items-center bg-black" aria-busy="true" aria-label="Opening the live stream"><div className="grid gap-3 text-center"><Skeleton className="mx-auto h-8 w-56 bg-white/10" /><p className="text-sm text-muted">Opening the stream…</p></div></div>;
  const at = scheduledAtOf(err);
  const view: Record<string, { title: string; text: string }> = {
    LIVE_NOT_STARTED: { title: "Not started yet", text: at ? `This event starts ${dShort(at)} at ${tShort(at)}. Come back then, or set a reminder on the event page.` : "This event has not started yet." },
    LIVE_ENDED: { title: "This stream has ended", text: "There is no replay for this event." },
    LIVE_NOT_FOUND: { title: "Live event not found", text: "It may have been removed." },
    PAYMENT_REQUIRED: { title: "Subscribe to watch", text: "A subscription is needed to watch this event." },
    LIVE_NOT_CONFIGURED: { title: "Live is not available right now", text: "Live is not available right now. Please check back later." },
    STREAM_OFFLINE: { title: "Waiting for the stream", text: `The broadcaster is on air but the video has not arrived yet. Trying again in ${wait}s.` },
  };
  const v = view[err.code] ?? { title: "Cannot play this right now", text: errMsg(liveError(err)) };
  return (
    <div className="grid min-h-dvh place-items-center bg-bg px-4 py-10" data-testid="live-denied" data-code={err.code}>
      <div className="grid max-w-lg justify-items-center gap-4 text-center">
        <h1 className="font-display text-5xl">{v.title}</h1>
        <p className="text-muted" data-testid="live-denied-message">{v.text}</p>
        <div className="flex flex-wrap justify-center gap-3">
          {err.code === "PAYMENT_REQUIRED" && <Link href={`/plans?next=${encodeURIComponent(back)}`} className={buttonClass("primary", "lg")}>See plans</Link>}
          {err.code === "STREAM_OFFLINE" ? <Button size="lg" variant="secondary" onClick={() => setAttempt((a) => a + 1)}><RotateCw className="size-4" aria-hidden />Try now</Button>
            : !["LIVE_NOT_STARTED", "LIVE_ENDED", "LIVE_NOT_FOUND", "PAYMENT_REQUIRED"].includes(err.code) && <Button size="lg" variant="secondary" onClick={() => setAttempt((a) => a + 1)}>Try again</Button>}
          <Link href={back} className={buttonClass("outline", "lg")}>Back to the event</Link>
        </div>
      </div>
    </div>
  );
}
