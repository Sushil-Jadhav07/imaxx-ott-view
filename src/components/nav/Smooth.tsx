"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { reducedMotion, setLenis } from "@/lib/smooth";

/** Places where the page must scroll natively: the player, the TV app and the reels feed. */
const NATIVE = (p: string) => p.startsWith("/watch") || p.startsWith("/tv") || p.startsWith("/reels");

/** Lenis smooth scrolling, for a desktop mouse only. Off for touch, reduced motion and the places above. Popups, rails and menus scroll natively. */
export function Smooth() {
  const pathname = usePathname();
  const off = NATIVE(pathname);
  useEffect(() => {
    if (off || reducedMotion() || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let gone = false; let destroy: (() => void) | undefined;
    import("lenis").then(({ default: Lenis }) => {
      if (gone) return;
      const l = new Lenis({ autoRaf: true, lerp: 0.11, wheelMultiplier: 1, prevent: (node) => !!node.closest("[data-lenis-prevent], dialog, [role='dialog'], [role='menu'], [role='listbox']") });
      setLenis(l);
      destroy = () => { setLenis(null); l.destroy(); };
    }).catch(() => {});
    return () => { gone = true; destroy?.(); };
  }, [off]);
  return null;
}
