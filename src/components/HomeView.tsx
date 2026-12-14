"use client";
import { useQuery } from "@tanstack/react-query";
import { Film } from "lucide-react";
import Link from "next/link";
import { buttonClass, EmptyState, ErrorState, Skeleton } from "@/ui";
import { api, errMsg, useMe } from "@/lib/client";
import { Discover } from "./Discover";
import { Hero } from "./Hero";
import { Rail } from "./Rail";

function HomeSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading home">
      <Skeleton className="h-[560px] w-full rounded-none" />
      <div className="mx-auto mt-8 grid max-w-[1500px] gap-4 px-4 sm:px-6 lg:grid-cols-[1.7fr_1fr] lg:px-10"><Skeleton className="h-72" /><Skeleton className="h-72" /></div>
      <div className="mt-10 flex gap-4 overflow-hidden px-4 sm:px-6 lg:px-10">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-60 w-40 shrink-0" />)}</div>
    </div>
  );
}

export function HomeView() {
  const { me, profile, loading: meLoading } = useMe();
  const q = useQuery({ queryKey: ["home", me?.activeProfileId ?? "guest"], queryFn: api.getHome, enabled: !meLoading });
  if (meLoading || q.isLoading) return <HomeSkeleton />;
  if (q.error) return <div className="mx-auto max-w-xl p-6"><ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} /></div>;
  const d = q.data!;
  const empty = !d.hero.length && !d.rows.some((r) => r.items.length);
  if (empty) return <div className="mx-auto max-w-xl p-6"><EmptyState icon={<Film className="size-8" />} title="Nothing to watch yet" action={<Link href="/browse" className={buttonClass("primary")}>Browse everything</Link>}>The catalogue has no published titles for this profile.</EmptyState></div>;
  return (
    <div className="pb-4">
      {profile?.kids && <p className="bg-ok/10 px-4 py-2 text-center text-sm text-ok">Kids profile: only age-appropriate titles are shown.</p>}
      <Hero banners={d.hero} />
      <div className="-mt-10 space-y-12 sm:-mt-14">
      {!me && (
        <div className="relative z-10 mx-auto max-w-[1500px] px-4 sm:px-6 lg:px-10">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface/95 p-4 backdrop-blur">
            <p className="text-sm"><span className="font-semibold">Watch free titles after you sign up.</span> <span className="text-muted">Plans start at ₹149 a month. Payments here are simulated.</span></p>
            <div className="flex gap-2"><Link href="/signup" className={buttonClass("primary", "sm")}>Create account</Link><Link href="/login" className={buttonClass("secondary", "sm")}>Log in</Link></div>
          </div>
        </div>
      )}

        <Discover data={d.discover} />
        {d.genres.length > 0 && (
          <nav aria-label="Genres" className="mx-auto max-w-[1500px] px-4 sm:px-6 lg:px-10">
            <ul className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              {d.genres.map((g) => <li key={g} className="shrink-0"><Link href={`/browse?genre=${encodeURIComponent(g)}`} className="inline-flex h-10 items-center rounded-full border border-line bg-surface px-4 text-sm font-medium text-muted transition hover:border-amber hover:text-white">{g}</Link></li>)}
            </ul>
          </nav>
        )}
        {d.rows.map((r) => r.kind === "banner" ? <PromoBanner key={r.id} promo={d.promos[0]} /> : <Rail key={r.id} id={r.id} title={r.title} items={r.items} link={r.link} top10={r.kind === "top10"} />)}
      </div>
    </div>
  );
}

function PromoBanner({ promo }: { promo?: { headline: string; subtitle: string; ctaLabel: string; ctaHref: string; image: string } }) {
  if (!promo) return null;
  return (
    <section aria-label="Promotion" className="mx-auto max-w-[1500px] px-4 sm:px-6 lg:px-10">
      <div className="relative isolate overflow-hidden rounded-2xl border border-amber/30 bg-surface p-6 sm:p-8">
        <img src={promo.image} alt="" className="absolute inset-0 -z-10 size-full object-cover opacity-50" loading="lazy" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-bg via-bg/80 to-transparent" />
        <h2 className="font-display text-4xl sm:text-5xl">{promo.headline}</h2>
        <p className="mt-1 max-w-md text-muted">{promo.subtitle}</p>
        <Link href={promo.ctaHref} className={buttonClass("primary", "md", "mt-4")}>{promo.ctaLabel}</Link>
      </div>
    </section>
  );
}
