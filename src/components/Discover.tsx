"use client";
import type { HomePayload } from "@/contracts";
import { ArrowRight, Flame, Sparkles } from "lucide-react";
import Link from "next/link";
import { ageText, mins } from "@/lib/client";

export function Discover({ data }: { data: HomePayload["discover"] }) {
  const f = data.feature;
  return (
    <section aria-labelledby="discover-h" className="mx-auto max-w-[1500px] px-4 sm:px-6 lg:px-10">
      <h2 id="discover-h" className="mb-4 text-lg font-semibold sm:text-xl">Discover</h2>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        {f && (
          <Link href={`/title/${f.id}`} className="group relative isolate block min-h-[300px] overflow-hidden rounded-2xl border border-line lg:min-h-[380px]">
            <img src={f.backdrop} alt="" className="absolute inset-0 -z-10 size-full object-cover transition duration-500 group-hover:scale-[1.03]" loading="lazy" />
            <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-bg via-bg/40 to-transparent" />
            <span className="absolute inset-x-0 bottom-0 grid gap-2 p-5 sm:p-7">
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-amber px-2.5 py-1 text-xs font-bold text-black"><Sparkles className="size-3.5" aria-hidden />{data.featureLabel}</span>
              <span className="hero-title text-5xl sm:text-6xl">{f.name}</span>
              <span className="max-w-md text-sm text-white/80">{f.tagline}</span>
              <span className="flex flex-wrap items-center gap-x-3 text-xs text-white/70"><span>{f.year}</span><span className="rounded border border-white/40 px-1">{ageText(f.ageRating)}</span><span>{f.type === "movie" ? mins(f.runtimeMin) : "Series"}</span><span>{f.genres.join(" · ")}</span></span>
            </span>
          </Link>
        )}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
          {data.shortcuts.map((s) => (
            <Link key={s.kind} href={s.kind === "new" ? "/browse/new" : "/browse/top10"} className="group relative flex min-h-[150px] items-center justify-between gap-4 overflow-hidden rounded-2xl border border-line bg-surface p-5 transition hover:border-amber/60">
              <span className="relative z-10 grid gap-1">
                <span className="flex items-center gap-2 text-xl font-semibold">{s.kind === "top10" ? <Flame className="size-5 text-amber" aria-hidden /> : <Sparkles className="size-5 text-amber" aria-hidden />}{s.label}</span>
                <span className="text-sm text-muted">{s.sub}</span>
                <span className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-amber">Browse <ArrowRight className="size-4 transition group-hover:translate-x-1" aria-hidden /></span>
              </span>
              <span aria-hidden className="relative flex shrink-0 -space-x-6 pr-1">
                {s.covers.map((c, i) => <img key={c} src={c} alt="" loading="lazy" className="h-28 w-[74px] rounded-md border border-bg object-cover shadow-pop transition group-hover:-translate-y-1" style={{ transform: `rotate(${(i - 1) * 5}deg)`, zIndex: 3 - i }} />)}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
