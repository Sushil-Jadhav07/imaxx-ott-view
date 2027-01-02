"use client";
/**
 * /pay: pay on the phone for something started on the TV. No sign-in: the code from the TV is the key.
 *   GET /pay/{code}            who it is for (masked), what it is and its price; `choosePlan` means the TV left the plan to the person
 *   POST /pay/{code}/checkout  returns Razorpay options (or nothing to pay)  →  Razorpay window  →  POST /pay/{code}/verify
 * Prices and totals are the server's; nothing here works out an amount.
 */
import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2, CircleAlert, Clock, Loader2, ShieldCheck, Tv } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, buttonClass, ErrorState, Field, Input, Notice, Skeleton } from "@/ui";
import { ApiClientError } from "@/api-client";
import { PERIODS, rupees, toPlanList, type PlanView } from "@/api-client/billing";
import { normalizePayCode, payPageError, PAY_EXPIRED, PAY_USED } from "@/api-client/pay";
import { realApi, type ApiCheckout, type ApiPayInfo } from "@/api-client/real";
import { SafeImg } from "@/components/home/parts";
import { openRazorpay, type RazorpayPaid } from "@/lib/razorpay";

type Phase = "review" | "creating" | "awaiting" | "verifying" | "done" | "pending" | "failed";

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-10 pt-6" data-testid="pay-page">
      <p className="font-display text-3xl text-amber">IMAXX TV</p>
      <div className="mt-6 grid gap-5">{children}</div>
    </div>
  );
}

export function RealPay() {
  const sp = useSearchParams(); const router = useRouter();
  const raw = sp.get("code");
  const code = normalizePayCode(raw);
  if (!raw) return <Shell><CodeForm /></Shell>;
  if (!code) return <Shell><CodeForm initial={raw} error="That code does not look right. It has 8 letters and numbers, like K7QM-3XPA." /></Shell>;
  return <Shell><PayCode key={code} code={code} again={() => router.push("/pay")} /></Shell>;
}

function CodeForm({ initial = "", error = "" }: { initial?: string; error?: string }) {
  const router = useRouter();
  const [v, setV] = useState(initial); const [err, setErr] = useState(error);
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const c = normalizePayCode(v);
    if (!c) { setErr("Enter the 8 letters and numbers shown on your TV, like K7QM-3XPA."); return; }
    router.push(`/pay?code=${encodeURIComponent(c)}`);
  };
  return (
    <form onSubmit={go} className="grid gap-4" data-testid="pay-code-form">
      <div className="grid justify-items-start gap-2"><Tv className="size-8 text-muted" aria-hidden /><h1 className="text-[32px] font-bold leading-tight tracking-[-1px]">Pay for your TV</h1>
        <p className="text-muted">Enter the code shown on your TV.</p></div>
      <Field label="Code from your TV" error={err}>
        {(f) => <Input {...f} value={v} onChange={(e) => { setV(e.target.value); setErr(""); }} placeholder="K7QM-3XPA" autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false}
          inputMode="text" maxLength={14} className="text-center font-mono text-2xl uppercase tracking-widest" data-testid="pay-code-input" autoFocus />}
      </Field>
      <Button size="lg" type="submit" data-testid="pay-code-go">Continue</Button>
    </form>
  );
}

/** Whole seconds left of the code's life: `expiresIn` is counted from the moment the page was answered. */
function useSecondsLeft(expiresIn: number | undefined, answeredAt: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  if (typeof expiresIn !== "number") return undefined;
  return Math.max(0, Math.ceil((answeredAt + expiresIn * 1000 - now) / 1000));
}
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function PayCode({ code, again }: { code: string; again: () => void }) {
  const info = useQuery({ queryKey: ["pay", code], queryFn: () => realApi.payInfo(code), retry: false, refetchOnWindowFocus: false });
  const plans = useQuery({ queryKey: ["plans"], queryFn: async () => toPlanList(await realApi.plans()), enabled: !!info.data?.choosePlan, retry: false });

  const [phase, setPhase] = useState<Phase>("review");
  const [planId, setPlanId] = useState(""); const [autoRenew, setAutoRenew] = useState(true); 
  const [order, setOrder] = useState<ApiCheckout | null>(null); const [err, setErr] = useState(""); const [failReason, setFailReason] = useState("");
  const paid = useRef<RazorpayPaid | null>(null); const verifying = useRef(false); const checks = useRef(0);
  const [finalErr, setFinalErr] = useState<{ message: string; code?: string } | null>(null);
  const left = useSecondsLeft(info.data?.expiresIn, info.dataUpdatedAt);

  const verify = useCallback(async (p: RazorpayPaid, o: ApiCheckout) => {
    if (verifying.current) return;
    verifying.current = true; setPhase("verifying"); setErr("");
    try {
      await realApi.payVerify(code, { paymentId: o.paymentId, razorpayPaymentId: p.razorpay_payment_id, razorpaySignature: p.razorpay_signature, razorpayOrderId: p.razorpay_order_id, razorpaySubscriptionId: p.razorpay_subscription_id });
      setPhase("done");
    } catch (e) {
      const m = payPageError(e);
      if (m.final) { setFinalErr(m); return; }
      if (e instanceof ApiClientError && (e.status === 0 || e.code === "PAYMENT_NOT_COMPLETED" || e.status >= 500)) { setErr(e.code === "PAYMENT_NOT_COMPLETED" ? "Your bank has not confirmed the payment yet." : m.message); setPhase("pending"); }
      else { setErr(m.message); setPhase("failed"); }
    } finally { verifying.current = false; }
  }, [code]);

  // An unconfirmed payment is asked about again a few times. The Razorpay webhook also completes it if this page is closed.
  useEffect(() => {
    if (phase !== "pending" || !order || !paid.current || checks.current >= 6) return;
    const t = setTimeout(() => { checks.current += 1; void verify(paid.current!, order); }, 4000);
    return () => clearTimeout(t);
  }, [phase, order, err, verify]);

  const open = useCallback(async (o: ApiCheckout) => {
    setFailReason(""); setErr("");
    if (!o.checkout) { setErr("The payment window could not be prepared. Nothing was charged. Try again."); setPhase("failed"); return; }
    setPhase("awaiting");
    try {
      await openRazorpay(o.checkout, {
        onPaid: (r) => { paid.current = r; checks.current = 0; void verify(r, o); },
        onDismiss: () => setPhase((p) => (p === "awaiting" ? "review" : p)),
        onFailed: (reason) => setFailReason(reason),
      });
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not open the payment window."); setPhase("failed"); }
  }, [verify]);

  const create = useMutation({
    mutationFn: () => realApi.payCheckout(code, {
      ...(info.data?.choosePlan && planId ? { planId } : {}),
      ...(isPlanKind(info.data) ? { autoRenew } : {}),
    }),
    onMutate: () => { setErr(""); setPhase("creating"); },
    onSuccess: (o) => { setOrder(o); if (o.status === "granted" || !o.checkout) { setPhase("done"); return; } void open(o); },
    onError: (e) => { const m = payPageError(e); if (m.final) { setFinalErr(m); return; } setErr(m.message); setPhase("review"); },
  });

  if (finalErr) return <Final message={finalErr.message} code={finalErr.code} again={again} />;
  if (info.isLoading) return <div aria-busy="true" className="grid gap-4"><Skeleton className="h-10 w-2/3" /><Skeleton className="h-40" /><Skeleton className="h-12" /></div>;
  if (info.error || !info.data) {
    const m = payPageError(info.error);
    if (m.final) return <Final message={m.message} code={m.code} again={again} />;
    return <ErrorState title="This payment could not load" message={m.message} onRetry={() => info.refetch()} />;
  }
  const d = info.data;
  if (d.status === "paid") return <Final message={PAY_USED} code="PAY_CODE_USED" again={again} done />;
  if (phase === "done") return <Done />;
  // Out of time before a payment was started: the TV has to make a new code. A payment already under way is left alone to finish.
  if (left === 0 && (phase === "review" || phase === "failed")) return <Final message={PAY_EXPIRED} code="PAY_CODE_INVALID" again={again} />;

  const who = d.account.email ?? d.account.phone ?? "your account";
  const effCoupon = d.couponCode; // set by the TV; the server applies it, so it is not sent again
  const chosen = plans.data?.find((p) => p.id === planId);
  const needPlan = d.choosePlan && !planId;
  const busy = phase === "creating" || phase === "awaiting" || phase === "verifying";

  return (
    <div className="grid gap-5" data-testid="pay-review" data-kind={d.kind}>
      <div><h1 className="text-[32px] font-bold leading-tight tracking-[-1px]">Pay for your TV</h1>
        {left !== undefined && <p className={`mt-1 text-sm ${left <= 60 ? "text-warn" : "text-dim"}`} data-testid="pay-countdown" role="timer" aria-live="off">Code valid for <strong className="tabular-nums">{clock(left)}</strong></p>}
        <p className="mt-1 text-muted">For <strong className="text-text" data-testid="pay-account">{who}</strong>{d.account.name ? ` (${d.account.name})` : ""}. Not you? Close this page.</p></div>

      {d.status === "paying" && phase === "review" && <Notice tone="info" title="A payment was already started for this code">If that was you, wait a moment. If not, you can still continue here; you are told if the code was already paid.</Notice>}

      <Item d={d} chosen={chosen} />

      {d.choosePlan && (
        <fieldset className="grid gap-2" data-testid="pay-plans" disabled={busy}>
          <legend className="mb-1 font-medium">Choose a plan</legend>
          {plans.isLoading && <Skeleton className="h-20" />}
          {plans.error && <ErrorState title="Plans could not load" message={payPageError(plans.error).message} onRetry={() => plans.refetch()} />}
          {plans.data?.map((p) => <PlanOption key={p.id} p={p} on={planId === p.id} pick={() => setPlanId(p.id)} />)}
        </fieldset>
      )}

      {isPlanKind(d) && (
        <label className="flex items-start gap-3 rounded-xl border border-line bg-surface p-4 text-sm">
          <input type="checkbox" checked={autoRenew} onChange={(e) => setAutoRenew(e.target.checked)} className="mt-1 size-4 accent-amber" disabled={busy} data-testid="pay-autorenew" />
          <span><span className="font-medium">Renew automatically (UPI AutoPay or card)</span><span className="block text-muted">{autoRenew ? "Each period is charged for you. Cancel any time in Billing." : "You pay for one period. Pay again before it ends to add another."}</span></span>
        </label>
      )}

      {effCoupon && isPlanKind(d) && <p className="text-sm text-muted" data-testid="pay-coupon">Coupon <strong className="text-text">{effCoupon}</strong> is applied when you pay.</p>}

      {order && phase !== "review" && <Totals o={order} />}
      {failReason && <Notice tone="warn" title="That payment did not go through">{failReason} You can try another method in the payment window.</Notice>}
      {err && <Notice tone={phase === "pending" ? "warn" : "bad"} title={phase === "pending" ? "Waiting for your bank" : phase === "failed" ? "Payment not completed" : "Could not start the payment"}>{err}</Notice>}

      {phase === "pending" && <Status icon={<Clock className="size-5 text-warn" />}>We are checking again. Please keep this page open.</Status>}
      {phase === "verifying" && <Status icon={<Loader2 className="size-5 animate-spin text-amber" />}>Confirming your payment…</Status>}
      {phase === "awaiting" && <Status icon={<Loader2 className="size-5 animate-spin text-amber" />}>Complete the payment in the Razorpay window.</Status>}

      {(phase === "review" || phase === "creating" || phase === "failed") && (
        <Button size="lg" loading={create.isPending} disabled={needPlan || (d.choosePlan && !plans.data)} onClick={() => create.mutate()} data-testid="pay-go">
          <ShieldCheck className="size-5" />{needPlan ? "Choose a plan to continue" : "Continue to payment"}
        </Button>
      )}
      {phase === "pending" && paid.current && order && <Button size="lg" variant="secondary" onClick={() => { checks.current = 0; void verify(paid.current!, order); }}>Check again</Button>}
      {order?.checkout?.key.startsWith("rzp_test_") && <p className="text-center text-xs text-dim">Test mode: no real money is taken.</p>}
    </div>
  );
}

const isPlanKind = (d: ApiPayInfo | undefined) => d?.kind === "subscription" || d?.kind === "change";

function Item({ d, chosen }: { d: ApiPayInfo; chosen?: PlanView }) {
  if (d.title && (d.kind === "rent" || d.kind === "buy")) {
    return (
      <section className="flex gap-4 rounded-xl border border-line bg-surface p-4" aria-label="What you are paying for" data-testid="pay-item">
        {d.title.posterUrl && <SafeImg src={d.title.posterUrl} className="h-24 w-16 shrink-0 rounded" />}
        <div className="min-w-0"><p className="text-sm text-muted">{d.kind === "rent" ? "Rent" : "Buy"}</p><p className="truncate font-semibold">{d.title.title}</p>
          {d.title.price != null && <p className="mt-1 text-lg font-semibold" data-testid="pay-price">{rupees(d.title.price)}</p>}
          {d.kind === "rent" && d.title.rentHours ? <p className="text-sm text-muted">Watch for {d.title.rentHours} hours after you start.</p> : null}</div>
      </section>
    );
  }
  const plan = d.plan;
  return (
    <section className="rounded-xl border border-line bg-surface p-4" aria-label="What you are paying for" data-testid="pay-item">
      <p className="text-sm text-muted">{d.kind === "change" ? "Change plan" : "Subscription"}</p>
      {plan ? <>
        <p className="font-semibold">{plan.name}</p>
        <p className="mt-1 text-lg font-semibold" data-testid="pay-price">{rupees(plan.price)} <span className="text-sm font-normal text-muted">per {PERIODS.find((x) => x.key === plan.period)?.per ?? plan.period}</span></p>
      </> : <p className="font-semibold">{chosen ? chosen.name : "Pick the plan you want below"}</p>}
      {d.kind === "change" && d.currentPlan && <p className="mt-1 text-sm text-muted">You are on {d.currentPlan.name} now.</p>}
    </section>
  );
}

function PlanOption({ p, on, pick }: { p: PlanView; on: boolean; pick: () => void }) {
  return (
    <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${on ? "border-white/60 bg-surface-2" : "border-line bg-surface"}`}>
      <input type="radio" name="plan" checked={on} onChange={pick} className="mt-1 size-4 accent-amber" data-testid="pay-plan" />
      <span className="min-w-0 flex-1"><span className="flex items-baseline justify-between gap-2"><span className="font-semibold">{p.name}</span><span className="font-semibold">{rupees(p.price)}<span className="text-sm font-normal text-muted"> / {p.per}</span></span></span>
        <span className="block text-sm text-muted">Up to {p.quality} · {p.screens} {p.screens === 1 ? "screen" : "screens"}{p.ads ? " · with ads" : ""}</span></span>
    </label>
  );
}

/** The amounts as the server worked them out. */
function Totals({ o }: { o: ApiCheckout }) {
  const b = o.breakdown;
  return (
    <section aria-label="Payment breakdown" className="rounded-xl border border-line bg-surface p-4 text-sm" data-testid="pay-breakdown">
      <dl className="grid gap-2">
        <div className="flex justify-between"><dt className="text-muted">Price</dt><dd>{rupees(b.listPrice)}</dd></div>
        {b.discount > 0 && <div className="flex justify-between text-ok"><dt>Discount</dt><dd>-{rupees(b.discount)}</dd></div>}
        {(o.coinDiscount ?? 0) > 0 && <div className="flex justify-between text-ok"><dt>Paid with coins</dt><dd>-{rupees(o.coinDiscount!)}</dd></div>}
        <div className="flex justify-between border-t border-line-soft pt-2 text-lg font-semibold"><dt>Total today</dt><dd data-testid="pay-total">{rupees(o.amount)}</dd></div>
      </dl>
    </section>
  );
}

function Status({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return <p role="status" className="flex items-center gap-3 rounded-xl border border-line bg-surface p-4 text-sm">{icon}{children}</p>;
}

function Done() {
  return (
    <div className="grid justify-items-center gap-4 pt-10 text-center" data-testid="pay-done">
      <CheckCircle2 className="size-14 text-ok" aria-hidden />
      <h1 className="text-[32px] font-bold leading-tight tracking-[-1px]">Done!</h1>
      <p className="text-lg text-muted">Continue on your TV.</p>
      <p className="text-sm text-dim">You can close this page.</p>
    </div>
  );
}

function Final({ message, code, again, done }: { message: string; code?: string; again: () => void; done?: boolean }) {
  return (
    <div className="grid justify-items-center gap-4 pt-10 text-center" data-testid="pay-final" data-code={code}>
      {done || code === "PAY_CODE_USED" ? <CheckCircle2 className="size-12 text-ok" aria-hidden /> : <CircleAlert className="size-12 text-amber" aria-hidden />}
      <h1 className="text-[32px] font-bold leading-tight tracking-[-1px]" data-testid="pay-final-message">{message}</h1>
      {code === "PAY_CODE_USED" ? <p className="text-muted">Continue on your TV.</p>
        : <div className="flex flex-wrap justify-center gap-3"><Button variant="secondary" onClick={again}>Enter a different code</Button><Link href="/" className={buttonClass("outline")}>Go to IMAXX TV</Link></div>}
    </div>
  );
}

