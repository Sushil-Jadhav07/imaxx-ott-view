"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart, Play, Volume2, VolumeX } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { buttonClass, EmptyState, ErrorState, Skeleton } from "@/ui";
import { api, errMsg, useMe } from "@/lib/client";
import type { ReelRow } from "@/api-client";

export function Reels() {
  const q = useQuery({ queryKey: ["reels"], queryFn: api.getReels });
  const [muted, setMuted] = useState(true);
  if (q.isLoading) return <div className="mx-auto max-w-md p-4"><Skeleton className="aspect-[9/16] w-full" /></div>;
  if (q.error) return <div className="mx-auto max-w-md p-6"><ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} /></div>;
  if (!q.data!.items.length) return <div className="mx-auto max-w-md p-6"><EmptyState title="No reels yet">Short clips will appear here when they are published.</EmptyState></div>;
  return (
    <div className="mx-auto h-[calc(100dvh-4rem)] max-w-md snap-y snap-mandatory overflow-y-auto overscroll-contain" tabIndex={0} aria-label="Reels. Scroll or use arrow keys to move between reels." data-testid="reels-feed">
      {q.data!.items.map((r) => <Reel key={r.id} r={r} muted={muted} toggleMute={() => setMuted((m) => !m)} />)}
    </div>
  );
}

function Reel({ r, muted, toggleMute }: { r: ReelRow; muted: boolean; toggleMute: () => void }) {
  const ref = useRef<HTMLVideoElement>(null); const box = useRef<HTMLElement>(null);
  const qc = useQueryClient(); const { signedIn } = useMe(); const router = useRouter();
  const [playing, setPlaying] = useState(false);
  const like = useMutation({ mutationFn: () => api.likeReel(r.id), onSuccess: () => qc.invalidateQueries({ queryKey: ["reels"] }) });
  useEffect(() => {
    const el = box.current, v = ref.current; if (!el || !v) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && e.intersectionRatio > 0.6) v.play().then(() => setPlaying(true)).catch(() => setPlaying(false)); else { v.pause(); setPlaying(false); } }, { threshold: [0, 0.6, 1] });
    io.observe(el); return () => io.disconnect();
  }, []);
  return (
    <section ref={box} className="relative grid h-full snap-start place-items-center bg-black" aria-label={r.caption}>
      <video ref={ref} src={r.mediaUrl} poster={r.poster} muted={muted} loop playsInline preload="metadata" className="h-full w-full object-cover" onClick={() => { const v = ref.current!; v.paused ? v.play() : v.pause(); setPlaying(!v.paused); }} />
      {!playing && <span className="pointer-events-none absolute grid size-16 place-items-center rounded-full bg-black/50"><Play className="size-8" aria-hidden /></span>}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-4 pt-24">
        <p className="text-sm font-semibold">{r.titleName}</p><p className="mt-0.5 max-w-[16rem] text-sm text-white/80">{r.caption}</p>
        <Link href={`/title/${r.titleId}`} className={buttonClass("primary", "sm", "pointer-events-auto mt-3")}>Watch now</Link>
      </div>
      <div className="absolute bottom-24 right-3 grid gap-3 text-center text-xs">
        <button aria-label={r.liked ? "Unlike" : "Like"} aria-pressed={r.liked} onClick={() => signedIn ? like.mutate() : router.push("/login?next=/reels")} className="grid justify-items-center gap-1 rounded-full bg-black/45 p-3"><Heart className={`size-6 ${r.liked ? "fill-bad text-bad" : ""}`} /><span>{r.likes}</span></button>
        <button aria-label={muted ? "Unmute" : "Mute"} onClick={toggleMute} className="grid place-items-center rounded-full bg-black/45 p-3">{muted ? <VolumeX className="size-6" /> : <Volume2 className="size-6" />}</button>
      </div>
    </section>
  );
}
