"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";

/** Minimal menu popover: closes on outside click and Escape, returns focus to the trigger. */
export function Popover({ trigger, children, align = "right", label, className = "" }: { trigger: (p: { open: boolean; toggle: () => void; props: Record<string, unknown> }) => ReactNode; children: (close: () => void) => ReactNode; align?: "left" | "right"; label: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); ref.current?.querySelector("button")?.focus(); } };
    document.addEventListener("mousedown", down); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, [open]);
  return (
    <div ref={ref} className={`relative ${className}`}>
      {trigger({ open, toggle: () => setOpen((o) => !o), props: { "aria-haspopup": "menu", "aria-expanded": open, "aria-label": label } })}
      {open && (
        <div role="menu" className={`absolute top-full z-50 mt-2 min-w-56 rounded-xl border border-line bg-surface p-1.5 shadow-pop animate-[imaxx-pop_.14s_ease-out] ${align === "right" ? "right-0" : "left-0"}`}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}
