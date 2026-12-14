import type { ReactNode } from "react";
import { cn } from "./cn";

const tones = {
  neutral: "bg-white/8 text-muted border-line", amber: "bg-amber/15 text-amber border-amber/35", ok: "bg-ok/12 text-ok border-ok/30",
  warn: "bg-warn/12 text-warn border-warn/30", bad: "bg-bad/12 text-bad border-bad/30", info: "bg-info/12 text-info border-info/30",
} as const;
export type Tone = keyof typeof tones;
export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-semibold leading-none", tones[tone], className)}>{children}</span>;
}
/** Status text to tone mapping used across tables. */
export const statusTone = (s: string): Tone =>
  (({ published: "ok", approved: "ok", active: "ok", succeeded: "ok", live: "bad", resolved: "ok", visible: "ok", valid: "ok", ready: "ok", cleared: "ok", qualified: "ok",
    draft: "neutral", pending: "warn", submitted: "warn", scheduled: "info", open: "warn", processing: "warn", trialing: "info", past_due: "bad", failed: "bad", rejected: "bad", suspended: "bad",
    unpublished: "neutral", hidden: "neutral", refunded: "neutral", cancelled: "neutral", expired: "bad", invalid: "bad", revoked: "bad", ended: "neutral", offline: "neutral", closed: "neutral", disabled: "neutral" }) as Record<string, Tone>)[s] ?? "neutral";
