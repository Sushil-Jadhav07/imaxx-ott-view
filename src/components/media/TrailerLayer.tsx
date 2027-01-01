"use client";
import { useEffect, useRef } from "react";

/**
 * A muted trailer drawn over artwork. HLS (real catalogue) through hls.js, loaded only when a trailer is first shown; a plain
 * file otherwise. It fades in once it is actually playing; any error is reported and the artwork simply stays.
 */
export function TrailerLayer({ src, muted, paused = false, onPlaying, onEnded, onError, onTime, className = "", fadeMs = 600 }: {
  src: string; muted: boolean; paused?: boolean; onPlaying?: () => void; onEnded?: () => void; onError?: () => void; onTime?: (fraction: number) => void; className?: string; fadeMs?: number;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const cb = useRef({ onPlaying, onEnded, onError, onTime });
  cb.current = { onPlaying, onEnded, onError, onTime };

  useEffect(() => {
    const v = ref.current; if (!v) return;
    let gone = false; let destroy: (() => void) | undefined;
    const fail = () => { if (!gone) cb.current.onError?.(); };
    if (/\.m3u8(\?|$)/i.test(src) || src.includes("m3u8")) {
      import("hls.js").then(({ default: Hls }) => {
        if (gone) return;
        if (!Hls.isSupported()) { v.src = src; return; }
        const hls = new Hls({ capLevelToPlayerSize: true, maxBufferLength: 12, startLevel: 0 });
        destroy = () => hls.destroy();
        hls.on(Hls.Events.ERROR, (_, d) => { if (d.fatal) fail(); });
        hls.loadSource(src); hls.attachMedia(v);
      }).catch(fail);
    } else v.src = src;
    v.play().catch(() => { /* autoplay refused: the artwork stays */ fail(); });
    return () => { gone = true; destroy?.(); v.removeAttribute("src"); v.load(); };
  }, [src]);

  useEffect(() => { const v = ref.current; if (v) v.muted = muted; }, [muted]);
  useEffect(() => { const v = ref.current; if (!v) return; if (paused) v.pause(); else v.play().catch(() => {}); }, [paused]);

  return (
    <video ref={ref} muted playsInline preload="auto" aria-hidden tabIndex={-1} disablePictureInPicture
      onPlaying={() => { if (ref.current) ref.current.style.opacity = "1"; cb.current.onPlaying?.(); }}
      onEnded={() => cb.current.onEnded?.()} onError={() => cb.current.onError?.()}
      onTimeUpdate={(e) => { const v = e.currentTarget; if (v.duration > 0) cb.current.onTime?.(v.currentTime / v.duration); }}
      style={{ opacity: 0, transition: `opacity ${fadeMs}ms var(--ease-main)` }} className={`pointer-events-none ${className}`} />
  );
}
