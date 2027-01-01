"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * Two small facts about where a popup came from: the centre of the title card that was clicked (so the popup can grow out of it), and
 * the last page that was not a title (so a title opened from the player or a payment page can load as a full page instead).
 */
let clicked: { x: number; y: number } | null = null;
let background = "/";
export const takeOrigin = () => { const o = clicked; clicked = null; return o; };
export const backgroundPath = () => background;

export function OriginTracker() {
  const pathname = usePathname();
  useEffect(() => { if (!pathname.startsWith("/title/")) background = pathname; }, [pathname]);
  useEffect(() => {
    const f = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href^="/title/"]') as HTMLElement | null;
      if (!a) return;
      const r = a.getBoundingClientRect(); clicked = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    };
    document.addEventListener("click", f, true);
    return () => document.removeEventListener("click", f, true);
  }, []);
  return null;
}
