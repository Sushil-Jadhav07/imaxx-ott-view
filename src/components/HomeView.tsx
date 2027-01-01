"use client";
import type { HomePayload, TitleCard } from "@/contracts";
import { useQuery } from "@tanstack/react-query";
import { Film } from "lucide-react";
import Link from "next/link";
import { buttonClass, EmptyState, ErrorState, Skeleton } from "@/ui";
import { api, errMsg, useMe } from "@/lib/client";
import { REAL_AUTH } from "@/lib/flags";
import { HomeDiscover } from "./home/HomeDiscover";
import { HomeHero } from "./home/HomeHero";
import { ComingSoonRow, GenreTiles, InviteBanner, RowRail, SignupStrip } from "./home/HomeSections";
import { HRail, PosterTile, RankTile, SkeletonRail, WideTile, WRAP } from "./home/parts";
import { QuickLinks } from "./nav/nav";

function HomeSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading home" className="animate-[imaxx-fade_300ms_var(--ease-main)_both]">
      <Skeleton className="h-[85svh] min-h-[540px] w-full rounded-none bg-surface-2/60 lg:-ml-20" />
      <div className="mt-8 grid gap-10 lg:mt-12">
        <div className="grid gap-3"><Skeleton className="ml-4 h-6 w-44 sm:ml-6 lg:ml-10" /><SkeletonRail /></div>
        <div className="grid gap-3"><Skeleton className="ml-4 h-6 w-36 sm:ml-6 lg:ml-10" /><SkeletonRail variant="wide" /></div>
      </div>
    </div>
  );
}

/** A featured title that is not one of the hero slides, when the catalog has one. */
function pickFeature(d: HomePayload): { card?: TitleCard; label: string } {
  const heroIds = new Set(d.hero.flatMap((h) => [h.title?.id, h.titleId]).filter(Boolean));
  const pool = [d.discover.feature, ...d.rows.filter((r) => ["trending", "new", "top10", "category", "recommended"].includes(r.kind)).flatMap((r) => r.items)];
  const ok = (c?: TitleCard): c is TitleCard => !!c && !!c.backdrop && !c.comingSoon;
  const other = pool.find((c): c is TitleCard => ok(c) && !heroIds.has(c.id));
  const card = other ?? d.discover.feature;
  return { card, label: card && card.id === d.discover.feature?.id ? d.discover.featureLabel : "Featured" };
}

export function HomeView() {
  const { me, profile, loading: meLoading, signedIn } = useMe();
  const q = useQuery({ queryKey: ["home", me?.activeProfileId ?? "guest"], queryFn: api.getHome, enabled: !meLoading });
  if (meLoading || q.isLoading) return <HomeSkeleton />;
  if (q.error) return <div className="mx-auto max-w-xl p-6"><ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} /></div>;
  const d = q.data!;
  const empty = !d.hero.length && !d.rows.some((r) => r.items.length);
  if (empty) return <div className="mx-auto max-w-xl p-6"><EmptyState icon={<Film className="size-8" />} title="Nothing to watch yet" action={<Link href="/browse" className={buttonClass("primary")}>Browse everything</Link>}>The catalogue has no published titles for this profile.</EmptyState></div>;

  const of = (k: HomePayload["rows"][number]["kind"]) => d.rows.filter((r) => r.kind === k && (k === "banner" || r.items.length));
  const cont = of("continue"), trending = of("trending"), top10 = of("top10"), upcoming = of("upcoming"), banner = of("banner");
  // Recommended for You only shows titles the rails above do not already show, and only when there are enough of them.
  const shown = new Set<string>([...cont, ...trending, ...top10].flatMap((r) => r.items.map((c) => c.id)));
  const reco = of("recommended").map((r) => ({ ...r, items: r.items.filter((c) => !shown.has(c.id)) })).filter((r) => r.items.length >= 4);
  const feat = pickFeature(d);

  return (
    <div className="pb-8">
      {profile?.kids && <p className="bg-ok/10 px-4 py-2 text-center text-sm text-ok">Kids profile: only age-appropriate titles are shown.</p>}
      <HomeHero banners={d.hero} />
      <QuickLinks className={`${WRAP} mt-4`} />
      {!signedIn && <SignupStrip />}
      {REAL_AUTH ? d.rows.map((r) => <RowRail key={r.id} row={r} />) : (
        <>
          {cont.map((r) => <HRail key={r.id} id={r.id} title={r.title} link={r.link} variant="wide" count={r.items.length}>{r.items.map((c) => <WideTile key={c.id} card={c} />)}</HRail>)}
          {trending.map((r) => <HRail key={r.id} id={r.id} title={r.title} link={r.link} count={r.items.length}>{r.items.map((c) => <PosterTile key={c.id} card={c} />)}</HRail>)}
          {top10.map((r) => <HRail key={r.id} id={r.id} title={r.title} link={r.link} variant="top" count={r.items.length}>{r.items.map((c, i) => <RankTile key={c.id} card={c} rank={c.top10Rank ?? i + 1} />)}</HRail>)}
          {reco.map((r) => <HRail key={r.id} id={r.id} title={r.title} link={r.link} count={r.items.length}>{r.items.map((c) => <PosterTile key={c.id} card={c} />)}</HRail>)}
          {banner.length > 0 && <InviteBanner promo={d.promos[0]} signedIn={signedIn} />}
          {upcoming.slice(0, 1).map((r) => <ComingSoonRow key={r.id} id={r.id} title={r.title} items={r.items} link={r.link} />)}
        </>
      )}
      <HomeDiscover data={d.discover} feature={feat.card} featureLabel={feat.label} genres={d.genres} />
      <GenreTiles available={d.genres} />
    </div>
  );
}
