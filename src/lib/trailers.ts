"use client";
/**
 * Trailer lookups for the hero, the hover preview and the title popup.
 * - One request at a time: while one is on its way, a newer ask waits and only the latest waiting one is kept.
 * - A trailer the server says does not exist is remembered and never asked for again.
 * - Links are signed and short-lived, so a found one is reused only until shortly before it expires.
 */
import { api, errCode } from "./client";
import { REAL_AUTH } from "./flags";

export type Trailer = { url: string; poster?: string };
const found = new Map<string, { t: Trailer; at: number }>();
const missing = new Set<string>();
const FRESH_MS = 4 * 60_000;

let busy = false;
let waiting: { id: string; go: () => void } | null = null;
const drain = () => { busy = false; const w = waiting; waiting = null; w?.go(); };

/** Resolves to the trailer, or null when the title has none (or it cannot be had right now). */
export function requestTrailer(id: string): Promise<Trailer | null> {
  if (!REAL_AUTH || missing.has(id)) return Promise.resolve(null);
  const hit = found.get(id);
  if (hit && Date.now() - hit.at < FRESH_MS) return Promise.resolve(hit.t);
  return new Promise((resolve) => {
    const go = () => {
      busy = true;
      Promise.resolve(api.getTrailer(id)).then((t) => {
        if (t) found.set(id, { t, at: Date.now() }); else missing.add(id);
        resolve(t ?? null);
      }, (e) => { if (errCode(e) === "TRAILER_NOT_FOUND") missing.add(id); resolve(null); }).finally(drain);
    };
    // An older waiting ask is dropped: its caller is gone by then (it moved to another card), so it simply never hears back.
    if (busy) waiting = { id, go }; else go();
  });
}

export const knownMissing = (id: string) => missing.has(id);

/** Phones, data saver and reduced motion get no automatic trailers. */
export function autoTrailersAllowed() {
  if (typeof window === "undefined" || !REAL_AUTH) return false;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  if (innerWidth < 768) return false;
  const c = (navigator as unknown as { connection?: { saveData?: boolean } }).connection;
  return !c?.saveData;
}
