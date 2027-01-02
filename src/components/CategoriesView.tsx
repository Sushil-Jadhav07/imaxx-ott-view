"use client";
/** /categories: a door to every way of browsing, built from the catalogue's own genres, languages and categories. */
import { useQuery } from "@tanstack/react-query";
import { Baby, Camera, Clapperboard, Compass, Drama, Eye, Fingerprint, Film, Flower2, Ghost, Globe, Heart, Landmark, Laugh, Layers, type LucideIcon, Music, Palette, Radio, Rocket, Search, Siren, Sparkles, Swords, Tag, Tv, UserRound, Users } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ErrorState, Skeleton } from "@/ui";
import { api, errMsg, useMe } from "@/lib/client";
import { WRAP } from "./home/parts";

/** The genres that have their own artwork (the same pictures Home uses). */
const GENRE_ART: Record<string, string> = { Thriller: "genre-thriller", Family: "genre-family", Drama: "genre-drama", Comedy: "genre-comedy" };
/** Every other tile takes the next colour from this set, all equally dark. */
const TONES = ["#1f3d42", "#3a2352", "#232f5c", "#43233f", "#5a2a22", "#4a3d1c", "#1f4030", "#2c3340"];
const GENRE_ICON: Record<string, LucideIcon> = {
  Action: Swords, Adventure: Compass, Animation: Palette, Biography: UserRound, Comedy: Laugh, Crime: Fingerprint, Devotional: Flower2, Documentary: Camera, Drama,
  Family: Users, Fantasy: Sparkles, Historical: Landmark, Horror: Ghost, Kids: Baby, Musical: Music, Mystery: Search, Reality: Tv, Romance: Heart, "Sci-Fi": Rocket, Thriller: Siren,
};

/** 16:9, a deep colour (or the picture), the name large at the bottom left and a big faint mark on the right. */
function Tile({ href, label, tone, Icon, mark, image, sub }: { href: string; label: string; tone: string; Icon?: LucideIcon; mark?: string; image?: string; sub?: string }) {
  return (
    <li>
      <Link href={href} className="group relative isolate flex aspect-video items-end overflow-hidden rounded-xl p-4 ring-1 ring-inset ring-white/[0.08] transition duration-150 hover:ring-white/30 active:scale-[0.985] sm:p-5"
        style={image ? undefined : { backgroundImage: `linear-gradient(135deg, ${tone} 0%, color-mix(in srgb, ${tone} 45%, #000) 100%)` }}>
        {image && <img src={image} alt="" loading="lazy" className="absolute inset-0 -z-10 size-full object-cover object-[70%_center] transition duration-500 group-hover:scale-[1.04]" />}
        {image && <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 via-black/25 to-black/10" />}
        {!image && !mark && Icon && <Icon aria-hidden strokeWidth={1.25} className="absolute -right-3 top-1/2 -z-10 size-[58%] -translate-y-1/2 text-white/[0.09] transition duration-500 group-hover:scale-105" />}
        {!image && mark && <span aria-hidden className="absolute right-3 top-1/2 -z-10 -translate-y-1/2 select-none text-[104px] font-bold leading-none text-white/[0.09]">{mark}</span>}
        <span className="grid min-w-0 gap-0.5">
          <span className="truncate text-[24px] font-bold leading-tight tracking-[-0.75px] text-white sm:text-[28px]">{label}</span>
          {sub && <span className="truncate text-[13px] text-white/70">{sub}</span>}
        </span>
      </Link>
    </li>
  );
}

function Group({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return <section aria-labelledby={id} className="mt-12"><h2 id={id} className="mb-3 text-[20px] font-semibold leading-tight tracking-[-0.5px]">{title}</h2><ul className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">{children}</ul></section>;
}

export function CategoriesView() {
  const { me } = useMe();
  const q = useQuery({ queryKey: ["filters", me?.activeProfileId ?? "guest"], queryFn: api.getFilters, staleTime: 60_000 });
  const f = q.data;
  const ways: [string, string, LucideIcon][] = [["/browse", "All titles", Layers], ["/movies", "Movies", Film], ["/series", "Series", Tv], ["/live", "Live", Radio], ["/reels", "Reels", Clapperboard]];
  // One rotation across the whole page, so neighbours differ.
  let n = 0; const tone = () => TONES[n++ % TONES.length];
  const langs: { name: string; nativeName?: string; thumbnailUrl?: string }[] = f?.languageTiles ?? f?.languages.map((name) => ({ name })) ?? [];
  return (
    <div className={`${WRAP} pb-12 pt-8 sm:pt-12 lg:pt-5`}>
      <h1 className="text-[28px] font-bold leading-tight tracking-[-0.75px] sm:text-[32px]">Categories</h1>
      <p className="mt-1 text-[15px] text-muted">Browse by kind, genre or language.</p>
      <Group id="cat-browse" title="Browse">
        {ways.map(([href, label, Icon]) => <Tile key={href} href={href} label={label} Icon={Icon} tone={tone()} />)}
        {f?.categories?.map((c) => <Tile key={c.value} href={`/browse?category=${encodeURIComponent(c.value)}`} label={c.label} Icon={Tag} tone={tone()} />)}
      </Group>
      {q.isLoading && <div className="mt-12 grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">{Array.from({ length: 10 }).map((_, i) => <Skeleton key={i} className="aspect-video rounded-xl" />)}</div>}
      {q.error && <div className="mt-12"><ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} /></div>}
      {!!f?.genres.length && (
        <Group id="cat-genres" title="Genres">
          {f.genres.map((g) => <Tile key={g} href={`/browse?genre=${encodeURIComponent(g)}`} label={g} Icon={GENRE_ICON[g] ?? Clapperboard} tone={GENRE_ART[g] ? "#000" : tone()} image={GENRE_ART[g] ? `/imaxx/genres/${GENRE_ART[g]}.webp` : undefined} />)}
        </Group>
      )}
      {langs.length > 0 && (
        <Group id="cat-languages" title="Languages">
          {langs.map((l) => <Tile key={l.name} href={`/browse?language=${encodeURIComponent(l.name)}`} label={l.name} Icon={Globe} tone={tone()} image={l.thumbnailUrl} mark={l.nativeName && l.nativeName !== l.name ? [...l.nativeName][0] : undefined} sub={l.nativeName && l.nativeName !== l.name ? l.nativeName : undefined} />)}
        </Group>
      )}
    </div>
  );
}
