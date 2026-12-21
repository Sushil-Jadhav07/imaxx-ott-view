"use client";
import type { HomePayload } from "@/contracts";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { ageText, mins } from "@/lib/client";
import { SafeImg, WRAP, HOME_SECTION } from "./parts";

const SHORTCUT_ART = { new: "/imaxx/shortcuts/shortcut-new-releases.webp", top10: "/imaxx/shortcuts/shortcut-top-10.webp" } as const;

/** Wide featured card (left) plus New Releases / Top 10 shortcuts (right), then real genre filters. */
export function HomeDiscover({ data, feature, featureLabel, genres }: { data: HomePayload["discover"]; feature?: HomePayload["discover"]["feature"]; featureLabel: string; genres: string[] }) {
  const f = feature;
  return (
    <section aria-labelledby="discover-h" className={`${WRAP} ${HOME_SECTION}`}>
      <h2 id="discover-h" className="mb-4 font-display text-[1.9rem] leading-none tracking-[0.03em] sm:text-4xl">Discover</h2>
      <div className="grid gap-4 lg:grid-cols-[62fr_38fr] lg:gap-5">
        {f && (
          <article className="group relative isolate flex min-h-[280px] items-end overflow-hidden rounded-xl border border-line bg-surface sm:min-h-[340px] lg:min-h-[400px]">
            <SafeImg src={f.backdrop} className="absolute inset-0 -z-10 size-full transition duration-700 group-hover:scale-[1.03]" />
            <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-bg via-bg/45 via-45% to-transparent" />
            <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-bg/70 to-transparent to-65%" />
            <div className="grid max-w-xl gap-2 p-5 sm:p-7">
              <span className="w-fit rounded-sm bg-amber px-2 py-0.5 text-xs font-bold text-[#14110b]">{featureLabel}</span>
              <h3 className="hero-title text-[clamp(2.6rem,5vw,4.2rem)] font-normal"><Link href={`/title/${f.id}`} className="after:absolute after:inset-0 after:content-[''] focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-amber">{f.name}</Link></h3>
              {f.tagline && <p className="line-clamp-2 max-w-md text-sm text-text/80">{f.tagline}</p>}
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-text/70">{!!f.year && <span>{f.year}</span>}<span className="rounded-sm border border-text/35 px-1 text-xs">{ageText(f.ageRating)}</span>{(f.type !== "movie" || f.runtimeMin > 0) && <span>{f.type === "movie" ? mins(f.runtimeMin) : "Series"}</span>}<span>{f.genres.slice(0, 3).join(", ")}</span></p>
            </div>
          </article>
        )}
        <div className={`grid gap-4 lg:gap-5 ${f ? "lg:grid-rows-2" : "lg:col-span-2 lg:grid-cols-2"}`}>
          {data.shortcuts.map((s) => (
            <Link key={s.kind} href={s.kind === "new" ? "/browse/new" : "/browse/top10"} className="group relative isolate flex min-h-[132px] items-center overflow-hidden rounded-xl border border-line bg-surface p-5 transition hover:border-amber/70 sm:p-7">
              <img src={SHORTCUT_ART[s.kind]} alt="" loading="lazy" className="absolute inset-0 -z-10 size-full object-cover object-right transition duration-700 group-hover:scale-[1.04]" />
              <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-bg via-bg/60 via-50% to-transparent" />
              <span className="grid gap-1">
                <span className="font-display text-3xl leading-none tracking-[0.03em] sm:text-4xl">{s.label}</span>
                <span className="text-sm text-text/70">{s.sub}</span>
                <span className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-amber">Browse<ArrowRight className="size-4 transition group-hover:translate-x-1" aria-hidden /></span>
              </span>
            </Link>
          ))}
        </div>
      </div>
      {genres.length > 0 && (
        <nav aria-label="Filter by genre" className="mt-5">
          <ul className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:px-0">
            <li className="shrink-0"><Link href="/browse" aria-current="true" className="inline-flex h-10 items-center rounded-full border border-amber bg-amber px-5 text-sm font-semibold text-[#14110b]">All</Link></li>
            {genres.map((g) => <li key={g} className="shrink-0"><Link href={`/browse?genre=${encodeURIComponent(g)}`} className="inline-flex h-10 items-center rounded-full border border-line px-5 text-sm font-medium text-text/80 transition hover:border-amber hover:text-amber">{g}</Link></li>)}
          </ul>
        </nav>
      )}
    </section>
  );
}
