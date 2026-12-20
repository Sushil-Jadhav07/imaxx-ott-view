"use client";
import { useEffect, useState } from "react";
import { Button, Field, Input } from "@/ui";
import type { CodeSent } from "@/api-client/real";
import { errCode, errMsg } from "@/lib/client";

/** Whole seconds left until a timestamp (ms), ticking. */
export function useSecondsLeft(until: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  return Math.max(0, Math.ceil((until - now) / 1000));
}
export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

const at = (seconds?: number) => (seconds ? Date.now() + seconds * 1000 : 0);

/**
 * "Enter the 6-digit code" step: email sign-in, email verification, password reset and account recovery.
 * `sent` holds the server's expiresIn/resendAfter when the endpoint returns them; timers are only shown then.
 */
export function CodeStep({ sent, onSubmit, onResend, submitLabel = "Verify" }: {
  sent?: Partial<CodeSent>; onSubmit: (code: string) => Promise<unknown>; onResend: () => Promise<Partial<CodeSent> | void>; submitLabel?: string;
}) {
  const [code, setCode] = useState(""); const [err, setErr] = useState(""); const [info, setInfo] = useState(""); const [busy, setBusy] = useState(false);
  const [expiry, setExpiry] = useState(() => at(sent?.expiresIn));
  const [cool, setCool] = useState(() => at(sent?.resendAfter ?? 60));
  const left = useSecondsLeft(expiry); const wait = useSecondsLeft(cool);

  const verify = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(""); setInfo(""); setBusy(true);
    try { await onSubmit(code); }
    catch (x) {
      setErr(errMsg(x));
      // These codes cannot be used again: clear the box so a new one is requested.
      if (["OTP_EXPIRED", "OTP_ATTEMPTS_EXCEEDED", "OTP_NOT_REQUESTED"].includes(errCode(x) ?? "")) { setCode(""); setExpiry(0); }
    } finally { setBusy(false); }
  };
  const resend = async () => {
    setErr(""); setInfo("");
    try {
      const next = await onResend();
      setCode(""); setExpiry(at(next?.expiresIn)); setCool(at(next?.resendAfter ?? 60)); setInfo("A new code is on its way.");
    } catch (x) {
      setErr(errMsg(x));
      const retry = (x as { details?: { retryAfter?: number } }).details?.retryAfter;
      if (retry) setCool(at(retry));
    }
  };

  return (
    <form onSubmit={verify} className="grid gap-4" noValidate>
      <Field label="6-digit code" error={err}>{(p) => <Input {...p} inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className="text-center font-mono text-2xl tracking-[0.5em]" />}</Field>
      {expiry > 0 && <p className="text-sm text-muted">{left > 0 ? `Code expires in ${mmss(left)}` : "This code expired. Send a new one."}</p>}
      {info && <p role="status" className="text-sm text-ok">{info}</p>}
      <Button type="submit" size="lg" loading={busy} disabled={code.length !== 6}>{submitLabel}</Button>
      <Button variant="ghost" onClick={resend} disabled={wait > 0}>{wait > 0 ? `Resend code in ${mmss(wait)}` : "Resend code"}</Button>
    </form>
  );
}
