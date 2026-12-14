"use client";
import type { TitleDetail } from "@/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Clapperboard, Download, Flag, Lock, Play, Plus, Star, Timer } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge, Button, buttonClass, Dialog, EmptyState, ErrorState, Notice, Select, Skeleton, Textarea, useToast } from "@/ui";
import { ApiClientError } from "@/api-client";
import { ageText, api, errMsg, fmtDate, getNetwork, mins, money, timeLeft, useMe } from "@/lib/client";
import { PinDialog } from "./PinDialog";
import { Rail } from "./Rail";
import { RemindButton, SaveButton } from "./TitleCard";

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
  const left = useCountdown(a.entitlement?.kind === "rent" ? a.entitlement.expiresAt : undefined);
  const playHref = `/watch/${t.id}${t.type === "series" && d.nextUp?.episodeId ? `?ep=${d.nextUp.episodeId}` : ""}`;
  const seasons = [...new Set(d.episodes.map((e) => e.season))];
  const dl = useMutation({ mutationFn: () => api.startDownload({ titleId: t.id, episodeId: t.type === "series" ? d.nextUp?.episodeId : undefined, network: getNetwork() }), onSuccess: (r) => toast(`Added to Downloads (${r.quality}). Simulated download.`), onError: (e) => toast(errMsg(e), "bad") });
  const rentOnly = t.access === "rent_buy";
  return (
    <article>
      <div className="relative isolate overflow-hidden">
        <img src={t.backdrop} alt="" className="absolute inset-0 -z-10 size-full object-cover object-right opacity-90" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-bg via-bg/85 to-bg/20" /><div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-1/2 bg-gradient-to-t from-bg to-transparent" />
        <div className="mx-auto grid max-w-[1500px] gap-8 px-4 pb-10 pt-10 sm:px-6 md:grid-cols-[220px_1fr] lg:px-10 lg:pt-16">
          <img src={t.poster} alt={`${t.name} poster`} className="hidden aspect-[2/3] w-[220px] rounded-xl border border-line object-cover shadow-pop md:block" />
          <div className="max-w-3xl">
            <p className="mb-2 flex flex-wrap items-center gap-2 text-sm font-semibold text-amber">{t.type === "series" ? "Series" : "Movie"}{t.comingSoon && <Badge tone="amber">Coming soon</Badge>}{rentOnly && <Badge tone="amber">Rent or buy</Badge>}{kids && <Badge tone="ok">Kids profile</Badge>}</p>
            <h1 className="hero-title text-6xl sm:text-8xl">{t.name}</h1>
            <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-white/85">
              <span className="inline-flex items-center gap-1"><Star className="size-4 fill-amber text-amber" aria-hidden />{t.rating.toFixed(1)}<span className="text-dim">({t.ratingCount || "no"} reviews)</span></span>
              <span>{t.year}</span><span className="rounded border border-white/40 px-1.5 text-xs">{ageText(t.ageRating)}</span>{t.type === "movie" && <span>{mins(t.runtimeMin)}</span>}<span>{t.genres.join(" · ")}</span><span>{t.language}</span>
            </p>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/85">{t.synopsis}</p>

            <div className="mt-6 flex flex-wrap items-center gap-3" data-testid="actions">
              {t.comingSoon ? (
                <><RemindButton card={d.card} />{t.releaseDate && <span className="text-sm text-muted">Releases {fmtDate(t.releaseDate)}</span>}</>
              ) : a.allowed ? (
                <Link href={playHref} data-testid="play-link" className={buttonClass("primary", "lg", "min-w-40")}><Play className="size-5 fill-current" aria-hidden />{a.action === "resume" ? "Resume" : "Play"}{t.type === "series" && d.nextUp ? <span className="text-xs font-medium opacity-80">{d.nextUp.label.split(" ")[0]}</span> : null}</Link>
              ) : a.action === "login" ? (
                <Link href={`/login?next=/title/${t.id}`} className={buttonClass("primary", "lg")}>Sign in to watch</Link>
              ) : a.action === "subscribe" ? (
                <Link href={`/plans?next=/title/${t.id}`} data-testid="subscribe-cta" className={buttonClass("primary", "lg")}>Subscribe to watch{d.plans.cheapest ? <span className="text-xs font-medium opacity-80">from {money(d.plans.cheapest.price)}</span> : null}</Link>
              ) : a.action === "rent" ? (
                <>
                  {t.rentPrice !== undefined && <Link href={`/checkout?kind=rent&target=${t.id}&next=/title/${t.id}`} data-testid="rent-cta" className={buttonClass("primary", "lg")}>Rent {money(t.rentPrice)}<span className="text-xs font-medium opacity-80">{t.rentHours}h</span></Link>}
                  {t.buyPrice !== undefined && <Link href={`/checkout?kind=buy&target=${t.id}&next=/title/${t.id}`} data-testid="buy-cta" className={buttonClass("secondary", "lg")}>Buy {money(t.buyPrice)}</Link>}
                </>
              ) : a.action === "pin" ? (
                <Button size="lg" onClick={() => setPin(true)}><Lock className="size-5" aria-hidden />Enter PIN to watch</Button>
              ) : null}
              {signedIn && !t.comingSoon && <span className="flex items-center gap-2 text-sm text-muted"><SaveButton card={d.card} className="!size-11 !bg-surface-3" />{d.inWatchlist ? "In My List" : "Add to My List"}</span>}
              {(t.trailerMediaId || t.trailerYoutubeKey) && <Button variant="outline" size="lg" onClick={() => setTrailer(true)}><Clapperboard className="size-5" aria-hidden />Trailer</Button>}
              {a.allowed && t.downloadable && <Button variant="secondary" size="lg" loading={dl.isPending} onClick={() => dl.mutate()}><Download className="size-5" aria-hidden />Download</Button>}
            </div>
            {!a.allowed && a.reason && a.action !== "login" && <Notice tone={a.action === "blocked" || a.action === "limit" ? "bad" : "info"} className="mt-4 max-w-xl" title={a.action === "blocked" ? "Cannot play on this profile" : undefined}>{a.reason}</Notice>}
            {left !== undefined && <p data-testid="rental-countdown" className="mt-3 inline-flex items-center gap-2 text-sm text-amber"><Timer className="size-4" aria-hidden />Rental: {timeLeft(left)}</p>}
            {d.progress && !d.progress.completed && a.allowed && <p className="mt-2 text-xs text-dim">You stopped at {Math.floor(d.progress.positionSec / 60)}:{String(Math.floor(d.progress.positionSec % 60)).padStart(2, "0")}.</p>}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1500px] space-y-12 px-4 py-10 sm:px-6 lg:px-10">
        {t.type === "series" && (
          <section aria-labelledby="eps-h">
            <div className="mb-4 flex items-center justify-between gap-4"><h2 id="eps-h" className="text-xl font-semibold">Episodes</h2>
              {seasons.length > 1 && <Select aria-label="Season" value={season} onChange={(e) => setSeason(Number(e.target.value))} className="w-36">{seasons.map((s) => <option key={s} value={s}>Season {s}</option>)}</Select>}</div>
            <ol className="grid gap-2">
              {d.episodes.filter((e) => e.season === (seasons.includes(season) ? season : seasons[0])).map((e) => (
                <li key={e.id}><Link href={a.allowed ? `/watch/${t.id}?ep=${e.id}` : "#"} aria-disabled={!a.allowed} className={`flex items-center gap-4 rounded-xl border border-line bg-surface p-3 ${a.allowed ? "hover:border-amber/60" : "pointer-events-none opacity-60"}`}>
                  <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-surface-3 font-display text-2xl">{e.number}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate font-medium">{e.name}</span><span className="block truncate text-sm text-muted">{e.synopsis}</span></span>
                  <span className="shrink-0 text-sm text-dim">{e.durationMin}m</span><Play className="size-5 shrink-0 text-amber" aria-hidden /></Link></li>
              ))}
            </ol>
          </section>
        )}
        {d.similar.length > 0 && <div className="-mx-4 sm:-mx-6 lg:-mx-10"><Rail id="similar" title="More like this" items={d.similar} /></div>}
        <Reviews d={d} signedIn={signedIn} kids={kids} />
        <section aria-labelledby="det-h">
          <h2 id="det-h" className="mb-4 text-xl font-semibold">Details</h2>
          <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {[["Director", t.director], ["Genres", t.genres.join(", ")], ["Audio", t.audioLanguages.join(", ") + (t.audioTypes.length ? ` (${t.audioTypes.join(", ")})` : "")], ["Subtitles", t.subtitleLanguages.join(", ")], ["Aspect ratio", t.aspectRatios.join(", ")], ["Rated", ageText(t.ageRating)]].map(([k, v]) => v ? (
              <div key={k}><dt className="text-dim">{k}</dt><dd className="mt-0.5">{v}</dd></div>) : null)}
          </dl>
          {t.cast.length > 0 && (
            <div className="mt-6"><h3 className="mb-3 text-sm text-dim">Cast</h3>
              <ul className="scrollbar-none flex gap-4 overflow-x-auto pb-2">{t.cast.map((c) => (
                <li key={c.name + c.role} className="w-24 shrink-0 text-center">
                  {c.photo ? <img src={c.photo} alt="" loading="lazy" className="mx-auto size-20 rounded-full bg-surface-3 object-cover" /> : <span className="mx-auto grid size-20 place-items-center rounded-full bg-surface-3 font-display text-3xl text-muted" aria-hidden>{c.name[0]}</span>}
                  <p className="mt-1.5 text-xs font-medium">{c.name}</p><p className="text-[11px] text-dim">{c.role}</p></li>))}</ul></div>)}
          {signedIn && <button onClick={() => setReport(true)} className="mt-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-white"><Flag className="size-4" aria-hidden />Report this title</button>}
        </section>
      </div>

      <PinDialog open={pin} scope="title" onClose={() => setPin(false)} onVerified={() => { setPin(false); qc.invalidateQueries({ queryKey: ["title", t.id] }); toast("PIN accepted"); }} title="Restricted title" description="Enter the profile PIN to watch this title." />
      <TrailerDialog open={trailer} onClose={() => setTrailer(false)} src={d.trailer?.url} youtubeKey={d.trailer?.youtubeKey} name={t.name} />
      <ReportDialog open={report} onClose={() => setReport(false)} targetKind="title" targetId={t.id} />
    </article>
  );
}

function TrailerDialog({ open, onClose, src, youtubeKey, name }: { open: boolean; onClose: () => void; src?: string; youtubeKey?: string; name: string }) {
  return (
    <Dialog open={open} onClose={onClose} title={`${name}: trailer`} description={youtubeKey ? "Official trailer, played by YouTube." : "Demo trailer: a short generated clip."} className="w-[min(52rem,calc(100vw-2rem))]">
      {open && (youtubeKey ? <iframe title={`${name} trailer`} src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtubeKey)}?autoplay=1&rel=0`} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" className="aspect-video w-full rounded-lg bg-black" />
        : src ? <video src={src} controls autoPlay playsInline className="aspect-video w-full rounded-lg bg-black" /> : <p className="text-muted">No trailer for this title.</p>)}
    </Dialog>
  );
}

const REASONS = ["Wrong age rating", "Inappropriate content", "Spam or scam link", "Copyright concern", "Video or audio problem", "Other"];
export function ReportDialog({ open, onClose, targetKind, targetId }: { open: boolean; onClose: () => void; targetKind: "title" | "review"; targetId: string }) {
  const { toast } = useToast(); const [reason, setReason] = useState(REASONS[0]); const [details, setDetails] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const go = async () => { setBusy(true); setErr(""); try { const r = await api.postReport({ targetKind, targetId, reason, details }); toast(r.message); onClose(); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); } };
  return (
    <Dialog open={open} onClose={onClose} title={`Report this ${targetKind}`} description="A moderator will review it in the admin dashboard." footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={go}>Send report</Button></>}>
      <div className="grid gap-3">
        <label className="grid gap-1.5 text-[13px] font-medium text-muted">Reason<Select value={reason} onChange={(e) => setReason(e.target.value)}>{REASONS.map((r) => <option key={r}>{r}</option>)}</Select></label>
        <label className="grid gap-1.5 text-[13px] font-medium text-muted">Details (optional)<Textarea value={details} onChange={(e) => setDetails(e.target.value)} maxLength={500} /></label>
        {err && <p role="alert" className="text-sm text-bad">{err}</p>}
      </div>
    </Dialog>
  );
}

function Reviews({ d, signedIn, kids }: { d: TitleDetail; signedIn: boolean; kids: boolean }) {
  const qc = useQueryClient(); const { toast } = useToast();
  const list = useQuery({ queryKey: ["reviews", d.title.id], queryFn: () => api.getReviews(d.title.id) });
  const [rating, setRating] = useState(d.myReview?.rating ?? 0); const [body, setBody] = useState(d.myReview?.body ?? ""); const [err, setErr] = useState(""); const [reportId, setReportId] = useState<string | null>(null);
  const post = useMutation({ mutationFn: () => api.postReview({ titleId: d.title.id, rating, body }), onSuccess: (r) => { toast(r.message); setErr(""); qc.invalidateQueries({ queryKey: ["reviews", d.title.id] }); qc.invalidateQueries({ queryKey: ["title", d.title.id] }); }, onError: (e) => setErr(errMsg(e)) });
  return (
    <section aria-labelledby="rev-h">
      <h2 id="rev-h" className="mb-4 text-xl font-semibold">Ratings and reviews</h2>
      <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
        <ul className="grid content-start gap-3">
          {list.isLoading && <Skeleton className="h-20" />}
          {list.data?.items.length === 0 && <li><EmptyState title="No reviews yet">Be the first to rate this title.</EmptyState></li>}
          {list.data?.items.map((r) => (
            <li key={r.id} className="rounded-xl border border-line bg-surface p-4">
              <div className="flex items-center justify-between"><p className="font-medium">{r.author}</p><span className="flex items-center gap-0.5" aria-label={`${r.rating} out of 5`}>{[1, 2, 3, 4, 5].map((n) => <Star key={n} className={`size-4 ${n <= r.rating ? "fill-amber text-amber" : "text-line"}`} aria-hidden />)}</span></div>
              <p className="mt-1 text-sm text-white/85">{r.body}</p>
              <div className="mt-2 flex items-center gap-3 text-xs text-dim">{fmtDate(r.createdAt)}{signedIn && <button onClick={() => setReportId(r.id)} className="inline-flex items-center gap-1 hover:text-white"><Flag className="size-3" aria-hidden />Report</button>}</div>
            </li>
          ))}
        </ul>
        <div className="rounded-xl border border-line bg-surface p-4">
          {!signedIn ? <p className="text-sm text-muted"><Link href={`/login?next=/title/${d.title.id}`} className="text-amber hover:underline">Sign in</Link> to rate and review.</p>
            : kids ? <p className="text-sm text-muted">Reviews are turned off on Kids profiles.</p> : (
            <form onSubmit={(e) => { e.preventDefault(); if (!rating) return setErr("Pick a star rating."); post.mutate(); }} className="grid gap-3">
              <p className="font-medium">{d.myReview ? "Update your review" : "Write a review"}</p>
              <div role="radiogroup" aria-label="Rating" className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setRating(n)}><Star className={`size-7 ${n <= rating ? "fill-amber text-amber" : "text-line"}`} /></button>)}</div>
              <Textarea aria-label="Your review" value={body} onChange={(e) => setBody(e.target.value)} placeholder="What did you think?" maxLength={600} />
              {err && <p role="alert" className="text-sm text-bad">{err}</p>}
              <Button type="submit" loading={post.isPending}><Plus className="size-4" aria-hidden /><Check className="hidden" />Post review</Button>
            </form>)}
        </div>
      </div>
      <ReportDialog open={!!reportId} onClose={() => setReportId(null)} targetKind="review" targetId={reportId ?? ""} />
    </section>
  );
}
