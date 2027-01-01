"use client";
/** Add or edit a profile against the real API. One parental PIN per account guards the sensitive changes. */
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { Button, Dialog, Field, Input, Notice, Select, Switch, useToast } from "@/ui";
import type { Profile, ProfileInput } from "@/contracts";
import { AVATAR_COLORS } from "@/api-client/adapter";
import { api, errCode, errMsg, useMe } from "@/lib/client";
import { ProfileAvatar } from "../Avatar";
import { useLanguages } from "./useLanguages";

export const RATING_OPTIONS: [number, string][] = [[0, "U (all ages)"], [7, "U/A 7+"], [13, "U/A 13+"], [16, "U/A 16+"], [18, "A (18+)"]];

export function PinField({ value, onChange, label = "Parental PIN", error, autoFocus }: { value: string; onChange: (v: string) => void; label?: string; error?: string; autoFocus?: boolean }) {
  return <Field label={label} error={error}>{(p) => <Input {...p} type="password" inputMode="numeric" autoComplete="off" maxLength={4} autoFocus={autoFocus} value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))} className="text-center text-2xl tracking-[0.6em]" />}</Field>;
}

/** The dialog body is mounted fresh each time it opens, so typed values (the PIN too) never linger. */
export function RealProfileEditor({ profile, open, onClose }: { profile?: Profile; open: boolean; onClose: () => void }) {
  return open ? <Editor key={profile?.id ?? "new"} profile={profile} onClose={onClose} /> : null;
}

function Editor({ profile, onClose }: { profile?: Profile; onClose: () => void }) {
  const qc = useQueryClient(); const { toast } = useToast(); const { me } = useMe();
  const hasPin = !!me?.real?.accountHasPin;
  const primary = !!me?.real?.profiles.find((p) => p.id === profile?.id)?.isPrimary;
  const [name, setName] = useState(profile?.name ?? "");
  const [color, setColor] = useState(profile?.color ?? AVATAR_COLORS[0]);
  const [kids, setKids] = useState(profile?.kids ?? false);
  const [maxAge, setMaxAge] = useState(profile?.maxAge ?? 18);
  const [language, setLanguage] = useState(profile?.language ?? me?.real?.user.language ?? "en");
  const [locked, setLocked] = useState(profile?.pinLocked ?? false);
  const [pin, setPin] = useState("");
  const [asked, setAsked] = useState(false); // the server said a PIN is needed
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const langs = useLanguages(language);

  const restrictionChanged = profile ? kids !== profile.kids || maxAge !== profile.maxAge || locked !== profile.pinLocked : !kids;
  const needPin = asked || (hasPin && (deleting || restrictionChanged));

  const run = async (work: () => Promise<unknown>, done: string) => {
    setErr("");
    if (needPin && pin.length !== 4) { setErr("Enter the 4-digit parental PIN."); return; }
    setBusy(true);
    try { await work(); toast(done); await qc.invalidateQueries(); onClose(); }
    catch (e) {
      if (errCode(e) === "PIN_REQUIRED") setAsked(true);
      if (errCode(e) === "PIN_INVALID") setPin("");
      setErr(errMsg(e));
    } finally { setBusy(false); }
  };

  const save = () => {
    if (!name.trim()) { setErr("Enter a name."); return; }
    const all: Partial<ProfileInput> = { name: name.trim(), color, kids, maxAge, language, pinLocked: locked };
    // Editing sends only what changed, so a rename never asks for the PIN.
    const body: Partial<ProfileInput> = profile
      ? Object.fromEntries(Object.entries(all).filter(([k, v]) => v !== profile[k as keyof Profile]))
      : { ...all, pinLocked: locked || undefined };
    if (profile && !Object.keys(body).length) { onClose(); return; }
    if (needPin) body.pin = pin;
    void run(() => (profile ? api.updateProfile(profile.id, body) : api.createProfile(body)), profile ? "Profile saved" : "Profile created");
  };
  const remove = () => void run(() => api.deleteProfile(profile!.id, needPin ? pin : undefined), "Profile deleted");

  if (deleting) return (
    <Dialog open onClose={onClose} title={`Delete ${profile!.name}?`} description="This profile is removed from your account."
      footer={<><Button variant="ghost" onClick={() => { setDeleting(false); setPin(""); setErr(""); }}>Back</Button><Button variant="danger" loading={busy} onClick={remove}>Delete profile</Button></>}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); remove(); }}>
        {needPin && <PinField value={pin} onChange={setPin} autoFocus />}
        {err && <Notice tone="bad">{err}</Notice>}
      </form>
    </Dialog>
  );

  return (
    <Dialog open onClose={onClose} title={profile ? `Edit ${profile.name}` : "Add profile"}
      footer={<>{profile && !primary && <Button variant="danger" onClick={() => { setDeleting(true); setPin(""); setErr(""); }} className="mr-auto">Delete</Button>}<Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={save}>Save</Button></>}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); save(); }} noValidate>
        <Field label="Name">{(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <fieldset><legend className="mb-1.5 text-[13px] font-medium text-muted">Avatar</legend>
          <div className="flex flex-wrap gap-2">{AVATAR_COLORS.map((c, i) => <button type="button" key={c} aria-label={`Avatar ${i + 1}`} aria-pressed={color === c} onClick={() => setColor(c)} className={`rounded-full p-0.5 ${color === c ? "ring-2 ring-white" : "ring-1 ring-transparent"}`}><ProfileAvatar p={{ name: "", color: c }} className="size-9" /></button>)}</div>
        </fieldset>
        <Switch checked={kids} disabled={primary} label="Kids profile" description={primary ? "The main profile cannot be deleted or made a Kids profile." : "Only age-appropriate kids titles."}
          onChange={(v) => { setKids(v); if (v) { setMaxAge(7); setLocked(false); } }} />
        <Field label="Allowed age rating" hint={kids ? "Kids profiles go up to U/A 13+" : undefined}>{(p) => <Select {...p} value={String(maxAge)} onChange={(v) => setMaxAge(Number(v))} options={RATING_OPTIONS.filter(([a]) => !kids || a <= 13).map(([a, label]) => ({ value: String(a), label }))} />}</Field>
        <Field label="Language" hint={langs.error ? "Could not load the language list." : undefined}>{(p) => <Select {...p} value={language} onChange={setLanguage} options={langs.options} />}</Field>
        {!kids && <Switch checked={locked} disabled={!hasPin && !locked} onChange={setLocked} label="Require the parental PIN to open this profile" description={hasPin ? undefined : "Set a parental PIN first."} />}
        {!kids && !hasPin && <p className="-mt-2 text-xs"><Link href="/account/parental" onClick={onClose} className="text-amber underline">Set a parental PIN</Link></p>}
        {needPin && <PinField value={pin} onChange={setPin} />}
        {err && <Notice tone="bad">{err}</Notice>}
      </form>
    </Dialog>
  );
}
