"use client";
import { useEffect, useState } from "react";
import { Button, Dialog, Input } from "@/ui";
import { api, errMsg } from "@/lib/client";

export type PinScope = "profile" | "title" | "purchase";
/** 4-digit PIN prompt. DEMO: PINs are stored in the demo DB; Meera's PIN is 1234. */
export function PinDialog({ open, scope, profileId, title, description, onClose, onVerified }: { open: boolean; scope: PinScope; profileId?: string; title?: string; description?: string; onClose: () => void; onVerified: () => void }) {
  const [pin, setPin] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setPin(""); setErr(""); } }, [open]);
  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault(); setErr("");
    if (!/^\d{4}$/.test(pin)) { setErr("Enter the 4-digit PIN."); return; }
    setBusy(true);
    try { await api.verifyPin({ scope, pin, profileId }); onVerified(); } catch (x) { setErr(errMsg(x)); setPin(""); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onClose={onClose} title={title ?? "Enter PIN"} description={description ?? "Ask the account owner for the PIN."}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={() => submit()}>Unlock</Button></>}>
      <form onSubmit={submit} className="grid gap-2">
        <label htmlFor="pin-input" className="text-[13px] font-medium text-muted">4-digit PIN</label>
        <Input id="pin-input" inputMode="numeric" autoComplete="off" maxLength={4} type="password" autoFocus value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} aria-invalid={!!err} aria-describedby="pin-err" className="text-center text-2xl tracking-[0.6em]" />
        <p id="pin-err" role="alert" className="min-h-5 text-sm text-bad">{err}</p>
        <button type="submit" className="sr-only">Unlock</button>
      </form>
    </Dialog>
  );
}
