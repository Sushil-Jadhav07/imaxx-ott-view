"use client";
import { Check, ChevronDown } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { cn } from "./cn";

export type SelectOption = string | { value: string; label: string; disabled?: boolean };

type Props = {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  id?: string;
  /** Short label shown inside the trigger before the value, e.g. "Genre". */
  prefix?: string;
  placeholder?: string;
  /** "field" matches form inputs, "filter" is the taller pill used for page filters, "compact" fits table rows. */
  variant?: "field" | "filter" | "compact";
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
};

const MAX_H = 288;

/**
 * Dropdown built from divs, not a native <select>, so the open list can be styled like the rest of the app.
 * Follows the ARIA combobox + listbox pattern: focus stays on the trigger, arrows move the highlight,
 * Enter/Space picks, Escape closes, typing jumps to a matching option. The list renders in a fixed layer
 * (inside the surrounding <dialog> when there is one) so scrolling containers never clip it.
 */
export function Select({ value, onChange, options, id, prefix, placeholder = "Select", variant = "field", disabled, className, ...aria }: Props) {
  const uid = useId(); const listId = `${uid}-list`;
  const items = useMemo(() => options.map((o) => (typeof o === "string" ? { value: o, label: o } : o)), [options]);
  const selected = items.findIndex((o) => o.value === value);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [pos, setPos] = useState<CSSProperties | null>(null);
  const [host, setHost] = useState<Element | null>(null);
  const root = useRef<HTMLDivElement>(null); const trigger = useRef<HTMLButtonElement>(null); const panel = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", t: 0 });

  const measure = useCallback(() => {
    const el = trigger.current; if (!el) return;
    const r = el.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - 12; const above = r.top - 12;
    const want = Math.min(MAX_H, items.length * 40 + 12);
    const up = below < want && above > below;
    const width = Math.max(r.width, 176);
    setPos({ position: "fixed", left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)), width, maxHeight: Math.max(120, Math.min(MAX_H, up ? above : below)), ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }) });
  }, [items.length]);

  const openMenu = () => { if (disabled) return; setHost(trigger.current?.closest("dialog") ?? document.body); setActive(selected >= 0 ? selected : items.findIndex((o) => !o.disabled)); setOpen(true); };
  const close = useCallback(() => setOpen(false), []);
  const choose = (i: number) => { const o = items[i]; if (!o || o.disabled) return; if (o.value !== value) onChange(o.value); close(); trigger.current?.focus(); };

  useLayoutEffect(() => { if (open) measure(); }, [open, measure]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { const t = e.target as Node; if (!root.current?.contains(t) && !panel.current?.contains(t)) close(); };
    const move = () => measure();
    document.addEventListener("pointerdown", away); window.addEventListener("resize", move); window.addEventListener("scroll", move, true);
    return () => { document.removeEventListener("pointerdown", away); window.removeEventListener("resize", move); window.removeEventListener("scroll", move, true); };
  }, [open, close, measure]);
  useEffect(() => { if (open && active >= 0) document.getElementById(`${uid}-o${active}`)?.scrollIntoView({ block: "nearest" }); }, [open, active, uid, pos]);

  const step = (from: number, dir: 1 | -1) => { for (let i = from + dir; i >= 0 && i < items.length; i += dir) if (!items[i].disabled) return i; return from; };
  const onKey = (e: React.KeyboardEvent) => {
    if (disabled) return;
    const k = e.key;
    if (!open) { if (k === "ArrowDown" || k === "ArrowUp" || k === "Enter" || k === " ") { e.preventDefault(); openMenu(); } return; }
    if (k === "ArrowDown") { e.preventDefault(); setActive((a) => step(a, 1)); }
    else if (k === "ArrowUp") { e.preventDefault(); setActive((a) => step(a, -1)); }
    else if (k === "Home") { e.preventDefault(); setActive(step(-1, 1)); }
    else if (k === "End") { e.preventDefault(); setActive(step(items.length, -1)); }
    else if (k === "Enter" || k === " ") { e.preventDefault(); choose(active); }
    else if (k === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    else if (k === "Tab") close();
    else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const now = Date.now(); const t = typed.current; t.text = now - t.t > 600 ? k.toLowerCase() : t.text + k.toLowerCase(); t.t = now;
      const from = t.text.length === 1 ? active : active - 1;
      const hit = [...items.keys()].map((n) => (n + from + 1) % items.length).find((n) => !items[n].disabled && items[n].label.toLowerCase().startsWith(t.text));
      if (hit !== undefined) setActive(hit);
    }
  };

  const label = selected >= 0 ? items[selected].label : placeholder;
  return (
    <div ref={root} className={cn("relative min-w-0", variant === "filter" && "sm:w-auto sm:min-w-[10rem]", className)}>
      <button ref={trigger} id={id} type="button" role="combobox" disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined}
        aria-activedescendant={open && active >= 0 ? `${uid}-o${active}` : undefined}
        onClick={() => (open ? close() : openMenu())} onKeyDown={onKey}
        {...aria}
        className={cn(
          "flex w-full min-w-0 items-center gap-1.5 border border-line text-left text-sm text-text transition-colors",
          "hover:border-white/30 focus-visible:border-amber focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/25",
          "disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-bad",
          variant === "filter" ? "h-10 rounded-full border-white/20 bg-transparent px-4 hover:bg-white/[0.06]" : variant === "compact" ? "h-9 rounded-md bg-surface-2 px-2.5" : "h-10 rounded-md bg-surface-2 px-3",
          open && "border-white/70",
        )}>
        {prefix && <span className="shrink-0 text-muted">{prefix}:</span>}
        <span className={cn("min-w-0 flex-1 truncate", variant === "filter" && "font-medium", selected < 0 && "text-dim")}>{label}</span>
        <ChevronDown aria-hidden className={cn("size-4 shrink-0 text-muted transition-transform duration-150", open && "rotate-180 text-white")} />
      </button>
      {open && pos && host && createPortal(
        <div ref={panel} id={listId} role="listbox" tabIndex={-1} aria-label={aria["aria-label"] ?? prefix} onMouseDown={(e) => e.preventDefault()} style={pos}
          className="z-[200] overflow-y-auto overscroll-contain rounded-xl border border-line bg-surface-2 p-1.5 text-text shadow-pop animate-[imaxx-pop_.14s_ease-out]">
          {items.map((o, i) => (
            <div key={o.value} id={`${uid}-o${i}`} role="option" aria-selected={i === selected} aria-disabled={o.disabled || undefined}
              onMouseMove={() => active !== i && !o.disabled && setActive(i)} onClick={() => choose(i)}
              className={cn("flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm", i === active && "bg-white/10", i === selected ? "font-semibold text-white" : "text-text/90", o.disabled && "cursor-not-allowed opacity-40")}>
              <span className="min-w-0 flex-1 truncate">{o.label}</span>
              {i === selected && <Check aria-hidden className="size-4 shrink-0" />}
            </div>
          ))}
        </div>, host)}
    </div>
  );
}
