"use client";
import type { PlaybackSource, Quality } from "@/contracts";
import { QUALITIES } from "@/contracts";
import {
  ArrowLeft, Cast, Check, Captions, Gauge, Languages, Loader2, Lock, Maximize, Minimize, Pause, PictureInPicture2, Play, RotateCcw, RotateCw, Settings, SkipForward, Smartphone, Timer, Volume2, VolumeX, Zap,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type Hls from "hls.js";
import { Button, buttonClass, useToast } from "@/ui";
import { api, timeLeft, useMe } from "@/lib/client";

type Menu = null | "quality" | "speed" | "captions" | "audio";
const RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];
const QRANK: Record<Quality, number> = { "360p": 1, "480p": 2, "720p": 3, "1080p": 4 };
const SIZES = { s: "text-[15px] sm:text-lg", m: "text-xl sm:text-2xl", l: "text-2xl sm:text-4xl" } as const;
const fmt = (s: number) => { if (!isFinite(s)) return "0:00"; const m = Math.floor(s / 60); return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`; };

interface Props { source: PlaybackSource; backHref: string; tv?: boolean; onExit?: () => void; onNext?: (episodeId: string) => void; offline?: boolean }

/** Browser player for the authorised demo clip. All controls are real; unsupported capabilities show a reason. */
export function Player({ source, backHref, tv, onExit, onNext, offline }: Props) {
  const { me } = useMe();
  const { toast } = useToast();
  const wrap = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const seekTo = useRef(source.resumeSec);
  const wasPlaying = useRef(true);
  const lastBeat = useRef(Date.now());
  const stopTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stalls = useRef<number[]>([]);
  const hlsRef = useRef<Hls | null>(null);
  const isHls = !!source.hls;
  const live = !!source.live; const isLive = !!source.live?.isLive; // a live event has no session to keep alive and, while on air, no end to seek to

  const dataSaver = !!me?.user.dataSaver || (typeof navigator !== "undefined" && !!(navigator as any).connection?.saveData);
  const sorted = [...source.renditions].sort((a, b) => QRANK[a.label] - QRANK[b.label]);
  const [quality, setQuality] = useState<"auto" | Quality>(offline ? sorted[0].label : "auto");
  const [autoIdx, setAutoIdx] = useState(() => (dataSaver ? 0 : sorted.length - 1));
  const active = quality === "auto" ? sorted[Math.min(autoIdx, sorted.length - 1)] : sorted.find((r) => r.label === quality) ?? sorted[sorted.length - 1];

  const [playing, setPlaying] = useState(false);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(source.durationSec);
  const [buffered, setBuffered] = useState(0);
  const [vol, setVol] = useState(1);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [menu, setMenu] = useState<Menu>(null);
  const [show, setShow] = useState(true);
  const [locked, setLocked] = useState(false);
  const [unlockHold, setUnlockHold] = useState(false);
  const [full, setFull] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [capId, setCapId] = useState<string | null>(null);
  const [capSize, setCapSize] = useState<keyof typeof SIZES>("m");
  const [cue, setCue] = useState("");
  const [bright, setBright] = useState(1);
  const [hud, setHud] = useState("");
  const [revoked, setRevoked] = useState<{ reason: string; message: string } | null>(null);
  const [autoNext, setAutoNext] = useState(true);
  const [nextIn, setNextIn] = useState<number | null>(null);
  const [ended, setEnded] = useState(false);
  const [leftMs, setLeftMs] = useState<number | undefined>(source.expiresAt ? Date.parse(source.expiresAt) - Date.now() : undefined);
  const [pipOk, setPipOk] = useState(false);
  const [castOk, setCastOk] = useState(false);
  const [warnTime, setWarnTime] = useState(false);
  const [audioIdx, setAudioIdx] = useState(0);

  useEffect(() => {
    setPipOk(typeof document !== "undefined" && !!document.pictureInPictureEnabled);
    setCastOk(typeof HTMLMediaElement !== "undefined" && "remote" in HTMLMediaElement.prototype);
    try { setAutoNext(localStorage.getItem("imaxx_autoplay") !== "0"); } catch { /* storage blocked */ }
  }, []);

  const bump = useCallback(() => {
    setShow(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => { if (video.current && !video.current.paused) { setShow(false); setMenu(null); } }, 3200);
  }, []);
  const flash = (t: string) => { setHud(t); setTimeout(() => setHud((h) => (h === t ? "" : h)), 900); };

  /* HLS: one signed playlist. hls.js (or the browser, on Safari) picks the quality; the menu below pins or releases it. */
  const hlsUrl = source.hls?.url; const hlsExpires = source.hls?.expiresAt;
  useEffect(() => {
    const v = video.current; if (!v || !hlsUrl) return;
    let gone = false; let inst: Hls | undefined; let netRetries = 0;
    const fail = (message: string, reason = "media_error") => { setBuffering(false); setRevoked((r) => r ?? { reason, message }); };
    import("hls.js").then(({ default: HlsJs }) => {
      if (gone) return;
      if (!HlsJs.isSupported()) {
        if (v.canPlayType("application/vnd.apple.mpegurl")) { v.setAttribute("data-src", hlsUrl); v.src = hlsUrl; return; }
        fail("This browser cannot play the video. Try Chrome, Edge, Firefox or Safari."); return;
      }
      // Subtitles come from the sidecar WebVTT files, so the playlist's own subtitle tracks are not loaded a second time.
      inst = new HlsJs({ enableWebVTT: false, enableIMSC1: false, enableCEA708Captions: false, capLevelToPlayerSize: false });
      hlsRef.current = inst;
      const cap = QRANK[source.maxQuality] ?? 4;
      inst.on(HlsJs.Events.MANIFEST_PARSED, (_, d) => {
        // Never above what the plan allows, even if the playlist lists more.
        let top = -1; d.levels.forEach((l, i) => { const q = (["360p", "480p", "720p", "1080p"] as const).find((x) => parseInt(x, 10) === l.height); if (q && QRANK[q] <= cap && (top < 0 || l.height > d.levels[top].height)) top = i; });
        if (top >= 0) inst!.autoLevelCapping = top;
      });
      inst.on(HlsJs.Events.AUDIO_TRACK_SWITCHED, (_, d) => setAudioIdx(d.id));
      inst.on(HlsJs.Events.LEVEL_SWITCHED, (_, d) => { const h = inst!.levels[d.level]?.height; const i = sorted.findIndex((r) => r.height === h); if (i >= 0) setAutoIdx(i); });
      inst.on(HlsJs.Events.ERROR, (_, data) => {
        if (!data.fatal) return;
        const expired = hlsExpires && Date.parse(hlsExpires) < Date.now();
        if (expired) { fail("Your viewing link has expired. Play again to carry on from where you stopped.", "session_ended"); return; }
        if (data.type === HlsJs.ErrorTypes.NETWORK_ERROR && netRetries++ < 3) { inst!.startLoad(); return; }
        if (data.type === HlsJs.ErrorTypes.MEDIA_ERROR && netRetries++ < 3) { inst!.recoverMediaError(); return; }
        fail("This video could not be loaded. Check your connection and try again.");
      });
      inst.attachMedia(v); inst.loadSource(hlsUrl);
    }).catch(() => fail("The video player could not start. Check your connection and try again."));
    return () => { gone = true; inst?.destroy(); hlsRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hlsUrl]);
  useEffect(() => {
    const h = hlsRef.current; if (!h) return;
    if (quality === "auto") { h.currentLevel = -1; return; }
    const i = h.levels.findIndex((l) => l.height === parseInt(quality, 10)); if (i >= 0) h.currentLevel = i;
  }, [quality]);
  const pickAudio = (i: number) => { setAudioIdx(i); const h = hlsRef.current; if (h && h.audioTracks.length > i) h.audioTrack = i; };

  /* source switching keeps position and play state */
  useEffect(() => {
    const v = video.current; if (!v || isHls) return;
    if (v.getAttribute("data-src") === active.url) return;
    if (v.getAttribute("data-src")) { seekTo.current = v.currentTime; wasPlaying.current = !v.paused; }
    v.setAttribute("data-src", active.url);
    v.src = active.url; v.load(); setBuffering(true);
  }, [active.url, isHls]);

  const onLoaded = () => {
    const v = video.current!;
    setDur(v.duration || source.durationSec);
    if (seekTo.current > 0 && seekTo.current < v.duration - 1) v.currentTime = seekTo.current;
    seekTo.current = 0; v.playbackRate = rate;
    if (wasPlaying.current) v.play().catch(() => { setPlaying(false); setShow(true); });
  };

  /* captions: hidden text tracks rendered into our own overlay so size is controllable */
  useEffect(() => {
    const v = video.current; if (!v) return;
    let handler: (() => void) | undefined; let tr: TextTrack | undefined;
    for (let i = 0; i < v.textTracks.length; i++) {
      const t = v.textTracks[i];
      if (t.label === capId) { t.mode = "hidden"; tr = t; } else t.mode = "disabled";
    }
    setCue("");
    if (tr) { const t = tr; handler = () => setCue(Array.from(t.activeCues ?? []).map((c) => (c as VTTCue).text).join("\n")); t.addEventListener("cuechange", handler); }
    return () => { if (tr && handler) tr.removeEventListener("cuechange", handler); };
  }, [capId, source.subtitles]);

  /* heartbeat: saves progress, enforces access during playback */
  const beat = useCallback(async (force = false) => {
    const v = video.current; if (live || !v || !isFinite(v.duration)) return;
    const now = Date.now(); const delta = v.paused && !force ? 0 : Math.min(30, (now - lastBeat.current) / 1000); lastBeat.current = now;
    try {
      const r = await api.heartbeat({ sessionId: source.sessionId, positionSec: v.currentTime, durationSec: v.duration, deltaSec: v.paused ? 0 : delta, force });
      if (!r.ok && r.revoked) { v.pause(); setRevoked({ reason: r.revoked, message: r.message ?? "Playback ended." }); }
      if (r.warnScreenTime) setWarnTime(true);
    } catch { /* offline: keep playing, retry on next tick */ }
  }, [source.sessionId, live]);
  // Every 10 s (resume point and screen-time checks). When the server asks for a shorter session heartbeat than that, follow the server.
  const tickMs = Math.max(1000, Math.min(10, source.hls?.heartbeatSeconds || 10) * 1000);
  useEffect(() => { const t = setInterval(() => beat(), tickMs); return () => clearInterval(t); }, [beat, tickMs]);

  /* rental countdown and end-of-playback persistence */
  useEffect(() => {
    if (!source.expiresAt) return;
    const t = setInterval(() => { const ms = Date.parse(source.expiresAt!) - Date.now(); setLeftMs(ms); if (ms <= 0) { clearInterval(t); beat(true); } }, 1000);
    return () => clearInterval(t);
  }, [source.expiresAt, beat]);

  useEffect(() => {
    if (stopTimer.current) clearTimeout(stopTimer.current);
    const stop = () => { const v = video.current; if (live) return; api.stopPlaybackBeacon({ sessionId: source.sessionId, positionSec: v?.currentTime, durationSec: isFinite(v?.duration ?? NaN) ? v?.duration : undefined }); };
    window.addEventListener("pagehide", stop);
    return () => { window.removeEventListener("pagehide", stop); stopTimer.current = setTimeout(stop, 60); };
  }, [source.sessionId, live]);

  /* next episode countdown */
  useEffect(() => {
    if (nextIn === null) return;
    if (nextIn <= 0) { if (source.next) onNext?.(source.next.episodeId); return; }
    const t = setTimeout(() => setNextIn((n) => (n === null ? null : n - 1)), 1000);
    return () => clearTimeout(t);
  }, [nextIn, source.next, onNext]);

  const toggle = () => { const v = video.current; if (!v || revoked) return; if (v.paused) v.play().catch(() => {}); else v.pause(); };
  const skip = (s: number) => { const v = video.current; if (!v || isLive) return; v.currentTime = Math.max(0, Math.min((v.duration || 0) - 0.1, v.currentTime + s)); flash(`${s > 0 ? "+" : ""}${s}s`); setEnded(false); };
  const setVolume = (x: number) => { const v = video.current!; const n = Math.max(0, Math.min(1, x)); v.volume = n; v.muted = n === 0; setVol(n); setMuted(n === 0); };
  const toggleFull = async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else await wrap.current?.requestFullscreen(); } catch { toast("Fullscreen is not available here", "bad"); } };
  useEffect(() => { const f = () => setFull(!!document.fullscreenElement); document.addEventListener("fullscreenchange", f); return () => document.removeEventListener("fullscreenchange", f); }, []);

  /* keyboard */
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement; if (/INPUT|TEXTAREA|SELECT/.test(el.tagName) && el.getAttribute("type") !== "range") return;
      if (locked || revoked) return;
      const hit = (fn: () => void) => { e.preventDefault(); bump(); fn(); };
      if (e.key === " " || e.key === "k") { if (el.tagName === "BUTTON") return; hit(toggle); }
      else if (e.key === "ArrowLeft" || e.key === "j") hit(() => skip(-10));
      else if (e.key === "ArrowRight" || e.key === "l") hit(() => skip(10));
      else if (e.key === "ArrowUp") hit(() => { setVolume(vol + 0.1); flash(`Volume ${Math.round(Math.min(1, vol + 0.1) * 100)}%`); });
      else if (e.key === "ArrowDown") hit(() => { setVolume(vol - 0.1); flash(`Volume ${Math.round(Math.max(0, vol - 0.1) * 100)}%`); });
      else if (e.key === "m") hit(() => { const v = video.current!; v.muted = !v.muted; setMuted(v.muted); });
      else if (e.key === "f") hit(toggleFull);
      else if (e.key === "c") hit(() => setCapId((c) => (c ? null : source.subtitles[0]?.label ?? null)));
      else if (tv && (e.key === "Escape" || e.key === "Backspace")) hit(() => onExit?.());
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  });

  /* touch gestures: double tap to seek, vertical drag for volume (right) and brightness (left) */
  const touch = useRef<{ x: number; y: number; t: number; v: number; b: number; moved: boolean; side: "l" | "r" | "c" } | null>(null);
  const lastTap = useRef<{ t: number; side: string }>({ t: 0, side: "" });
  const tStart = (e: React.TouchEvent) => {
    if (locked) return;
    const r = wrap.current!.getBoundingClientRect(); const x = e.touches[0].clientX - r.left; const side = x < r.width / 3 ? "l" : x > (r.width * 2) / 3 ? "r" : "c";
    touch.current = { x, y: e.touches[0].clientY, t: Date.now(), v: vol, b: bright, moved: false, side };
  };
  const tMove = (e: React.TouchEvent) => {
    const s = touch.current; if (!s || locked) return;
    const dy = s.y - e.touches[0].clientY; if (Math.abs(dy) < 14) return; s.moved = true;
    const h = wrap.current!.clientHeight; const delta = dy / (h * 0.6);
    if (s.side === "r") { setVolume(s.v + delta); flash(`Volume ${Math.round(Math.max(0, Math.min(1, s.v + delta)) * 100)}%`); }
    else if (s.side === "l") { const b = Math.max(0.3, Math.min(1.4, s.b + delta)); setBright(b); flash(`Brightness ${Math.round(b * 100)}%`); }
  };
  const tEnd = () => {
    const s = touch.current; touch.current = null; if (!s || s.moved || locked) return;
    const now = Date.now();
    if (now - lastTap.current.t < 320 && lastTap.current.side === s.side) { lastTap.current = { t: 0, side: "" }; if (s.side === "l") skip(-10); else if (s.side === "r") skip(10); else toggle(); }
    else { lastTap.current = { t: now, side: s.side }; setTimeout(() => { if (lastTap.current.t === now) { setShow((x) => !x); setMenu(null); } }, 330); }
  };

  const cast = async () => {
    const v = video.current as any;
    try { await v.remote.prompt(); } catch (e: any) { toast(e?.name === "NotFoundError" ? "No Cast devices found on this network." : "Casting was cancelled or is not available.", "info" as never); }
  };
  const pip = async () => { try { if (document.pictureInPictureElement) await document.exitPictureInPicture(); else await video.current!.requestPictureInPicture(); } catch { toast("Picture-in-picture could not start", "bad"); } };

  const introNow = source.introStartSec !== undefined && source.introEndSec !== undefined && cur >= source.introStartSec && cur < source.introEndSec - 0.3;
  const chooseQuality = (q: "auto" | Quality) => { setQuality(q); setMenu(null); wasPlaying.current = !video.current?.paused; };
  const big = tv ? "size-14" : "size-10";
  const ctl = `grid ${big} place-items-center rounded-full text-white transition hover:bg-white/15 focus-visible:bg-white/15 disabled:opacity-40`;
  const pct = dur ? (cur / dur) * 100 : 0;

  return (
    <div ref={wrap} data-testid="player" className={`relative isolate w-full select-none overflow-hidden bg-black text-white ${full ? "h-screen" : tv ? "h-dvh" : "h-dvh"} ${show || !playing ? "" : "cursor-none"}`}
      onMouseMove={bump} onTouchStart={tStart} onTouchMove={tMove} onTouchEnd={tEnd}>
      <video ref={video} className="absolute inset-0 size-full object-contain" style={{ filter: `brightness(${bright})` }} playsInline preload="auto" crossOrigin="anonymous"
        onLoadedMetadata={onLoaded} onPlay={() => { setPlaying(true); setEnded(false); setNextIn(null); lastBeat.current = Date.now(); bump(); }} onPause={() => { setPlaying(false); setShow(true); beat(true); }}
        onTimeUpdate={(e) => { setCur(e.currentTarget.currentTime); const b = e.currentTarget.buffered; setBuffered(b.length ? b.end(b.length - 1) : 0); }}
        onProgress={(e) => { const b = e.currentTarget.buffered; setBuffered(b.length ? b.end(b.length - 1) : 0); }}
        onWaiting={() => { setBuffering(true); if (quality === "auto" && !isHls) { const now = Date.now(); stalls.current = [...stalls.current.filter((t) => now - t < 20_000), now]; if (stalls.current.length >= 3 && autoIdx > 0) { setAutoIdx((i) => i - 1); stalls.current = []; } } }}
        onPlaying={() => setBuffering(false)} onCanPlay={() => setBuffering(false)} onRateChange={(e) => setRate(e.currentTarget.playbackRate)}
        onEnded={() => { setEnded(true); setPlaying(false); setShow(true); beat(true); if (source.next && autoNext) setNextIn(5); }}
        onClick={(e) => { if ((e as any).detail > 0 && !("ontouchstart" in window)) toggle(); }}
        onError={() => { setBuffering(false); setRevoked((r) => r ?? { reason: "media_error", message: "This video could not be loaded. Check your connection and try again." }); }}>
        {source.subtitles.map((s) => <track key={s.id} kind="subtitles" label={s.label} srcLang={s.lang.slice(0, 2).toLowerCase()} src={s.url} />)}
      </video>

      {buffering && !revoked && <div className="pointer-events-none absolute inset-0 grid place-items-center"><Loader2 className="size-12 animate-spin text-white/80" aria-label="Buffering" /></div>}
      {cue && !revoked && <div className={`pointer-events-none absolute inset-x-0 flex justify-center px-6 text-center transition-all ${show ? "bottom-28" : "bottom-10"}`}><span data-testid="caption" className={`whitespace-pre-line rounded bg-black/70 px-3 py-1 font-medium leading-snug ${SIZES[capSize]}`}>{cue}</span></div>}
      {hud && <div aria-live="polite" className="pointer-events-none absolute left-1/2 top-1/3 -translate-x-1/2 rounded-full bg-black/70 px-4 py-2 text-lg font-semibold">{hud}</div>}
      {introNow && !revoked && <button onClick={() => { video.current!.currentTime = source.introEndSec!; }} className="absolute bottom-28 right-4 z-10 rounded-md border border-white/70 bg-black/70 px-4 py-2 font-semibold backdrop-blur hover:bg-white hover:text-black sm:right-8" data-testid="skip-intro">Skip intro</button>}

      {/* top bar */}
      <div className={`absolute inset-x-0 top-0 z-10 flex items-center gap-3 bg-gradient-to-b from-black/80 to-transparent p-3 transition-opacity sm:p-5 ${show && !locked ? "opacity-100" : "pointer-events-none opacity-0"}`}>
        {tv ? <button onClick={onExit} className={ctl} aria-label="Back"><ArrowLeft className="size-6" /></button> : <Link href={backHref} aria-label="Back to title" className={ctl}><ArrowLeft className="size-6" /></Link>}
        <div className="min-w-0 flex-1"><p className="truncate font-semibold">{source.title.name}</p>{source.episode && <p className="truncate text-sm text-white/70">S{source.episode.season}:E{source.episode.number} {source.episode.name}</p>}</div>
        {leftMs !== undefined && <span data-testid="rental-chip" className="hidden items-center gap-1.5 rounded-full bg-amber/20 px-3 py-1 text-xs font-semibold text-amber sm:inline-flex"><Timer className="size-3.5" aria-hidden />{offline ? "Download expires" : "Rental"}: {timeLeft(leftMs)}</span>}
        {offline && <span className="rounded bg-info/20 px-2 py-1 text-xs text-info">Offline (simulated)</span>}
        {warnTime && <span className="rounded bg-warn/20 px-2 py-1 text-xs text-warn">Screen time almost used up</span>}
      </div>

      {/* centre play for touch */}
      {!playing && !revoked && !buffering && !locked && !ended && <button onClick={toggle} aria-label="Play" className="absolute left-1/2 top-1/2 z-10 grid size-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black/60 backdrop-blur hover:bg-amber hover:text-black"><Play className="size-9 fill-current" /></button>}

      {/* bottom controls */}
      <div className={`absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-3 pb-3 pt-10 transition-opacity sm:px-6 sm:pb-5 ${show && !locked ? "opacity-100" : "pointer-events-none opacity-0"}`} onClick={(e) => e.stopPropagation()}>
        <div className={`group relative flex h-6 items-center ${isLive ? "hidden" : ""}`} data-testid="seekbar">
          <div className="absolute inset-x-0 h-1 rounded-full bg-white/25 group-hover:h-1.5"><div className="h-full rounded-full bg-white/35" style={{ width: `${dur ? (buffered / dur) * 100 : 0}%` }} /><div className="absolute inset-y-0 left-0 rounded-full bg-amber" style={{ width: `${pct}%` }} /></div>
          <input type="range" min={0} max={Math.max(1, dur)} step={0.1} value={cur} aria-label="Seek" aria-valuetext={`${fmt(cur)} of ${fmt(dur)}`} onChange={(e) => { video.current!.currentTime = Number(e.target.value); setCur(Number(e.target.value)); setEnded(false); }}
            className="relative z-10 h-6 w-full cursor-pointer appearance-none bg-transparent [&::-moz-range-thumb]:size-3.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-amber [&::-webkit-slider-thumb]:size-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-amber" />
        </div>
        <div className="mt-1 flex items-center gap-1 sm:gap-2">
          <button onClick={toggle} className={ctl} aria-label={playing ? "Pause" : "Play"} data-testid="play-toggle">{playing ? <Pause className="size-6 fill-current" /> : <Play className="size-6 fill-current" />}</button>
          {!isLive && <button onClick={() => skip(-10)} className={ctl} aria-label="Back 10 seconds" data-testid="skip-back"><RotateCcw className="size-5" /></button>}
          {!isLive && <button onClick={() => skip(10)} className={ctl} aria-label="Forward 10 seconds" data-testid="skip-fwd"><RotateCw className="size-5" /></button>}
          <button onClick={() => { const v = video.current!; v.muted = !v.muted; setMuted(v.muted); }} className={`${ctl} hidden sm:grid`} aria-label={muted ? "Unmute" : "Mute"}>{muted || vol === 0 ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}</button>
          <input type="range" min={0} max={1} step={0.05} value={muted ? 0 : vol} onChange={(e) => setVolume(Number(e.target.value))} aria-label="Volume" className="hidden h-1 w-20 cursor-pointer accent-amber lg:block" />
          {isLive ? <span className="ml-2 inline-flex items-center gap-1.5 rounded-md bg-red-600 px-2 py-0.5 text-xs font-bold tracking-wide" data-testid="live-badge"><span className="size-1.5 rounded-full bg-white" aria-hidden />LIVE</span>
            : <span className="ml-2 whitespace-nowrap text-sm tabular-nums text-white/85" data-testid="time">{fmt(cur)} / {fmt(dur)}</span>}
          {source.next && <button onClick={() => onNext?.(source.next!.episodeId)} className={`${ctl} ml-auto`} aria-label={`Next episode: ${source.next.name}`}><SkipForward className="size-5" /></button>}
          <div className={`relative flex items-center gap-0.5 ${source.next ? "" : "ml-auto"}`}>
            <button onClick={() => setMenu(menu === "captions" ? null : "captions")} className={ctl} aria-label="Captions and subtitle size" aria-expanded={menu === "captions"} data-testid="cc-btn"><Captions className="size-5" /></button>
            <button onClick={() => setMenu(menu === "audio" ? null : "audio")} className={`${ctl} hidden sm:grid`} aria-label="Audio language" aria-expanded={menu === "audio"}><Languages className="size-5" /></button>
            <button onClick={() => setMenu(menu === "speed" ? null : "speed")} className={`${ctl} hidden sm:grid`} aria-label={`Playback speed ${rate}x`} aria-expanded={menu === "speed"} data-testid="speed-btn"><Gauge className="size-5" /></button>
            <button onClick={() => setMenu(menu === "quality" ? null : "quality")} className={ctl} aria-label="Quality and data saver" aria-expanded={menu === "quality"} data-testid="quality-btn"><Settings className="size-5" /></button>
            <button onClick={pip} disabled={!pipOk} title={pipOk ? "Picture in picture" : "Picture-in-picture is not supported in this browser"} className={`${ctl} hidden sm:grid`} aria-label="Picture in picture"><PictureInPicture2 className="size-5" /></button>
            <button onClick={castOk ? cast : () => toast("Casting needs Chrome or Edge with a Cast-capable TV on your network. Not available in this browser.", "info" as never)} aria-disabled={!castOk} title={castOk ? "Cast to a TV" : "Casting is not supported in this browser"} className={`${ctl} ${castOk ? "" : "opacity-40"}`} aria-label="Cast to a TV"><Cast className="size-5" /></button>
            <button onClick={() => { setLocked(true); setShow(false); setMenu(null); }} className={`${ctl} sm:hidden`} aria-label="Lock screen"><Lock className="size-5" /></button>
            <button onClick={toggleFull} className={ctl} aria-label={full ? "Exit full screen" : "Full screen"}>{full ? <Minimize className="size-5" /> : <Maximize className="size-5" />}</button>
            {menu && <SettingsMenu {...{ menu, setMenu, quality, active: active.label, sorted, source, chooseQuality, rate, setRate: (r: number) => { video.current!.playbackRate = r; setRate(r); setMenu(null); }, capId, setCapId, capSize, setCapSize, dataSaver, autoNext, setAutoNext: (v: boolean) => { setAutoNext(v); try { localStorage.setItem("imaxx_autoplay", v ? "1" : "0"); } catch { /* ignore */ } }, offline, maxQ: source.maxQuality, castOk, pipOk, hls: isHls, audioIdx, pickAudio }} />}
          </div>
        </div>
      </div>

      {/* screen lock */}
      {locked && (
        <div className="absolute inset-0 z-20 grid place-items-end justify-items-center pb-16" onClick={() => setUnlockHold((h) => !h)}>
          <p className="mb-3 text-xs text-white/60">Screen locked. Touches are ignored.</p>
          <button onPointerDown={() => { const t = setTimeout(() => { setLocked(false); setUnlockHold(false); bump(); }, 800); (window as any).__unlock = t; }} onPointerUp={() => clearTimeout((window as any).__unlock)} onPointerLeave={() => clearTimeout((window as any).__unlock)}
            className={`absolute bottom-6 grid h-12 place-items-center gap-1 rounded-full border border-white/40 bg-black/60 px-5 text-sm transition ${unlockHold ? "opacity-100" : "opacity-40"}`}><span className="flex items-center gap-2"><Lock className="size-4" />Hold to unlock</span></button>
        </div>
      )}

      {/* end of episode / next up */}
      {ended && !revoked && (
        <div className="absolute inset-0 z-20 grid place-items-center bg-black/70 p-6 text-center" data-testid="end-card">
          <div className="grid max-w-md gap-4">
            {source.next ? (<>
              <p className="text-sm text-white/70">Up next</p><p className="font-display text-5xl">{source.next.label} {source.next.name}</p>
              {nextIn !== null && <p className="text-amber" aria-live="polite">Playing in {nextIn}s</p>}
              <div className="flex flex-wrap justify-center gap-3"><Button size="lg" onClick={() => onNext?.(source.next!.episodeId)}><Play className="size-5 fill-current" />Play now</Button><Button size="lg" variant="outline" onClick={() => setNextIn(null)}>Stay here</Button></div>
            </>) : (<>
              <p className="font-display text-5xl">The end</p>
              <div className="flex flex-wrap justify-center gap-3"><Button size="lg" onClick={() => { video.current!.currentTime = 0; video.current!.play(); }}><RotateCcw className="size-5" />Watch again</Button>{tv ? <Button size="lg" variant="outline" onClick={onExit}>Back</Button> : <Link href={backHref} className={buttonClass("outline", "lg")}>Back to title</Link>}</div>
            </>)}
          </div>
        </div>
      )}

      {revoked && <Revoked r={revoked} source={source} backHref={backHref} tv={tv} onExit={onExit} />}
    </div>
  );
}

function Revoked({ r, source, backHref, tv, onExit }: { r: { reason: string; message: string }; source: PlaybackSource; backHref: string; tv?: boolean; onExit?: () => void }) {
  const rental = r.reason === "rental_expired";
  return (
    <div role="alertdialog" aria-label="Playback stopped" data-testid="revoked" className="absolute inset-0 z-30 grid place-items-center bg-black/85 p-6 text-center">
      <div className="grid max-w-md gap-4">
        <p className="font-display text-5xl">{rental ? "Your rental has ended" : "Playback stopped"}</p>
        <p className="text-white/80">{r.message}</p>
        <div className="flex flex-wrap justify-center gap-3">
          {r.reason === "session_ended" && <Button size="lg" onClick={() => window.location.reload()} data-testid="play-again">Play again</Button>}
          {rental && <Link href={`/title/${source.title.id}`} className={buttonClass("primary", "lg")}>Rent or buy again</Link>}
          {(r.reason === "device_removed" || r.reason === "signed_out") && <Link href="/login" className={buttonClass("primary", "lg")}>Sign in again</Link>}
          {tv ? <Button size="lg" variant="outline" onClick={onExit}>Back</Button> : <Link href={backHref} className={buttonClass("outline", "lg")}>Back to title</Link>}
        </div>
      </div>
    </div>
  );
}

function SettingsMenu(p: {
  menu: Exclude<Menu, null>; setMenu: (m: Menu) => void; quality: "auto" | Quality; active: Quality; sorted: PlaybackSource["renditions"]; source: PlaybackSource; chooseQuality: (q: "auto" | Quality) => void; rate: number; setRate: (r: number) => void;
  capId: string | null; setCapId: (id: string | null) => void; capSize: keyof typeof SIZES; setCapSize: (s: keyof typeof SIZES) => void; dataSaver: boolean; autoNext: boolean; setAutoNext: (v: boolean) => void; offline?: boolean; maxQ: Quality; castOk: boolean; pipOk: boolean; hls: boolean; audioIdx: number; pickAudio: (i: number) => void;
}) {
  const row = "flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-sm hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50";
  const have = new Set(p.sorted.map((r) => r.label));
  return (
    <div role="menu" className="absolute bottom-14 right-0 z-30 max-h-[60dvh] w-72 overflow-y-auto rounded-xl border border-white/15 bg-[#0b1522]/95 p-2 text-white shadow-pop backdrop-blur" onClick={(e) => e.stopPropagation()}>
      {p.menu === "quality" && (
        <>
          <p className="px-3 py-1 text-xs text-white/50">Video quality</p>
          {!p.offline && <button role="menuitemradio" aria-checked={p.quality === "auto"} className={row} onClick={() => p.chooseQuality("auto")}><span>Auto <span className="text-white/50">({p.active})</span></span>{p.quality === "auto" && <Check className="size-4 text-amber" />}</button>}
          {[...QUALITIES].reverse().map((q) => {
            const available = have.has(q);
            const planLocked = !available && QRANK[q] > QRANK[p.maxQ];
            if (!available && !planLocked) return null; // never list a quality the video does not have
            return (
              <button key={q} role="menuitemradio" aria-checked={p.quality === q} disabled={!available || p.offline} className={row} onClick={() => p.chooseQuality(q)}>
                <span>{q}{!available && <span className="ml-2 text-xs text-white/45">Needs a higher plan</span>}</span>{p.quality === q && <Check className="size-4 text-amber" />}
              </button>
            );
          })}
          <div className="my-1 border-t border-white/10" />
          <p className="flex items-start gap-2 px-3 py-2 text-xs text-white/60"><Zap className="mt-0.5 size-3.5 shrink-0 text-amber" aria-hidden /><span>Data saver is <strong>{p.dataSaver ? "on" : "off"}</strong>{p.dataSaver ? ": Auto starts at the lowest quality." : ". Turn it on in Account > Settings."}</span></p>
          <button role="menuitemcheckbox" aria-checked={p.autoNext} className={row} onClick={() => p.setAutoNext(!p.autoNext)}><span>Autoplay next episode</span><span className={p.autoNext ? "text-amber" : "text-white/40"}>{p.autoNext ? "On" : "Off"}</span></button>
          <p className="flex items-start gap-2 px-3 py-1.5 text-[11px] text-white/45"><Smartphone className="mt-0.5 size-3 shrink-0" aria-hidden />{p.hls ? "" : "Demo stream: unprotected sample clip, no DRM. "}Casting {p.castOk ? "is available" : "is unavailable here"}; picture-in-picture {p.pipOk ? "is available" : "is unavailable here"}.</p>
        </>
      )}
      {p.menu === "speed" && (<><p className="px-3 py-1 text-xs text-white/50">Playback speed</p>{RATES.map((r) => <button key={r} role="menuitemradio" aria-checked={p.rate === r} className={row} onClick={() => p.setRate(r)}>{r === 1 ? "Normal" : `${r}x`}{p.rate === r && <Check className="size-4 text-amber" />}</button>)}</>)}
      {p.menu === "captions" && (
        <>
          <p className="px-3 py-1 text-xs text-white/50">Subtitles</p>
          <button role="menuitemradio" aria-checked={p.capId === null} className={row} onClick={() => p.setCapId(null)}>Off{p.capId === null && <Check className="size-4 text-amber" />}</button>
          {p.source.subtitles.map((s) => <button key={s.id} role="menuitemradio" aria-checked={p.capId === s.label} className={row} onClick={() => p.setCapId(s.label)} data-testid={`cc-${s.lang}`}><span>{s.label}{s.ai && <span className="ml-2 text-xs text-amber">AI</span>}</span>{p.capId === s.label && <Check className="size-4 text-amber" />}</button>)}
          {p.source.subtitles.length === 0 && <p className="px-3 py-2 text-sm text-white/60">No approved subtitles for this video yet.</p>}
          <p className="mt-2 px-3 py-1 text-xs text-white/50">Subtitle size</p>
          <div className="flex gap-1 px-2 pb-1">{(["s", "m", "l"] as const).map((s) => <button key={s} aria-pressed={p.capSize === s} onClick={() => p.setCapSize(s)} className={`flex-1 rounded-md border py-1.5 text-sm ${p.capSize === s ? "border-amber text-amber" : "border-white/20"}`}>{s === "s" ? "Small" : s === "m" ? "Medium" : "Large"}</button>)}</div>
        </>
      )}
      {p.menu === "audio" && (
        <>
          <p className="px-3 py-1 text-xs text-white/50">Audio language</p>
          {p.source.audioTracks.map((a, i) => p.hls
            ? <button key={a.id} role="menuitemradio" aria-checked={i === p.audioIdx} className={row} onClick={() => p.pickAudio(i)}>{a.label}{i === p.audioIdx && <Check className="size-4 text-amber" />}</button>
            : <div key={a.id} role="menuitemradio" aria-checked={i === 0} className={row.replace("hover:bg-white/10", "")}>{a.label}{i === 0 && <Check className="size-4 text-amber" />}</div>)}
          {p.source.audioTracks.length < 2 && <p className="px-3 py-2 text-xs text-white/55">This source has a single audio track. Alternate languages appear here when the uploaded video contains them.</p>}
        </>
      )}
    </div>
  );
}
