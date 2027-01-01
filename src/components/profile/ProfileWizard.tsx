"use client";
/**
 * Add a profile, one question at a time: name, look, who it is for. Same createProfile call and the same PIN rules as the
 * old dialog, sent once at the end; Back keeps every answer. Editing an existing profile stays a single dialog.
 */
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AVATAR_COLORS } from "@/api-client/adapter";
import { LANGUAGES, type ProfileInput } from "@/contracts";
import { api, errCode, errMsg, useMe } from "@/lib/client";
import { REAL_AUTH } from "@/lib/flags";
import { lockPage, unlockPage } from "@/lib/smooth";
import { Input, Notice, Select, Switch, useToast } from "@/ui";
import { Avatar } from "../Avatar";
import { goldBtn } from "../home/parts";
import { PinField, RATING_OPTIONS } from "../real/RealProfileEditor";
import { useLanguages } from "../real/useLanguages";

const MAX_NAME = REAL_AUTH ? 50 : 24;
const STEPS = 3;

export function ProfileWizard({ open, onClose }: { open: boolean; onClose: () => void }) {
  // Portalled out of #app-shell, which goes inert while the wizard is open.
  return open && typeof document !== "undefined" ? createPortal(<Wizard onClose={onClose} />, document.body) : null;
}

function Wizard({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient(); const { toast } = useToast(); const { me } = useMe();
  const hasPin = !!me?.real?.accountHasPin;
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [look, setLook] = useState(0);
  const [kids, setKids] = useState(false);
  const [maxAge, setMaxAge] = useState(18);
  const [language, setLanguage] = useState(REAL_AUTH ? me?.real?.user.language ?? "en" : "English");
  const [locked, setLocked] = useState(false);
  const [pin, setPin] = useState("");
  const [asked, setAsked] = useState(false);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const langs = useLanguages(language);
  const box = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);

  // Modal behaviour: page behind is inert and locked, Escape closes, focus goes in and comes back.
  useEffect(() => {
    opener.current = document.activeElement;
    const shell = document.getElementById("app-shell") as (HTMLElement & { inert: boolean }) | null;
    lockPage(); if (shell) shell.inert = true;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); onClose(); return; }
      if (e.key !== "Tab" || !box.current) return;
      const f = [...box.current.querySelectorAll<HTMLElement>("button:not([disabled]),input:not([disabled]),select,a[href],[tabindex='0']")].filter((x) => x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); unlockPage(); if (shell) shell.inert = false; const o = opener.current as HTMLElement | null; if (o && document.contains(o)) o.focus({ preventScroll: true }); };
  }, [onClose]);
  useEffect(() => { box.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus(); }, [step]);

  // Same rule as the edit dialog: with a parental PIN on the account, a new profile that is not Kids needs it.
  const needPin = REAL_AUTH && (asked || (hasPin && !kids));

  const next = () => {
    setErr("");
    if (step === 0 && !name.trim()) { setErr("Enter a name."); return; }
    setStep((s) => Math.min(STEPS - 1, s + 1));
  };
  const create = async () => {
    setErr("");
    if (!name.trim()) { setStep(0); setErr("Enter a name."); return; }
    if (needPin && pin.length !== 4) { setErr("Enter the 4-digit parental PIN."); return; }
    const color = AVATAR_COLORS[look];
    const body: Partial<ProfileInput> = REAL_AUTH
      ? { name: name.trim(), color, kids, maxAge, language, pinLocked: locked || undefined, ...(needPin ? { pin } : {}) }
      : { name: name.trim(), color, kids, maxAge, language, pin: pin || undefined, pinLocked: locked, dailyLimitMin: null, blockedTitleIds: [] };
    setBusy(true);
    try { await api.createProfile(body); toast("Profile created"); await qc.invalidateQueries(); onClose(); }
    catch (e) {
      const c = errCode(e);
      if (REAL_AUTH ? c === "PIN_REQUIRED" : c === "pin_required") setAsked(true);
      if (c === "PIN_INVALID") setPin("");
      setErr(errMsg(e));
    } finally { setBusy(false); }
  };

  const titles = ["What should we call this profile?", "Pick a look", "Who is this for?"];
  const primary = `${goldBtn} h-12 min-w-36 px-8 text-[15px]`;
  return (
    <div ref={box} role="dialog" aria-modal="true" aria-labelledby="pw-title" data-testid="profile-wizard" className="fixed inset-0 z-[90] flex flex-col overflow-y-auto bg-black animate-[imaxx-fade_260ms_var(--ease-main)_both]" data-lenis-prevent>
      <div role="progressbar" aria-label="Progress" aria-valuemin={1} aria-valuemax={STEPS} aria-valuenow={step + 1} aria-valuetext={`Step ${step + 1} of ${STEPS}`} className="h-1 w-full shrink-0 bg-white/10">
        <span className="block h-full bg-amber transition-[width] duration-300 ease-[var(--ease-main)]" style={{ width: `${((step + 1) / STEPS) * 100}%` }} />
      </div>
      <div className="flex items-center justify-between px-4 pt-5 sm:px-8">
        {step > 0 ? <button type="button" onClick={() => { setErr(""); setStep(step - 1); }} aria-label="Back" className="grid size-11 place-items-center rounded-full transition-colors duration-150 hover:bg-white/10"><ArrowLeft className="size-6" aria-hidden /></button> : <span className="size-11" />}
        <p className="text-sm text-muted">Step {step + 1} of {STEPS}</p>
        <button type="button" onClick={onClose} aria-label="Close" className="grid size-11 place-items-center rounded-full transition-colors duration-150 hover:bg-white/10"><X className="size-6" aria-hidden /></button>
      </div>
      <div className="mx-auto flex w-full max-w-[560px] flex-1 flex-col justify-center px-5 py-8">
        <div key={step} className="animate-[imaxx-fade_260ms_var(--ease-main)_both]">
          <h1 id="pw-title" className="text-center text-[30px] font-bold leading-tight tracking-[-1px] sm:text-[36px]">{titles[step]}</h1>
          <form onSubmit={(e) => { e.preventDefault(); if (step < STEPS - 1) next(); else void create(); }} noValidate className="mt-8 grid gap-5">
            {step === 0 && (
              <div className="grid justify-items-center gap-5">
                <Avatar avatarKey={`avatar_${String(look + 1).padStart(2, "0")}`} name={name} className="size-24" />
                <div className="w-full">
                  <label htmlFor="pw-name" className="sr-only">Profile name</label>
                  <Input id="pw-name" data-autofocus data-testid="wizard-name" value={name} maxLength={MAX_NAME} onChange={(e) => setName(e.target.value)} placeholder="Profile name" autoComplete="off" className="h-14 text-center text-lg" />
                  <p className="mt-1.5 text-right text-xs text-muted" aria-live="polite">{name.length}/{MAX_NAME}</p>
                </div>
              </div>
            )}
            {step === 1 && (
              <div className="grid justify-items-center gap-6">
                <Avatar avatarKey={`avatar_${String(look + 1).padStart(2, "0")}`} name={name} className="size-28" />
                <div role="group" aria-label="Avatar" className="grid grid-cols-4 gap-3 sm:grid-cols-6">
                  {AVATAR_COLORS.map((_, i) => (
                    <button key={i} type="button" data-autofocus={i === look ? "" : undefined} aria-label={`Avatar ${i + 1}`} aria-pressed={look === i} onClick={() => setLook(i)}
                      className={`rounded-full p-0.5 outline-offset-4 transition-transform duration-150 hover:scale-105 ${look === i ? "ring-2 ring-white" : "ring-1 ring-transparent"}`}><Avatar avatarKey={`avatar_${String(i + 1).padStart(2, "0")}`} className="size-14" /></button>
                  ))}
                </div>
              </div>
            )}
            {step === 2 && (
              <div className="grid gap-5">
                <Switch checked={kids} onChange={(v) => { setKids(v); if (v) { setMaxAge(7); setLocked(false); } }} label="Kids profile" description={REAL_AUTH ? "Only age-appropriate kids titles." : "Child-friendly home. Only age-appropriate kids titles, no reviews or purchases."} />
                <div className="grid gap-1.5"><label htmlFor="pw-age" className="text-[13px] font-medium text-muted">Allowed age rating</label>
                  <Select id="pw-age" value={String(maxAge)} onChange={(v) => setMaxAge(Number(v))} options={RATING_OPTIONS.filter(([a]) => !kids || a <= (REAL_AUTH ? 13 : 12)).map(([a, label]) => ({ value: String(a), label }))} />
                </div>
                <div className="grid gap-1.5"><label htmlFor="pw-lang" className="text-[13px] font-medium text-muted">Language</label>
                  <Select id="pw-lang" value={language} onChange={setLanguage} options={REAL_AUTH ? langs.options : [...LANGUAGES]} />
                </div>
                {!kids && <Switch checked={locked} disabled={REAL_AUTH && !hasPin && !locked} onChange={setLocked} label={REAL_AUTH ? "Require the parental PIN to open this profile" : "Require PIN to open this profile"} description={REAL_AUTH && !hasPin ? "Set a parental PIN first." : undefined} />}
                {REAL_AUTH && !kids && !hasPin && <p className="-mt-3 text-xs"><Link href="/account/parental" onClick={onClose} className="text-amber underline">Set a parental PIN</Link></p>}
                {needPin && <PinField value={pin} onChange={setPin} label="Parental PIN" />}
                {!REAL_AUTH && <div className="grid gap-1.5"><label htmlFor="pw-pin" className="text-[13px] font-medium text-muted">PIN (optional)</label><Input id="pw-pin" inputMode="numeric" maxLength={4} autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} /><p className="text-xs text-dim">4 digits. Protects the profile, restricted titles and purchases.</p></div>}
              </div>
            )}
            {err && <Notice tone="bad">{err}</Notice>}
            <div className="mt-2 flex justify-center gap-3">
              {step < STEPS - 1
                ? <button type="submit" className={primary} data-testid="wizard-next">Continue</button>
                : <button type="submit" disabled={busy} className={primary} data-testid="wizard-create">{busy ? "Creating…" : "Create profile"}</button>}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
