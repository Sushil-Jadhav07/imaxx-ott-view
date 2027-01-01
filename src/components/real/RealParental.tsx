"use client";
/** /account/parental against the real API: one PIN for the whole account, then the per-profile limits. */
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Field, Input, Notice, Select, Skeleton, useToast, PasswordInput } from "@/ui";
import { realApi, type ApiUser, type PinProof } from "@/api-client/real";
import { errCode, errMsg, useMe } from "@/lib/client";
import { Card, PageHead } from "../account/AccountShell";
import { ProfilesManager } from "../Profiles";
import { PinField } from "./RealProfileEditor";

export function RealParental() {
  const { me } = useMe();
  return (
    <>
      <PageHead title="Parental controls" sub="One 4-digit PIN for the whole account. It guards adult profiles, age ratings, profile locks and deleting profiles." />
      <div className="grid gap-4">
        {me?.real ? <PinCard key={String(me.real.accountHasPin)} hasPin={me.real.accountHasPin} user={me.real.user} /> : <Skeleton className="h-48" />}
        <ProfilesManager parental />
      </div>
    </>
  );
}

type Proof = "currentPin" | "password" | "otp";

function PinCard({ hasPin, user }: { hasPin: boolean; user: ApiUser }) {
  const qc = useQueryClient(); const { toast } = useToast();
  const [action, setAction] = useState<"idle" | "change" | "remove">("idle");
  const [proof, setProof] = useState<Proof>("currentPin");
  const [secret, setSecret] = useState(""); const [pin, setPin] = useState(""); const [again, setAgain] = useState("");
  const [sent, setSent] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");

  const clear = () => { setSecret(""); setPin(""); setAgain(""); setErr(""); setSent(false); };
  const open = (a: typeof action) => { clear(); setProof("currentPin"); setAction(a); };
  const needsNewPin = !hasPin || action === "change";

  const emailCode = async () => {
    setErr(""); setBusy(true);
    try { await realApi.forgotPin(); setSent(true); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr("");
    if (hasPin && !secret) return setErr(proof === "currentPin" ? "Enter your current PIN." : proof === "password" ? "Enter your account password." : "Enter the emailed code.");
    if (needsNewPin && pin.length !== 4) return setErr("The PIN is 4 digits.");
    if (needsNewPin && pin !== again) return setErr("The two PINs do not match.");
    const with_: PinProof = hasPin ? { [proof]: secret } : {};
    setBusy(true);
    try {
      if (action === "remove") { await realApi.removePin(with_); toast("Parental PIN removed"); }
      else { await realApi.setPin({ newPin: pin, ...with_ }); toast(hasPin ? "Parental PIN changed. Every profile is locked again." : "Parental PIN set"); }
      clear(); setAction("idle");
      await qc.invalidateQueries();
    } catch (x) {
      if (["PIN_INVALID", "OTP_INVALID", "INVALID_CURRENT_PASSWORD"].includes(errCode(x) ?? "")) setSecret("");
      setErr(errMsg(x));
    } finally { setBusy(false); }
  };

  if (hasPin && action === "idle") return (
    <Card title="Parental PIN">
      <p className="text-sm text-muted">A PIN is set on this account.</p>
      <div className="mt-3 flex flex-wrap gap-2"><Button variant="secondary" onClick={() => open("change")}>Change PIN</Button><Button variant="danger" onClick={() => open("remove")}>Remove PIN</Button></div>
    </Card>
  );

  const proofs = [{ value: "currentPin", label: "Current PIN" }, ...(user.hasPassword ? [{ value: "password", label: "Account password" }] : []), ...(user.email ? [{ value: "otp", label: "Forgot PIN: email me a code" }] : [])];
  return (
    <Card title={!hasPin ? "Set a parental PIN" : action === "remove" ? "Remove the PIN" : "Change the PIN"}>
      <form className="grid max-w-sm gap-4" onSubmit={submit} noValidate>
        {hasPin && <>
          <Field label="Confirm it is you with">{(p) => <Select {...p} value={proof} onChange={(v) => { setProof(v as Proof); setSecret(""); setErr(""); }} options={proofs} />}</Field>
          {proof === "currentPin" && <PinField label="Current PIN" value={secret} onChange={setSecret} />}
          {proof === "password" && <Field label="Account password">{(p) => <PasswordInput {...p} autoComplete="current-password" value={secret} onChange={(e) => setSecret(e.target.value)} />}</Field>}
          {proof === "otp" && <>
            <Button variant="secondary" loading={busy && !sent} onClick={emailCode}>{sent ? "Send the code again" : `Email a code to ${user.email}`}</Button>
            {sent && <Field label="Code from the email">{(p) => <Input {...p} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={secret} onChange={(e) => setSecret(e.target.value.replace(/\D/g, ""))} />}</Field>}
          </>}
        </>}
        {needsNewPin && <><PinField label="New PIN" value={pin} onChange={setPin} /><PinField label="Repeat new PIN" value={again} onChange={setAgain} /></>}
        {err && <Notice tone="bad">{err}</Notice>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant={action === "remove" ? "danger" : "primary"} loading={busy}>{action === "remove" ? "Remove PIN" : hasPin ? "Save new PIN" : "Set PIN"}</Button>
          {hasPin && <Button variant="ghost" onClick={() => open("idle")}>Cancel</Button>}
        </div>
      </form>
    </Card>
  );
}
