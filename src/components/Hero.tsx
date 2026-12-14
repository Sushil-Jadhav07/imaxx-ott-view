"use client";
import type { HomePayload } from "@/contracts";
import { Info, Play } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { buttonClass } from "@/ui";
import { ageText, mins } from "@/lib/client";

/** Full-width hero driven by admin banners. Artwork is a separate <img>; text and controls are real HTML. */
export function Hero({ banners }: { banners: HomePayload["hero"] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = banners.length;
  useEffect(() => {
    if (n < 2 || paused || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((x) => (x + 1) % n), 9000);
    return () => clearInterval(t);
  }, [n, paused]);
  if (!n) return null;
  const b = banners[Math.min(i, n - 1)];
  const t = b.title;
  const playHref = t ? `/watch/${t.id}` : b.ctaHref;
  return (
    <section aria-roledescription="carousel" aria-label="Featured" className="relative isolate overflow-hidden" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <div className="relative min-h-[560px] h-[min(86svh,780px)] sm:min-h-[600px]">
        <img key={b.id} src={b.image} alt="" className="absolute inset-0 size-full object-cover object-[70%_center] animate-[imaxx-hero-in_.9s_ease-out] sm:object-right" fetchPriority="high" />
        {/* readability: left scrim for text, top scrim for the header, bottom fade into the page background */}
        <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-bg via-bg/70 via-35% to-transparent to-70% sm:via-bg/55" />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-bg/70 via-transparent via-25% to-transparent" />
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-bg via-bg/80 to-transparent" />
        <div className="absolute inset-0 mx-auto flex max-w-[1500px] items-end px-4 pb-24 sm:px-6 sm:pb-28 lg:items-center lg:px-10 lg:pb-16">
          <div key={b.id} className="max-w-[40rem] animate-[imaxx-hero-in_.7s_ease-out]" aria-live="polite">
            <p className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-amber">{t ? (t.type === "series" ? "New series" : "New movie") : "From IMAXX"}{t?.top10Rank ? <span className="rounded bg-amber px-1.5 py-0.5 text-xs text-black">Top 10: #{t.top10Rank}</span> : null}</p>
            <h1 className="hero-title text-[clamp(3.4rem,9vw,7.5rem)] text-white">{b.headline}</h1>
            {t && <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-white/85">
              <span>{t.year}</span><span className="rounded border border-white/40 px-1.5 text-xs">{ageText(t.ageRating)}</span><span>{t.type === "movie" ? mins(t.runtimeMin) : "Series"}</span><span>{t.genres.slice(0, 3).join(" · ")}</span><span>{t.language}</span>
            </p>}
            <p className="mt-3 max-w-lg text-base text-white/80 sm:text-lg">{b.subtitle}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href={playHref} className={buttonClass("primary", "lg", "min-w-32")}><Play className="size-5 fill-current" aria-hidden />{t ? "Play" : b.ctaLabel}</Link>
              {t && <Link href={`/title/${t.id}`} className={buttonClass("outline", "lg", "bg-black/25 backdrop-blur")}><Info className="size-5" aria-hidden />More Info</Link>}
            </div>
          </div>
        </div>
      </div>
      {n > 1 && (
        <div className="absolute bottom-6 right-4 z-10 flex gap-2 sm:right-6 lg:right-10" role="tablist" aria-label="Choose featured title">
          {banners.map((x, k) => <button key={x.id} role="tab" aria-selected={k === i} aria-label={`Show ${x.headline}`} onClick={() => setI(k)} className="grid h-6 w-9 place-items-center"><span className={`block h-1 w-full rounded-full transition-colors ${k === i ? "bg-amber" : "bg-white/35 hover:bg-white/60"}`} /></button>)}
        </div>
      )}
    </section>
  );
}
