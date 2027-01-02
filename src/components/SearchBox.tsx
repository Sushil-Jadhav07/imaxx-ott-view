"use client";
import { useQuery } from "@tanstack/react-query";
import { Mic, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { api, useMe } from "@/lib/client";

type Rec = { start(): void; stop(): void; onresult: ((e: any) => void) | null; onend: (() => void) | null; onerror: ((e: any) => void) | null; lang: string; interimResults: boolean };

export function SearchBox({ className = "", autoFocus, onDone, initial = "", shortcut }: { className?: string; autoFocus?: boolean; onDone?: () => void; initial?: string; shortcut?: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState(initial);
  const [dq, setDq] = useState(initial);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [listening, setListening] = useState(false);
  const [voiceOk, setVoiceOk] = useState(false);
  const [voiceMsg, setVoiceMsg] = useState("");
  const { profile } = useMe();
  // What this profile searched for before, kept on this device only. The panel opens for typing or for these, never on page load.
  const storeKey = `imaxx.recentSearches.${profile?.id ?? "guest"}`;
  const [recent, setRecent] = useState<string[]>([]);
  const touched = useRef(false);
  useEffect(() => { try { const v = JSON.parse(localStorage.getItem(storeKey) ?? "[]"); setRecent(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 6) : []); } catch { setRecent([]); } }, [storeKey]);
  const remember = (text: string) => { const t = text.trim(); if (!t) return; const next = [t, ...recent.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 6); setRecent(next); try { localStorage.setItem(storeKey, JSON.stringify(next)); } catch {} };
  const forget = () => { setRecent([]); try { localStorage.removeItem(storeKey); } catch {} };
  const id = useId();
  const recRef = useRef<Rec | null>(null);
  const wrap = useRef<HTMLFormElement>(null);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => { setVoiceOk(!!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition)); }, []);
  // "/" jumps to the search field from anywhere on the page, unless you are already typing somewhere.
  useEffect(() => {
    if (!shortcut) return;
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || t?.closest("input,textarea,select,[contenteditable=true]")) return;
      e.preventDefault(); touched.current = true; field.current?.focus();
    };
    document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k);
  }, [shortcut]);
  useEffect(() => { const t = setTimeout(() => setDq(q), 180); return () => clearTimeout(t); }, [q]);
  useEffect(() => { const h = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); }; document.addEventListener("mousedown", h); return () => document.removeEventListener("mousedown", h); }, []);

  const typed = dq.trim().length > 0;
  const sug = useQuery({ queryKey: ["suggest", dq], queryFn: () => api.suggest(dq), enabled: open && typed, staleTime: 30_000 });
  const options: { label: string; sub?: string; href: string }[] = !typed ? recent.map((r) => ({ label: r, sub: "Recent", href: `/search?q=${encodeURIComponent(r)}` })) : [
    ...(sug.data?.titles.map((t) => ({ label: t.name, sub: t.year ? String(t.year) : "Title", href: `/title/${t.id}` })) ?? []),
    ...(sug.data?.people.map((p) => ({ label: p.name, sub: p.role, href: `/search?q=${encodeURIComponent(p.name)}` })) ?? []),
    ...(sug.data?.genres.map((g) => ({ label: g, sub: "Genre or language", href: `/search?q=${encodeURIComponent(g)}` })) ?? []),
  ];
  const go = (href: string, label?: string) => { setOpen(false); if (label && href.startsWith("/search")) remember(label); onDone?.(); router.push(href); };
  const submit = (e: React.FormEvent) => { e.preventDefault(); if (active >= 0 && options[active]) return go(options[active].href, options[active].label); if (q.trim()) { remember(q); go(`/search?q=${encodeURIComponent(q.trim())}`); } };

  const voice = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return;
    if (listening) { recRef.current?.stop(); return; }
    const r: Rec = new SR(); r.lang = "en-IN"; r.interimResults = false; setVoiceMsg("");
    r.onresult = (e) => { const t = e.results[0][0].transcript as string; setQ(t); go(`/search?q=${encodeURIComponent(t)}`); };
    r.onerror = (e) => { setVoiceMsg(e.error === "not-allowed" ? "Microphone blocked. Type your search instead." : "Voice search did not work. Type your search instead."); setListening(false); };
    r.onend = () => setListening(false);
    recRef.current = r; setListening(true); r.start();
  };

  return (
    <form ref={wrap} role="search" onSubmit={submit} className={`relative ${className}`}>
      <div className="flex h-10 items-center gap-2 rounded-full border border-line bg-surface-2 px-3 focus-within:border-white/60">
        <Search className="size-4 shrink-0 text-muted" aria-hidden />
        <input
          ref={field} data-testid="search-input" role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={active >= 0 ? `${id}-o${active}` : undefined}
          aria-label="Search titles, actors, genres, languages" autoFocus={autoFocus} value={q} placeholder="Search titles, actors, genres"
          onChange={(e) => { touched.current = true; setQ(e.target.value); setOpen(true); setActive(-1); }} onPointerDown={() => { touched.current = true; setOpen(true); }} onFocus={() => { if (touched.current) setOpen(true); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); touched.current = true; setOpen(true); setActive((a) => Math.min(options.length - 1, a + 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(-1, a - 1)); }
            if (e.key === "Escape") setOpen(false);
          }}
          className="min-w-0 flex-1 bg-transparent text-sm placeholder:text-dim focus:outline-none" />
        {shortcut && !q && <kbd aria-hidden className="hidden h-6 min-w-6 place-items-center rounded-md border border-white/20 px-1.5 text-xs text-muted sm:grid">/</kbd>}
        {q && <button type="button" aria-label="Clear search" onClick={() => { setQ(""); setActive(-1); }} className="text-muted hover:text-text"><X className="size-4" /></button>}
        {voiceOk && <button type="button" onClick={voice} aria-label={listening ? "Stop voice search" : "Search by voice"} aria-pressed={listening} className={`rounded-full p-1 ${listening ? "bg-amber text-black" : "text-muted hover:text-text"}`}><Mic className="size-4" /></button>}
      </div>
      {voiceMsg && <p role="status" className="absolute left-3 top-12 text-xs text-warn">{voiceMsg}</p>}
      {open && options.length > 0 && (typed || recent.length > 0) && (
        <ul id={`${id}-list`} role="listbox" className="absolute inset-x-0 top-[calc(100%+8px)] z-[60] overflow-hidden rounded-xl border border-white/15 bg-surface-2 p-1.5 shadow-pop">
          {!typed && <li className="flex items-center justify-between px-3 py-1.5 text-xs text-dim" role="presentation"><span>Recent searches</span><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={forget} className="rounded px-1 text-dim hover:text-text">Clear</button></li>}
          {options.map((o, i) => (
            <li key={o.href + o.label} id={`${id}-o${i}`} role="option" aria-selected={i === active}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => go(o.href, o.label)} className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm ${i === active ? "bg-white/10" : "hover:bg-white/6"}`}>
                <span className="truncate">{o.label}</span><span className="shrink-0 text-xs text-dim">{o.sub}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
