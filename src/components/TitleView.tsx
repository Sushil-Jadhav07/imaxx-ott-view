"use client";
import type { Review, TitleDetail } from "@/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronLeft, Clapperboard, Download, Flag, Lock, Play, Plus, Star, Timer } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge, Button, buttonClass, Dialog, EmptyState, ErrorState, Field, Notice, Select, Skeleton, Textarea, useToast } from "@/ui";
import { ApiClientError } from "@/api-client";
import { PROBLEM_REASONS, REVIEW_REPORT_REASONS } from "@/api-client/engage";
import { ageText, api, errMsg, fmtDate, getNetwork, mins, money, timeLeft, useMe } from "@/lib/client";
import { REAL_AUTH } from "@/lib/flags";
import { PinDialog } from "./PinDialog";
import { ApiTrailer } from "./real/TrailerVideo";
import { RealTitleActions } from "./real/RealTitleActions";
import { HRail, PosterTile, SafeImg, WRAP } from "./home/parts";
import { metaParts, RealRating } from "@/lib/meta";
import { RemindButton, SaveButton, useInMyList } from "./TitleCard";

function useCountdown(iso?: string) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!iso) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [iso]);
  return iso ? Date.parse(iso) - now : undefined;
}

export function TitleView({ id }: { id: string }) {
  const { me, profile, signedIn } = useMe();
  const q = useQuery({ queryKey: ["title", id, me?.activeProfileId ?? "guest"], queryFn: () => api.getTitle(id), retry: false });
  if (q.isLoading) return <div className="space-y-6"><Skeleton className="h-[420px] w-full rounded-none" /><div className="mx-auto max-w-5xl space-y-3 px-4"><Skeleton className="h-8 w-1/2" /><Skeleton className="h-24 w-full" /></div></div>;
  if (q.error) {
    const e = q.error as ApiClientError;
    if (e.status === 404) return <div className="mx-auto max-w-xl px-4 py-16"><EmptyState icon={<Clapperboard className="size-8" />} title="This title is not available" action={<Link href="/browse" className={buttonClass()}>Browse titles</Link>}>It may have been unpublished or never existed.</EmptyState></div>;
    if (e.status === 403) return <div className="mx-auto max-w-xl px-4 py-16"><EmptyState icon={<Lock className="size-8" />} title={profile?.kids ? "Not available on Kids" : "Restricted for this profile"} action={<Link href="/profiles" className={buttonClass("secondary")}>Switch profile</Link>}>{e.message}</EmptyState></div>;
    return <div className="mx-auto max-w-xl p-6"><ErrorState message={e.message} onRetry={() => q.refetch()} /></div>;
  }
  return <Detail d={q.data!} signedIn={signedIn} kids={!!profile?.kids} />;
}

function Detail({ d, signedIn, kids }: { d: TitleDetail; signedIn: boolean; kids: boolean }) {
  const t = d.title;
  const a = d.access;
  const qc = useQueryClient(); const { toast } = useToast();
  const [pin, setPin] = useState(false); const [trailer, setTrailer] = useState(false); const [report, setReport] = useState(false);
  const [season, setSeason] = useState(1);
  const [tab, setTab] = useState<string>(t.type === "series" ? "episodes" : "overview");
  const left = useCountdown(a.entitlement?.kind === "rent" ? a.entitlement.expiresAt : undefined);
  const playHref = `/watch/${t.id}${t.type === "series" && d.nextUp?.episodeId ? `?ep=${d.nextUp.episodeId}` : ""}`;
  const seasons = [...new Set(d.episodes.map((e) => e.season))];
  const dl = useMutation({ mutationFn: () => api.startDownload({ titleId: t.id, episodeId: t.type === "series" ? d.nextUp?.episodeId : undefined, network: getNetwork() }), onSuccess: (r) => toast(`Added to Downloads (${r.quality}). Simulated download.`), onError: (e) => toast(errMsg(e), "bad") });
  const rentOnly = t.access === "rent_buy";
  const isSeries = t.type === "series";
  const tabs = isSeries ? ([["episodes", "Episodes"], ["details", "Details"], ...(d.similar.length ? [["similar", "More Like This"]] : [])] as const) : ([["overview", "Overview"], ["details", "Details"]] as const);
  const cur = (tabs as readonly (readonly [string, string])[]).some(([k]) => k === tab) ? tab : tabs[0][0];
  const activeSeason = seasons.includes(season) ? season : seasons[0];
  const real = metaParts(t, d.card.seasons ?? (seasons.length || undefined));
  const meta = REAL_AUTH ? [...real, t.year ? String(t.year) : "", ageText(t.ageRating)].filter(Boolean) : [t.genres.slice(0, 3).join(", "), t.year ? String(t.year) : "", ageText(t.ageRating), t.type === "movie" ? (t.runtimeMin ? mins(t.runtimeMin) : "") : seasons.length ? `${seasons.length} Season${seasons.length > 1 ? "s" : ""}` : "", t.language].filter(Boolean);
  const progressEp = d.progress && !d.progress.completed ? d.progress.episodeId : undefined;
  return (
    <article>
      <div className="relative isolate overflow-hidden border-b border-line-soft">
        <SafeImg src={t.backdrop} loading="eager" fit="object-cover object-[72%_20%]" className="absolute inset-0 -z-10 size-full" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-bg via-bg/80 via-35% to-bg/10 max-lg:via-bg/60" />
        <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-2/5 bg-gradient-to-t from-bg to-transparent" />
        <div className={`${WRAP} pb-8 pt-5 sm:pb-10`}>
          <Link href={isSeries ? "/series" : "/movies"} className="inline-flex items-center gap-1.5 text-sm text-text/85 transition hover:text-amber"><ChevronLeft className="size-4" aria-hidden />Back to {isSeries ? "Series" : "Movies"}</Link>
          <div className="mt-8 max-w-[44rem] sm:mt-10">
            {(t.comingSoon || rentOnly || kids) && <p className="mb-3 flex flex-wrap items-center gap-2">{t.comingSoon && <Badge tone="amber">Coming soon</Badge>}{rentOnly && <Badge tone="amber">Rent or buy</Badge>}{kids && <Badge tone="ok">Kids profile</Badge>}</p>}
            <h1 className="hero-title text-[clamp(3.2rem,7.5vw,6.5rem)] font-normal">{t.name}</h1>
            <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-text/85">
              {REAL_AUTH && <RealRating card={d.card} className="size-4" />}
              {!REAL_AUTH && <span className="inline-flex items-center gap-1"><Star className="size-4 fill-amber text-amber" aria-hidden />{t.rating.toFixed(1)}{t.ratingCount ? <span className="text-dim">({t.ratingCount})</span> : null}</span>}
              {meta.map((m, k) => <span key={k} className={REAL_AUTH && !k && typeof d.card.avgRating !== "number" ? "" : "before:mr-3 before:inline-block before:h-3 before:w-px before:bg-text/35 before:align-[-2px] before:content-['']"}>{m}</span>)}
            </p>
            <p className="mt-4 line-clamp-4 max-w-2xl text-base leading-relaxed text-text/85">{t.synopsis}</p>

            <div className="mt-6 flex flex-wrap items-center gap-3" data-testid="actions">
              {t.comingSoon ? (
                <><RemindButton card={d.card} variant="solid" next={`/title/${t.id}`} />{t.releaseDate && <span className="text-sm text-muted">Releases {fmtDate(t.releaseDate)}</span>}</>
              ) : REAL_AUTH ? (
                <RealTitleActions d={d} signedIn={signedIn} />
              ) : a.allowed ? (
                <Link href={playHref} data-testid="play-link" className={buttonClass("primary", "lg", "min-w-40")}><Play className="size-5 fill-current" aria-hidden />{a.action === "resume" ? "Resume" : "Play"}{isSeries && d.nextUp ? <span className="text-xs font-medium opacity-80">{d.nextUp.label.split(" ")[0]}</span> : null}</Link>
              ) : a.action === "login" ? (
                <Link href={`/login?next=/title/${t.id}`} className={buttonClass("primary", "lg")}>Sign in to watch</Link>
              ) : a.action === "subscribe" ? (
                <Link href={`/plans?next=/title/${t.id}`} data-testid="subscribe-cta" className={buttonClass("primary", "lg")}>Subscribe to watch{d.plans.cheapest ? <span className="text-xs font-medium opacity-80">from {money(d.plans.cheapest.price)}</span> : null}</Link>
              ) : a.action === "rent" ? (
                <>
                  {t.rentPrice !== undefined && <Link href={`/checkout?kind=rent&target=${t.id}&next=/title/${t.id}`} data-testid="rent-cta" className={buttonClass("primary", "lg")}>Rent {money(t.rentPrice)}<span className="text-xs font-medium opacity-80">{t.rentHours}h</span></Link>}
                  {t.buyPrice !== undefined && <Link href={`/checkout?kind=buy&target=${t.id}&next=/title/${t.id}`} data-testid="buy-cta" className={buttonClass("outline", "lg")}>Buy {money(t.buyPrice)}</Link>}
                </>
              ) : a.action === "pin" ? (
                <Button size="lg" onClick={() => setPin(true)}><Lock className="size-5" aria-hidden />Enter PIN to watch</Button>
              ) : null}
              {(REAL_AUTH ? d.hasTrailer : t.trailerMediaId) && <Button variant="outline" size="lg" className="bg-black/30 backdrop-blur-sm" onClick={() => setTrailer(true)}><Clapperboard className="size-5" aria-hidden />Trailer</Button>}
              {signedIn && !t.comingSoon && <MyListButton card={d.card} inList={d.inWatchlist} />}
              {a.allowed && t.downloadable && !REAL_AUTH && <Button variant="secondary" size="lg" loading={dl.isPending} onClick={() => dl.mutate()}><Download className="size-5" aria-hidden />Download</Button>}
            </div>
            {!REAL_AUTH && !a.allowed && a.reason && a.action !== "login" && <Notice tone={a.action === "blocked" || a.action === "limit" ? "bad" : "info"} className="mt-4 max-w-xl" title={a.action === "blocked" ? "Cannot play on this profile" : undefined}>{a.reason}</Notice>}
            {left !== undefined && <p data-testid="rental-countdown" className="mt-3 inline-flex items-center gap-2 text-sm text-amber"><Timer className="size-4" aria-hidden />Rental: {timeLeft(left)}</p>}
            {!REAL_AUTH && d.progress && !d.progress.completed && a.allowed && <p className="mt-2 text-xs text-dim">You stopped at {Math.floor(d.progress.positionSec / 60)}:{String(Math.floor(d.progress.positionSec % 60)).padStart(2, "0")}.</p>}
          </div>
        </div>
      </div>

      <div className="border-b border-line-soft">
        <div className={WRAP}>
          <div role="tablist" aria-label="Title sections" className="flex gap-1 overflow-x-auto scrollbar-none">
            {tabs.map(([k, l]) => <button key={k} role="tab" id={`tab-${k}`} aria-selected={cur === k} aria-controls="title-panel" onClick={() => setTab(k)} className={`relative h-12 shrink-0 px-4 text-[15px] font-semibold transition ${cur === k ? "text-text after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:bg-amber" : "text-muted hover:text-text"}`}>{l}</button>)}
          </div>
        </div>
      </div>

      <div id="title-panel" role="tabpanel" aria-labelledby={`tab-${cur}`}>
        {cur === "overview" && (
          <>
            <div className={`${WRAP} grid grid-cols-1 gap-8 py-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:gap-12`}>
              <section aria-labelledby="ov-h"><h2 id="ov-h" className="mb-3 text-xl font-semibold">Overview</h2><p className="max-w-prose leading-relaxed text-text/85">{t.synopsis}</p></section>
              <CastCrew t={t} />
            </div>
            {d.similar.length > 0 && <HRail id="similar" title="Related Movies" count={d.similar.length}>{d.similar.map((c) => <PosterTile key={c.id} card={c} />)}</HRail>}
          </>
        )}
        {cur === "episodes" && (
          <section aria-labelledby="eps-h" className={`${WRAP} py-8`}>
            <h2 id="eps-h" className="sr-only">Episodes</h2>
            {seasons.length > 0 && <Select variant="filter" prefix="Season" aria-label="Season" className="mb-5 w-full sm:w-auto" value={String(activeSeason)} onChange={(v) => setSeason(Number(v))} options={seasons.map((n) => ({ value: String(n), label: `Season ${n}` }))} />}
            {d.episodes.length === 0 ? <EmptyState title="No episodes yet">Episodes will show here when they are published.</EmptyState> : (
              <ol className="grid gap-3">
                {d.episodes.filter((e) => e.season === activeSeason).map((e) => {
                  const here = progressEp === e.id; const done = d.progress?.completed && d.progress.episodeId === e.id;
                  const pct = here ? Math.min(100, Math.round((d.progress!.positionSec / Math.max(1, e.durationMin * 60)) * 100)) : 0;
                  return (
                    <li key={e.id}>
                      <Link href={REAL_AUTH ? (signedIn ? `/watch/${t.id}?ep=${e.id}` : `/login?next=${encodeURIComponent(`/title/${t.id}`)}`) : a.allowed ? `/watch/${t.id}?ep=${e.id}` : "#"} aria-disabled={!REAL_AUTH && !a.allowed} className={`group grid grid-cols-[112px_1fr] items-center gap-3 overflow-hidden rounded-xl border border-line bg-surface p-2 transition sm:grid-cols-[200px_1fr_auto] sm:gap-5 sm:p-2.5 ${REAL_AUTH || a.allowed ? "hover:border-amber/60" : "pointer-events-none opacity-60"}`}>
                        <span className="relative block aspect-video overflow-hidden rounded-lg bg-surface-3"><SafeImg src={e.thumbnail ?? t.backdrop} className="size-full" /><span aria-hidden className="absolute inset-0 grid place-items-center bg-black/25 opacity-0 transition group-hover:opacity-100"><Play className="size-7 fill-current text-amber" /></span></span>
                        <span className="min-w-0">
                          <span className="flex items-baseline gap-2"><span className="font-display text-xl text-amber">E{e.number}</span><span className="truncate font-semibold">{e.name}</span>{e.durationMin > 0 && <span className="shrink-0 text-sm text-dim">{e.durationMin}m</span>}</span>
                          <span className="mt-1 line-clamp-2 text-sm text-muted">{e.synopsis}</span>
                          {here && <span className="mt-2 flex items-center gap-3 text-xs text-muted"><span className="h-1 max-w-sm flex-1 overflow-hidden rounded-full bg-text/15"><span className="block h-full bg-amber" style={{ width: `${pct}%` }} /></span>{Math.max(0, e.durationMin - Math.round(d.progress!.positionSec / 60))}m left</span>}
                        </span>
                        <span className={`${here ? "col-span-2 sm:col-span-1" : "hidden sm:inline-flex"} ${buttonClass(here ? "primary" : "outline", "md", "min-w-28 justify-self-end")}`}>{done ? <Check className="size-4" aria-hidden /> : <Play className="size-4 fill-current" aria-hidden />}{here ? "Resume" : done ? "Watched" : "Play"}</span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        )}
        {cur === "similar" && d.similar.length > 0 && <HRail id="similar" title="More Like This" count={d.similar.length}>{d.similar.map((c) => <PosterTile key={c.id} card={c} />)}</HRail>}
        {cur === "details" && (
          <section aria-labelledby="det-h" className={`${WRAP} py-8`}>
            <h2 id="det-h" className="mb-4 text-xl font-semibold">Details</h2>
            <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
              {[["Director", t.director], ["Genres", t.genres.join(", ")], ["Audio", t.audioLanguages.join(", ") + (t.audioTypes.length ? ` (${t.audioTypes.join(", ")})` : "")], ["Subtitles", t.subtitleLanguages.join(", ")], ["Aspect ratio", t.aspectRatios.join(", ")], ["Rated", ageText(t.ageRating)]].map(([k, v]) => v ? (
                <div key={k}><dt className="text-dim">{k}</dt><dd className="mt-0.5">{v}</dd></div>) : null)}
            </dl>
            <div className="mt-8"><CastCrew t={t} /></div>
            {signedIn && <button onClick={() => setReport(true)} className="mt-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text"><Flag className="size-4" aria-hidden />Report this title</button>}
          </section>
        )}
      </div>
      <div className={`${WRAP} border-t border-line-soft py-10`}><Reviews d={d} signedIn={signedIn} kids={kids} /></div>

      <PinDialog open={pin} scope="title" onClose={() => setPin(false)} onVerified={() => { setPin(false); qc.invalidateQueries({ queryKey: ["title", t.id] }); toast("PIN accepted"); }} title="Restricted title" description="Enter the profile PIN to watch this title." />
      <TrailerDialog open={trailer} onClose={() => setTrailer(false)} id={t.id} src={d.trailer?.url} name={t.name} />
      <ReportDialog open={report} onClose={() => setReport(false)} targetKind="title" targetId={t.id} />
    </article>
  );
}

function MyListButton({ card, inList: demoInList }: { card: TitleDetail["card"]; inList: boolean }) {
  const real = useInMyList(card);
  const inList = REAL_AUTH ? real : demoInList; // the real catalogue answers from the profile's list, the demo from the title
  return <span className="flex items-center gap-2 text-sm text-text/85"><SaveButton card={{ ...card, inWatchlist: inList }} className="!size-12 !rounded-lg !border !border-amber/70 !bg-black/30 !text-amber hover:!bg-amber hover:!text-[#14110b]" />{inList ? "In My List" : "Add to My List"}</span>;
}

function CastCrew({ t }: { t: TitleDetail["title"] }) {
  const directors = t.directors?.length ? t.directors : t.director ? [{ name: t.director, role: "Director", photo: undefined as string | undefined, personId: undefined as string | undefined }] : [];
  const people = [...t.cast.map((c) => ({ name: c.name, role: c.role, photo: c.photo, personId: c.personId })), ...directors.map((c) => ({ name: c.name, role: "Director", photo: c.photo, personId: c.personId }))];
  if (!people.length) return null;
  return (
    <section aria-labelledby="cast-h"><h2 id="cast-h" className="mb-3 text-xl font-semibold">Cast &amp; Crew</h2>
      <ul className="scrollbar-none -mx-4 flex gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">{people.map((c) => {
        const body = <>
          <SafeImg src={c.photo} fit="object-cover" className="mx-auto size-20 rounded-lg border border-line bg-surface-3" />
          <p className={`mt-2 text-[13px] font-medium leading-tight ${c.personId ? "group-hover:text-amber" : ""}`}>{c.name}</p><p className="text-[12px] text-dim">{c.role}</p></>;
        return (
          <li key={(c.personId ?? c.name) + c.role} className="w-24 shrink-0 text-center">
            {c.personId ? <Link href={`/people/${encodeURIComponent(c.personId)}`} className="group block rounded-lg focus-visible:outline-offset-2" data-testid="person-link">{body}</Link> : body}</li>);
      })}</ul></section>
  );
}

function TrailerDialog({ open, onClose, id, src, name }: { open: boolean; onClose: () => void; id: string; src?: string; name: string }) {
  return (
    <Dialog open={open} onClose={onClose} title={`${name}: trailer`} description={REAL_AUTH ? "Official trailer." : "Demo trailer: a short generated clip."} className="w-[min(52rem,calc(100vw-2rem))]">
      {open && (REAL_AUTH ? <ApiTrailer id={id} name={name} /> : src ? <video src={src} controls autoPlay playsInline className="aspect-video w-full rounded-lg bg-black" /> : <p className="text-muted">No trailer for this title.</p>)}
    </Dialog>
  );
}

const REASONS = ["Wrong age rating", "Inappropriate content", "Spam or scam link", "Copyright concern", "Video or audio problem", "Other"];
export function ReportDialog({ open, onClose, targetKind, targetId }: { open: boolean; onClose: () => void; targetKind: "title" | "review"; targetId: string }) {
  const { toast } = useToast();
  // The real API has its own list of reasons for a review and for a problem with a title.
  const reasons = REAL_AUTH ? (targetKind === "review" ? REVIEW_REPORT_REASONS : PROBLEM_REASONS).map((r) => r.label) : REASONS;
  const [reason, setReason] = useState(reasons[0]); const [details, setDetails] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const go = async () => { setBusy(true); setErr(""); try { const r = await api.postReport({ targetKind, targetId, reason, details }); toast(r.message); onClose(); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); } };
  return (
    <Dialog open={open} onClose={onClose} title={`Report this ${targetKind}`} description="A moderator will review it in the admin dashboard." footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={go}>Send report</Button></>}>
      <div className="grid gap-3">
        <Field label="Reason">{(p) => <Select {...p} value={reason} onChange={setReason} options={reasons} />}</Field>
        <label className="grid gap-1.5 text-[13px] font-medium text-muted">Details (optional)<Textarea value={details} onChange={(e) => setDetails(e.target.value)} maxLength={500} /></label>
        {err && <p role="alert" className="text-sm text-bad">{err}</p>}
      </div>
    </Dialog>
  );
}

function Reviews({ d, signedIn, kids }: { d: TitleDetail; signedIn: boolean; kids: boolean }) {
  const { profile } = useMe();
  const list = useQuery({ queryKey: ["reviews", d.title.id, profile?.id ?? "guest"], queryFn: () => api.getReviews(d.title.id) });
  const [reportId, setReportId] = useState<string | null>(null);
  // The real list marks the viewer's own review; the demo hands it over with the title.
  const mine: Review | undefined = REAL_AUTH ? list.data?.items.find((r) => r.isMine) : d.myReview;
  // The real list also holds star-only ratings: others' show in the summary, only reviews with words (and your own) are listed.
  const shown = (list.data?.items ?? []).filter((r) => !REAL_AUTH || r.isMine || r.body.trim());
  const sum = list.data?.summary;
  return (
    <section aria-labelledby="rev-h">
      <h2 id="rev-h" className="mb-4 text-xl font-semibold">Ratings and reviews</h2>
      {sum && sum.count > 0 && sum.average !== null && (
        <p className="-mt-2 mb-4 flex items-center gap-2 text-sm text-text/85" data-testid="rating-summary"><Star className="size-4 fill-amber text-amber" aria-hidden /><strong>{sum.average.toFixed(1)}</strong><span className="text-dim">out of 5 · {sum.count} rating{sum.count === 1 ? "" : "s"}</span></p>
      )}
      <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
        <ul className="grid content-start gap-3">
          {list.isLoading && <Skeleton className="h-20" />}
          {list.error && <li><ErrorState message={errMsg(list.error)} onRetry={() => list.refetch()} /></li>}
          {list.data && shown.length === 0 && <li><EmptyState title="No reviews yet">{REAL_AUTH && sum && sum.count > 0 ? "Ratings are in, but nobody has written a review yet." : "Be the first to rate this title."}</EmptyState></li>}
          {shown.map((r) => (
            <li key={r.id} className="rounded-xl border border-line bg-surface p-4" data-testid="review">
              <div className="flex items-center justify-between"><p className="font-medium">{r.isMine ? "You" : r.author}</p><span className="flex items-center gap-0.5" aria-label={`${r.rating} out of 5`}>{[1, 2, 3, 4, 5].map((n) => <Star key={n} className={`size-4 ${n <= r.rating ? "fill-amber text-amber" : "text-line"}`} aria-hidden />)}</span></div>
              {r.body.trim() && <p className="mt-1 text-sm text-white/85">{r.body}</p>}
              <div className="mt-2 flex items-center gap-3 text-xs text-dim">{fmtDate(r.createdAt)}{r.edited && <span>edited</span>}{signedIn && !r.isMine && <button onClick={() => setReportId(r.id)} className="inline-flex items-center gap-1 hover:text-white"><Flag className="size-3" aria-hidden />Report</button>}</div>
            </li>
          ))}
          {REAL_AUTH && list.data && list.data.total !== undefined && list.data.total > list.data.items.length && <li className="text-xs text-dim">Showing the latest {list.data.items.length} of {list.data.total} ratings.</li>}
        </ul>
        <div className="rounded-xl border border-line bg-surface p-4">
          {!signedIn ? <p className="text-sm text-muted"><Link href={`/login?next=/title/${d.title.id}`} className="text-amber hover:underline">Sign in</Link> to rate and review.</p>
            : kids && !REAL_AUTH ? <p className="text-sm text-muted">Reviews are turned off on Kids profiles.</p>
            : <ReviewForm key={mine ? `${mine.id}:${mine.rating}:${mine.body}` : "new"} d={d} mine={mine} textAllowed={!(kids && REAL_AUTH)} />}
        </div>
      </div>
      <ReportDialog open={!!reportId} onClose={() => setReportId(null)} targetKind="review" targetId={reportId ?? ""} />
    </section>
  );
}

/** Stars and words. Rebuilt (keyed) whenever the saved review changes, so it always starts from what is saved. */
function ReviewForm({ d, mine, textAllowed }: { d: TitleDetail; mine?: Review; textAllowed: boolean }) {
  const qc = useQueryClient(); const { toast } = useToast();
  const [rating, setRating] = useState(mine?.rating ?? 0); const [body, setBody] = useState(mine?.body ?? ""); const [err, setErr] = useState("");
  const done = () => { qc.invalidateQueries({ queryKey: ["reviews", d.title.id] }); qc.invalidateQueries({ queryKey: ["title", d.title.id] }); };
  const post = useMutation({ mutationFn: () => api.postReview({ titleId: d.title.id, rating, body: textAllowed ? body : "" }), onSuccess: (r) => { toast(r.message); setErr(""); done(); }, onError: (e) => setErr(errMsg(e)) });
  const remove = useMutation({ mutationFn: () => api.deleteReview!(d.title.id), onSuccess: () => { toast("Your rating is removed."); setErr(""); done(); }, onError: (e) => setErr(errMsg(e)) });
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!rating) return setErr("Pick a star rating."); post.mutate(); }} className="grid gap-3">
      <p className="font-medium">{mine ? "Update your review" : "Write a review"}</p>
      <div role="radiogroup" aria-label="Rating" className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setRating(n)}><Star className={`size-7 ${n <= rating ? "fill-amber text-amber" : "text-line"}`} /></button>)}</div>
      {textAllowed ? <Textarea aria-label="Your review" value={body} onChange={(e) => setBody(e.target.value)} placeholder={REAL_AUTH ? "What did you think? (optional)" : "What did you think?"} maxLength={REAL_AUTH ? 1000 : 600} />
        : <p className="text-xs text-dim">Kids profiles can give stars but cannot write a review.</p>}
      {err && <p role="alert" className="text-sm text-bad">{err}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={post.isPending}><Plus className="size-4" aria-hidden /><Check className="hidden" />{REAL_AUTH && mine ? "Save changes" : "Post review"}</Button>
        {mine && api.deleteReview && <Button type="button" variant="ghost" loading={remove.isPending} onClick={() => remove.mutate()}>Remove mine</Button>}
      </div>
    </form>
  );
}
