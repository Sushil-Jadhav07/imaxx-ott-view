"use client";
import type { TitleCard } from "@/contracts";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRef } from "react";
import { PosterCard } from "./TitleCard";

export function Rail({ title, items, link, top10, id }: { title: string; items: TitleCard[]; link?: string; top10?: boolean; id: string }) {
  const ref = useRef<HTMLUListElement>(null);
  const scroll = (dir: number) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  return (
    <section aria-labelledby={`${id}-h`} className="group/rail relative">
      <div className="mb-3 flex items-baseline justify-between gap-4 px-4 sm:px-6 lg:px-10">
        <h2 id={`${id}-h`} className="text-lg font-semibold sm:text-xl">{title}</h2>
        {link && <Link href={link} className="text-sm text-muted hover:text-amber">See all</Link>}
      </div>
      <div className="relative">
        <ul ref={ref} className="scrollbar-none flex scroll-px-4 snap-x sm:scroll-px-6 lg:scroll-px-10 gap-3 overflow-x-auto scroll-smooth px-4 pb-2 pt-1 sm:gap-4 sm:px-6 lg:px-10">
          {items.map((c, i) => <li key={c.id} className="shrink-0"><PosterCard card={c} rank={top10 ? i + 1 : undefined} /></li>)}
        </ul>
        <button aria-label={`Scroll ${title} left`} onClick={() => scroll(-1)} className="absolute left-1 top-[38%] hidden size-10 place-items-center rounded-full bg-black/70 text-white opacity-0 backdrop-blur transition hover:bg-amber hover:text-black focus-visible:opacity-100 group-hover/rail:opacity-100 md:grid"><ChevronLeft className="size-5" /></button>
        <button aria-label={`Scroll ${title} right`} onClick={() => scroll(1)} className="absolute right-1 top-[38%] hidden size-10 place-items-center rounded-full bg-black/70 text-white opacity-0 backdrop-blur transition hover:bg-amber hover:text-black focus-visible:opacity-100 group-hover/rail:opacity-100 md:grid"><ChevronRight className="size-5" /></button>
      </div>
    </section>
  );
}
