"use client";
import type { HomePayload } from "@/contracts";
import { ChevronLeft, ChevronRight, Info, Pause, Play, Star, Volume2, VolumeX } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ageText, mins } from "@/lib/client";
import { REAL_AUTH } from "@/lib/flags";
import { RealRating } from "@/lib/meta";
import { autoTrailersAllowed, requestTrailer } from "@/lib/trailers";
import { TrailerLayer } from "../media/TrailerLayer";
import { SafeImg } from "./parts";

const SLIDE_MS = 6000;   // a slide stays 6 seconds (and, while its trailer plays, until the trailer ends)
const TRAILER_AFTER_MS = 2000;
const round = "grid size-10 place-items-center rounded-full border border-white/30 bg-black/45 text-white backdrop-blur transition-colors duration-150 hover:border-white hover:bg-black/70";

/** Edge-to-edge cinematic hero, 85% of the screen height. Artwork is the catalog banner; title, meta, synopsis and buttons are real HTML. */
export function HomeHero({ banners }: { banners: HomePayload["hero"] }) {
  const pathname = usePathname();
  const n = banners.length;
  const [i, setI] = useState(0);
  const [prev, setPrev] = useState<number | null>(null);
  const [userPaused, setUserPaused] = useState(false);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [motionOk, setMotionOk] = useState(false);
  const [trailer, setTrailer] = useState<{ id: string; url: string } | null>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [broken, setBroken] = useState<Record<string, boolean>>({});
  const bar = useRef<HTMLSpanElement>(null);
  const strip = useRef<HTMLUListElement>(null);

  useEffect(() => { setMotionOk(!matchMedia("(prefers-reduced-motion: reduce)").matches); }, []);
  useEffect(() => { const f = () => setHidden(document.hidden); f(); document.addEventListener("visibilitychange", f); return () => document.removeEventListener("visibilitychange", f); }, []);
  // A popup open over the page (the title route is intercepted, so this page stays mounted underneath).
  const modal = pathname.startsWith("/title/");

  const idx = Math.min(i, Math.max(0, n - 1));
  const b = banners[idx];
  const t = b?.title;

  const go = useCallback((to: number) => {
    if (n < 2) return;
    const next = (to + n) % n;
    setPrev(idx); setI(next); setTrailer(null); setPlaying(false);
  }, [idx, n]);
  useEffect(() => { if (prev === null) return; const x = setTimeout(() => setPrev(null), 700); return () => clearTimeout(x); }, [prev]);
  // The next slide's artwork is fetched ahead, so a change never waits for an image.
  useEffect(() => { const nx = banners[(idx + 1) % Math.max(n, 1)]; if (nx?.image) { const im = new Image(); im.src = nx.image; } }, [idx, n, banners]);

  // The trailer: about 2 seconds into a slide, muted, behind the text. Not on phones, with data saver or reduced motion, or after the person pressed pause.
  const id = t?.id;
  useEffect(() => {
    if (!id || userPaused || !motionOk || !autoTrailersAllowed()) return;
    let live = true;
    const x = setTimeout(() => { requestTrailer(id).then((r) => { if (live && r) setTrailer({ id, url: r.url }); }); }, TRAILER_AFTER_MS);
    return () => { live = false; clearTimeout(x); };
  }, [id, userPaused, motionOk]);

  const held = userPaused || hover || focus || hidden || modal || playing || !motionOk;
  const videoPaused = userPaused || hidden || modal;

  // The active thumbnail's line follows the trailer while one plays.
  const onTime = useCallback((f: number) => { if (bar.current) bar.current.style.transform = `scaleX(${f})`; }, []);
  useEffect(() => { if (!playing && bar.current) bar.current.style.transform = ""; }, [playing]);
  useEffect(() => { const el = strip.current; const a = el?.children[idx] as HTMLElement | undefined; if (el && a) el.scrollLeft = a.offsetLeft - el.clientWidth / 2 + a.clientWidth / 2; }, [idx]);

  if (!n || !b) return null;
  // /watch already handles a signed-out viewer (log in, then back), a title that needs a plan or a rental (the payment choices), and a series (its next episode).
  const playHref = t ? `/watch/${t.id}` : b.ctaHref;
  const resume = !!t && t.progressPct !== undefined && t.progressPct > 0;
  const more = t ? `/title/${t.id}` : b.ctaHref;
  const showTrailer = trailer && trailer.id === t?.id ? trailer : null;
  const art = (k: number) => banners[k]?.image;

  return (
    <section aria-roledescription="carousel" aria-label="Featured" className="relative isolate h-[85svh] min-h-[540px] overflow-hidden bg-black max-lg:-mt-[calc(3.5rem+env(safe-area-inset-top))] lg:-ml-20"
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}>
      {/* Artwork: the slide being left stays underneath while the new one fades in over 600ms. */}
      {[prev, idx].map((k) => k !== null && art(k) && !broken[banners[k].id] && (
        <img key={banners[k].id} src={art(k)} alt="" onError={() => setBroken((x) => ({ ...x, [banners[k].id]: true }))} fetchPriority={k === 0 ? "high" : "auto"}
          className={`absolute inset-0 -z-10 size-full object-cover object-[68%_25%] lg:object-[center_22%] ${k === idx && prev !== null ? "animate-[imaxx-fade_600ms_var(--ease-main)_both]" : ""}`} />
      ))}
      {showTrailer && <TrailerLayer key={showTrailer.id} src={showTrailer.url} muted={muted} paused={videoPaused} onPlaying={() => setPlaying(true)} onEnded={() => { setPlaying(false); go(idx + 1); }} onError={() => { setTrailer(null); setPlaying(false); }} onTime={onTime}
        className="absolute inset-0 -z-10 hidden size-full object-cover object-[center_22%] md:block" />}
      {/* Dark on the left and at the bottom, a soft top for the navigation, and a long fade into the page. */}
      <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-black via-black/70 via-35% to-transparent to-75% max-lg:via-black/55" />
      <div aria-hidden className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/70 to-transparent" />
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black via-black/75 to-transparent" />

      <div className="absolute inset-0 flex items-end px-4 pb-24 sm:px-6 sm:pb-28 lg:items-center lg:pb-16 lg:pl-[120px] lg:pr-12">
        <div key={b.id} className="w-full max-w-[570px] animate-[imaxx-fade_600ms_var(--ease-main)_both]" aria-live={held ? "polite" : "off"}>
          {/* Logo (or the name in Bebas Neue). Fixed-height so the buttons sit at the same place on every slide. */}
          <div className="flex h-[96px] items-end sm:h-[130px] lg:h-[160px]">
            {t?.logo && !broken[`logo-${t.id}`]
              ? <h1 className="m-0 flex"><img src={t.logo} alt={t.name} onError={() => setBroken((x) => ({ ...x, [`logo-${t.id}`]: true }))} className="max-h-full w-auto max-w-[min(490px,100%)] object-contain object-left-bottom" /></h1>
              : <h1 className="hero-title line-clamp-2 text-[clamp(2.6rem,6vw,5rem)] font-normal text-text">{b.headline}</h1>}
          </div>
          <div className="mt-4 flex h-6 flex-wrap items-center gap-x-3 overflow-hidden text-[14px] font-medium text-white/85">
            {t && (REAL_AUTH ? <RealRating card={t} className="size-4" /> : t.rating > 0 ? <span className="inline-flex items-center gap-1"><Star className="size-4 fill-amber text-amber" aria-hidden />{t.rating.toFixed(1)}</span> : null)}
            {t?.year ? <span>{t.year}</span> : null}
            {t && t.ageRating >= 0 && <span className="rounded-sm border border-white/50 px-1.5 text-[12px]">{ageText(t.ageRating)}</span>}
            {t && t.type === "movie" && t.runtimeMin ? <span>{mins(t.runtimeMin)}</span> : null}
            {t && t.genres.length > 0 && <span className="truncate">{t.genres.slice(0, 3).join(" · ")}</span>}
          </div>
          <p className="mt-3 line-clamp-3 min-h-[4.5rem] max-w-[34rem] text-[15px] leading-6 text-white/80">{b.subtitle}</p>
          <div className="mt-5 flex items-center gap-3">
            <Link href={playHref} aria-label={t ? `${resume ? "Resume" : "Play"} ${t.name}` : b.ctaLabel} data-testid="hero-play" className="grid size-14 shrink-0 place-items-center rounded-full bg-amber text-[#14110b] transition duration-150 hover:scale-105 hover:bg-[#f2d584] active:scale-95"><Play className="size-6 translate-x-px fill-current" aria-hidden /></Link>
            {t && <Link href={more} data-testid="hero-more" className="inline-flex h-14 items-center gap-2 rounded-full border border-white/35 bg-black/35 px-6 text-[15px] font-semibold text-white backdrop-blur transition-colors duration-150 hover:bg-white/15"><Info className="size-5" aria-hidden />See more</Link>}
          </div>
        </div>
      </div>

      {/* Bottom right: pause / sound, then the strip of hero titles. */}
      <div className="absolute bottom-6 right-4 flex flex-col items-end gap-3 sm:right-6 lg:bottom-10 lg:right-12">
        <div className="flex items-center gap-2" role="group" aria-label="Featured controls">
          {showTrailer && playing && <button type="button" onClick={() => setMuted((m) => !m)} aria-label={muted ? "Turn trailer sound on" : "Mute trailer"} aria-pressed={!muted} className={round}>{muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}</button>}
          {n > 1 && motionOk && <button type="button" onClick={() => setUserPaused((p) => !p)} aria-label={userPaused ? "Resume slideshow" : "Pause slideshow"} aria-pressed={userPaused} className={round}>{userPaused ? <Play className="size-5 fill-current" /> : <Pause className="size-5 fill-current" />}</button>}
        </div>
        {n > 1 && (
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Previous featured title" onClick={() => go(idx - 1)} className="hidden size-8 place-items-center rounded-full text-white/70 transition-colors duration-150 hover:text-white sm:grid"><ChevronLeft className="size-5" /></button>
            <ul ref={strip} role="tablist" aria-label="Choose featured title" className="scrollbar-none relative hidden max-w-[min(46vw,560px)] items-center gap-2 overflow-x-auto py-1 sm:flex">
              {banners.map((x, k) => {
                const on = k === idx;
                return (
                  <li key={x.id} role="presentation" className="relative shrink-0">
                    <button role="tab" aria-selected={on} aria-label={`Show ${x.headline}`} onClick={() => go(k)} className={`relative block overflow-hidden rounded-[5px] transition-[width,height,box-shadow,opacity] duration-300 ease-main ${on ? "h-[50px] w-[83px] opacity-100 ring-2 ring-white" : "h-[42px] w-[72px] opacity-55 hover:opacity-90"}`}>
                      <SafeImg src={x.title?.thumbnail || x.title?.backdrop || x.image} loading="eager" className="size-full" />
                      {on && <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] bg-white/30"><span ref={bar} key={`${idx}-${motionOk}`} onAnimationEnd={() => go(idx + 1)} className="block h-full origin-left bg-amber" style={playing ? { transform: "scaleX(0)" } : motionOk ? { animation: `imaxx-progress ${SLIDE_MS}ms linear forwards`, animationPlayState: held ? "paused" : "running" } : { transform: "scaleX(0)" }} /></span>}
                    </button>
                  </li>
                );
              })}
            </ul>
            <ul role="tablist" aria-label="Choose featured title" className="flex items-center sm:hidden">
              {banners.map((x, k) => <li key={x.id} role="presentation"><button role="tab" aria-selected={k === idx} aria-label={`Show ${x.headline}`} onClick={() => go(k)} className="grid h-8 w-5 place-items-center"><span className={`block h-1 rounded-full transition-[width] duration-300 ${k === idx ? "w-4 bg-amber" : "w-2 bg-white/40"}`} /></button></li>)}
            </ul>
            <button type="button" aria-label="Next featured title" onClick={() => go(idx + 1)} className="hidden size-8 place-items-center rounded-full text-white/70 transition-colors duration-150 hover:text-white sm:grid"><ChevronRight className="size-5" /></button>
          </div>
        )}
      </div>
    </section>
  );
}
