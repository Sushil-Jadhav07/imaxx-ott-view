"use client";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { ErrorState, Skeleton } from "@/ui";
import { api, errCode, errMsg } from "@/lib/client";

/** HLS in a normal video element. hls.js is loaded only when a trailer is opened; Safari on iPhone plays HLS itself. */
function HlsVideo({ src, poster, label, onFail }: { src: string; poster?: string; label: string; onFail: (failed: boolean) => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    let destroy: (() => void) | undefined;
    let gone = false;
    import("hls.js").then(({ default: Hls }) => {
      if (gone) return;
      if (!Hls.isSupported()) { video.src = src; return; }
      const hls = new Hls();
      destroy = () => hls.destroy();
      hls.on(Hls.Events.ERROR, (_, data) => { if (data.fatal) onFail(true); });
      hls.loadSource(src);
      hls.attachMedia(video);
    }).catch(() => onFail(true));
    return () => { gone = true; destroy?.(); };
  }, [src, onFail]);
  return <video ref={ref} poster={poster} aria-label={label} controls autoPlay playsInline className="aspect-video w-full rounded-lg bg-black" />;
}

export function ApiTrailer({ id, name }: { id: string; name: string }) {
  // A signed link that expires: asked for on open, dropped on close, never refreshed mid-playback.
  const q = useQuery({ queryKey: ["trailer", id], queryFn: async () => (await api.getTrailer(id)) ?? null, gcTime: 0, staleTime: Infinity, retry: false });
  const [broken, setBroken] = useState(false);
  if (q.isLoading) return <Skeleton className="aspect-video w-full" />;
  if (errCode(q.error) === "TRAILER_NOT_FOUND" || (!q.error && !q.data)) return <p className="text-muted">No trailer for this title.</p>;
  if (q.error || broken) return <ErrorState message={q.error ? errMsg(q.error) : "The trailer could not be played. Try again."} onRetry={() => { setBroken(false); q.refetch(); }} />;
  return <HlsVideo src={q.data!.url} poster={q.data!.poster} label={`${name} trailer`} onFail={setBroken} />;
}
