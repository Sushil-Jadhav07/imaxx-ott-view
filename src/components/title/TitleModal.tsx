"use client";
import { X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { lockPage, reducedMotion, unlockPage } from "@/lib/smooth";
import { closePreview } from "../preview/store";
import { TitleView } from "../TitleView";
import { backgroundPath, takeOrigin } from "./origin";

/** Pages where a popup makes no sense underneath (the player, payment, sign-in…): a title opened from one of them loads as a full page instead. */
const FLOW = /^\/(watch|tv|pay|checkout|plans|login|signup|recover|profiles|activate)(\/|$)/;

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * A title as a popup over the page it was opened from (Next's intercepting route). About 990px wide and scrolling inside; the page behind is
 * dimmed, blurred and inert. Closes with X, Escape, a click outside or the browser's Back button, and gives focus back to what opened it.
 * A full-screen sheet on phones.
 */
export function TitleModal({ id }: { id: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const panel = useRef<HTMLDivElement>(null);
  const [closing, setClosing] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const flow = FLOW.test(backgroundPath());

  // Opened from the player or a payment page: load the same URL as a full page.
  useEffect(() => { if (flow) window.location.replace(window.location.href); }, [flow]);

  useLayoutEffect(() => {
    if (flow) return;
    closePreview();
    const opener = document.activeElement as HTMLElement | null;
    const shell = document.getElementById("app-shell");
    lockPage(); if (shell) shell.inert = true;
    panel.current?.focus({ preventScroll: true });
    // Grow slightly out of the card that was clicked (transform and opacity only).
    const el = panel.current; const o = takeOrigin();
    if (el && !reducedMotion()) {
      const r = el.getBoundingClientRect();
      const ox = o ? o.x - r.left : r.width / 2, oy = o ? o.y - r.top : r.height / 2;
      el.style.transformOrigin = `${ox}px ${oy}px`;
      el.animate([{ transform: "scale(0.94)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 260, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
    }
    return () => { unlockPage(); if (shell) shell.inert = false; if (opener && document.contains(opener)) opener.focus({ preventScroll: true }); };
  }, [flow]);

  const close = useCallback(() => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(() => router.back(), reducedMotion() ? 0 : 180);
  }, [closing, router]);

  // A different path (the title's own page, a payment page…) means this popup is no longer the thing on screen.
  const here = useRef(pathname);
  useEffect(() => { here.current = pathname; }, [pathname]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { e.stopPropagation(); close(); return; }
    if (e.key !== "Tab" || !panel.current) return;
    const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null || x === document.activeElement);
    if (!items.length) { e.preventDefault(); panel.current.focus(); return; }
    const first = items[0], last = items[items.length - 1], cur = document.activeElement;
    if (e.shiftKey && (cur === first || cur === panel.current)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && cur === last) { e.preventDefault(); first.focus(); }
  };

  if (flow || typeof document === "undefined") return null;
  // Drawn in a portal on <body>: the route template wraps this slot in an animated element, which would otherwise keep the popup
  // (and its dim and blur) underneath the navigation rail and the bell.
  const closeBtn = "place-items-center rounded-full border border-white/15 bg-surface-3 text-white shadow-[0_6px_20px_rgba(0,0,0,0.5)] transition-colors duration-150 hover:bg-white hover:text-black";
  return createPortal(
    <div className={`fixed inset-0 z-[80] grid place-items-center p-0 sm:p-6 ${closing ? "pointer-events-none" : ""}`} onKeyDown={onKey}
      style={{ opacity: closing ? 0 : 1, transition: `opacity ${closing ? 180 : 0}ms var(--ease-main)` }}>
      <div aria-hidden className="absolute inset-0 animate-[imaxx-fade_260ms_var(--ease-main)_both] bg-black/75 backdrop-blur-md" onPointerDown={close} />
      <div className="relative w-full max-w-[990px]">
        {/* Wide screens: the close button sits beside the popup, so it is never over the text. */}
        <button type="button" onClick={close} aria-label="Close" className={`absolute -right-14 top-0 z-40 hidden size-11 ${closeBtn} min-[1100px]:grid`}><X className="size-5" /></button>
        <div ref={panel} role="dialog" aria-modal="true" aria-label="Title details" tabIndex={-1} data-lenis-prevent data-testid="title-modal" onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 24)}
          className="scrollbar-none relative h-dvh w-full overflow-y-auto overscroll-contain bg-surface outline-none sm:h-auto sm:max-h-[calc(100dvh-3rem)] sm:rounded-xl">
          {/* Narrow screens: a bar along the top that turns solid once the page scrolls under it. */}
          <div className="sticky top-0 z-30 h-0 min-[1100px]:hidden">
            <div className={`flex h-14 items-center justify-end px-3 transition-colors duration-150 ${scrolled ? "bg-surface/95 backdrop-blur" : ""}`}>
              <button type="button" onClick={close} aria-label="Close" className={`grid size-10 ${closeBtn}`}><X className="size-5" /></button>
            </div>
          </div>
          <TitleView id={id} variant="modal" />
        </div>
      </div>
    </div>,
    document.body,
  );
}
