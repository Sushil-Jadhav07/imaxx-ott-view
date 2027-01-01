"use client";
/** /categories: a door to every way of browsing, built from the catalogue's own genres, languages and categories. */
import { useQuery } from "@tanstack/react-query";
import { Clapperboard, Film, Layers, Radio, Tv } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ErrorState, Skeleton } from "@/ui";
import { api, errMsg, useMe } from "@/lib/client";
import { WRAP } from "./home/parts";

const tile = "flex min-h-[72px] items-center rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-[16px] font-semibold tracking-[-0.3px] transition-colors duration-150 hover:border-white/35 hover:bg-white/[0.09]";

function Group({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return <section aria-labelledby={id} className="mt-10"><h2 id={id} className="mb-4 text-[20px] font-semibold tracking-[-0.5px]">{title}</h2><ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">{children}</ul></section>;
}

export function CategoriesView() {
  const { me } = useMe();
  const q = useQuery({ queryKey: ["filters", me?.activeProfileId ?? "guest"], queryFn: api.getFilters, staleTime: 60_000 });
  const f = q.data;
  const ways: [string, string, typeof Film][] = [["/browse", "All titles", Layers], ["/movies", "Movies", Film], ["/series", "Series", Tv], ["/live", "Live", Radio], ["/reels", "Reels", Clapperboard]];
  return (
    <div className={`${WRAP} pb-12 pt-20 lg:pt-16`}>
      <h1 className="text-[32px] font-bold leading-tight tracking-[-1px] sm:text-[40px]">Categories</h1>
      <p className="mt-1 text-[15px] text-muted">Browse by kind, genre or language.</p>
      <Group id="cat-browse" title="Browse">
        {ways.map(([href, label, Icon]) => <li key={href}><Link href={href} className={`${tile} gap-3`}><Icon className="size-5 shrink-0 text-muted" aria-hidden />{label}</Link></li>)}
        {f?.categories?.map((c) => <li key={c.value}><Link href={`/browse?category=${encodeURIComponent(c.value)}`} className={tile}>{c.label}</Link></li>)}
      </Group>
      {q.isLoading && <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-5">{Array.from({ length: 10 }).map((_, i) => <Skeleton key={i} className="h-[72px] rounded-xl" />)}</div>}
      {q.error && <div className="mt-10"><ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} /></div>}
      {!!f?.genres.length && <Group id="cat-genres" title="Genres">{f.genres.map((g) => <li key={g}><Link href={`/browse?genre=${encodeURIComponent(g)}`} className={tile}>{g}</Link></li>)}</Group>}
      {!!f?.languages.length && <Group id="cat-languages" title="Languages">{f.languages.map((l) => <li key={l}><Link href={`/browse?language=${encodeURIComponent(l)}`} className={tile}>{l}</Link></li>)}</Group>}
    </div>
  );
}
