"use client";
import { useQuery } from "@tanstack/react-query";
import { SearchX, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button, buttonClass, EmptyState, ErrorState, Select, Skeleton } from "@/ui";
import { api, errMsg, useMe } from "@/lib/client";
import { PosterGrid } from "./TitleCard";
import { SearchBox } from "./SearchBox";

export function BrowseView({ heading, type, collection, searchMode }: { heading: string; type?: "movie" | "series"; collection?: string; searchMode?: boolean }) {
  const sp = useSearchParams(); const router = useRouter(); const path = usePathname(); const { me } = useMe();
  const f = { genre: sp.get("genre") ?? "", language: sp.get("language") ?? "", year: sp.get("year") ?? "", sort: sp.get("sort") ?? "popular", q: sp.get("q") ?? "" };
  const filters = useQuery({ queryKey: ["filters", me?.activeProfileId ?? "guest"], queryFn: api.getFilters, staleTime: 60_000 });
  const list = useQuery({ queryKey: ["titles", me?.activeProfileId ?? "guest", type, collection, f], queryFn: () => api.listTitles({ type, collection, ...f }) });
  const sug = useQuery({ queryKey: ["suggest-people", f.q], queryFn: () => api.suggest(f.q), enabled: !!searchMode && f.q.length > 1 });
  const set = (k: string, v: string) => { const p = new URLSearchParams(sp.toString()); if (v) p.set(k, v); else p.delete(k); router.replace(`${path}?${p.toString()}`); };
  const active = [f.genre, f.language, f.year].filter(Boolean).length;
  return (
    <div className="mx-auto max-w-[1500px] px-4 py-8 sm:px-6 lg:px-10">
      <h1 className="font-display text-5xl sm:text-6xl">{searchMode ? (f.q ? `Results for "${f.q}"` : "Search") : heading}</h1>
      {searchMode && <div className="mt-4 max-w-xl"><SearchBox initial={f.q} /></div>}
      {searchMode && !!sug.data?.people.length && <p className="mt-3 text-sm text-muted">People: {sug.data.people.map((p, i) => <span key={p.name}>{i > 0 && ", "}<Link href={`/search?q=${encodeURIComponent(p.name)}`} className="text-amber hover:underline">{p.name}</Link> ({p.role})</span>)}</p>}
      {!collection && (
        <div role="group" aria-label="Filters" className="mt-6 flex flex-wrap items-center gap-3">
          <SlidersHorizontal className="size-4 text-muted" aria-hidden />
          <Select aria-label="Genre" value={f.genre} onChange={(e) => set("genre", e.target.value)} className="w-40"><option value="">All genres</option>{filters.data?.genres.map((g) => <option key={g}>{g}</option>)}</Select>
          <Select aria-label="Language" value={f.language} onChange={(e) => set("language", e.target.value)} className="w-40"><option value="">All languages</option>{filters.data?.languages.map((g) => <option key={g}>{g}</option>)}</Select>
          <Select aria-label="Release year" value={f.year} onChange={(e) => set("year", e.target.value)} className="w-36"><option value="">Any year</option>{filters.data?.years.map((y) => <option key={y}>{y}</option>)}</Select>
          {!f.q && <Select aria-label="Sort" value={f.sort} onChange={(e) => set("sort", e.target.value)} className="w-36"><option value="popular">Popular</option><option value="newest">Newest</option><option value="az">A to Z</option></Select>}
          {active > 0 && <Button variant="ghost" size="sm" onClick={() => router.replace(`${path}${f.q ? `?q=${encodeURIComponent(f.q)}` : ""}`)}>Clear filters ({active})</Button>}
        </div>
      )}
      <div className="mt-6" aria-live="polite">
        {list.isLoading ? <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">{Array.from({ length: 12 }).map((_, i) => <Skeleton key={i} className="aspect-[2/3]" />)}</div>
          : list.error ? <ErrorState message={errMsg(list.error)} onRetry={() => list.refetch()} />
          : list.data!.items.length === 0 ? <EmptyState icon={<SearchX className="size-8" />} title="Nothing matches" action={<Link href="/browse" className={buttonClass("secondary")}>Browse everything</Link>}>{f.q ? `No title, actor, creator, genre or language matches "${f.q}". Check the spelling or try a broader word.` : "Try removing a filter."}</EmptyState>
          : <><p className="mb-4 text-sm text-muted">{list.data!.total} title{list.data!.total === 1 ? "" : "s"}</p><PosterGrid items={list.data!.items} /></>}
      </div>
    </div>
  );
}
