"use client";
import type { TitleCard } from "@/contracts";
import { ChevronLeft, ChevronRight, Film } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { SaveButton } from "../TitleCard";

/** One content gutter for header, every section and the footer, so their edges line up. */
export const WRAP = "mx-auto w-full max-w-[1500px] px-4 sm:px-6 lg:px-10";
export const HOME_SECTION = "mt-12 sm:mt-14 lg:mt-16";

/** Gold primary / outlined secondary. Colours come from the homepage token override in globals.css. */
export const goldBtn = "inline-flex items-center justify-center gap-2 rounded-md bg-amber font-semibold text-[#14110b] transition hover:bg-[#f2d584] active:scale-[0.98] disabled:opacity-60";
export const ghostBtn = "inline-flex items-center justify-center gap-2 rounded-md border border-amber/70 font-semibold text-amber transition hover:bg-amber/12 active:scale-[0.98]";

/** An <img> that degrades to a dark placeholder instead of a broken-image icon. */
export function SafeImg({ src, className = "", fit = "object-cover", ...rest }: { src?: string; className?: string; fit?: string; loading?: "lazy" | "eager"; fetchPriority?: "high" | "low" | "auto" }) {
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [src]);
  if (!src || bad) return <span aria-hidden className={`grid place-items-center bg-surface-2 text-bronze ${className}`}><Film className="size-8" /></span>;
  return <img src={src} alt="" onError={() => setBad(true)} className={`${fit} ${className}`} loading="lazy" {...rest} />;
}

export function SectionHead({ id, title, link, linkLabel = "See all" }: { id: string; title: string; link?: string; linkLabel?: string }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <h2 id={id} className="font-display text-[1.9rem] leading-none tracking-[0.03em] text-text sm:text-4xl">{title}</h2>
      {link && <Link href={link} className="shrink-0 pb-0.5 text-sm font-medium text-amber hover:underline">{linkLabel}</Link>}
    </div>
  );
}

/** Horizontal scroller with snap and subtle gold arrows. Items are <li class="…"> sized by the .imx-rail CSS. */
export function HRail({ id, title, link, variant = "", children, count }: { id: string; title: string; link?: string; variant?: "top" | "wide" | ""; children: ReactNode; count: number }) {
  const ref = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const measure = () => { const el = ref.current; if (!el) return; setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8 }); };
  useEffect(() => { measure(); window.addEventListener("resize", measure); return () => window.removeEventListener("resize", measure); }, [count]);
  const go = (dir: number) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.9, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  const arrow = "absolute top-[calc(50%-1.5rem)] z-10 hidden size-11 place-items-center rounded-full border border-amber/50 bg-bg/85 text-amber shadow-pop backdrop-blur transition hover:bg-amber hover:text-[#14110b] focus-visible:opacity-100 md:grid";
  return (
    <section aria-labelledby={id} className={`group/rail ${HOME_SECTION}`}>
      <div className={WRAP}>
        <SectionHead id={id} title={title} link={link} />
        <div className="relative">
          <ul ref={ref} onScroll={measure} className={`imx-rail ${variant ? `imx-rail--${variant}` : ""} scrollbar-none -mx-4 flex snap-x snap-mandatory scroll-px-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:scroll-px-0 lg:px-0`}>{children}</ul>
          {!edge.start && <button aria-label={`Scroll ${title} left`} onClick={() => go(-1)} className={`${arrow} -left-5 opacity-0 group-hover/rail:opacity-100`}><ChevronLeft className="size-5" /></button>}
          {!edge.end && <button aria-label={`Scroll ${title} right`} onClick={() => go(1)} className={`${arrow} -right-5 opacity-0 group-hover/rail:opacity-100`}><ChevronRight className="size-5" /></button>}
        </div>
      </div>
    </section>
  );
}

/** 2:3 poster with title and year/language. Keeps My List (SaveButton), progress and Soon/Rent badges. */
export function PosterTile({ card }: { card: TitleCard }) {
  return (
    <li>
      <div className="group relative">
        <Link href={`/title/${card.id}`} className="block" aria-label={`${card.name}${card.comingSoon ? ", coming soon" : ""}`}>
          <span className="relative block aspect-[2/3] overflow-hidden rounded-lg border border-line bg-surface-2 transition duration-200 group-hover:-translate-y-1 group-hover:border-amber/70 group-hover:shadow-pop">
            <SafeImg src={card.poster} className="size-full" />
            {(card.access === "rent_buy" || card.comingSoon) && (
              <span className="absolute left-2 top-2 flex gap-1">
                {card.access === "rent_buy" && <span className="rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-amber">RENT</span>}
                {card.comingSoon && <span className="rounded bg-amber px-1.5 py-0.5 text-[10px] font-bold text-[#14110b]">SOON</span>}
              </span>
            )}
            {card.progressPct !== undefined && <span className="absolute inset-x-0 bottom-0 h-1 bg-black/70"><span className="block h-full bg-amber" style={{ width: `${card.progressPct}%` }} /></span>}
          </span>
          <span className="mt-2.5 block px-0.5">
            <span className="block truncate text-[15px] font-semibold text-text">{card.name}</span>
            <span className="block truncate text-[13px] text-dim">{card.episodeLabel ? <span className="text-amber" data-testid="episode-label">{card.episodeLabel}</span> : card.year || null}{card.language ? ` · ${card.language}` : ""}</span>
          </span>
        </Link>
        <SaveButton card={card} className="absolute right-2 top-2 opacity-100 focus-visible:opacity-100 md:opacity-0 md:group-hover:opacity-100" />
      </div>
    </li>
  );
}

/** Top 10: big outlined gold numeral tucked beside the poster. Sized from the tile width with container query units. */
export function RankTile({ card, rank }: { card: TitleCard; rank: number }) {
  return (
    <li>
      <Link href={`/title/${card.id}`} aria-label={`Number ${rank}: ${card.name}`} className="group block [container-type:inline-size]">
        <span className="grid grid-cols-[42%_58%] items-end">
          <span aria-hidden className="font-display imx-outline-num relative -mr-[16%] select-none text-right text-[74cqw] leading-[0.74] tracking-normal">{rank}</span>
          <span className="relative z-10 block aspect-[2/3] overflow-hidden rounded-lg border border-line bg-surface-2 transition duration-200 group-hover:-translate-y-1 group-hover:border-amber/70 group-hover:shadow-pop">
            <SafeImg src={card.poster} className="size-full" />
          </span>
        </span>
        <span className="mt-2.5 block pl-[42%]">
          <span className="block truncate px-0.5 text-[15px] font-semibold text-text">{card.name}</span>
          <span className="block truncate px-0.5 text-[13px] text-dim">{card.year || null}{card.language ? ` · ${card.language}` : ""}</span>
        </span>
      </Link>
    </li>
  );
}

/** Compact cinematic heading band used by catalog, My List, Search and Account pages. Artwork is optional and always sits behind a left scrim. */
export function PageBand({ title, sub, image, children }: { title: ReactNode; sub?: ReactNode; image?: string; children?: ReactNode }) {
  return (
    <section className="relative isolate overflow-hidden border-b border-line-soft bg-bg">
      {image && <SafeImg src={image} fit="object-cover object-[70%_28%]" className="absolute inset-y-0 right-0 -z-10 h-full w-full opacity-75 sm:w-[75%]" />}
      <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-bg via-bg/85 via-35% to-bg/10" />
      <span aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-1/3 bg-gradient-to-t from-bg/80 to-transparent" />
      <div className={`${WRAP} py-7 sm:py-9`}>
        <h1 className="font-display text-5xl leading-[0.95] tracking-[0.02em] sm:text-6xl">{title}</h1>
        {sub && <p className="mt-2 max-w-xl text-[15px] text-text/80">{sub}</p>}
        {children}
      </div>
    </section>
  );
}

/** Gold pill tabs (Saved / Watch History, All / Movies / Series). */
export function PillTabs<T extends string>({ label, value, onChange, items }: { label: string; value: T; onChange: (v: T) => void; items: { key: T; label: ReactNode }[] }) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-2">
      {items.map((it) => <button key={it.key} role="tab" aria-selected={value === it.key} onClick={() => onChange(it.key)} className={`h-10 rounded-full border px-5 text-sm font-semibold transition ${value === it.key ? "border-amber bg-amber text-[#14110b]" : "border-line text-text/85 hover:border-amber/70 hover:text-amber"}`}>{it.label}</button>)}
    </div>
  );
}
