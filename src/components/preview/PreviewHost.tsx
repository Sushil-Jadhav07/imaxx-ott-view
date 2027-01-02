"use client";
import { Play, ThumbsUp, ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { TitleCard } from "@/contracts";
import { ageText, mins } from "@/lib/client";
import { autoTrailersAllowed, knownMissing, requestTrailer } from "@/lib/trailers";
import { TrailerLayer } from "../media/TrailerLayer";
import { SafeImg } from "../home/parts";
import { SaveButton } from "../TitleCard";
import { closePreview, holdPreview, releasePreview, usePreview } from "./store";

const EDGE = 12;
const round = "grid size-9 shrink-0 place-items-center rounded-full border-2 border-white/45 text-white transition-colors duration-150 hover:border-white hover:bg-white/10";

/** What the card says about the title, from the fields the API sent. Anything missing is left out. */
function Facts({ card }: { card: TitleCard }) {
  return (
    <>
      <p className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-white/85">
        <span className="rounded-sm border border-white/50 px-1.5 text-[12px] font-medium">{ageText(card.ageRating)}</span>
        {card.type === "movie" ? (card.runtimeMin ? <span>{mins(card.runtimeMin)}</span> : null) : card.seasons ? <span>{card.seasons} Season{card.seasons > 1 ? "s" : ""}</span> : null}
        {card.year ? <span>{card.year}</span> : null}
      </p>
      {card.genres.length > 0 && <p className="mt-1.5 truncate text-[13px] text-white/65">{card.genres.slice(0, 3).join(" • ")}</p>}
    </>
  );
}

function Card({ card, rect, source }: { card: TitleCard; rect: DOMRect; source: HTMLElement }) {
  const root = useRef<HTMLDivElement>(null);
  const [trailer, setTrailer] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const width = Math.min(460, Math.max(300, rect.width * 1.4));

  // Place it centred on the card, kept inside the screen (and clear of the rail), then grow it out of the card's own rectangle.
  useLayoutEffect(() => {
    const el = root.current; if (!el) return;
    const vw = innerWidth, vh = innerHeight;
    const left0 = vw >= 1024 ? 96 : EDGE;
    let left = rect.left + rect.width / 2 - width / 2;
    left = Math.max(left0, Math.min(left, vw - width - EDGE));
    const h = el.offsetHeight;
    let top = rect.top + rect.height / 2 - (width * 9) / 32;
    top = Math.max(EDGE + 56, Math.min(top, vh - h - EDGE));
    el.style.left = `${left}px`; el.style.top = `${top}px`;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const s = rect.width / width;
    el.animate([{ transform: `translate(${rect.left - left}px, ${rect.top - top}px) scale(${s})`, opacity: 0.4 }, { transform: "none", opacity: 1 }], { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
  }, [rect, width]);

  // A muted trailer after the card has stayed open a moment. One request at a time; a title known to have none is never asked again.
  useEffect(() => {
    if (!autoTrailersAllowed() || knownMissing(card.id)) return;
    let live = true;
    const t = window.setTimeout(() => { requestTrailer(card.id).then((r) => { if (live && r) setTrailer(r.url); }); }, 700);
    return () => { live = false; window.clearTimeout(t); };
  }, [card.id]);

  // Close when the page scrolls away from it, on Escape, or when the card it grew from leaves the page.
  useEffect(() => {
    const off = () => closePreview();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") closePreview(); };
    window.addEventListener("scroll", off, { passive: true }); window.addEventListener("keydown", key); window.addEventListener("resize", off);
    const gone = window.setInterval(() => { if (!source.isConnected) closePreview(); }, 400);
    return () => { window.removeEventListener("scroll", off); window.removeEventListener("keydown", key); window.removeEventListener("resize", off); window.clearInterval(gone); };
  }, [source]);

  const href = `/title/${card.id}`;
  return (
    <div ref={root} role="group" aria-label={`${card.name}: preview`} data-testid="hover-preview" onPointerEnter={holdPreview} onPointerLeave={releasePreview}
      className="fixed z-[70] overflow-hidden rounded-xl bg-surface-2 shadow-[0_24px_60px_rgba(0,0,0,0.8)] ring-1 ring-white/10" style={{ width, left: rect.left, top: rect.top }}>
      <div className="relative aspect-video bg-surface-2">
        <SafeImg src={card.thumbnail || card.backdrop || card.poster} fallbackText={card.name} loading="eager" className="absolute inset-0 size-full" />
        {trailer && <TrailerLayer src={trailer} muted onPlaying={() => setPlaying(true)} onError={() => { setTrailer(null); setPlaying(false); }} className="absolute inset-0 size-full object-cover" fadeMs={400} />}
        {card.logo && !playing && <span aria-hidden className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-4 pb-3 pt-10"><img src={card.logo} alt="" className="max-h-12 max-w-[60%] object-contain object-left" /></span>}
      </div>
      <div className="p-4">
        <p className="mb-2.5 truncate text-[14px] font-semibold text-white">{card.name}</p>
        <div className="flex items-center gap-2">
          <Link href={card.comingSoon ? href : `/watch/${card.id}`} aria-label={`Play ${card.name}`} className="grid size-10 shrink-0 place-items-center rounded-full bg-amber text-black transition duration-150 hover:scale-105 hover:bg-[#f2d584]"><Play className="size-5 fill-current" aria-hidden /></Link>
          <SaveButton card={card} className={`!size-9 !rounded-full !border-2 !border-white/45 !bg-transparent hover:!border-white hover:!bg-white/10 hover:!text-white`} />
          <Link href={`${href}#rate`} aria-label={`Rate ${card.name}`} className={round}><ThumbsUp className="size-4" aria-hidden /></Link>
          <Link href={href} aria-label={`More about ${card.name}`} className={`${round} ml-auto`}><ChevronDown className="size-5" aria-hidden /></Link>
        </div>
        <Facts card={card} />
      </div>
    </div>
  );
}

/** Draws the current hover preview in a portal, so no rail can clip it. Mounted once. */
export function PreviewHost() {
  const st = usePreview();
  const pathname = usePathname();
  useEffect(() => { closePreview(); }, [pathname]);
  if (!st || typeof document === "undefined") return null;
  return createPortal(<Card key={st.card.id} card={st.card} rect={st.rect} source={st.source} />, document.body);
}
