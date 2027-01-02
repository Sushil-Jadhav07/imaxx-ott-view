import type { HTMLAttributes, ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, Loader2 } from "lucide-react";
import { cn } from "./cn";

export function Skeleton({ className, ...p }: HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden className={cn("animate-pulse rounded-md bg-surface-3/70", className)} {...p} />;
}
export const Spinner = ({ className }: { className?: string }) => <Loader2 role="status" aria-label="Loading" className={cn("size-5 animate-spin text-muted", className)} />;

export function EmptyState({ icon, title, children, action, className = "" }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={`grid place-content-center justify-items-center gap-3 rounded-xl border border-dashed border-white/15 bg-surface px-6 py-12 text-center ${className}`}>
      {icon && <div className="text-dim">{icon}</div>}
      <h3 className="text-base font-semibold">{title}</h3>
      {children && <p className="max-w-md text-sm text-muted">{children}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ title = "Something went wrong", message, onRetry }: { title?: string; message?: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="grid place-items-center gap-2 rounded-xl border border-bad/30 bg-bad/8 px-6 py-10 text-center">
      <AlertTriangle className="size-6 text-bad" aria-hidden />
      <h3 className="font-semibold">{title}</h3>
      {message && <p className="max-w-md text-sm text-muted">{message}</p>}
      {onRetry && <button onClick={onRetry} className="mt-1 rounded-md border border-line px-3 py-1.5 text-sm hover:bg-white/8">Try again</button>}
    </div>
  );
}

const tones = { info: ["border-info/30 bg-info/8", Info, "text-info"], ok: ["border-ok/30 bg-ok/8", CheckCircle2, "text-ok"], warn: ["border-warn/35 bg-warn/8", AlertTriangle, "text-warn"], bad: ["border-bad/35 bg-bad/8", AlertTriangle, "text-bad"] } as const;
/** Inline notice. Use tone="warn" + label "Demo" for simulated behaviour. */
export function Notice({ tone = "info", title, children, className }: { tone?: keyof typeof tones; title?: string; children?: ReactNode; className?: string }) {
  const [box, Icon, color] = tones[tone];
  return (
    <div role={tone === "bad" ? "alert" : "status"} className={cn("flex gap-3 rounded-lg border p-3 text-sm", box, className)}>
      <Icon className={cn("mt-0.5 size-4 shrink-0", color)} aria-hidden />
      <div className="min-w-0">{title && <p className="font-semibold">{title}</p>}{children && <div className="text-muted">{children}</div>}</div>
    </div>
  );
}
