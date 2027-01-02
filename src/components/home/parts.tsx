"use client";
import type { TitleCard } from "@/contracts";
import { ChevronLeft, ChevronRight, Film } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { previewProps } from "../preview/store";
import { CardCaption } from "@/lib/meta";
import { SaveButton } from "../TitleCard";

/**
 * One content gutter for every section and the footer: the page already keeps 80px clear for the navigation rail, so 40px more
 * puts the left edge of content at 120px on desktop. Phones keep 16px.
 */
export const WRAP = "w-full px-4 sm:px-6 lg:pl-10 lg:pr-12";
export const HOME_SECTION = "mt-10 lg:mt-12";

/** A 1px white/8% line inside the artwork, so white posters do not glare into the black page. */
export const Rim = () => <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-inset ring-white/[0.08]" />;

/** Gold primary / outlined secondary. Colours come from the homepage token override in globals.css. */
export const goldBtn = "inline-flex items-center justify-center gap-2 rounded-md bg-amber font-semibold text-black transition-colors duration-150 hover:bg-[#f2d584] active:scale-[0.98] disabled:opacity-60";
export const ghostBtn = "inline-flex items-center justify-center gap-2 rounded-md border border-white/35 font-semibold text-text transition-colors duration-150 hover:bg-white/10 active:scale-[0.98]";

/**
 * An <img> that sits on a dark placeholder, fades in once, and degrades to the placeholder (with the title when there is one)
 * instead of a broken-image icon.
 */
export function SafeImg({ src, className = "", fit = "object-cover", alt = "", fallbackText, ...rest }: { src?: string; className?: string; fit?: string; alt?: string; fallbackText?: string; loading?: "lazy" | "eager"; fetchPriority?: "high" | "low" | "auto" }) {
  const [bad, setBad] = useState(false);
  const [ready, setReady] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => { setBad(false); setReady(false); }, [src]);
  useEffect(() => { const i = ref.current; if (i?.complete && i.naturalWidth > 0) setReady(true); }, [src]);
  if (!src || bad) return <span aria-hidden className={`grid place-items-center bg-surface-2 p-2 text-center text-dim ${className}`}>{fallbackText ? <span className="line-clamp-3 text-[13px] font-semibold leading-tight text-text/70">{fallbackText}</span> : <Film className="size-8" />}</span>;
  return <img ref={ref} src={src} alt={alt} onError={() => setBad(true)} onLoad={() => setReady(true)} className={`${fit} bg-surface-2 transition-opacity duration-300 ease-main ${ready ? "opacity-100" : "opacity-0"} ${className}`} loading="lazy" decoding="async" {...rest} />;
}

/** Dark placeholder cards while a rail loads. */
export function SkeletonRail({ variant = "" }: { variant?: "wide" | "" }) {
  return (
    <div aria-hidden className={`imx-rail ${variant ? `imx-rail--${variant}` : ""} flex overflow-hidden px-4 sm:px-6 lg:px-10`}>
      {Array.from({ length: 9 }).map((_, i) => <div key={i} className={`shrink-0 rounded-md bg-surface-2/80 ${variant === "wide" ? "aspect-video" : "aspect-[2/3]"}`} style={{ width: variant === "wide" ? "var(--wide-w)" : "var(--poster-w)" }} />)}
    </div>
  );
}

export function SectionHead({ id, title, link, linkLabel = "View all" }: { id: string; title: string; link?: string; linkLabel?: string }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-4">
      <h2 id={id} className="text-[20px] font-semibold leading-tight tracking-[-0.5px] text-text">{title}</h2>
      {link && <Link href={link} className="shrink-0 text-[13px] font-medium text-muted transition-colors duration-150 hover:text-text">{linkLabel} <span aria-hidden>→</span></Link>}
    </div>
  );
}

/**
 * Horizontal scroller. Posters are 2:3 (about 186px at 1740px wide), 16:9 cards about 300px, 12px apart. Cards not yet reached fade into
 * black at the right edge with the arrow on top; the arrows show on hover and on keyboard focus.
 */
export function HRail({ id, title, link, variant = "", children, count, linkLabel }: { id: string; title: string; link?: string; linkLabel?: string; variant?: "top" | "wide" | ""; children: ReactNode; count: number }) {
  const ref = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const measure = () => { const el = ref.current; if (!el) return; setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8 }); };
  useEffect(() => { measure(); window.addEventListener("resize", measure); return () => window.removeEventListener("resize", measure); }, [count]);
  const go = (dir: number) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  const arrow = "absolute top-1/2 z-10 hidden size-11 -translate-y-1/2 place-items-center rounded-full border border-white/25 bg-black/70 text-white backdrop-blur transition duration-150 hover:border-white hover:text-white focus-visible:opacity-100 md:grid";
  return (
    <section aria-labelledby={id} className={`group/rail ${HOME_SECTION}`}>
      <div className={WRAP}><SectionHead id={id} title={title} link={link} linkLabel={linkLabel} /></div>
      <div className="relative">
        <ul ref={ref} onScroll={measure} className={`imx-rail ${variant ? `imx-rail--${variant}` : ""} scrollbar-none flex snap-x overflow-x-auto px-4 sm:px-6 lg:px-10 scroll-px-4 sm:scroll-px-6 lg:scroll-px-10`}>{children}</ul>
        {!edge.end && <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 hidden w-28 bg-gradient-to-l from-black via-black/70 to-transparent md:block" />}
        {!edge.start && <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 hidden w-16 bg-gradient-to-r from-black/80 to-transparent md:block" />}
        {!edge.start && <button aria-label={`Scroll ${title} left`} onClick={() => go(-1)} className={`${arrow} left-3 opacity-0 group-hover/rail:opacity-100`}><ChevronLeft className="size-5" /></button>}
        {!edge.end && <button aria-label={`Scroll ${title} right`} onClick={() => go(1)} className={`${arrow} right-3 opacity-0 group-hover/rail:opacity-100`}><ChevronRight className="size-5" /></button>}
      </div>
    </section>
  );
}

const lift = "transition-transform duration-150 ease-main [@media(hover:hover)]:group-hover/tile:-translate-y-2";

/** 2:3 poster. Carries My List (SaveButton), the Rent and Soon badges and the progress line; the hover preview grows from it. */
export function PosterTile({ card }: { card: TitleCard }) {
  return (
    <li>
      <div className="group/tile relative" {...previewProps(card)}>
        <Link href={`/title/${card.id}`} className="block rounded-md" aria-label={`${card.name}${card.comingSoon ? ", coming soon" : ""}`}>
          <span className={`relative block aspect-[2/3] overflow-hidden rounded-md bg-surface-2 ${lift}`}>
            <SafeImg src={card.poster} fallbackText={card.name} className="size-full" />
            <Rim />
            {(card.access === "rent_buy" || card.comingSoon) && (
              <span className="absolute left-1.5 top-1.5 flex gap-1">
                {card.access === "rent_buy" && <span className="rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-text">RENT</span>}
                {card.comingSoon && <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-black">SOON</span>}
              </span>
            )}
            {card.progressPct !== undefined && <span className="absolute inset-x-0 bottom-0 h-1 bg-black/70"><span className="block h-full bg-amber" style={{ width: `${card.progressPct}%` }} /></span>}
          </span>
        </Link>
        <SaveButton card={card} className="absolute right-1.5 top-1.5 opacity-100 focus-visible:opacity-100 md:opacity-0 md:group-hover/tile:opacity-100" />
      </div>
      <CardCaption card={card} />
    </li>
  );
}

/** 16:9 card for Continue watching: the thumbnail, else the banner; the resume line and progress sit on it. */
export function WideTile({ card }: { card: TitleCard }) {
  return (
    <li>
      <div className="group/tile relative" {...previewProps(card)}>
        <Link href={`/title/${card.id}`} className="block rounded-md" aria-label={`${card.name}${card.episodeLabel ? `, ${card.episodeLabel}` : ""}`}>
          <span className={`relative block aspect-video overflow-hidden rounded-md bg-surface-2 ${lift}`}>
            <SafeImg src={card.thumbnail || card.backdrop || card.poster} fallbackText={card.name} className="size-full" />
            <Rim />
            <span aria-hidden className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/90 to-transparent" />
            <span className="absolute inset-x-0 bottom-0 grid gap-0.5 px-3 pb-3">
              <span className="truncate text-[14px] font-semibold text-white">{card.name}</span>
              {card.episodeLabel && <span className="truncate text-[12px] text-white/80" data-testid="episode-label">{card.episodeLabel}</span>}
            </span>
            {card.progressPct !== undefined && <span className="absolute inset-x-0 bottom-0 h-1 bg-black/70"><span className="block h-full bg-amber" style={{ width: `${card.progressPct}%` }} /></span>}
          </span>
        </Link>
      </div>
    </li>
  );
}

/** Top 10: a big outlined gold numeral with the poster in front of it. Sized from the tile width with container query units. */
export function RankTile({ card, rank }: { card: TitleCard; rank: number }) {
  return (
    <li>
      <div className="group/tile relative" {...previewProps(card)}>
        <Link href={`/title/${card.id}`} aria-label={`Number ${rank}: ${card.name}`} className="block rounded-md [container-type:inline-size]">
          <span className="grid grid-cols-[38%_62%] items-end">
            <span aria-hidden className="font-display imx-outline-num relative -mr-[22%] select-none text-right text-[82cqw] leading-[0.74] tracking-normal">{rank}</span>
            <span className={`relative z-10 block aspect-[2/3] overflow-hidden rounded-md bg-surface-2 ${lift}`}>
              <SafeImg src={card.poster} fallbackText={card.name} className="size-full" />
              <Rim />
            </span>
          </span>
        </Link>
      </div>
      <div className="grid grid-cols-[38%_62%]"><CardCaption card={card} className="col-start-2" /></div>
    </li>
  );
}

/** Logo image of a title; falls back to its name in the display face when there is none or it fails to load. */
function LogoOrName({ card }: { card: TitleCard }) {
  const [bad, setBad] = useState(false);
  if (card.logo && !bad) return <img src={card.logo} alt="" loading="lazy" onError={() => setBad(true)} className="max-h-[42%] max-w-[62%] object-contain object-left-bottom drop-shadow-[0_2px_10px_rgba(0,0,0,0.6)]" />;
  return <span className="line-clamp-2 font-display text-[28px] leading-[0.95] tracking-[0.02em] text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.6)]">{card.name}</span>;
}

/** 16:9 card for rails with few titles: the wide picture, the logo (else the name) bottom left over a dark fade, the caption underneath. */
export function FeatureTile({ card }: { card: TitleCard }) {
  return (
    <li>
      <div className="group/tile relative" {...previewProps(card)}>
        <Link href={`/title/${card.id}`} className="block rounded-md" aria-label={`${card.name}${card.comingSoon ? ", coming soon" : ""}`}>
          <span className={`relative block aspect-video overflow-hidden rounded-md bg-surface-2 ${lift}`}>
            <SafeImg src={card.thumbnail || card.backdrop || card.poster} fallbackText={card.name} className="size-full" />
            <span aria-hidden className="absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
            <Rim />
            <span className="absolute inset-x-0 bottom-0 flex items-end px-3.5 pb-3.5"><LogoOrName card={card} /></span>
            {(card.access === "rent_buy" || card.comingSoon) && (
              <span className="absolute left-2 top-2 flex gap-1">
                {card.access === "rent_buy" && <span className="rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-text">RENT</span>}
                {card.comingSoon && <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-black">SOON</span>}
              </span>
            )}
            {card.progressPct !== undefined && <span className="absolute inset-x-0 bottom-0 h-1 bg-black/70"><span className="block h-full bg-amber" style={{ width: `${card.progressPct}%` }} /></span>}
          </span>
        </Link>
        <SaveButton card={card} className="absolute right-2 top-2 opacity-100 focus-visible:opacity-100 md:opacity-0 md:group-hover/tile:opacity-100" />
      </div>
      <CardCaption card={card} />
    </li>
  );
}

/** A small rail is a poor fit for 2:3 posters: six of them fill two thirds of a desktop row. So rails of six or fewer use 16:9 cards, unless the row asks for a shape. */
export const SMALL_RAIL = 6;
export const wantsWide = (count: number, cardStyle?: string) => cardStyle === "landscape" || count <= SMALL_RAIL;

/** A rail of titles: 16:9 feature cards when it is short (or the row says landscape), otherwise 2:3 posters. */
export function Shelf({ id, title, link, linkLabel, items, cardStyle }: { id: string; title: string; link?: string; linkLabel?: string; items: TitleCard[]; cardStyle?: string }) {
  const wide = wantsWide(items.length, cardStyle);
  return (
    <HRail id={id} title={title} link={link} linkLabel={linkLabel} variant={wide ? "wide" : ""} count={items.length}>
      {items.map((c) => (wide ? <FeatureTile key={c.id} card={c} /> : <PosterTile key={c.id} card={c} />))}
    </HRail>
  );
}

/** Compact heading used by the catalogue, My List, Search and Plans pages. Plain black: no artwork, so nothing can be cut off. It sits above what follows so a search panel can open over it. */
export function PageBand({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <section className="relative z-20 bg-bg">
      <div className={`${WRAP} pb-4 pt-8 sm:pt-12 lg:pt-5`}>
        <h1 className="text-[28px] font-bold leading-tight tracking-[-0.75px] sm:text-[32px]">{title}</h1>
        {sub && <p className="mt-1.5 max-w-xl text-[15px] text-muted">{sub}</p>}
        {children}
      </div>
    </section>
  );
}

/** Pill tabs (Saved / Watch History, All / Movies / Series). The chosen one is gold. */
export function PillTabs<T extends string>({ label, value, onChange, items }: { label: string; value: T; onChange: (v: T) => void; items: { key: T; label: ReactNode }[] }) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-2">
      {items.map((it) => <button key={it.key} role="tab" aria-selected={value === it.key} onClick={() => onChange(it.key)} className={`h-10 rounded-full border px-5 text-sm font-semibold transition-colors duration-150 ${value === it.key ? "border-white bg-white text-black" : "border-white/20 text-text/85 hover:border-white/50 hover:text-white"}`}>{it.label}</button>)}
    </div>
  );
}
