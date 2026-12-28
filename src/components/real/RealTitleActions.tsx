"use client";
/**
 * Title page buttons for the real API: play, subscribe, rent or buy.
 * The server is the judge of who may watch (GET .../play). This only decides which buttons are worth offering,
 * from how the title is sold (accessTypes) and what GET /me/entitlements says the viewer already has.
 */
import { Play, Timer } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { TitleDetail } from "@/contracts";
import { buttonClass } from "@/ui";
import { ownsTitle, rentalActive, rupees } from "@/api-client/billing";
import { timeLeft } from "@/lib/client";
import { useEntitlements } from "./useEntitlements";

export function RealTitleActions({ d, signedIn }: { d: TitleDetail; signedIn: boolean }) {
  const t = d.title; const types = d.accessTypes ?? [];
  const ent = useEntitlements();
  const [now, setNow] = useState(() => Date.now());
  const rental = ent.data?.rentals.find((r) => r.id === t.id && rentalActive(r, now));
  useEffect(() => { if (!rental) return; const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, [rental]);

  const here = `/title/${t.id}`;
  // The server's resume point for this profile (Continue watching): an unfinished title says Resume and opens the right episode.
  const resuming = !!d.progress && !d.progress.completed;
  const resumeEp = resuming ? d.progress!.episodeId : undefined;
  const rentable = types.includes("rent") && t.rentPrice !== undefined;
  const buyable = types.includes("buy") && t.buyPrice !== undefined;
  const subscribable = types.includes("subscription");

  if (!signedIn) {
    return (
      <>
        <Link href={`/login?next=${encodeURIComponent(here)}`} data-testid="signin-cta" className={buttonClass("primary", "lg")}><Play className="size-5 fill-current" aria-hidden />Sign in to watch</Link>
        {subscribable && <Link href={`/plans?next=${encodeURIComponent(here)}`} className={buttonClass("outline", "lg")}>See plans</Link>}
      </>
    );
  }
  if (ent.isLoading) return <span role="status" className={buttonClass("secondary", "lg", "pointer-events-none opacity-60")}>Checking your access…</span>;

  const free = types.includes("free");
  const hasPlan = !!ent.data?.plan?.active;
  // If the entitlements cannot be read, offer Play anyway: the server answers PAYMENT_REQUIRED and the player shows the options.
  const canPlay = free || ownsTitle(ent.data, t.id, now) || (subscribable && hasPlan) || types.length === 0 || !!ent.error;
  return (
    <>
      {canPlay ? (
        <Link href={`/watch/${t.id}${resumeEp ? `?ep=${resumeEp}` : ""}`} data-testid="play-link" className={buttonClass("primary", "lg", "min-w-40")}><Play className="size-5 fill-current" aria-hidden />{resuming ? "Resume" : "Play"}{resuming && d.nextUp?.label ? <span className="text-xs font-medium opacity-80">{d.nextUp.label}</span> : null}</Link>
      ) : (
        <>
          {subscribable && <Link href={`/plans?next=${encodeURIComponent(here)}`} data-testid="subscribe-cta" className={buttonClass("primary", "lg")}>Subscribe to watch</Link>}
          {rentable && <Link href={`/checkout?kind=rent&target=${t.id}&next=${encodeURIComponent(here)}`} data-testid="rent-cta" className={buttonClass(subscribable ? "outline" : "primary", "lg")}>Rent {rupees(t.rentPrice!)}{t.rentHours ? <span className="text-xs font-medium opacity-80">{t.rentHours}h</span> : null}</Link>}
          {buyable && <Link href={`/checkout?kind=buy&target=${t.id}&next=${encodeURIComponent(here)}`} data-testid="buy-cta" className={buttonClass("outline", "lg")}>Buy {rupees(t.buyPrice!)}</Link>}
          {!subscribable && !rentable && !buyable && <span role="status" className="rounded-md border border-line px-4 py-3 text-sm text-muted">This title is not on sale right now.</span>}
        </>
      )}
      {rental && <p data-testid="rental-countdown" className="inline-flex items-center gap-2 text-sm text-amber"><Timer className="size-4" aria-hidden />Rental: {timeLeft(Date.parse(rental.expiresAt!) - now)} left</p>}
    </>
  );
}
