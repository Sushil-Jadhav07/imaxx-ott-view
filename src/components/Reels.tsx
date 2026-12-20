"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ChevronDown, ChevronUp, Heart, Pause, Play, Volume2, VolumeX, VideoOff } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EmptyState, ErrorState, Skeleton, useToast } from "@/ui";
import { api, errCode, errMsg, ageText, mins, useMe } from "@/lib/client";
import { REAL_AUTH } from "@/lib/flags";
import type { ReelRow } from "@/api-client";
import { goldBtn, SafeImg, WRAP } from "./home/parts";

/** The 9:16 player shared by the feed and the detail page. Exactly one clip plays at a time: it pauses when the clip changes, the tab hides or the page unmounts. */
export function ReelPlayer({ r, muted, children }: { r: ReelRow; muted: boolean; children?: React.ReactNode }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [pct, setPct] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(!r.mediaUrl); setPct(0); setPlaying(false); }, [r.id, r.mediaUrl]);
  useEffect(() => {
    const v = ref.current; if (!v || failed) return;
    v.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    const hide = () => { if (document.hidden) { v.pause(); setPlaying(false); } };
    document.addEventListener("visibilitychange", hide);
    return () => { document.removeEventListener("visibilitychange", hide); v.pause(); };
  }, [r.id, failed]);
  const toggle = () => { const v = ref.current; if (!v) return; if (v.paused) v.play().then(() => setPlaying(true)).catch(() => setPlaying(false)); else { v.pause(); setPlaying(false); } };
  return (
    <div className="relative isolate aspect-[9/16] h-full max-h-full overflow-hidden rounded-2xl border border-line bg-black shadow-pop" data-testid="reel-player">
      {failed ? (
        <><SafeImg src={r.poster} className="absolute inset-0 -z-10 size-full opacity-50" />
          <div className="absolute inset-0 grid place-items-center p-6 text-center"><div><VideoOff className="mx-auto size-9 text-amber" aria-hidden /><p className="mt-3 font-semibold">This reel is unavailable</p><p className="mt-1 text-sm text-muted">The clip could not be loaded. Try another reel.</p></div></div></>
      ) : (
        <video key={r.id} ref={ref} src={r.mediaUrl} poster={r.poster} muted={muted} loop playsInline preload="metadata" onClick={toggle} onError={() => setFailed(true)} onTimeUpdate={(e) => { const v = e.currentTarget; setPct(v.duration ? (v.currentTime / v.duration) * 100 : 0); }} className="absolute inset-0 -z-10 size-full cursor-pointer object-cover" />
      )}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/60 to-transparent" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
      {!failed && (
        <div className="absolute inset-x-3 top-3 flex items-center gap-3">
          <button onClick={toggle} aria-label={playing ? "Pause reel" : "Play reel"} className="grid size-10 shrink-0 place-items-center rounded-full border border-white/25 bg-black/50 backdrop-blur transition hover:border-amber hover:text-amber">{playing ? <Pause className="size-4 fill-current" /> : <Play className="size-4 fill-current" />}</button>
          <div role="progressbar" aria-label="Reel progress" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} className="h-1 flex-1 overflow-hidden rounded-full bg-white/25"><div className="h-full bg-amber" style={{ width: `${pct}%` }} /></div>
        </div>
      )}
      {children}
    </div>
  );
}

function useReelActions(r?: ReelRow, next = "/reels") {
  const qc = useQueryClient(); const { signedIn } = useMe(); const router = useRouter();
  const { toast } = useToast();
  const like = useMutation({ mutationFn: () => api.likeReel(r!.id), onSuccess: () => qc.invalidateQueries({ queryKey: ["reels"] }), onError: (e) => { if (errCode(e) === "coming_soon") toast(errMsg(e), "info"); } });
  return { toggleLike: () => (signedIn || REAL_AUTH ? like.mutate() : router.push(`/login?next=${encodeURIComponent(next)}`)), liking: like.isPending };
}

const rail = "grid size-12 place-items-center rounded-full border border-line bg-surface/90 text-text backdrop-blur transition hover:border-amber hover:text-amber disabled:opacity-40";
export function LikeButton({ r, next }: { r: ReelRow; next: string }) {
  const { toggleLike, liking } = useReelActions(r, next);
  return <button aria-label={r.liked ? `Unlike (${r.likes})` : `Like (${r.likes})`} aria-pressed={r.liked} disabled={liking} onClick={toggleLike} className="grid justify-items-center gap-1 text-xs"><span className={`${rail} ${r.liked ? "border-amber text-amber" : ""}`}><Heart className={`size-5 ${r.liked ? "fill-current" : ""}`} aria-hidden /></span><span className="text-text/85" data-testid="reel-likes">{r.likes}</span></button>;
}
export function MuteButton({ muted, onToggle }: { muted: boolean; onToggle: () => void }) {
  return <button aria-label={muted ? "Unmute" : "Mute"} aria-pressed={!muted} onClick={onToggle} className={rail}>{muted ? <VolumeX className="size-5" aria-hidden /> : <Volume2 className="size-5" aria-hidden />}</button>;
}

export function Reels() {
  const q = useQuery({ queryKey: ["reels"], queryFn: api.getReels });
  const sp = useSearchParams();
  const [idx, setIdx] = useState<number | null>(null);
  const [muted, setMuted] = useState(true);
  const items = useMemo(() => q.data?.items ?? [], [q.data]);
  const cur = idx ?? Math.max(0, items.findIndex((x) => x.id === sp.get("r")));
  const r = items[cur];
  const go = useCallback((d: number) => { if (!items.length) return; const n = (cur + d + items.length) % items.length; setIdx(n); window.history.replaceState(null, "", `/reels?r=${items[n].id}`); }, [cur, items]);
  const pick = (i: number) => { setIdx(i); window.history.replaceState(null, "", `/reels?r=${items[i].id}`); };
  if (q.isLoading) return <div className="mx-auto max-w-md p-4"><Skeleton className="aspect-[9/16] w-full" /></div>;
  if (q.error) return <div className="mx-auto max-w-md p-6"><ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} /></div>;
  if (!r) return <div className="mx-auto max-w-md p-6"><EmptyState title="No reels yet">Short clips will appear here when they are published.</EmptyState></div>;
  const upNext = items.length > 1 ? Array.from({ length: Math.min(3, items.length - 1) }, (_, k) => (cur + 1 + k) % items.length) : [];
  return (
    <div className={`${WRAP} flex h-[calc(100dvh-4rem)] flex-col py-3 sm:py-5 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:gap-8`} onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); go(1); } else if (e.key === "ArrowUp") { e.preventDefault(); go(-1); } }} data-testid="reels-feed">
      <div className="hidden self-start pt-2 lg:block">
        <h1 className="border-l-4 border-amber pl-4 font-display text-6xl leading-none tracking-wide">Reels</h1>
        <p className="mt-3 max-w-[16rem] pl-5 text-sm text-text/75">Short clips from titles on IMAXX TV.</p>
      </div>
      <div className="relative mx-auto flex min-h-0 flex-1 items-stretch justify-center gap-4 lg:flex-none" aria-label="Reels. Use the arrow keys or the Previous and Next buttons to change reel." tabIndex={0}>
        <div className="relative h-full max-h-[900px] min-h-0 max-w-full">
          <ReelPlayer r={r} muted={muted}>
            <div className="absolute inset-x-0 bottom-0 grid gap-1.5 p-4 pr-16 lg:pr-4">
              <h2 className="font-display text-3xl leading-none tracking-wide"><Link href={`/reels/${r.id}`} className="hover:text-amber">{r.titleName}</Link></h2>
              <p className="line-clamp-2 text-sm text-text/85">{r.caption}</p>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <Link href={`/title/${r.titleId}`} className={`${goldBtn} h-10 px-4 text-sm`}><Play className="size-4 fill-current" aria-hidden />Watch Full Title</Link>
                <Link href={`/reels/${r.id}`} className="text-sm font-medium text-text/85 underline-offset-4 hover:text-amber hover:underline">Details</Link>
              </div>
            </div>
          </ReelPlayer>
          <div className="absolute bottom-28 right-3 z-10 flex flex-col items-center gap-3 lg:hidden"><LikeButton r={r} next={`/reels?r=${r.id}`} /><MuteButton muted={muted} onToggle={() => setMuted((m) => !m)} /><button aria-label="Previous reel" onClick={() => go(-1)} className={rail}><ChevronUp className="size-5" /></button><button aria-label="Next reel" onClick={() => go(1)} className={rail}><ChevronDown className="size-5" /></button></div>
        </div>
        <div className="hidden flex-col items-center justify-center gap-4 lg:flex">
          <LikeButton r={r} next={`/reels?r=${r.id}`} /><MuteButton muted={muted} onToggle={() => setMuted((m) => !m)} />
          <button aria-label="Previous reel" onClick={() => go(-1)} className="grid justify-items-center gap-1 text-xs text-text/85"><span className={rail}><ChevronUp className="size-5" /></span>Previous</button>
          <button aria-label="Next reel" onClick={() => go(1)} className="grid justify-items-center gap-1 text-xs text-text/85"><span className={rail}><ChevronDown className="size-5" /></span>Next</button>
        </div>
      </div>
      {upNext.length > 0 && (
        <aside aria-label="Up Next" className="mt-3 lg:mt-0 lg:self-center lg:justify-self-end lg:pr-0">
          <div className="rounded-xl border border-line bg-surface p-3 lg:w-[22rem] lg:p-4">
            <h2 className="mb-2 hidden text-lg font-semibold lg:block">Up Next</h2>
            <ul className="scrollbar-none flex gap-3 overflow-x-auto lg:grid lg:gap-0 lg:divide-y lg:divide-line-soft lg:overflow-visible">
              {upNext.map((i) => (
                <li key={items[i].id} className="shrink-0 lg:min-w-0 lg:py-2.5 lg:first:pt-0 lg:last:pb-0">
                  <button onClick={() => pick(i)} aria-label={`Play ${items[i].titleName}: ${items[i].caption}`} className="flex w-28 min-w-0 flex-col gap-1.5 text-left lg:w-full lg:flex-row lg:items-center lg:gap-3">
                    <SafeImg src={items[i].poster} className="aspect-[9/16] w-full rounded-md border border-line lg:aspect-video lg:w-36 lg:shrink-0" />
                    <span className="min-w-0 flex-1"><span className="block truncate font-display text-lg leading-tight tracking-wide lg:text-xl">{items[i].titleName}</span><span className="hidden text-[13px] leading-snug text-muted lg:line-clamp-2">{items[i].caption}</span></span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      )}
    </div>
  );
}

export function ReelDetail({ id }: { id: string }) {
  const q = useQuery({ queryKey: ["reels"], queryFn: api.getReels });
  const [muted, setMuted] = useState(true);
  const r = q.data?.items.find((x) => x.id === id);
  const title = useQuery({ queryKey: ["title-card", r?.titleId], queryFn: () => api.getTitle(r!.titleId), enabled: !!r?.titleId, retry: false });
  if (q.isLoading) return <div className={`${WRAP} py-8`}><Skeleton className="mx-auto aspect-[9/16] max-h-[70dvh]" /></div>;
  if (q.error) return <div className="mx-auto max-w-xl p-6"><ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} /></div>;
  if (!r) return <div className="mx-auto max-w-xl px-4 py-16"><EmptyState title="This reel is not available" action={<Link href="/reels" className={`${goldBtn} h-10 px-4 text-sm`}>Back to Reels</Link>}>It may have been removed or hidden.</EmptyState></div>;
  const t = title.data?.card;
  const related = [...(q.data?.items ?? []).filter((x) => x.id !== r.id)].sort((a, b) => Number(b.titleId === r.titleId) - Number(a.titleId === r.titleId)).slice(0, 4);
  return (
    <div className={`${WRAP} py-5 sm:py-8`}>
      <Link href={`/reels?r=${r.id}`} className="mb-4 inline-flex items-center gap-1.5 text-sm text-text/85 transition hover:text-amber"><ArrowLeft className="size-4" aria-hidden />Back to Reels</Link>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-12">
        <div className="mx-auto aspect-[9/16] w-full max-w-[26rem] lg:max-h-[calc(100dvh-9rem)] lg:w-auto"><ReelPlayer r={r} muted={muted} /></div>
        <div className="min-w-0">
          <h1 className="font-display text-5xl leading-[0.95] tracking-wide sm:text-6xl">{r.caption}</h1>
          <p className="mt-3 text-sm text-muted">From <Link href={`/title/${r.titleId}`} className="font-semibold text-amber hover:underline">{r.titleName}</Link></p>
          <div className="mt-5 flex items-center gap-5"><LikeButton r={r} next={`/reels/${r.id}`} /><MuteButton muted={muted} onToggle={() => setMuted((m) => !m)} /></div>
          {t && (
            <section aria-label="Linked title" className="mt-7 grid gap-4 overflow-hidden rounded-xl border border-line bg-surface p-3 sm:grid-cols-[minmax(0,15rem)_1fr] sm:items-center sm:p-4">
              <Link href={`/title/${t.id}`} className="block aspect-video overflow-hidden rounded-lg bg-surface-3"><SafeImg src={t.backdrop || t.poster} className="size-full" /></Link>
              <div className="min-w-0">
                <h2 className="truncate font-display text-3xl leading-tight tracking-wide">{t.name}</h2>
                <p className="mt-1 text-sm text-muted">{[t.type === "movie" ? "Movie" : "Series", t.genres.slice(0, 2).join(", ")].filter(Boolean).join(" · ")}</p>
                <p className="text-sm text-dim">{[t.type === "movie" ? mins(t.runtimeMin) : t.seasons ? `${t.seasons} Season${t.seasons > 1 ? "s" : ""}` : "", ageText(t.ageRating)].filter(Boolean).join(" · ")}</p>
                <Link href={`/title/${t.id}`} className={`${goldBtn} mt-3 h-11 w-full px-5 text-sm sm:w-auto`}><Play className="size-4 fill-current" aria-hidden />Watch Full Title</Link>
              </div>
            </section>
          )}
          {related.length > 0 && (
            <section aria-labelledby="rel-h" className="mt-8"><h2 id="rel-h" className="mb-3 text-xl font-semibold">Related Reels</h2>
              <ul className="grid gap-3 sm:grid-cols-2">{related.map((x) => (
                <li key={x.id}><Link href={`/reels/${x.id}`} className="group relative flex aspect-video items-end overflow-hidden rounded-xl border border-line bg-surface-2 transition hover:border-amber/70"><SafeImg src={x.poster} className="absolute inset-0 size-full transition duration-500 group-hover:scale-105" /><span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/85 to-transparent" /><span className="relative p-3"><span className="block truncate font-semibold">{x.caption}</span><span className="block truncate text-[13px] text-text/70">From {x.titleName}</span></span></Link></li>))}</ul></section>
          )}
        </div>
      </div>
    </div>
  );
}
