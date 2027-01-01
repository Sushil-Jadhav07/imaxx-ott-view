"use client";
import { useQuery } from "@tanstack/react-query";
import { SearchX } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { buttonClass, EmptyState, ErrorState, Select, Skeleton } from "@/ui";
import { api, errMsg, useMe } from "@/lib/client";
import { REAL_AUTH } from "@/lib/flags";
import { RowRail } from "./home/HomeSections";
import { PageBand, PillTabs, WRAP } from "./home/parts";
import { QuickLinks } from "./nav/nav";
import { SearchBox } from "./SearchBox";
import { PosterGrid } from "./TitleCard";

/** The real API has no "popular" order. */
const SORTS = REAL_AUTH
  ? [{ value: "newest", label: "Newest" }, { value: "title", label: "A to Z" }, { value: "release", label: "Release date" }]
  : [{ value: "popular", label: "Popular" }, { value: "newest", label: "Newest" }, { value: "az", label: "A to Z" }];

export function BrowseView({ heading, type, collection, searchMode }: { heading: string; type?: "movie" | "series"; collection?: string; searchMode?: boolean }) {
  const sp = useSearchParams(); const router = useRouter(); const path = usePathname(); const { me } = useMe();
  const tab = searchMode && (sp.get("type") === "movie" || sp.get("type") === "series") ? (sp.get("type") as "movie" | "series") : undefined;
  const kind = type ?? tab;
  const f = { genre: sp.get("genre") ?? "", language: sp.get("language") ?? "", year: sp.get("year") ?? "", sort: sp.get("sort") ?? SORTS[0].value, q: sp.get("q") ?? "", category: REAL_AUTH && !searchMode ? sp.get("category") ?? "" : "" };
  const who = me?.activeProfileId ?? "guest";
  const filters = useQuery({ queryKey: ["filters", who], queryFn: api.getFilters, staleTime: 60_000 });
  const list = useQuery({ queryKey: ["titles", who, kind, collection, f], queryFn: () => api.listTitles({ type: kind, collection, ...f, limit: 200 }) });
  const counts = useQuery({ queryKey: ["search-counts", who, f.q, f.genre, f.language, f.year], enabled: !!searchMode && !!f.q, queryFn: async () => ({ movie: (await api.listTitles({ type: "movie", ...f, limit: 1 })).total, series: (await api.listTitles({ type: "series", ...f, limit: 1 })).total }) });
  const sug = useQuery({ queryKey: ["suggest-people", f.q], queryFn: () => api.suggest(f.q), enabled: !!searchMode && f.q.length > 1 });
  // Movies and Series: rows the admin arranged for this page, if any.
  const pageRows = useQuery({ queryKey: ["page-rows", who, type], enabled: REAL_AUTH && !!type, queryFn: () => api.getPageRows(type === "movie" ? "movies" : "series") });
  const set = (k: string, v: string) => { const p = new URLSearchParams(sp.toString()); if (v) p.set(k, v); else p.delete(k); router.replace(`${path}?${p.toString()}`); };
  const active = [f.category, f.genre, f.language, f.year].filter(Boolean).length;
  const items = list.data?.items ?? [];
  const noun = kind === "movie" ? "Movie" : kind === "series" ? "Series" : "title";
  const total = list.data?.total ?? 0;
  const countText = `${total} ${noun}${total === 1 || kind === "series" ? "" : "s"}`;
  const bandImage = searchMode ? undefined : items.find((i) => i.backdrop)?.backdrop;
  // Search with nothing typed and no filter: show what is newest on the service, under an honest heading.
  const idle = !!searchMode && !f.q && !active;
  const shown = idle ? items.slice(0, 28) : items;
  const related = sug.data?.genres ?? [];
  return (
    <>
      <PageBand image={bandImage} title={searchMode ? (f.q ? "Search results" : "Search") : heading} sub={searchMode ? (f.q ? <>Results for <span className="font-semibold text-white">&ldquo;{f.q}&rdquo;</span></> : "Find a title, actor, creator, genre or language.") : undefined}>
        {searchMode && (
          <div className="mt-6 w-full max-w-[770px]">
            <SearchBox shortcut autoFocus initial={f.q} className="[&>div]:h-14 [&>div]:rounded-full [&>div]:px-5 [&_input]:text-base" />
            <div className="mt-4"><PillTabs label="Result type" value={tab ?? "all"} onChange={(v) => set("type", v === "all" ? "" : v)}
              items={[{ key: "all", label: counts.data ? `All (${counts.data.movie + counts.data.series})` : "All" }, { key: "movie", label: counts.data ? `Movies (${counts.data.movie})` : "Movies" }, { key: "series", label: counts.data ? `Series (${counts.data.series})` : "Series" }]} /></div>
            <QuickLinks className="mt-4" />
          </div>
        )}
      </PageBand>
      {!active && pageRows.data?.map((r) => <RowRail key={r.id} row={r} />)}
      <div className={`${WRAP} py-6 sm:py-8`}>
        {searchMode && !!sug.data?.people.length && <p className="mb-4 text-sm text-muted">People: {sug.data.people.map((p, i) => <span key={p.name}>{i > 0 && ", "}<Link href={`/search?q=${encodeURIComponent(p.name)}`} className="text-amber hover:underline">{p.name}</Link> ({p.role})</span>)}</p>}
        {!collection && (
          <div role="group" aria-label="Filters" className="grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap sm:gap-3">
            {!searchMode && !!filters.data?.categories?.length && <Select variant="filter" prefix="Category" aria-label="Category" className="order-3 col-span-2 sm:order-none sm:col-span-1" value={f.category} onChange={(v) => set("category", v)} options={[{ value: "", label: "All Categories" }, ...filters.data.categories]} />}
            <Select variant="filter" prefix="Genre" aria-label="Genre" className="order-1 sm:order-none" value={f.genre} onChange={(v) => set("genre", v)} options={[{ value: "", label: "All Genres" }, ...(filters.data?.genres ?? [])]} />
            <Select variant="filter" prefix="Language" aria-label="Language" className="order-3 col-span-2 sm:order-none sm:col-span-1" value={f.language} onChange={(v) => set("language", v)} options={[{ value: "", label: "All Languages" }, ...(filters.data?.languages ?? [])]} />
            <Select variant="filter" prefix="Year" aria-label="Year" className="order-2 sm:order-none" value={f.year} onChange={(v) => set("year", v)} options={[{ value: "", label: "Any Year" }, ...(filters.data?.years.map(String) ?? [])]} />
            {!f.q && <Select variant="filter" prefix="Sort" aria-label="Sort" className="order-4 col-span-2 sm:order-none sm:col-span-1" value={f.sort} onChange={(v) => set("sort", v)} options={SORTS} />}
            {active > 0 && <button onClick={() => router.replace(`${path}${f.q ? `?q=${encodeURIComponent(f.q)}` : ""}`)} className="order-5 col-span-2 h-11 rounded-lg px-3 text-left text-sm font-medium text-amber hover:underline sm:order-none sm:col-span-1">Clear filters ({active})</button>}
            {list.data && !idle && <p className="order-6 col-span-2 text-sm font-medium text-text/85 sm:order-none sm:ml-auto sm:text-base" aria-live="polite">{countText}</p>}
          </div>
        )}
        {collection && list.data && <p className="mb-4 text-sm font-medium text-text/85">{countText}</p>}
        {idle && items.length > 0 && <h2 className="mt-8 text-[20px] font-semibold tracking-[-0.5px]">New on IMAXX TV</h2>}
        <div className="mt-6" aria-live="polite">
          {list.isLoading ? <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7">{Array.from({ length: 14 }).map((_, i) => <Skeleton key={i} className="aspect-[2/3]" />)}</div>
            : list.error ? <ErrorState message={errMsg(list.error)} onRetry={() => list.refetch()} />
            : items.length === 0 ? <EmptyState icon={<SearchX className="size-8" />} title="Nothing matches" action={<Link href="/browse" className={buttonClass("secondary")}>Browse everything</Link>}>{f.q ? `No title, actor, creator, genre or language matches "${f.q}". Check the spelling or try a broader word.` : "Try removing a filter."}</EmptyState>
            : <PosterGrid items={shown} dense={!!searchMode} />}
        </div>
        {searchMode && related.length > 0 && (
          <div className="mt-10 flex flex-wrap items-center gap-3 border-t border-line-soft pt-6">
            <h2 className="mr-2 text-lg font-semibold">Related searches</h2>
            {related.slice(0, 6).map((g) => <Link key={g} href={`/search?q=${encodeURIComponent(g)}`} className="inline-flex h-10 items-center gap-2 rounded-full border border-line px-4 text-sm transition hover:border-amber hover:text-amber">{g}</Link>)}
          </div>
        )}
      </div>
    </>
  );
}
