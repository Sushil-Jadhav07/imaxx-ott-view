"use client";
import type { HomePayload } from "@/contracts";
import { ChevronLeft, ChevronRight, Info, Play } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ageText, mins } from "@/lib/client";
import { REAL_AUTH } from "@/lib/flags";
import { ghostBtn, goldBtn, WRAP } from "./parts";

/** Edge-to-edge cinematic hero. Artwork is the catalog backdrop; title, meta, synopsis and buttons are real HTML. */
export function HomeHero({ banners }: { banners: HomePayload["hero"] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [broken, setBroken] = useState<Record<string, boolean>>({});
  const n = banners.length;
  useEffect(() => {
    if (n < 2 || paused || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((x) => (x + 1) % n), 9000);
    return () => clearInterval(t);
  }, [n, paused]);
  if (!n) return null;
  const idx = Math.min(i, n - 1);
  const b = banners[idx];
  const t = b.title;
  const playHref = t ? (REAL_AUTH ? `/title/${t.id}` : `/watch/${t.id}`) : b.ctaHref;
  const resume = !!t && t.progressPct !== undefined && t.progressPct > 0;
  const go = (d: number) => setI((idx + d + n) % n);
  const round = "grid size-10 place-items-center rounded-full border border-white/25 bg-black/40 text-text backdrop-blur transition hover:border-amber hover:text-amber";
  const meta = t ? [t.year ? String(t.year) : "", t.type === "movie" ? (t.runtimeMin ? mins(t.runtimeMin) : "") : "Series", t.genres.slice(0, 3).join(", "), t.language].filter(Boolean) : [];
  return (
    <section aria-roledescription="carousel" aria-label="Featured" className="relative isolate overflow-hidden bg-bg" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <div className="relative h-[min(82svh,720px)] min-h-[540px]">
        {b.image && !broken[b.id] && <img key={b.id} src={b.image} alt="" onError={() => setBroken((x) => ({ ...x, [b.id]: true }))} fetchPriority="high" className="absolute inset-0 size-full animate-[imaxx-hero-in_.9s_ease-out] object-cover object-[68%_25%] lg:object-[center_22%]" />}
        {/* Restrained scrims: black on the text side, a soft top for the header, and a long fade into the page. */}
        <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-bg via-bg/75 via-30% to-transparent to-72% max-lg:via-bg/50" />
        <div aria-hidden className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-bg/70 to-transparent" />
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-bg via-bg/70 to-transparent max-lg:h-3/5" />
        <div className={`${WRAP} absolute inset-0 flex items-end pb-20 sm:pb-24 lg:items-center lg:pb-10`}>
          <div key={b.id} className="max-w-[36rem] animate-[imaxx-hero-in_.7s_ease-out]" aria-live="polite">
            {t && <p className="mb-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] font-medium text-text/85">
              {t.top10Rank ? <span className="rounded-sm bg-amber px-1.5 py-0.5 text-xs font-bold text-[#14110b]">Top 10: #{t.top10Rank}</span> : null}
              <span className="rounded-sm border border-text/40 px-1.5 text-xs">{ageText(t.ageRating)}</span>
              {meta.map((m, k) => <span key={k} className={k ? "before:mr-2.5 before:inline-block before:h-3 before:w-px before:bg-text/35 before:align-[-2px] before:content-['']" : ""}>{m}</span>)}
            </p>}
            <h1 className="hero-title text-[clamp(3.4rem,8.2vw,7rem)] font-normal text-text">{b.headline}</h1>
            <p className="mt-3 line-clamp-3 max-w-md text-[15px] leading-relaxed text-text/80 sm:text-base">{b.subtitle}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href={playHref} className={`${goldBtn} h-12 min-w-36 px-7 text-base`}><Play className="size-5 fill-current" aria-hidden />{t ? (REAL_AUTH ? "View" : resume ? "Resume" : "Play") : b.ctaLabel}</Link>
              {t && !REAL_AUTH && <Link href={`/title/${t.id}`} className={`${ghostBtn} h-12 bg-black/30 px-6 text-base backdrop-blur-sm`}><Info className="size-5" aria-hidden />More Info</Link>}
            </div>
          </div>
        </div>
        {n > 1 && (
          <div className={`${WRAP} absolute inset-x-0 bottom-6 flex justify-end sm:bottom-8`}>
            <div className="flex items-center gap-2" role="group" aria-label="Featured controls">
              <button aria-label="Previous featured title" onClick={() => go(-1)} className={round}><ChevronLeft className="size-5" /></button>
              <div className="flex items-center" role="tablist" aria-label="Choose featured title">
                {banners.map((x, k) => <button key={x.id} role="tab" aria-selected={k === idx} aria-label={`Show ${x.headline}`} onClick={() => setI(k)} className="grid h-8 w-6 place-items-center"><span className={`block h-1 rounded-full transition-all ${k === idx ? "w-5 bg-amber" : "w-2.5 bg-text/35 hover:bg-text/60"}`} /></button>)}
              </div>
              <button aria-label="Next featured title" onClick={() => go(1)} className={round}><ChevronRight className="size-5" /></button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
