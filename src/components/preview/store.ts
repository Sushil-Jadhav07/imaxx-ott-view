"use client";
/**
 * The hover preview: only one exists at a time, for a mouse only. A poster rises at once; the card opens after 500ms over it.
 * Cards call `previewProps(card)`; <PreviewHost/> (mounted once in the site chrome) draws whichever preview is current.
 */
import { useSyncExternalStore } from "react";
import type { TitleCard } from "@/contracts";

export type PreviewState = { card: TitleCard; rect: DOMRect; source: HTMLElement } | null;
let state: PreviewState = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
export const usePreview = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => state, () => null);

export const OPEN_DELAY_MS = 500;
const GRACE_MS = 140;
let openTimer: number | undefined;
let closeTimer: number | undefined;

/** Not while a popup or dialog is open, not without a real mouse. */
const allowed = () => typeof document !== "undefined" && document.documentElement.dataset.locked !== "true" && !document.querySelector("dialog[open]") && matchMedia("(hover: hover) and (pointer: fine)").matches;

export function closePreview() { window.clearTimeout(openTimer); window.clearTimeout(closeTimer); if (state) { state = null; emit(); } }
export const holdPreview = () => window.clearTimeout(closeTimer);
export const releasePreview = () => { window.clearTimeout(closeTimer); closeTimer = window.setTimeout(closePreview, GRACE_MS); };

/** Handlers to spread on the element that wraps a card (the thing whose rectangle the preview grows from). */
export function previewProps(card: TitleCard) {
  return {
    onPointerEnter: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType !== "mouse" || !allowed()) return;
      const el = e.currentTarget;
      window.clearTimeout(closeTimer); window.clearTimeout(openTimer);
      openTimer = window.setTimeout(() => { if (allowed() && el.isConnected) { state = { card, rect: el.getBoundingClientRect(), source: el }; emit(); } }, OPEN_DELAY_MS);
    },
    onPointerLeave: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType !== "mouse") return;
      window.clearTimeout(openTimer); if (state) releasePreview();
    },
  };
}
