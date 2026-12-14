"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "./button";
import { Textarea } from "./field";
import { cn } from "./cn";

/** Native <dialog>: focus trap, Escape to close and inert background come from the browser. */
export function Dialog({ open, onClose, title, description, children, footer, className }: { open: boolean; onClose: () => void; title: string; description?: string; children?: ReactNode; footer?: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }} aria-labelledby="dlg-title"
      className={cn("m-auto w-[min(34rem,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] overflow-visible rounded-xl border border-line bg-surface p-0 text-text shadow-pop open:animate-[imaxx-pop_.18s_ease-out]", className)}>
      {open && (
        <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
          <div className="flex items-start justify-between gap-4 border-b border-line-soft p-5 pb-4">
            <div><h2 id="dlg-title" className="text-lg font-semibold">{title}</h2>{description && <p className="mt-1 text-sm text-muted">{description}</p>}</div>
            <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-muted hover:bg-white/8 hover:text-text"><X className="size-5" /></button>
          </div>
          {children && <div className="overflow-y-auto p-5">{children}</div>}
          {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line-soft p-4">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

/** Confirmation with optional required reason. Shows the server error message inline. */
export function ConfirmDialog({ open, onClose, title, description, confirmLabel = "Confirm", danger, requireReason, reasonLabel = "Reason", onConfirm }: {
  open: boolean; onClose: () => void; title: string; description?: string; confirmLabel?: string; danger?: boolean; requireReason?: boolean; reasonLabel?: string; onConfirm: (reason: string) => Promise<unknown> | unknown;
}) {
  const [reason, setReason] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  useEffect(() => { if (open) { setReason(""); setErr(""); setBusy(false); } }, [open]);
  const go = async () => {
    if (requireReason && reason.trim().length < 3) { setErr("Add a short reason (at least 3 characters)."); return; }
    setBusy(true); setErr("");
    try { await onConfirm(reason.trim()); onClose(); } catch (e) { setErr(e instanceof Error ? e.message : "Something went wrong."); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onClose={onClose} title={title} description={description}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant={danger ? "danger" : "primary"} loading={busy} onClick={go}>{confirmLabel}</Button></>}>
      {requireReason && (
        <div className="grid gap-1.5">
          <label htmlFor="dlg-reason" className="text-[13px] font-medium text-muted">{reasonLabel}</label>
          <Textarea id="dlg-reason" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
        </div>
      )}
      {err && <p role="alert" className="mt-3 text-sm text-bad">{err}</p>}
    </Dialog>
  );
}
