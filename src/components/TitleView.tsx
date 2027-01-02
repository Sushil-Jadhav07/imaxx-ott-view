"use client";
import type { Review, TitleDetail } from "@/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Clapperboard, Download, Flag, Lock, Play, Plus, Star, ThumbsUp, Timer, Volume2, VolumeX } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Badge, Button, buttonClass, Dialog, EmptyState, ErrorState, Field, Notice, Select, Skeleton, Textarea, useToast } from "@/ui";
import { ApiClientError } from "@/api-client";
import { PROBLEM_REASONS, REVIEW_REPORT_REASONS } from "@/api-client/engage";
import { ageText, api, errMsg, fmtDate, getNetwork, mins, money, timeLeft, useMe } from "@/lib/client";
import { REAL_AUTH } from "@/lib/flags";
import { autoTrailersAllowed, requestTrailer } from "@/lib/trailers";
import { PinDialog } from "./PinDialog";
import { ApiTrailer } from "./real/TrailerVideo";
import { RealTitleActions } from "./real/RealTitleActions";
import { SafeImg } from "./home/parts";
import { TrailerLayer } from "./media/TrailerLayer";
import { metaParts, RealRating } from "@/lib/meta";
import { PosterCard, RemindButton, SaveButton, useInMyList } from "./TitleCard";

/** The popup's own background, shared with the full page version so both read the same. */
export const POPUP_BG = "bg-surface";

function useCountdown(iso?: string) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!iso) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [iso]);
  return iso ? Date.parse(iso) - now : undefined;
}

/**
 * One title, used twice: as the popup over the page it was opened from (`variant="modal"`) and as the full page at /title/[id].
 * Both are this component; only the frame around it differs.
 */
export function TitleView({ id, variant = "page" }: { id: string; variant?: "page" | "modal" }) {
  const { me, profile, signedIn } = useMe();
  const q = useQuery({ queryKey: ["title", id, me?.activeProfileId ?? "guest"], queryFn: () => api.getTitle(id), retry: false });
  const frame = (body: React.ReactNode) => variant === "modal" ? <>{body}</> : <div className="mx-auto w-full max-w-[990px] pb-16 sm:px-6 lg:pt-8"><div className={`overflow-hidden ${POPUP_BG} sm:rounded-xl`}>{body}</div></div>;
  if (q.isLoading) return frame(<div aria-busy="true" aria-label="Loading title"><Skeleton className="aspect-video w-full rounded-none" /><div className="space-y-3 p-6 sm:p-8"><Skeleton className="h-6 w-1/2" /><Skeleton className="h-24 w-full" /></div></div>);
  if (q.error) {
    const e = q.error as ApiClientError;
    if (e.status === 404) return frame(<div className="mx-auto max-w-xl px-4 py-16"><EmptyState icon={<Clapperboard className="size-8" />} title="This title is not available" action={<Link href="/browse" className={buttonClass()}>Browse titles</Link>}>It may have been unpublished or never existed.</EmptyState></div>);
    if (e.status === 403) return frame(<div className="mx-auto max-w-xl px-4 py-16"><EmptyState icon={<Lock className="size-8" />} title={profile?.kids ? "Not available on Kids" : "Restricted for this profile"} action={<Link href="/profiles" className={buttonClass("secondary")}>Switch profile</Link>}>{e.message}</EmptyState></div>);
    return frame(<div className="mx-auto max-w-xl p-6"><ErrorState message={e.message} onRetry={() => q.refetch()} /></div>);
  }
  return frame(<Detail d={q.data!} signedIn={signedIn} kids={!!profile?.kids} variant={variant} />);
}

/** "1080p" for the best resolution the title streams in, from playback.resolutions only. Nothing when the API did not list any. */
function topQuality(list?: string[]) {
  const best = (list ?? []).map((r) => ({ r, h: parseInt(r, 10) })).filter((x) => x.h > 0).sort((a, b) => b.h - a.h)[0];
  return best?.r;
}

/** The muted trailer that plays over the banner after a moment, with a sound button. Any trouble and the banner simply stays. */
function BannerTrailer({ d, children }: { d: TitleDetail; children?: React.ReactNode }) {
  const t = d.title;
  const trailerUrl = d.trailer?.url;
  const [src, setSrc] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  useEffect(() => {
    if (!d.hasTrailer && !trailerUrl) return;
    if (REAL_AUTH) {
      if (!autoTrailersAllowed()) return;
      let live = true; const x = setTimeout(() => { requestTrailer(t.id).then((r) => { if (live && r) setSrc(r.url); }); }, 900);
      return () => { live = false; clearTimeout(x); };
    }
    if (trailerUrl && !matchMedia("(prefers-reduced-motion: reduce)").matches) { const x = setTimeout(() => setSrc(trailerUrl), 900); return () => clearTimeout(x); }
  }, [d.hasTrailer, trailerUrl, t.id]);
  return (
    <div className="relative aspect-video w-full overflow-hidden bg-surface-2">
      <SafeImg src={t.backdrop || t.poster} loading="eager" fit="object-cover" className="absolute inset-0 size-full" />
      {src && <TrailerLayer src={src} muted={muted} onPlaying={() => setPlaying(true)} onEnded={() => { setPlaying(false); setSrc(null); }} onError={() => { setSrc(null); setPlaying(false); }} className="absolute inset-0 size-full object-cover" />}
      <div aria-hidden className="absolute inset-x-0 -bottom-px h-2/3 bg-[linear-gradient(to_top,var(--color-surface)_0%,rgb(16_16_18/0.94)_16%,rgb(16_16_18/0.7)_38%,rgb(16_16_18/0.3)_66%,rgb(16_16_18/0)_100%)]" />
      {playing && <button type="button" onClick={() => setMuted((m) => !m)} aria-label={muted ? "Turn trailer sound on" : "Mute trailer"} aria-pressed={!muted} className="absolute bottom-5 right-5 z-10 grid size-11 place-items-center rounded-full border border-white/40 bg-black/50 text-white backdrop-blur transition-colors duration-150 hover:bg-black/75 sm:bottom-7 sm:right-8">{muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}</button>}
      {children}
    </div>
  );
}

function Detail({ d, signedIn, kids, variant }: { d: TitleDetail; signedIn: boolean; kids: boolean; variant: "page" | "modal" }) {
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
  const isSeries = t.type === "series";
  const activeSeason = seasons.includes(season) ? season : seasons[0];
  const progressEp = d.progress && !d.progress.completed ? d.progress.episodeId : undefined;
  const runtime = REAL_AUTH ? metaParts(t, d.card.seasons ?? (seasons.length || undefined)).filter((m) => /\d+h|\d+m|Season/.test(m))[0] : t.type === "movie" ? (t.runtimeMin ? mins(t.runtimeMin) : "") : seasons.length ? `${seasons.length} Season${seasons.length > 1 ? "s" : ""}` : "";
  const quality = REAL_AUTH ? topQuality(t.resolutions) : undefined;
  // Genres, language, and runtime (movies) or seasons (series): each only when the catalogue sent it.
  const line = REAL_AUTH ? metaParts(t, d.card.seasons ?? (seasons.length || undefined)) : [t.genres.slice(0, 3).join(", "), runtime].filter(Boolean);
  const people = [...t.cast.map((c) => ({ name: c.name, role: c.role, photo: c.photo, personId: c.personId })), ...(t.directors?.length ? t.directors : t.director ? [{ name: t.director, role: "Director", photo: undefined as string | undefined, personId: undefined as string | undefined }] : []).map((c) => ({ name: c.name, role: "Director", photo: c.photo, personId: c.personId }))];
  const logo = d.card.logo;
  const pad = "px-5 sm:px-8";
  const note = (k: string, v?: string) => (v ? <p className="text-[14px] leading-snug"><span className="text-white/55">{k}: </span><span className="text-white">{v}</span></p> : null);

  // "Rate" from a hover preview arrives as /title/…#rate: scroll to the ratings once the page is there.
  useEffect(() => { if (location.hash === "#rate") { const x = setTimeout(() => document.getElementById("rate")?.scrollIntoView({ block: "start" }), 350); return () => clearTimeout(x); } }, []);
  const toRate = () => document.getElementById("rate")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  const iconBtn = "grid size-12 shrink-0 place-items-center rounded-full border-2 border-white/45 bg-black/35 text-white backdrop-blur transition-colors duration-150 hover:border-white hover:bg-white/15";

  return (
    <article>
      <BannerTrailer d={d}>
        <div className={`absolute inset-x-0 bottom-0 ${pad} pb-5 sm:pb-7`}>
          {(t.comingSoon || rentOnly || kids) && <p className="mb-3 flex flex-wrap items-center gap-2">{t.comingSoon && <Badge tone="amber">Coming soon</Badge>}{rentOnly && <Badge tone="amber">Rent or buy</Badge>}{kids && <Badge tone="ok">Kids profile</Badge>}</p>}
          {logo ? <h1 className="m-0"><img src={logo} alt={t.name} className="max-h-[84px] w-auto max-w-[min(420px,80%)] object-contain object-left sm:max-h-[120px]" /></h1> : <h1 className="hero-title max-w-[80%] text-[clamp(2.4rem,6vw,4.4rem)] font-normal">{t.name}</h1>}
          <div className="mt-4 flex flex-wrap items-center gap-2.5 sm:gap-3" data-testid="actions">
            {t.comingSoon ? (
              <><RemindButton card={d.card} variant="solid" next={`/title/${t.id}`} />{t.releaseDate && <span className="text-sm text-white/70">Releases {fmtDate(t.releaseDate)}</span>}</>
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
            {(REAL_AUTH ? d.hasTrailer : t.trailerMediaId) && <button type="button" onClick={() => setTrailer(true)} aria-label="Trailer" className={`${iconBtn.replace("grid", "flex").replace("place-items-center", "items-center justify-center")} sm:w-auto sm:gap-2 sm:px-5`}><Clapperboard className="size-5" aria-hidden /><span className="hidden text-[15px] font-semibold sm:inline">Trailer</span></button>}
            {signedIn && !t.comingSoon && <MyListButton card={d.card} inList={d.inWatchlist} />}
            {!t.comingSoon && <button type="button" onClick={toRate} aria-label="Rate this title" title="Rate" className={iconBtn}><ThumbsUp className="size-5" aria-hidden /></button>}
            {a.allowed && t.downloadable && !REAL_AUTH && <Button variant="secondary" size="lg" loading={dl.isPending} onClick={() => dl.mutate()}><Download className="size-5" aria-hidden />Download</Button>}
          </div>
          {!REAL_AUTH && !a.allowed && a.reason && a.action !== "login" && <Notice tone={a.action === "blocked" || a.action === "limit" ? "bad" : "info"} className="mt-4 max-w-xl" title={a.action === "blocked" ? "Cannot play on this profile" : undefined}>{a.reason}</Notice>}
          {left !== undefined && <p data-testid="rental-countdown" className="mt-3 inline-flex items-center gap-2 text-sm text-amber"><Timer className="size-4" aria-hidden />Rental: {timeLeft(left)}</p>}
          {!REAL_AUTH && d.progress && !d.progress.completed && a.allowed && <p className="mt-2 text-xs text-white/60">You stopped at {Math.floor(d.progress.positionSec / 60)}:{String(Math.floor(d.progress.positionSec % 60)).padStart(2, "0")}.</p>}
        </div>
      </BannerTrailer>

      {/* What it is (left) and who is in it (right). */}
      <div className={`${pad} grid gap-x-10 gap-y-6 pb-8 pt-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,300px)]`}>
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[17px] font-semibold text-white">
            {REAL_AUTH ? <RealRating card={d.card} className="size-4" /> : <span className="inline-flex items-center gap-1"><Star className="size-4 fill-amber text-amber" aria-hidden />{t.rating.toFixed(1)}{t.ratingCount ? <span className="text-sm font-normal text-white/55">({t.ratingCount})</span> : null}</span>}
            {t.year ? <span>{t.year}</span> : null}
            {quality && <span className="rounded-[4px] border border-white/60 px-1.5 text-[12px] font-semibold leading-5" data-testid="quality">{quality}</span>}
          </p>
          <p className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[14px] text-white/75">
            <span className="rounded-[4px] bg-white/15 px-2 py-0.5 text-[13px] font-semibold text-white">{ageText(t.ageRating)}</span>
            {line.map((m, k) => <span key={m} className={k ? "before:mr-2.5 before:content-['•'] before:text-white/40" : ""}>{m}</span>)}
          </p>
          <p className="mt-4 max-w-[60ch] text-[15px] leading-7 text-white/85">{t.synopsis}</p>
        </div>
        <div className="grid content-start gap-3">
          {t.cast.length > 0 && <p className="text-[14px] leading-snug"><span className="text-white/55">Cast: </span>{t.cast.slice(0, 4).map((c, k) => <span key={c.name + k}>{k ? ", " : ""}{c.personId ? <Link href={`/people/${encodeURIComponent(c.personId)}`} className="text-white hover:underline">{c.name}</Link> : <span className="text-white">{c.name}</span>}</span>)}{t.cast.length > 4 && <span className="text-white/55">, more</span>}</p>}
          {note("Genres", t.genres.join(", "))}
          {note("Audio", t.audioLanguages.join(", "))}
          {note("Subtitles", t.subtitleLanguages.join(", "))}
        </div>
      </div>

      {isSeries && (
        <section aria-labelledby="eps-h" className={`${pad} pb-8`}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 id="eps-h" className="text-[20px] font-semibold tracking-[-0.5px]">Episodes</h2>
            {seasons.length > 0 && <Select variant="filter" prefix="Season" aria-label="Season" className="w-full sm:w-auto" value={String(activeSeason)} onChange={(v) => setSeason(Number(v))} options={seasons.map((n) => ({ value: String(n), label: `Season ${n}` }))} />}
          </div>
          {d.episodes.length === 0 ? <EmptyState title="No episodes yet">Episodes will show here when they are published.</EmptyState> : (
            <ol className="grid gap-2">
              {d.episodes.filter((e) => e.season === activeSeason).map((e) => {
                const here = progressEp === e.id; const done = d.progress?.completed && d.progress.episodeId === e.id;
                const pct = here ? Math.min(100, Math.round((d.progress!.positionSec / Math.max(1, e.durationMin * 60)) * 100)) : 0;
                return (
                  <li key={e.id}>
                    <Link href={REAL_AUTH ? (signedIn ? `/watch/${t.id}?ep=${e.id}` : `/login?next=${encodeURIComponent(`/title/${t.id}`)}`) : a.allowed ? `/watch/${t.id}?ep=${e.id}` : "#"} aria-disabled={!REAL_AUTH && !a.allowed} className={`group grid grid-cols-[120px_1fr] items-center gap-3 rounded-lg p-2 transition-colors duration-150 sm:grid-cols-[170px_1fr_auto] sm:gap-4 ${REAL_AUTH || a.allowed ? "hover:bg-white/8" : "pointer-events-none opacity-60"}`}>
                      <span className="relative block aspect-video overflow-hidden rounded-md bg-surface-3"><SafeImg src={e.thumbnail ?? t.backdrop} className="size-full" /><span aria-hidden className="absolute inset-0 grid place-items-center bg-black/35 opacity-0 transition-opacity duration-150 group-hover:opacity-100"><Play className="size-7 fill-current text-white" /></span></span>
                      <span className="min-w-0">
                        <span className="flex items-baseline gap-2"><span className="text-[15px] font-semibold text-white/60">{e.number}</span><span className="truncate text-[15px] font-semibold">{e.name}</span>{e.durationMin > 0 && <span className="shrink-0 text-sm text-white/55">{e.durationMin}m</span>}</span>
                        <span className="mt-1 line-clamp-2 text-[13px] text-white/65">{e.synopsis}</span>
                        {here && <span className="mt-2 flex items-center gap-3 text-xs text-white/65"><span className="h-1 max-w-sm flex-1 overflow-hidden rounded-full bg-white/20"><span className="block h-full bg-amber" style={{ width: `${pct}%` }} /></span>{Math.max(0, e.durationMin - Math.round(d.progress!.positionSec / 60))}m left</span>}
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

      {people.length > 0 && (
        <section aria-labelledby="cast-h" className={`${pad} pb-8`}>
          <h2 id="cast-h" className="mb-4 text-[20px] font-semibold tracking-[-0.5px]">Cast &amp; Crew</h2>
          <ul className="scrollbar-none -mx-5 flex gap-4 overflow-x-auto px-5 pb-2 sm:-mx-8 sm:px-8">{people.map((c) => {
            const body = <>
              <SafeImg src={c.photo} fit="object-cover" fallbackText={c.name.slice(0, 1)} className="mx-auto size-[88px] rounded-full bg-surface-3 ring-1 ring-white/10" />
              <p className={`mt-2 line-clamp-2 text-[13px] font-semibold leading-tight ${c.personId ? "group-hover:underline" : ""}`}>{c.name}</p><p className="line-clamp-1 text-[12px] text-white/55">{c.role}</p></>;
            return (
              <li key={(c.personId ?? c.name) + c.role} className="w-[96px] shrink-0 text-center">
                {c.personId ? <Link href={`/people/${encodeURIComponent(c.personId)}`} className="group block rounded-lg focus-visible:outline-offset-2" data-testid="person-link">{body}</Link> : body}</li>);
          })}</ul>
        </section>
      )}

      {d.similar.length > 0 && (
        <section aria-labelledby="similar-h" className={`${pad} pb-8`}>
          <h2 id="similar-h" className="mb-4 text-[20px] font-semibold tracking-[-0.5px]">More Like This</h2>
          <div className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 lg:grid-cols-5 [&>div]:w-full">{d.similar.slice(0, 15).map((c) => <PosterCard key={c.id} card={c} replace />)}</div>
        </section>
      )}

      <div id="rate" className={`${pad} scroll-mt-4 border-t border-white/10 py-8`}><Reviews d={d} signedIn={signedIn} kids={kids} /></div>

      <section aria-labelledby="about-h" className={`${pad} border-t border-white/10 pb-10 pt-8`}>
        <h2 id="about-h" className="mb-4 text-[20px] font-semibold tracking-[-0.5px]">About {t.name}</h2>
        <dl className="grid gap-x-10 gap-y-3 text-[14px] sm:grid-cols-2">
          {[
            ["Director", t.director],
            ["Crew", (t.crew ?? []).map((c) => `${c.name} (${c.role})`).join(", ")],
            ["Cast", t.cast.map((c) => c.name).join(", ")],
            ["Genres", t.genres.join(", ")],
            ["Languages", (t.spokenLanguages?.length ? t.spokenLanguages : t.language ? [t.language] : []).join(", ")],
            ["Audio", t.audioLanguages.join(", ") + (t.audioTypes.length ? ` (${t.audioTypes.join(", ")})` : "")],
            ["Subtitles", t.subtitleLanguages.join(", ")],
            ["Aspect ratio", t.aspectRatios.join(", ")],
            ["Maturity rating", ageText(t.ageRating)],
            ["Content warnings", (t.contentWarnings ?? []).join(", ")],
          ].map(([k, v]) => v ? <div key={k}><dt className="inline text-white/55">{k}: </dt><dd className="inline text-white">{v}</dd></div> : null)}
        </dl>
        {signedIn && <button onClick={() => setReport(true)} className="mt-6 inline-flex items-center gap-1.5 text-sm text-white/65 transition-colors duration-150 hover:text-white"><Flag className="size-4" aria-hidden />Report this title</button>}
      </section>

      <PinDialog open={pin} scope="title" onClose={() => setPin(false)} onVerified={() => { setPin(false); qc.invalidateQueries({ queryKey: ["title", t.id] }); toast("PIN accepted"); }} title="Restricted title" description="Enter the profile PIN to watch this title." />
      <TrailerDialog open={trailer} onClose={() => setTrailer(false)} id={t.id} src={d.trailer?.url} name={t.name} />
      <ReportDialog open={report} onClose={() => setReport(false)} targetKind="title" targetId={t.id} />
      <span hidden data-variant={variant} />
    </article>
  );
}

function MyListButton({ card, inList: demoInList }: { card: TitleDetail["card"]; inList: boolean }) {
  const real = useInMyList(card);
  const inList = REAL_AUTH ? real : demoInList; // the real catalogue answers from the profile's list, the demo from the title
  return <SaveButton label card={{ ...card, inWatchlist: inList }} className="!flex !size-auto !h-12 !min-w-12 !items-center !justify-center !gap-2 !rounded-full !border-2 !border-white/45 !bg-black/35 !text-white hover:!border-white hover:!bg-white/15 sm:!px-5 [&_svg]:!size-5" />;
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
      <h2 id="rev-h" className="mb-4 text-[20px] font-semibold tracking-[-0.5px]">Ratings and reviews</h2>
      {sum && sum.count > 0 && sum.average !== null && (
        <p className="-mt-2 mb-4 flex items-center gap-2 text-sm text-text/85" data-testid="rating-summary"><Star className="size-4 fill-amber text-amber" aria-hidden /><strong>{sum.average.toFixed(1)}</strong><span className="text-dim">out of 5 · {sum.count} rating{sum.count === 1 ? "" : "s"}</span></p>
      )}
      <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
        <ul className="grid content-start gap-3">
          {list.isLoading && <Skeleton className="h-20" />}
          {list.error && <li><ErrorState message={errMsg(list.error)} onRetry={() => list.refetch()} /></li>}
          {list.data && shown.length === 0 && <li><EmptyState title="No reviews yet">{REAL_AUTH && sum && sum.count > 0 ? "Ratings are in, but nobody has written a review yet." : "Be the first to rate this title."}</EmptyState></li>}
          {shown.map((r) => (
            <li key={r.id} className="rounded-xl border border-white/[0.07] bg-surface-2 p-4" data-testid="review">
              <div className="flex items-center justify-between"><p className="font-medium">{r.isMine ? "You" : r.author}</p><span className="flex items-center gap-0.5" aria-label={`${r.rating} out of 5`}>{[1, 2, 3, 4, 5].map((n) => <Star key={n} className={`size-4 ${n <= r.rating ? "fill-amber text-amber" : "text-line"}`} aria-hidden />)}</span></div>
              {r.body.trim() && <p className="mt-1 text-sm text-white/85">{r.body}</p>}
              <div className="mt-2 flex items-center gap-3 text-xs text-dim">{fmtDate(r.createdAt)}{r.edited && <span>edited</span>}{signedIn && !r.isMine && <button onClick={() => setReportId(r.id)} className="inline-flex items-center gap-1 hover:text-white"><Flag className="size-3" aria-hidden />Report</button>}</div>
            </li>
          ))}
          {REAL_AUTH && list.data && list.data.total !== undefined && list.data.total > list.data.items.length && <li className="text-xs text-dim">Showing the latest {list.data.items.length} of {list.data.total} ratings.</li>}
        </ul>
        <div className="rounded-xl border border-white/[0.07] bg-surface-2 p-4">
          {!signedIn ? <p className="text-sm text-muted"><Link href={`/login?next=/title/${d.title.id}`} className="text-text hover:underline">Sign in</Link> to rate and review.</p>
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
