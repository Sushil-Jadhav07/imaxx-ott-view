"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { LoginInput, SignupInput } from "@/contracts";
import type { OtpChallenge } from "@/api-client";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button, Field, Input, Notice } from "@/ui";
import { api, errMsg } from "@/lib/client";

type Mode = "login" | "signup" | "recover";
const DEMO_LOGINS = [
  ["family@imaxx.demo", "Premium family: Adult, PIN-locked and Kids profiles"], ["basic@imaxx.demo", "Basic plan: 1 screen, another device is streaming"],
  ["new@imaxx.demo", "No plan: try subscribe, rent, buy"], ["limit@imaxx.demo", "Basic plan at its device limit"],
];

function Shell({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto grid min-h-[75dvh] w-full max-w-md content-center px-4 py-10">
      <h1 className="font-display text-5xl">{title}</h1>
      {sub && <p className="mt-1 text-muted">{sub}</p>}
      <div className="mt-6 grid gap-4">{children}</div>
    </div>
  );
}

export function AuthFlow({ mode }: { mode: Mode }) {
  const router = useRouter();
  const sp = useSearchParams();
  const qc = useQueryClient();
  const next = sp.get("next") && sp.get("next")!.startsWith("/") ? sp.get("next")! : "/";
  const [challenge, setChallenge] = useState<OtpChallenge | null>(null);
  const [stage, setStage] = useState<"form" | "otp" | "reset" | "done">("form");
  const [error, setError] = useState("");

  const finish = async () => {
    await qc.invalidateQueries({ queryKey: ["me"] });
    const me = await api.getMe();
    router.replace(me.signedIn && !me.activeProfileId ? `/profiles?next=${encodeURIComponent(next)}` : next);
    router.refresh();
  };
  const google = async () => { setError(""); try { await api.googleDemo(); await finish(); } catch (e) { setError(errMsg(e)); } };

  if (stage === "otp" && challenge) return <Shell title="Check your email" sub={`We sent a 6-digit code to ${challenge.email}.`}><OtpStep challenge={challenge} setChallenge={setChallenge} onVerified={(n) => (n === "reset" ? setStage("reset") : finish())} /></Shell>;
  if (stage === "reset" && challenge) return <Shell title="Set a new password"><ResetStep challengeId={challenge.challengeId} onDone={() => setStage("done")} /></Shell>;
  if (stage === "done") return <Shell title="Password updated" sub="You can log in with your new password now."><Link href="/login" className="inline-flex h-10 items-center justify-center rounded-md bg-amber px-4 font-semibold text-black">Go to log in</Link></Shell>;

  return (
    <Shell title={mode === "login" ? "Log in" : mode === "signup" ? "Create your account" : "Recover your account"} sub={mode === "recover" ? "We will email a one-time code to confirm it is you." : undefined}>
      {mode === "login" && <LoginForm onChallenge={(c) => { setChallenge(c); setStage("otp"); }} setError={setError} />}
      {mode === "signup" && <SignupForm initialRef={sp.get("ref") ?? ""} onChallenge={(c) => { setChallenge(c); setStage("otp"); }} setError={setError} />}
      {mode === "recover" && <RecoverForm onChallenge={(c) => { setChallenge(c); setStage("otp"); }} setError={setError} />}
      {error && <Notice tone="bad">{error}</Notice>}
      {mode !== "recover" && (
        <>
          <div className="flex items-center gap-3 text-xs text-dim"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>
          <Button variant="secondary" size="lg" onClick={google}><GoogleMark />Continue with Google (demo)</Button>
          <p className="-mt-2 text-center text-xs text-dim">Simulated: no Google account or consent screen is used.</p>
        </>
      )}
      <p className="text-center text-sm text-muted">
        {mode === "login" && <>New here? <Link href={`/signup?next=${encodeURIComponent(next)}`} className="text-amber hover:underline">Create an account</Link> · <Link href="/recover" className="text-amber hover:underline">Forgot password?</Link></>}
        {mode === "signup" && <>Already a member? <Link href={`/login?next=${encodeURIComponent(next)}`} className="text-amber hover:underline">Log in</Link></>}
        {mode === "recover" && <Link href="/login" className="text-amber hover:underline">Back to log in</Link>}
      </p>
      {mode === "login" && <DemoLogins />}
    </Shell>
  );
}

const GoogleMark = () => <svg viewBox="0 0 24 24" className="size-4" aria-hidden><path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.4-1.7 4-5.5 4a6 6 0 1 1 0-12c1.9 0 3.2.8 3.9 1.5l2.7-2.6C16.9 3.4 14.7 2.4 12 2.4a9.6 9.6 0 1 0 0 19.2c5.5 0 9.2-3.9 9.2-9.3 0-.6-.1-1.1-.2-1.6z" /></svg>;

function LoginForm({ onChallenge, setError }: { onChallenge: (c: OtpChallenge) => void; setError: (s: string) => void }) {
  const { register, handleSubmit, setValue, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(LoginInput) });
  useEffect(() => { (window as any).__fillLogin = (email: string) => { setValue("email", email); setValue("password", "demo1234"); }; }, [setValue]);
  return (
    <form className="grid gap-4" noValidate onSubmit={handleSubmit(async (v) => { setError(""); try { onChallenge(await api.login(v)); } catch (e) { setError(errMsg(e)); } })}>
      <Field label="Email" error={errors.email?.message}>{(p) => <Input {...p} type="email" autoComplete="email" {...register("email")} />}</Field>
      <Field label="Password" error={errors.password?.message}>{(p) => <Input {...p} type="password" autoComplete="current-password" {...register("password")} />}</Field>
      <Button type="submit" size="lg" loading={isSubmitting}>Continue</Button>
    </form>
  );
}
function SignupForm({ onChallenge, setError, initialRef }: { onChallenge: (c: OtpChallenge) => void; setError: (s: string) => void; initialRef: string }) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(SignupInput), defaultValues: { referralCode: initialRef } });
  return (
    <form className="grid gap-4" noValidate onSubmit={handleSubmit(async (v) => { setError(""); try { onChallenge(await api.signup(v)); } catch (e) { setError(errMsg(e)); } })}>
      <Field label="Full name" error={errors.name?.message}>{(p) => <Input {...p} autoComplete="name" {...register("name")} />}</Field>
      <Field label="Email" error={errors.email?.message}>{(p) => <Input {...p} type="email" autoComplete="email" {...register("email")} />}</Field>
      <Field label="Password" hint="At least 8 characters" error={errors.password?.message}>{(p) => <Input {...p} type="password" autoComplete="new-password" {...register("password")} />}</Field>
      <Field label="Referral code (optional)" hint="Try AARAV100 to see the referral flow" error={errors.referralCode?.message}>{(p) => <Input {...p} autoCapitalize="characters" {...register("referralCode")} />}</Field>
      <Button type="submit" size="lg" loading={isSubmitting}>Create account</Button>
    </form>
  );
}
function RecoverForm({ onChallenge, setError }: { onChallenge: (c: OtpChallenge) => void; setError: (s: string) => void }) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(z.object({ email: z.string().email("Enter a valid email address") })) });
  return (
    <form className="grid gap-4" noValidate onSubmit={handleSubmit(async (v) => { setError(""); try { onChallenge(await api.recover(v.email)); } catch (e) { setError(errMsg(e)); } })}>
      <Field label="Email" error={errors.email?.message}>{(p) => <Input {...p} type="email" {...register("email")} />}</Field>
      <Button type="submit" size="lg" loading={isSubmitting}>Send code</Button>
    </form>
  );
}

function OtpStep({ challenge, setChallenge, onVerified }: { challenge: OtpChallenge; setChallenge: (c: OtpChallenge) => void; onVerified: (n: "home" | "reset") => void }) {
  const [code, setCode] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(challenge.expiresInSec); const [cool, setCool] = useState(20);
  useEffect(() => { setLeft(challenge.expiresInSec); setCool(20); setCode(""); setErr(""); }, [challenge.challengeId, challenge.expiresInSec]);
  useEffect(() => { const t = setInterval(() => { setLeft((l) => Math.max(0, l - 1)); setCool((c) => Math.max(0, c - 1)); }, 1000); return () => clearInterval(t); }, []);
  const verify = async (e: React.FormEvent) => { e.preventDefault(); setErr(""); setBusy(true); try { const r = await api.verifyOtp({ challengeId: challenge.challengeId, code }); onVerified(r.next); } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); } };
  const resend = async () => { setErr(""); try { setChallenge(await api.resendOtp(challenge.challengeId)); } catch (x) { setErr(errMsg(x)); } };
  return (
    <form onSubmit={verify} className="grid gap-4">
      {challenge.demoCode && <Notice tone="warn" title="Demo: no email is sent"><span className="block">Your code is <strong className="font-mono text-lg tracking-widest text-amber" data-testid="demo-otp">{challenge.demoCode}</strong></span></Notice>}
      <Field label="6-digit code" error={err}>{(p) => <Input {...p} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className="text-center font-mono text-2xl tracking-[0.5em]" />}</Field>
      <p className="text-sm text-muted" aria-live="polite">{left > 0 ? `Code expires in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : "This code expired. Send a new one."}</p>
      <Button type="submit" size="lg" loading={busy} disabled={code.length !== 6}>Verify</Button>
      <Button variant="ghost" onClick={resend} disabled={cool > 0}>{cool > 0 ? `Resend code in ${cool}s` : "Resend code"}</Button>
    </form>
  );
}
function ResetStep({ challengeId, onDone }: { challengeId: string; onDone: () => void }) {
  const [pw, setPw] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  return (
    <form className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setErr(""); try { await api.resetPassword({ challengeId, password: pw }); onDone(); } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); } }}>
      <Field label="New password" hint="At least 8 characters" error={err}>{(p) => <Input {...p} type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />}</Field>
      <Button type="submit" size="lg" loading={busy}>Save password</Button>
    </form>
  );
}

function DemoLogins() {
  return (
    <section aria-labelledby="demo-logins" className="rounded-xl border border-amber/30 bg-amber/5 p-4">
      <h2 id="demo-logins" className="text-sm font-semibold text-amber">Demo sign-ins (password: demo1234)</h2>
      <ul className="mt-2 grid gap-1.5">
        {DEMO_LOGINS.map(([email, note]) => (
          <li key={email}><button type="button" onClick={() => (window as any).__fillLogin?.(email)} className="w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-white/8"><span className="font-mono text-[13px]">{email}</span><span className="block text-xs text-muted">{note}</span></button></li>
        ))}
      </ul>
    </section>
  );
}
