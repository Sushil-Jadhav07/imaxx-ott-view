/**
 * One place that knows about Lenis (smooth scrolling for desktop mouse users). Popups call lockPage()/unlockPage() so the page
 * behind them stops moving; the back-to-top button asks scrollTop() so it works with or without Lenis.
 */
type Smooth = { stop(): void; start(): void; scrollTo(t: number, o?: { immediate?: boolean; duration?: number }): void; destroy(): void };
let lenis: Smooth | null = null;
let locks = 0;

export const setLenis = (l: Smooth | null) => { lenis = l; if (l && locks > 0) l.stop(); };
export const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export function lockPage() {
  if (++locks === 1) { lenis?.stop(); document.documentElement.dataset.locked = "true"; }
}
export function unlockPage() {
  if (locks > 0 && --locks === 0) { lenis?.start(); delete document.documentElement.dataset.locked; }
}
export function scrollTop() {
  if (lenis) lenis.scrollTo(0, { duration: 0.9 });
  else window.scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" });
}
