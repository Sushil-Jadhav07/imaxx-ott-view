"use client";
import type { PlaybackSource, TitleCard } from "@/contracts";
import { ApiClientError } from "@/api-client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import QRCode from "qrcode";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Play, Plus, Check, RefreshCw } from "lucide-react";
import { Skeleton } from "@/ui";
import { api, errMsg, useMe } from "@/lib/client";
import { REAL_AUTH } from "@/lib/flags";
import { LogoCrop } from "./home/Brand";
import { SafeImg } from "./home/parts";
import { PinDialog } from "./PinDialog";
import { Player } from "./Player";
import { ProfilePicker } from "./Profiles";

/** Move focus between [data-tv] elements with the arrow keys (remote-style spatial navigation). */
function useSpatialNav(root: React.RefObject<HTMLElement | null>, disabled: boolean) {
  useEffect(() => {
    if (disabled) return;
    const onKey = (e: KeyboardEvent) => {
      const dir = ({ ArrowLeft: "l", ArrowRight: "r", ArrowUp: "u", ArrowDown: "d" } as Record<string, string>)[e.key];
      if (!dir || !root.current || document.querySelector("dialog[open]")) return;
      const els = Array.from(root.current.querySelectorAll<HTMLElement>("[data-tv]")).filter((el) => el.offsetParent !== null);
      const cur = document.activeElement as HTMLElement | null;
      if (!cur || !els.includes(cur)) { els[0]?.focus(); e.preventDefault(); return; }
      const a = cur.getBoundingClientRect(); const ac = { x: a.left + a.width / 2, y: a.top + a.height / 2 };
      let best: { el: HTMLElement; score: number } | null = null;
      for (const el of els) {
        if (el === cur) continue;
        const b = el.getBoundingClientRect(); const bc = { x: b.left + b.width / 2, y: b.top + b.height / 2 };
        const dx = bc.x - ac.x, dy = bc.y - ac.y;
        const ok = dir === "l" ? dx < -4 : dir === "r" ? dx > 4 : dir === "u" ? dy < -4 : dy > 4;
        if (!ok) continue;
        const main = dir === "l" || dir === "r" ? Math.abs(dx) : Math.abs(dy), cross = dir === "l" || dir === "r" ? Math.abs(dy) : Math.abs(dx);
        const score = main + cross * 3;
        if (!best || score < best.score) best = { el, score };
      }
      if (best) { e.preventDefault(); best.el.focus(); best.el.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" }); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [root, disabled]);
}

export function TvApp() {
  return <Suspense><Shell /></Suspense>;
}

function Shell() {
  const { me, loading, signedIn } = useMe();
  const qc = useQueryClient();
  return (
    <div className="tv-root min-h-dvh bg-bg text-white" data-testid="tv-app">
      {loading ? <div className="p-16"><Skeleton className="h-16 w-96" /></div>
        : !signedIn ? <Pairing onDone={() => qc.invalidateQueries()} />
        : !me?.activeProfileId ? <ProfilePicker tv onPicked={() => qc.invalidateQueries()} />
        : <TvHome />}
    </div>
  );
}

function Pairing({ onDone }: { onDone: () => void }) {
  const [pair, setPair] = useState<{ id: string; code: string; expiresAt: string; ttlSec: number; qrPayload?: string; verificationUrl?: string; pollSec?: number } | null>(null);
  const [status, setStatus] = useState<"pending" | "approved" | "expired" | "consumed">("pending");
  const [left, setLeft] = useState(0); const [qr, setQr] = useState(""); const [err, setErr] = useState("");
  const create = useCallback(async () => {
    setErr(""); setStatus("pending");
    try { const p = await api.tvCreatePairing(); setPair(p); setLeft(p.ttlSec); setQr(await QRCode.toDataURL(p.qrPayload ?? `${location.origin}/activate?code=${p.code}`, { margin: 1, width: 280, color: { dark: "#070e18", light: "#ffffff" } })); } catch (e) { setErr(errMsg(e)); }
  }, []);
  useEffect(() => { create(); }, [create]);
  useEffect(() => {
    if (!pair || status !== "pending") return;
    let busy = false; // never two polls at once: the real API hands the tokens over only once
    const t = setInterval(async () => {
      if (busy) return;
      busy = true;
      try { const r = await api.tvPoll(pair.id); setErr(""); if (r.status === "approved") { setStatus("approved"); onDone(); } else if (r.status === "expired") setStatus("expired"); else if (r.secondsLeft !== undefined) setLeft(r.secondsLeft); } catch (e) { setErr(errMsg(e)); if (e instanceof ApiClientError && (e.status === 400 || e.status === 403)) setStatus("expired"); } // a code the server refuses will never be approved
      finally { busy = false; }
    }, (pair.pollSec ?? 2) * 1000);
    return () => clearInterval(t);
  }, [pair, status, onDone]);
  useEffect(() => { if (status !== "pending") return; const t = setInterval(() => setLeft((l) => Math.max(0, l - 1)), 1000); return () => clearInterval(t); }, [status]);
  // The server decides. If its answer never comes after the time is up (plus one more poll), stop asking and offer a new code.
  useEffect(() => {
    if (!pair || status !== "pending" || left > 0) return;
    const t = setTimeout(() => setStatus((s) => (s === "pending" ? "expired" : s)), ((pair.pollSec ?? 2) + 1) * 1000);
    return () => clearTimeout(t);
  }, [pair, status, left]);
  const ref = useRef<HTMLDivElement>(null); useSpatialNav(ref, false);
  useEffect(() => { ref.current?.querySelector<HTMLElement>("[data-tv]")?.focus(); }, [status]);
  return (
    <div ref={ref} className="grid min-h-dvh place-items-center p-8">
      <div className="grid w-full max-w-5xl items-center gap-12 md:grid-cols-[1fr_auto]">
        <div>
          <LogoCrop part="full" height="190px" />
          <h1 className="mt-6 font-display text-7xl leading-none">Sign in with your phone</h1>
          <ol className="mt-8 grid gap-3 text-2xl text-muted"><li>1. Open <strong className="text-white" data-testid="tv-url">{pair?.verificationUrl ? pair.verificationUrl.replace(/^https?:\/\//, "") : "/activate"}</strong> on your phone or computer, or scan the code.</li><li>2. Sign in and enter the code shown here.</li><li>3. This TV signs in by itself.</li></ol>
          {err && <p role="alert" className="mt-6 text-lg text-bad">{err}</p>}
        </div>
        <div className="grid justify-items-center gap-4 rounded-3xl border border-line bg-surface p-8">
          {status === "pending" && pair ? <>
            {qr && <img src={qr} alt={`QR code that opens the activation page for code ${pair.code}`} className="size-56 rounded-xl bg-white p-2" />}
            <p className="font-display text-7xl tracking-widest" data-testid="tv-code" aria-label={`Your code is ${pair.code.split("").join(" ")}`}>{pair.code}</p>
            <p className="text-lg text-muted" data-testid="tv-ttl" aria-live="off">Expires in {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</p>
            {!REAL_AUTH && <button data-tv onClick={async () => { await api.tvExpire(pair.id); }} className="rounded-lg border border-line px-4 py-2 text-sm text-dim hover:text-white" title="Demo tool">Expire this code now (demo)</button>}
          </> : status === "approved" ? <p className="font-display text-5xl text-ok" role="status">Approved. Signing in…</p>
            : <>
              <p className="font-display text-5xl text-bad" role="alert" data-testid="tv-expired">Code expired</p><p className="max-w-xs text-center text-lg text-muted">For your security codes only last {pair ? Math.round(pair.ttlSec / 60) : 2} minutes. Get a new one to continue.</p>
              <button data-tv onClick={create} className="inline-flex items-center gap-2 rounded-xl bg-amber px-8 py-4 text-2xl font-semibold text-black"><RefreshCw className="size-6" aria-hidden />Get a new code</button></>}
        </div>
      </div>
    </div>
  );
}

type Tab = "home" | "list" | "new";
function TvHome() {
  const { me, profile } = useMe(); const qc = useQueryClient();
  const root = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<Tab>("home");
  const [sel, setSel] = useState<TitleCard | null>(null);
  const [src, setSrc] = useState<PlaybackSource | null>(null);
  const [msg, setMsg] = useState("");
  const [pin, setPin] = useState<{ titleId: string; episodeId?: string } | null>(null);
  const home = useQuery({ queryKey: ["home", me?.activeProfileId], queryFn: api.getHome });
  const wl = useQuery({ queryKey: ["watchlist", profile?.id], queryFn: api.getWatchlist, enabled: tab === "list" && !REAL_AUTH });
  useSpatialNav(root, !!src || !!sel && false);
  useEffect(() => { if (!src) root.current?.querySelector<HTMLElement>("[data-tv]")?.focus(); }, [src, tab, home.isSuccess]);
  const play = useMutation({
    mutationFn: (b: { titleId: string; episodeId?: string }) => api.startPlayback(b),
    onSuccess: (s) => { setSrc(s); setSel(null); setMsg(""); },
    onError: (e, v) => { if ((e as ApiClientError).code === "pin_required") setPin(v); else setMsg(errMsg(e)); },
  });
  useEffect(() => { const k = (e: KeyboardEvent) => { if (!src && (e.key === "Escape" || e.key === "Backspace") && sel && !(e.target as HTMLElement).closest("input,textarea")) setSel(null); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [src, sel]);
  if (src) return <Player source={src} backHref="/tv" tv onExit={() => { setSrc(null); qc.invalidateQueries(); }} onNext={(episodeId) => { setSrc(null); play.mutate({ titleId: src.title.id, episodeId }); }} />;
  const rows = tab === "home" ? (home.data?.rows ?? []).filter((r) => r.items.length) : tab === "new" ? (home.data?.rows ?? []).filter((r) => r.kind === "new" || r.kind === "top10" || r.kind === "upcoming") : [{ id: "list", kind: "continue" as const, title: "My List", items: wl.data?.items ?? [] }];
  const hero = home.data?.hero?.[0];
  return (
    <div ref={root} className="pb-16">
      <header className="flex items-center gap-8 px-12 py-6">
        <span className="flex items-center gap-3"><LogoCrop part="icon" height="56px" /><span className="font-display text-5xl tracking-[0.07em]">IMAXX<span className="ml-2 text-amber">TV</span></span></span>
        <nav aria-label="TV menu" className="flex gap-2">{([["home", "Home"], ["new", "New and Top 10"], ["list", "My List"]] as const).map(([k, l]) => <button key={k} data-tv aria-current={tab === k} onClick={() => setTab(k)} className={`rounded-full px-6 py-2 text-xl ${tab === k ? "bg-white text-black" : "text-muted"}`}>{l}</button>)}</nav>
        <span className="ml-auto flex items-center gap-3 text-lg text-muted"><span className="grid size-9 place-items-center rounded-lg font-display text-black" style={{ background: profile?.color }}>{profile?.name[0]}</span>{profile?.name}{profile?.kids && <span className="rounded bg-ok px-2 text-sm font-bold text-black">KIDS</span>}
          <button data-tv onClick={async () => { await api.logout(); qc.clear(); location.reload(); }} className="rounded-full border border-line px-5 py-2 text-base">Sign out TV</button></span>
      </header>
      {msg && <p role="alert" className="mx-12 mb-4 rounded-lg border border-bad/50 bg-bad/10 p-4 text-lg">{msg}</p>}
      {tab === "home" && hero?.title && (
        <section className="relative mx-12 mb-8 overflow-hidden rounded-3xl" aria-label="Featured">
          <SafeImg src={hero.image || hero.title.backdrop} className="h-[26rem] w-full" /><div className="absolute inset-0 bg-gradient-to-r from-bg via-bg/60 to-transparent" />
          <div className="absolute inset-y-0 left-0 grid max-w-xl content-center gap-3 p-10"><h2 className="font-display text-7xl leading-none">{hero.title.name}</h2><p className="text-xl text-muted">{hero.title.tagline}</p>
            <div className="flex gap-3">{!REAL_AUTH && <button data-tv onClick={() => play.mutate({ titleId: hero.title!.id })} className="inline-flex items-center gap-2 rounded-xl bg-amber px-8 py-3 text-2xl font-semibold text-black"><Play className="size-6 fill-black" aria-hidden />Play</button>}<button data-tv onClick={() => setSel(hero.title!)} className="rounded-xl bg-white/15 px-8 py-3 text-2xl">More info</button></div></div>
        </section>)}
      {REAL_AUTH && tab === "list" ? <p role="status" className="px-12 text-2xl text-muted">My List is coming soon.</p> : home.isLoading || (tab === "list" && wl.isLoading) ? <div className="px-12"><Skeleton className="h-64" /></div> : home.error ? <p className="px-12 text-bad">{errMsg(home.error)}</p> : rows.length === 0 || (tab === "list" && !wl.data?.items.length) ? <p className="px-12 text-2xl text-muted">{tab === "list" ? "Your list is empty. Save titles from the details screen." : "Nothing here yet."}</p> : rows.map((r) => (
        <section key={r.id} aria-label={r.title} className="mb-8"><h2 className="mb-3 px-12 text-3xl font-semibold">{r.title}</h2>
          <ul className="scrollbar-none flex gap-5 overflow-x-auto px-12 py-3">{r.items.map((c) => <li key={c.id} className="shrink-0"><button data-tv onClick={() => setSel(c)} aria-label={c.name} className="relative block w-48 overflow-hidden rounded-xl bg-surface"><SafeImg src={c.poster} className="aspect-[2/3] w-full" />{!!c.progressPct && <span className="absolute inset-x-0 bottom-0 h-1.5 bg-black/60"><span className="block h-full bg-amber" style={{ width: `${c.progressPct}%` }} /></span>}</button></li>)}</ul></section>))}
      {sel && <TvDetail card={sel} onClose={() => setSel(null)} onPlay={(episodeId) => play.mutate({ titleId: sel.id, episodeId })} busy={play.isPending} msg={msg} />}
      <PinDialog open={!!pin} scope="title" title="PIN needed" description="Enter the profile PIN to watch this title." onClose={() => setPin(null)} onVerified={() => { const p = pin!; setPin(null); play.mutate(p); }} />
    </div>
  );
}

function TvDetail({ card, onClose, onPlay, busy, msg }: { card: TitleCard; onClose: () => void; onPlay: (ep?: string) => void; busy: boolean; msg: string }) {
  const q = useQuery({ queryKey: ["title", card.id, "tv"], queryFn: () => api.getTitle(card.id) });
  const qc = useQueryClient(); const ref = useRef<HTMLDivElement>(null);
  const save = useMutation({ mutationFn: (on: boolean) => api.setWatchlist(card.id, on), onSuccess: () => { qc.invalidateQueries({ queryKey: ["title", card.id, "tv"] }); qc.invalidateQueries({ queryKey: ["watchlist"] }); } });
  useEffect(() => { ref.current?.querySelector<HTMLElement>("[data-tv]")?.focus(); }, [q.isSuccess]);
  const d = q.data; const a = d?.access;
  return (
    <div role="dialog" aria-modal="true" aria-label={card.name} className="fixed inset-0 z-40 grid place-items-center bg-black/80 p-8" onKeyDown={(e) => { if (e.key === "Escape" || e.key === "Backspace") onClose(); }}>
      <div ref={ref} className="grid w-full max-w-5xl gap-8 rounded-3xl border border-line bg-surface p-8 md:grid-cols-[16rem_1fr]">
        <SafeImg src={card.poster} className="aspect-[2/3] w-64 rounded-xl" />
        <div className="grid content-start gap-4"><h2 className="font-display text-6xl leading-none">{card.name}</h2>
          <p className="text-lg text-muted">{[card.year || "", card.ageRating === 0 ? "U" : `${card.ageRating}+`, card.genres.join(", ")].filter(Boolean).join(" · ")}</p><p className="max-w-prose text-xl">{d?.title.synopsis ?? card.tagline}</p>
          {q.isLoading ? <Skeleton className="h-14 w-64" /> : REAL_AUTH && d ? (
            <div className="flex flex-wrap items-center gap-3">
              <p role="status" className="rounded-xl border border-white/15 bg-surface-2 p-4 text-lg">Watching is coming soon.</p>
              <button data-tv onClick={onClose} className="rounded-xl bg-white/15 px-6 py-3 text-2xl">Back</button></div>
          ) : a && (
            <div className="flex flex-wrap gap-3">
              {a.allowed ? <button data-tv disabled={busy} onClick={() => onPlay(d!.nextUp?.episodeId)} className="inline-flex items-center gap-2 rounded-xl bg-amber px-8 py-3 text-2xl font-semibold text-black"><Play className="size-6 fill-black" aria-hidden />{d!.progress && d!.progress.positionSec > 10 ? "Resume" : "Play"}{d!.nextUp?.label ? ` ${d!.nextUp.label}` : ""}</button>
                : <p role="status" className="max-w-md rounded-xl border border-white/15 bg-surface-2 p-4 text-lg"><strong>{a.reason}</strong><br />Finish this on your phone or computer: open <strong>/title/{card.id}</strong>.</p>}
              <button data-tv onClick={() => save.mutate(!d!.inWatchlist)} className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-6 py-3 text-2xl">{d!.inWatchlist ? <Check className="size-6" aria-hidden /> : <Plus className="size-6" aria-hidden />}{d!.inWatchlist ? "In My List" : "My List"}</button>
              <button data-tv onClick={onClose} className="rounded-xl px-6 py-3 text-2xl text-muted">Back</button></div>)}
          {q.error && <p className="text-bad">{errMsg(q.error)}</p>}{msg && <p role="alert" className="text-bad">{msg}</p>}
        </div>
      </div>
    </div>
  );
}
