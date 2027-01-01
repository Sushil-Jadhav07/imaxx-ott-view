"use client";
/** /login, /signup and /recover against the real IMAXX API (docs/api/USER_API.md, section 2). */
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button, Field, Input, Notice, useToast, PasswordInput } from "@/ui";
import { realApi, type AuthResult, type CodeSent } from "@/api-client/real";
import { api, errCode, errMsg, fmtDate } from "@/lib/client";
import { Shell } from "../AuthShell";
import { GoogleButton } from "./GoogleButton";
import { CodeStep, mmss, useSecondsLeft } from "./parts";

type Mode = "login" | "signup" | "recover";

const email = z.string().trim().toLowerCase().email("Enter a valid email address");
const PHONE = /^(\+91|91|0)?\d{10}$/;
const cleanPhone = (v: string) => v.replace(/[\s-]/g, "");
const password = z.string().min(8, "Use at least 8 characters").regex(/[A-Za-z]/, "Include at least one letter").regex(/\d/, "Include at least one number");

const GOOGLE_ERRORS: Record<string, string> = {
  INVALID_GOOGLE_TOKEN: "Google sign-in did not work. Try again.",
  GOOGLE_EMAIL_UNVERIFIED: "Your Google email is not verified. Verify it with Google, or use an email code.",
  GOOGLE_ACCOUNT_MISMATCH: "This email is linked to a different Google account. Use that account, or log in with an email code.",
  GOOGLE_NOT_CONFIGURED: "Google sign-in is not set up on the server yet. Use email code or password.",
};

/** A same-site path only: "//host" would leave the site. */
const safeNext = (v: string | null) => (v && v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") ? v : "/");

const Tabs = <T extends string>({ label, value, onChange, items }: { label: string; value: T; onChange: (v: T) => void; items: [T, string][] }) => (
  <div role="tablist" aria-label={label} className="grid grid-cols-2 gap-1 rounded-xl border border-white/12 bg-white/[0.04] p-1">
    {items.map(([k, text]) => <button key={k} type="button" role="tab" aria-selected={value === k} onClick={() => onChange(k)} className={`h-10 rounded-lg text-sm font-semibold transition-colors duration-150 ${value === k ? "bg-white/14 text-white" : "text-muted hover:text-text"}`}>{text}</button>)}
  </div>
);
const Linkish = ({ onClick, children }: { onClick: () => void; children: React.ReactNode }) => <button type="button" onClick={onClick} className="text-amber underline">{children}</button>;

export function RealAuthFlow({ mode }: { mode: Mode }) {
  const router = useRouter();
  const sp = useSearchParams();
  const qc = useQueryClient();
  const next = safeNext(sp.get("next"));
  const [recoverTab, setRecoverTab] = useState<"forgot" | "restore">(sp.get("restore") ? "restore" : "forgot");

  /** Signed in: drop anything cached for the previous viewer, then pick a profile if needed. */
  const finish = async (isNewUser?: boolean) => {
    await qc.resetQueries();
    const me = await qc.fetchQuery({ queryKey: ["me"], queryFn: api.getMe, staleTime: 0 });
    router.replace(me.signedIn && (isNewUser || !me.activeProfileId) ? `/profiles?next=${encodeURIComponent(next)}` : next);
    router.refresh();
  };

  if (mode === "signup") return <SignUp next={next} finish={finish} />;
  if (mode === "recover") return (
    <Shell title={recoverTab === "forgot" ? "Forgot password" : "Restore account"} sub={recoverTab === "forgot" ? "We email a code, then you choose a new password." : "For an account waiting to be deleted, or if someone else may have access. Every other device is signed out."}>
      <Tabs label="Recovery type" value={recoverTab} onChange={setRecoverTab} items={[["forgot", "Forgot password"], ["restore", "Restore account"]]} />
      {recoverTab === "forgot" ? <ForgotPassword /> : <RestoreAccount finish={finish} />}
      <p className="text-center text-sm text-muted"><Link href="/login" className="text-amber hover:underline">Back to log in</Link></p>
    </Shell>
  );
  return <LogIn next={next} finish={finish} reason={sp.get("reason")} deleted={sp.get("deleted")} />;
}

type Finish = (isNewUser?: boolean) => Promise<void>;

/* ───────────── log in ───────────── */
function LogIn({ next, finish, reason, deleted }: { next: string; finish: Finish; reason: string | null; deleted: string | null }) {
  const [tab, setTab] = useState<"code" | "password">("code");
  const [pending, setPending] = useState<{ email: string; sent?: Partial<CodeSent>; already?: boolean } | null>(null);
  const [restore, setRestore] = useState<string | null>(null); // email of an account waiting to be deleted
  const [error, setError] = useState("");

  const failed = (e: unknown, who: string) => {
    if (errCode(e) === "ACCOUNT_DELETION_PENDING") { setRestore(who); setError(""); return; }
    setError(errCode(e) === "ACCOUNT_BLOCKED" ? "This account has been blocked by IMAXX TV." : errMsg(e));
  };
  const google = async (idToken: string) => {
    setError("");
    try { const r = await realApi.google(idToken); await finish(r.isNewUser); }
    catch (e) { const known = GOOGLE_ERRORS[errCode(e) ?? ""]; if (known) setError(known); else failed(e, ""); }
  };

  if (restore !== null) return (
    <Shell title="Restore your account" sub="This account is waiting to be deleted. Restore it to sign in again.">
      <RestoreAccount finish={finish} initialEmail={restore} />
      <p className="text-center text-sm"><Linkish onClick={() => { setRestore(null); setPending(null); }}>Back to log in</Linkish></p>
    </Shell>
  );

  if (pending) return (
    <Shell title="Check your email" sub={`We sent a 6-digit code to ${pending.email}.`}>
      {pending.already && <Notice tone="info">A code was sent a moment ago. Use it, or wait to send another.</Notice>}
      <CodeStep sent={pending.sent} onResend={() => realApi.otpResend(pending.email)}
        onSubmit={async (code) => {
          try { const r = await realApi.otpVerify(pending.email, code); await finish(r.isNewUser); }
          catch (e) { if (errCode(e) === "ACCOUNT_DELETION_PENDING") { setRestore(pending.email); return; } throw e; }
        }} />
      <Button variant="ghost" onClick={() => setPending(null)}>Use a different email</Button>
    </Shell>
  );

  return (
    <Shell title="Welcome back to IMAXX TV" sub="Log in to keep watching">
      {deleted && <Notice tone="info" title="Account scheduled for deletion">You are signed out everywhere. To keep the account, restore it before {fmtDate(deleted)} from <Link href="/recover?restore=1" className="text-amber underline">Restore account</Link>.</Notice>}
      {reason && <Notice tone="warn">{reason === "ACCOUNT_BLOCKED" ? "This account has been blocked by IMAXX TV." : "You were signed out. Log in again."}</Notice>}
      <Tabs label="How to log in" value={tab} onChange={(t) => { setTab(t); setError(""); }} items={[["code", "Email code"], ["password", "Password"]]} />
      {tab === "code"
        ? <EmailCodeForm onSent={(p) => { setError(""); setPending(p); }} onError={failed} clear={() => setError("")} />
        : <PasswordForm finish={finish} onError={failed} clear={() => setError("")} />}
      {error && <Notice tone="bad">{error}</Notice>}
      <GoogleButton onToken={google} />
      <p className="text-center text-sm text-muted">New here? <Link href={`/signup?next=${encodeURIComponent(next)}`} className="text-amber hover:underline">Create an account</Link> · <Link href="/recover" className="text-amber hover:underline">Forgot password?</Link></p>
    </Shell>
  );
}

function EmailCodeForm({ onSent, onError, clear }: { onSent: (p: { email: string; sent?: Partial<CodeSent>; already?: boolean }) => void; onError: (e: unknown, email: string) => void; clear: () => void }) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(z.object({ email })) });
  return (
    <form className="grid gap-4" noValidate onSubmit={handleSubmit(async (v) => {
      clear();
      try { onSent({ email: v.email, sent: await realApi.otpSend(v.email) }); }
      catch (e) {
        if (errCode(e) === "OTP_COOLDOWN") onSent({ email: v.email, already: true, sent: { resendAfter: (e as { details?: { retryAfter?: number } }).details?.retryAfter } });
        else onError(e, v.email);
      }
    })}>
      <Field label="Email" hint="New here? We create your account when you enter the code." error={errors.email?.message}>{(p) => <Input {...p} type="email" autoComplete="email" {...register("email")} />}</Field>
      <Button type="submit" size="lg" loading={isSubmitting}>Send code</Button>
    </form>
  );
}

const PasswordLogin = z.object({
  who: z.string().trim().refine((v) => (v.includes("@") ? z.string().email().safeParse(v).success : PHONE.test(cleanPhone(v))), "Enter your email or 10-digit phone number"),
  password: z.string().min(1, "Enter your password"),
});
function PasswordForm({ finish, onError, clear }: { finish: Finish; onError: (e: unknown, email: string) => void; clear: () => void }) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(PasswordLogin) });
  const [lockedUntil, setLockedUntil] = useState(0); const locked = useSecondsLeft(lockedUntil);
  const [wrong, setWrong] = useState(false);
  return (
    <form className="grid gap-4" noValidate onSubmit={handleSubmit(async (v) => {
      clear(); setWrong(false);
      const byEmail = v.who.includes("@");
      try {
        const r = await realApi.passwordLogin(byEmail ? { email: v.who.toLowerCase(), password: v.password } : { phone: cleanPhone(v.who), password: v.password });
        await finish(r.isNewUser);
      } catch (e) {
        const retry = (e as { details?: { retryAfter?: number } }).details?.retryAfter;
        if (errCode(e) === "RATE_LIMITED" && retry) setLockedUntil(Date.now() + retry * 1000);
        if (errCode(e) === "INVALID_CREDENTIALS") setWrong(true);
        onError(e, byEmail ? v.who.toLowerCase() : "");
      }
    })}>
      <Field label="Email or phone number" error={errors.who?.message}>{(p) => <Input {...p} autoComplete="username" {...register("who")} />}</Field>
      <Field label="Password" error={errors.password?.message}>{(p) => <PasswordInput {...p} autoComplete="current-password" {...register("password")} />}</Field>
      <Button type="submit" size="lg" loading={isSubmitting} disabled={locked > 0}>{locked > 0 ? `Try again in ${mmss(locked)}` : "Log in"}</Button>
      {wrong && <p className="text-xs text-muted">Signed up with a code or Google? You may not have a password yet: use Email code.</p>}
    </form>
  );
}

/* ───────────── sign up ───────────── */
const Register = z.object({
  name: z.string().trim().min(2, "Enter your name"),
  email: z.union([z.literal(""), email]),
  phone: z.string().trim().refine((v) => v === "" || PHONE.test(cleanPhone(v)), "Enter a 10-digit phone number"),
  password,
}).refine((v) => v.email || v.phone, { path: ["email"], message: "Enter an email or a phone number" });

function SignUp({ next, finish }: { next: string; finish: Finish }) {
  const [verify, setVerify] = useState<{ email: string; sent: boolean } | null>(null);
  const [error, setError] = useState(""); const [taken, setTaken] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(Register), defaultValues: { name: "", email: "", phone: "", password: "" } });
  const google = async (idToken: string) => {
    setError("");
    try { const r = await realApi.google(idToken); await finish(r.isNewUser); }
    catch (e) { setError(GOOGLE_ERRORS[errCode(e) ?? ""] ?? errMsg(e)); }
  };

  if (verify) return (
    <Shell title="Verify your email" sub={verify.sent ? `Your account is ready. Enter the code we sent to ${verify.email}.` : `Your account is ready. Send a code to ${verify.email} to verify it.`}>
      <CodeStep onResend={() => realApi.emailVerifySend()} onSubmit={async (code) => { await realApi.emailVerify(code); await finish(true); }} />
      <Button variant="ghost" onClick={() => finish(true)}>Do this later</Button>
    </Shell>
  );

  return (
    <Shell title="Create your account" sub="Join IMAXX TV in a minute">
      <form className="grid gap-4" noValidate onSubmit={handleSubmit(async (v) => {
        setError(""); setTaken(false);
        try {
          const r: AuthResult = await realApi.register({ name: v.name, password: v.password, ...(v.email ? { email: v.email } : {}), ...(v.phone ? { phone: cleanPhone(v.phone) } : {}) });
          if (v.email) setVerify({ email: v.email, sent: !!r.emailVerificationSent }); else await finish(true);
        } catch (e) {
          setTaken(["EMAIL_TAKEN", "PHONE_TAKEN"].includes(errCode(e) ?? ""));
          setError(errMsg(e));
        }
      })}>
        <Field label="Full name" error={errors.name?.message}>{(p) => <Input {...p} autoComplete="name" {...register("name")} />}</Field>
        <Field label="Email" hint="Email, phone, or both." error={errors.email?.message}>{(p) => <Input {...p} type="email" autoComplete="email" {...register("email")} />}</Field>
        <Field label="Phone number" hint="10-digit Indian number" error={errors.phone?.message}>{(p) => <Input {...p} type="tel" inputMode="tel" autoComplete="tel" {...register("phone")} />}</Field>
        <Field label="Password" hint="At least 8 characters, with a letter and a number" error={errors.password?.message}>{(p) => <PasswordInput {...p} autoComplete="new-password" {...register("password")} />}</Field>
        <Button type="submit" size="lg" loading={isSubmitting}>Create account</Button>
      </form>
      {error && <Notice tone="bad">{error}{taken && <> <Link href={`/login?next=${encodeURIComponent(next)}`} className="text-amber underline">Log in with email code</Link> instead.</>}</Notice>}
      <GoogleButton onToken={google} />
      <p className="text-center text-sm text-muted">Already a member? <Link href={`/login?next=${encodeURIComponent(next)}`} className="text-amber hover:underline">Log in</Link>. No password needed: an email code signs you up too.</p>
    </Shell>
  );
}

/* ───────────── recovery ───────────── */
const EmailStep = ({ initial = "", label, onSubmit }: { initial?: string; label: string; onSubmit: (email: string) => Promise<void> }) => {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(z.object({ email })), defaultValues: { email: initial } });
  const [error, setError] = useState("");
  return (
    <form className="grid gap-4" noValidate onSubmit={handleSubmit(async (v) => { setError(""); try { await onSubmit(v.email); } catch (e) { setError(errMsg(e)); } })}>
      <Field label="Email" error={errors.email?.message}>{(p) => <Input {...p} type="email" autoComplete="email" {...register("email")} />}</Field>
      <Button type="submit" size="lg" loading={isSubmitting}>{label}</Button>
      {error && <Notice tone="bad">{error}</Notice>}
    </form>
  );
};

function ForgotPassword() {
  const [step, setStep] = useState<{ at: "email" } | { at: "code"; email: string } | { at: "password"; resetToken: string; email: string } | { at: "done" }>({ at: "email" });
  const [pw, setPw] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false); const [restart, setRestart] = useState("");

  if (step.at === "done") return (
    <div className="grid gap-4">
      <Notice tone="ok" title="Password updated">Every device has been signed out. Log in with your new password.</Notice>
      <Link href="/login" className="inline-flex h-10 items-center justify-center rounded-md bg-amber px-4 font-semibold text-black">Go to log in</Link>
    </div>
  );
  if (step.at === "code") return (
    <div className="grid gap-4">
      <p className="text-sm text-muted">If {step.email} has an account, a 6-digit code is on its way.</p>
      <CodeStep onResend={async () => { await realApi.forgotPassword(step.email); }}
        onSubmit={async (code) => { const r = await realApi.verifyResetOtp(step.email, code); setPw(""); setErr(""); setStep({ at: "password", resetToken: r.resetToken, email: step.email }); }} />
      <Button variant="ghost" onClick={() => setStep({ at: "email" })}>Use a different email</Button>
    </div>
  );
  if (step.at === "password") return (
    <form className="grid gap-4" noValidate onSubmit={async (e) => {
      e.preventDefault(); setErr("");
      const ok = password.safeParse(pw);
      if (!ok.success) { setErr(ok.error.issues[0].message); return; }
      setBusy(true);
      try { await realApi.resetPassword(step.resetToken, pw); setStep({ at: "done" }); }
      catch (x) {
        if (errCode(x) === "RESET_TOKEN_INVALID") { setRestart("That took too long. Ask for a new code."); setStep({ at: "email" }); } else setErr(errMsg(x));
      } finally { setBusy(false); }
    }}>
      <Field label="New password" hint="At least 8 characters, with a letter and a number" error={err}>{(p) => <PasswordInput {...p} autoComplete="new-password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} />}</Field>
      <Button type="submit" size="lg" loading={busy}>Save password</Button>
    </form>
  );
  return (
    <div className="grid gap-4">
      {restart && <Notice tone="warn">{restart}</Notice>}
      <EmailStep label="Send code" onSubmit={async (e) => { await realApi.forgotPassword(e); setRestart(""); setStep({ at: "code", email: e }); }} />
      <p className="text-xs text-muted">Password reset works by email only (there is no SMS yet). If your account has an email, you can also <Link href="/login" className="text-amber underline">use an email code</Link> to log in.</p>
    </div>
  );
}

function RestoreAccount({ finish, initialEmail }: { finish: Finish; initialEmail?: string }) {
  const [who, setWho] = useState(""); const { toast } = useToast();
  if (!who) return <EmailStep initial={initialEmail} label="Send code" onSubmit={async (e) => { await realApi.recover(e); setWho(e); }} />;
  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted">If {who} has an account, a 6-digit code is on its way.</p>
      <CodeStep submitLabel="Restore and sign in" onResend={async () => { await realApi.recover(who); }}
        onSubmit={async (code) => { const r = await realApi.recoverVerify(who, code); toast("Account restored"); await finish(r.isNewUser); }} />
      <Button variant="ghost" onClick={() => setWho("")}>Use a different email</Button>
    </div>
  );
}
