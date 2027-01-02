"use client";
import type { HomePayload, TitleCard } from "@/contracts";
import { Ticket } from "lucide-react";
import Link from "next/link";
import { fmtDate } from "@/lib/client";
import { REAL_AUTH } from "@/lib/flags";
import { RemindButton } from "../TitleCard";
import { goldBtn, HOME_SECTION, HRail, RankTile, SafeImg, SectionHead, Shelf, WideTile, WRAP } from "./parts";

type Promo = HomePayload["promos"][number];

/** Invite a Friend. Copy and the action come from the admin promo when there is one; the artwork is the local gold ticket. */
export function InviteBanner({ promo, signedIn }: { promo?: Promo; signedIn: boolean }) {
  const href = promo?.ctaHref ?? "/account/referrals";
  const target = signedIn ? href : `/login?next=${encodeURIComponent(href)}`;
  return (
    <section aria-labelledby="invite-h" className={`${WRAP} ${HOME_SECTION}`}>
      <div className="relative isolate flex min-h-[220px] items-center overflow-hidden rounded-xl border border-white/10 bg-surface p-6 sm:min-h-[240px] sm:p-10">
        <img src="/imaxx/promos/referral-banner.webp" alt="" loading="lazy" className="absolute inset-0 -z-10 size-full object-cover object-right" />
        <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-bg via-bg/80 via-40% to-transparent max-sm:from-bg/90 max-sm:via-bg/80 max-sm:to-bg/45" />
        <div className="max-w-md">
          <h2 id="invite-h" className="text-[28px] font-semibold leading-tight tracking-[-0.5px] sm:text-[34px]">Invite a Friend</h2>
          <p className="mt-2 text-[15px] text-text/80">{promo ? `${promo.headline}. ${promo.subtitle}` : "Share your link. You both get coins when they verify their account."}</p>
          <Link href={target} className={`${goldBtn} mt-5 h-11 px-6 text-sm`}><Ticket className="size-4" aria-hidden />{promo?.ctaLabel ?? "Get My Link"}</Link>
        </div>
      </div>
    </section>
  );
}

/** Coming Soon: three wide artwork cards with the release date and the existing reminder action. */
export function ComingSoonRow({ id, title, items, link }: { id: string; title: string; items: TitleCard[]; link?: string }) {
  const list = items.filter((c) => c.comingSoon).sort((a, b) => (a.releaseDate ?? "9999").localeCompare(b.releaseDate ?? "9999")).slice(0, 6);
  if (!list.length) return null;
  return (
    <HRail id={id} title={title} link={link} variant="wide" count={list.length}>
      {list.map((c) => (
        <li key={c.id}>
          <article className="group overflow-hidden rounded-xl border border-line bg-surface transition hover:border-white/30">
            <Link href={`/title/${c.id}`} aria-label={`${c.name}, coming soon`} className="relative block aspect-video overflow-hidden bg-surface-2">
              <SafeImg src={c.thumbnail || c.backdrop || c.poster} className="size-full transition duration-500 group-hover:scale-[1.04]" />
              <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-surface via-transparent to-transparent" />
              {c.tagline && <span className="absolute inset-x-0 bottom-0 line-clamp-1 px-4 pb-2.5 text-[13px] text-text/80">{c.tagline}</span>}
            </Link>
            <div className="grid gap-3 p-4">
              <div className="min-w-0">
                <h3 className="line-clamp-2 text-base font-semibold leading-snug"><Link href={`/title/${c.id}`} className="hover:text-white">{c.name}</Link></h3>
                <p className="mt-0.5 text-[13px] text-dim">{c.releaseDate ? <>Coming <time dateTime={c.releaseDate}>{fmtDate(c.releaseDate)}</time></> : "Date to be announced"}</p>
              </div>
              <div><RemindButton card={c} variant="solid" next="/" /></div>
            </div>
          </article>
        </li>
      ))}
    </HRail>
  );
}

/** One admin-arranged row from the real catalogue, drawn with the rail that fits its kind. */
export function RowRail({ row }: { row: HomePayload["rows"][number] }) {
  if (row.kind === "upcoming") return <ComingSoonRow id={row.id} title={row.title} items={row.items} link={row.link} />;
  if (row.kind === "top10" || row.kind === "continue") {
    const top = row.kind === "top10";
    return (
      <HRail id={row.id} title={row.title} link={row.link} variant={top ? "top" : "wide"} count={row.items.length}>
        {row.items.map((c, i) => (top ? <RankTile key={c.id} card={c} rank={c.top10Rank ?? i + 1} /> : <WideTile key={c.id} card={c} />))}
      </HRail>
    );
  }
  return <Shelf id={row.id} title={row.title} link={row.link} items={row.items} cardStyle={row.cardStyle} />;
}

const GENRE_ART: Record<string, string> = { Thriller: "genre-thriller", Family: "genre-family", Drama: "genre-drama", Comedy: "genre-comedy" };

/** Browse by Genre: four artwork tiles that open real genre results. Tiles for genres this profile cannot see are skipped. */
export function GenreTiles({ available }: { available: string[] }) {
  const tiles = Object.keys(GENRE_ART).filter((g) => !available.length || available.includes(g));
  if (!tiles.length) return null;
  return (
    <section aria-labelledby="genres-h" className={`${WRAP} ${HOME_SECTION}`}>
      <SectionHead id="genres-h" title="Browse by Genre" />
      <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 lg:gap-5">
        {tiles.map((g) => (
          <li key={g}>
            <Link href={`/browse?genre=${encodeURIComponent(g)}`} className="group relative isolate flex aspect-[16/10] items-end overflow-hidden rounded-xl border border-line bg-surface transition hover:border-white/30">
              <img src={`/imaxx/genres/${GENRE_ART[g]}.webp`} alt="" loading="lazy" className="absolute inset-0 -z-10 size-full object-cover object-[70%_center] transition duration-700 group-hover:scale-[1.05]" />
              <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-bg/90 via-bg/10 to-transparent" />
              <span className="p-3 text-xl font-semibold tracking-[-0.5px] sm:p-4 sm:text-2xl">{g}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
