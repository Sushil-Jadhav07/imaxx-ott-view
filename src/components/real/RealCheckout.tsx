"use client";
/**
 * Checkout against the real API.
 *   plan    POST /checkout/subscription
 *   change  GET /subscriptions/change/preview, then POST /subscriptions/change
 *   rent    POST /checkout/rent        buy  POST /checkout/buy
 * Each creates a payment and returns the options Razorpay Checkout is opened with. What Razorpay returns goes to POST /checkout/verify.
 * Nothing is granted here: access comes from the server, and the screens re-read /me/entitlements afterwards.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleAlert, Clock, Loader2, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge, Button, buttonClass, ErrorState, Field, Input, Notice, Skeleton } from "@/ui";
import { ApiClientError } from "@/api-client";
import { payError, rupees, toPlanList, type PlanView } from "@/api-client/billing";
import { realApi, type ApiCheckout, type ApiCouponQuote, type ApiPayment, type ApiPlanChange } from "@/api-client/real";
import { api, errMsg, fmtDate } from "@/lib/client";
import { openRazorpay, type RazorpayPaid } from "@/lib/razorpay";
import { RequireAuth } from "../Guard";

type Kind = "plan" | "change" | "rent" | "buy";
type Phase = "review" | "creating" | "awaiting" | "verifying" | "success" | "pending" | "failed" | "cancelled";

export function RealCheckoutPage() { return <RequireAuth><Inner /></RequireAuth>; }

/** Where "Continue" goes: only paths on this site. */
const safeNext = (n: string | null) => (n && n.startsWith("/") && !n.startsWith("//") ? n : "");

function Inner() {
  const sp = useSearchParams(); const qc = useQueryClient();
  const kind = (["plan", "change", "rent", "buy"].includes(sp.get("kind") ?? "") ? sp.get("kind") : "plan") as Kind;
  const target = sp.get("target") ?? ""; const next = safeNext(sp.get("next"));
  const isTitle = kind === "rent" || kind === "buy";

  const [autoRenew, setAutoRenew] = useState(true);
  const [coupon, setCoupon] = useState(""); const [quote, setQuote] = useState<ApiCouponQuote | null>(null); const [couponErr, setCouponErr] = useState("");
  const [useCoins, setUseCoins] = useState(false);
  const [phase, setPhase] = useState<Phase>("review");
  const [order, setOrder] = useState<ApiCheckout | null>(null); const [payment, setPayment] = useState<ApiPayment | null>(null);
  const [err, setErr] = useState(""); const [failReason, setFailReason] = useState("");
  const paid = useRef<RazorpayPaid | null>(null); const verifying = useRef(false); const checks = useRef(0);

  const plans = useQuery({ queryKey: ["plans"], queryFn: async () => toPlanList(await realApi.plans()), enabled: !isTitle });
  const title = useQuery({ queryKey: ["title", target, "checkout"], queryFn: () => api.getTitle(target), enabled: isTitle, retry: false });
  // The coin balance decides whether the toggle is offered at all. How much the coins take off is the server's call, never worked out here.
  const coins = useQuery({ queryKey: ["coins", "balance"], queryFn: () => realApi.coins(1, 1), enabled: kind !== "change", retry: false, staleTime: 30_000 });
  const balance = coins.data?.balance ?? 0;
  const plan: PlanView | undefined = plans.data?.find((p) => p.id === target);
  const change = useQuery({ queryKey: ["plan-change", target, autoRenew], queryFn: () => realApi.planChangePreview(target, autoRenew), enabled: kind === "change" && !!plan && !order, retry: false });

  // ── verify what Razorpay returned. Safe to repeat: the server answers the same for a payment it already confirmed. ──
  const verify = useCallback(async (p: RazorpayPaid, o: ApiCheckout) => {
    if (verifying.current) return; // one verification at a time, so a double click or a late retry never sends twice
    verifying.current = true; setPhase("verifying"); setErr("");
    try {
      const r = await realApi.verifyPayment({ paymentId: o.paymentId, razorpayPaymentId: p.razorpay_payment_id, razorpaySignature: p.razorpay_signature, razorpayOrderId: p.razorpay_order_id, razorpaySubscriptionId: p.razorpay_subscription_id });
      setPayment(r); setPhase("success"); await qc.invalidateQueries();
    } catch (e) {
      const m = payError(e);
      if (e instanceof ApiClientError && (e.status === 0 || e.code === "PAYMENT_NOT_COMPLETED" || e.status >= 500)) { setErr(e.code === "PAYMENT_NOT_COMPLETED" ? "Your bank has not confirmed the payment yet." : m.message); setPhase("pending"); }
      else { setErr(m.message); setPhase("failed"); }
    } finally { verifying.current = false; }
  }, [qc]);

  // While a payment is unconfirmed, ask again a few times. The Razorpay webhook also grants access if this page is closed.
  useEffect(() => {
    if (phase !== "pending" || !order || !paid.current || checks.current >= 6) return;
    const t = setTimeout(() => { checks.current += 1; void verify(paid.current!, order); }, 4000);
    return () => clearTimeout(t);
  }, [phase, order, err, verify]);

  const pay = useCallback(async (o: ApiCheckout) => {
    setFailReason(""); setErr("");
    if (!o.checkout) { setErr("The payment window could not be prepared. Nothing was charged. Try again."); setPhase("failed"); return; }
    setPhase("awaiting");
    try {
      await openRazorpay(o.checkout, {
        onPaid: (r) => { paid.current = r; checks.current = 0; void verify(r, o); },
        onDismiss: () => setPhase((p) => (p === "awaiting" ? "cancelled" : p)),
        onFailed: (reason) => setFailReason(reason),
      });
    } catch (e) { setErr(errMsg(e)); setPhase("failed"); }
  }, [verify]);

  const create = useMutation({
    mutationFn: async () => {
      if (kind === "plan") return realApi.checkoutSubscription({ planId: target, couponCode: quote?.code, autoRenew, ...(useCoins && balance > 0 ? { useCoins: true } : {}) });
      if (kind === "change") return realApi.changePlan({ planId: target, autoRenew });
      const coinsOn = useCoins && balance > 0;
      return kind === "rent" ? realApi.checkoutRent(title.data!.title.id, coinsOn) : realApi.checkoutBuy(title.data!.title.id, coinsOn);
    },
    onMutate: () => { setErr(""); setPhase("creating"); },
    onSuccess: async (o) => {
      setOrder(o);
      if (o.status === "granted") { setPhase("success"); await qc.invalidateQueries(); return; } // nothing to pay (free trial, full discount)
      void pay(o);
    },
    onError: (e) => { setErr(payError(e).message); setPhase("review"); if (e instanceof ApiClientError && ["COUPON_INVALID"].includes(e.code)) { setQuote(null); setCouponErr(payError(e).message); } },
  });

  const applyCoupon = useMutation({
    mutationFn: () => realApi.validateCoupon(coupon.trim(), target),
    onMutate: () => setCouponErr(""),
    onSuccess: (q) => setQuote(q),
    onError: (e) => { setQuote(null); setCouponErr(payError(e).message); },
  });

  if (!target) return <Shell><ErrorState title="Nothing to buy" message="Open a plan or a title and choose how to pay." /><Link href="/plans" className={buttonClass("secondary", "md", "mt-4")}>See plans</Link></Shell>;
  const loading = isTitle ? title.isLoading : plans.isLoading;
  const loadErr = isTitle ? title.error : plans.error;
  if (loading) return <Shell><div className="space-y-4"><Skeleton className="h-10" /><Skeleton className="h-64" /></div></Shell>;
  if (loadErr) return <Shell><ErrorState title="Cannot start checkout" message={errMsg(loadErr)} onRetry={() => (isTitle ? title.refetch() : plans.refetch())} /><Link href={next || "/plans"} className={buttonClass("secondary", "md", "mt-4")}>Go back</Link></Shell>;
  if (!isTitle && !plan) return <Shell><ErrorState title="That plan is not available" message="It may have been withdrawn. Pick another plan." /><Link href="/plans" className={buttonClass("secondary", "md", "mt-4")}>See plans</Link></Shell>;

  const t = title.data?.title;
  const name = isTitle ? (t?.name ?? "") : (plan?.name ?? "");
  const price = isTitle ? (kind === "rent" ? t?.rentPrice : t?.buyPrice) : plan?.price;
  const unavailable = isTitle && price === undefined;
  const back = next || (isTitle ? `/title/${t?.id ?? target}` : "/plans");
  const test = !!order?.checkout?.key.startsWith("rzp_test_");
  const locked = !!order; // coupon and AutoPay cannot change once the payment exists
  const watch = isTitle && t ? (t.type === "series" ? `/title/${t.id}` : `/watch/${t.id}`) : "";

  return (
    <Shell>
      {test && <Notice tone="warn" className="mt-3" title="Razorpay test mode">Use Razorpay&apos;s test card, UPI or netbanking details. No real money moves.</Notice>}

      {phase === "creating" && <Status icon={<Loader2 className="size-10 animate-spin text-amber" />} title="Preparing your payment…" testid="processing">Do not close this page.</Status>}

      {phase === "awaiting" && order && (
        <div className="mt-8 grid gap-4" data-testid="awaiting">
          <Breakdown o={order} name={name} coinsAsked={useCoins && balance > 0} />
          <Status icon={<Loader2 className="size-10 animate-spin text-amber" />} title="Complete the payment in the Razorpay window" testid="awaiting-status">
            {failReason ? <span role="alert" className="text-bad">Attempt failed: {failReason}. You can try again in the window.</span> : "Do not close this page."}
          </Status>
          <Button variant="secondary" onClick={() => void pay(order)}>Window not showing? Open it again</Button>
        </div>
      )}

      {phase === "verifying" && <Status icon={<Loader2 className="size-10 animate-spin text-amber" />} title="Confirming your payment…" testid="verifying">This takes a few seconds.</Status>}

      {phase === "pending" && order && (
        <div className="mt-8 grid gap-4 rounded-xl border border-warn/40 bg-warn/8 p-8 text-center" data-testid="pending" role="status">
          <Clock className="mx-auto size-12 text-warn" /><h2 className="text-2xl font-semibold">Waiting for confirmation</h2>
          <p className="text-muted">{err || "We could not confirm the payment yet."} If the money was taken, your access starts as soon as the bank confirms, even if you close this page.</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button onClick={() => { checks.current = 0; void verify(paid.current!, order); }} data-testid="check-again">Check again</Button>
            <Link href={isTitle ? back : "/account/billing"} className={buttonClass("outline", "lg")}>{isTitle ? "Back to title" : "Billing"}</Link>
          </div>
        </div>
      )}

      {phase === "success" && order && (
        <div className="mt-8 grid gap-4 rounded-xl border border-ok/40 bg-ok/8 p-8 text-center" data-testid="success">
          <CheckCircle2 className="mx-auto size-12 text-ok" /><h2 className="text-2xl font-semibold">{order.status === "granted" && order.amount === 0 ? "You're in" : "Payment successful"}</h2>
          <p className="text-muted">
            {name}: {rupees(payment?.amount ?? order.amount)}{order.trialDays > 0 ? ` (${order.trialDays}-day free trial started)` : ""}.
            {kind === "rent" && " Your rental clock started now."}
            {order.autoRenew && order.nextChargeAt ? ` Next charge ${rupees(order.renewalAmount ?? 0)} on ${fmtDate(order.nextChargeAt)}.` : ""}
            {order.change && ` ${order.change.message}`}
          </p>
          {payment?.invoiceNumber && <p className="text-sm text-dim">Invoice {payment.invoiceNumber}</p>}
          <div className="flex flex-wrap justify-center gap-3">
            {isTitle ? <Link href={watch} className={buttonClass("primary", "lg")}>{t?.type === "series" ? "Go to the series" : "Start watching"}</Link> : <Link href={next || "/browse"} className={buttonClass("primary", "lg")}>Continue</Link>}
            <Link href="/account/titles" className={buttonClass("secondary", "lg")}>My Titles</Link><Link href="/account/billing" className={buttonClass("outline", "lg")}>Billing</Link>
          </div>
        </div>
      )}

      {phase === "cancelled" && order && (
        <div className="mt-8 grid gap-4 rounded-xl border border-line bg-surface p-8 text-center" data-testid="cancelled" role="status">
          <CircleAlert className="mx-auto size-12 text-muted" /><h2 className="text-2xl font-semibold">Payment cancelled</h2>
          <p className="text-muted">{failReason ? `The last attempt failed: ${failReason}. ` : ""}You have not been charged, and nothing was unlocked.</p>
          <div className="flex flex-wrap justify-center gap-3"><Button size="lg" onClick={() => void pay(order)} data-testid="try-again">Try payment again</Button><Link href={back} className={buttonClass("outline", "lg")}>Go back</Link></div>
        </div>
      )}

      {phase === "failed" && (
        <div className="mt-8 grid gap-4 rounded-xl border border-bad/40 bg-bad/8 p-8 text-center" data-testid="failure" role="alert">
          <CircleAlert className="mx-auto size-12 text-bad" /><h2 className="text-2xl font-semibold">Payment not completed</h2>
          <p className="text-muted">{err || failReason || "The payment did not go through."}</p>
          <div className="flex flex-wrap justify-center gap-3">
            {order && !paid.current && <Button size="lg" onClick={() => void pay(order)}>Try payment again</Button>}
            {order && paid.current && <Button size="lg" onClick={() => void verify(paid.current!, order)}>Check payment again</Button>}
            {!order && <Button size="lg" onClick={() => setPhase("review")}>Back to checkout</Button>}
            <Link href={back} className={buttonClass("outline", "lg")}>Cancel</Link>
          </div>
        </div>
      )}

      {phase === "review" && (
        <div className="mt-8 grid gap-6">
          <section aria-labelledby="sum" className="rounded-xl border border-line bg-surface p-5">
            <h2 id="sum" className="font-semibold">Order summary</h2>
            {unavailable ? <p className="mt-3 text-sm text-muted">{kind === "rent" ? "This title cannot be rented." : "This title cannot be bought."} <Link href={back} className="text-text underline">Back</Link></p> : (
              <dl className="mt-3 grid gap-2 text-sm">
                <div className="flex justify-between gap-4"><dt className="text-muted">{name}{plan ? ` · ${plan.per === "month" ? "monthly" : plan.per === "year" ? "yearly" : "quarterly"}` : kind === "rent" ? ` · ${t?.rentHours}-hour rental` : " · yours to keep"}</dt><dd>{rupees(price!)}</dd></div>
                {kind === "change" && change.data && <>
                  <div className="flex justify-between text-ok"><dt>Credit for the unused part of {change.data.currentPlan.name}</dt><dd>-{rupees(change.data.credit)}</dd></div>
                  <div className="flex justify-between border-t border-line-soft pt-2 text-lg font-semibold"><dt>Pay now</dt><dd data-testid="total">{rupees(change.data.chargeNow)}</dd></div>
                </>}
                {kind === "plan" && quote && <>
                  <div className="flex justify-between text-ok"><dt>Coupon {quote.code}</dt><dd>-{rupees(quote.discount)}</dd></div>
                  <div className="flex justify-between border-t border-line-soft pt-2 text-lg font-semibold"><dt>Price after coupon</dt><dd data-testid="total">{rupees(quote.finalPrice)}</dd></div>
                </>}
                {(isTitle || (kind === "plan" && !quote)) && <div className="flex justify-between border-t border-line-soft pt-2 text-lg font-semibold"><dt>Total</dt><dd data-testid="total">{rupees(price!)}</dd></div>}
              </dl>
            )}
            <p className="mt-2 flex flex-wrap gap-2">
              {quote?.type === "free_trial" && <Badge tone="info">{quote.trialDays}-day free trial</Badge>}
              {kind === "change" && change.data && <Badge tone="amber">{change.data.type === "upgrade" ? "Upgrade: starts now" : "Downgrade: starts when your paid period ends"}</Badge>}
              {kind === "rent" && <Badge>Rental starts when payment succeeds</Badge>}
            </p>
            {quote && <p className="mt-2 text-sm text-muted" data-testid="coupon-message">{quote.message}</p>}
            <p className="mt-2 text-xs text-dim">{isTitle || kind === "plan" ? "The exact amount, with GST, is confirmed by IMAXX and shown to you before you pay." : ""}</p>
          </section>

          {kind === "change" && (change.isLoading ? <Skeleton className="h-24" /> : change.error ? (
            <ErrorState title="This plan cannot be changed right now" message={payError(change.error).message} onRetry={() => change.refetch()} />
          ) : change.data && <ChangePreview c={change.data} />)}

          {kind === "plan" && (
            <form onSubmit={(e) => { e.preventDefault(); if (coupon.trim()) applyCoupon.mutate(); }} className="flex items-end gap-2">
              <Field label="Coupon code" error={couponErr} hint={quote ? `Applied ${quote.code}` : "Optional"} className="flex-1">{(f) => <Input {...f} value={coupon} onChange={(e) => { setCoupon(e.target.value); setQuote(null); }} autoCapitalize="characters" disabled={locked} />}</Field>
              <Button type="submit" variant="secondary" loading={applyCoupon.isPending} disabled={!coupon.trim() || locked}>Apply</Button>
            </form>
          )}

          {kind !== "change" && balance > 0 && (
            <label className="flex items-start gap-3 rounded-xl border border-line bg-surface p-4 text-sm">
              <input type="checkbox" checked={useCoins} onChange={(e) => setUseCoins(e.target.checked)} className="mt-1 size-4 accent-amber" disabled={locked} data-testid="use-coins" />
              <span><span className="font-medium">Use my coins</span><span className="block text-muted">You have {balance.toLocaleString("en-IN")} coins. The server takes off up to half of the price, and the total you pay is shown on the next step.</span></span>
            </label>
          )}

          {(kind === "plan" || kind === "change") && (
            <label className="flex items-start gap-3 rounded-xl border border-line bg-surface p-4 text-sm">
              <input type="checkbox" checked={autoRenew} onChange={(e) => setAutoRenew(e.target.checked)} className="mt-1 size-4 accent-amber" disabled={locked} data-testid="autorenew" />
              <span><span className="font-medium">Renew automatically (UPI AutoPay or card)</span><span className="block text-muted">{autoRenew ? "Each period is charged for you. Cancel any time in Billing; you keep access until the period you paid for ends." : "You pay for one period. Pay again before it ends to add another."}</span></span>
            </label>
          )}

          {err && <Notice tone="bad" title="Could not start the payment">{err}{/ACTIVE/.test(err) || /already/i.test(err) ? <> <Link href="/account/billing" className="text-text underline">Billing</Link></> : null}</Notice>}
          <Button size="lg" loading={create.isPending} disabled={unavailable || (kind === "change" && !change.data)} onClick={() => create.mutate()} data-testid="pay">
            <ShieldCheck className="size-5" />{kind === "change" ? (change.data && change.data.chargeNow > 0 ? `Confirm change and pay ${rupees(change.data.chargeNow)}` : "Confirm plan change") : kind === "plan" && quote ? `Continue to payment · ${rupees(quote.finalPrice)}` : "Continue to payment"}
          </Button>
          <Link href={back} className="text-center text-sm text-muted hover:text-white">Cancel and go back</Link>
        </div>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="max-w-2xl px-4 pb-10 pt-8 sm:pt-12 sm:px-6 lg:pl-10 lg:pr-12 lg:pt-5"><h1 className="text-[28px] font-bold leading-tight tracking-[-0.75px] sm:text-[32px]">Checkout</h1>{children}</div>;
}
function Status({ icon, title, children, testid }: { icon: React.ReactNode; title: string; children?: React.ReactNode; testid: string }) {
  return <div className="mt-8 grid place-items-center gap-3 rounded-xl border border-line bg-surface p-12 text-center" role="status" aria-live="polite" data-testid={testid}>{icon}<p className="text-lg font-semibold">{title}</p><p className="text-sm text-muted">{children}</p></div>;
}

/** The amounts as the server worked them out, shown while the payment window is open. */
function Breakdown({ o, name, coinsAsked }: { o: ApiCheckout; name: string; coinsAsked?: boolean }) {
  const b = o.breakdown;
  return (
    <section aria-label="Payment breakdown" className="rounded-xl border border-line bg-surface p-5" data-testid="breakdown">
      <h2 className="font-semibold">{name}</h2>
      <dl className="mt-3 grid gap-2 text-sm">
        <div className="flex justify-between"><dt className="text-muted">Price</dt><dd>{rupees(b.listPrice)}</dd></div>
        {b.discount > 0 && <div className="flex justify-between text-ok"><dt>Discount</dt><dd>-{rupees(b.discount)}</dd></div>}
        {(o.coinDiscount ?? 0) > 0 && <div className="flex justify-between text-ok"><dt>Paid with coins</dt><dd>-{rupees(o.coinDiscount!)}</dd></div>}
        <div className="flex justify-between"><dt className="text-muted">{b.pricesIncludeGst ? `GST (${b.gstRate}%, included)` : `GST (${b.gstRate}%)`}</dt><dd>{rupees(b.tax)}</dd></div>
        <div className="flex justify-between border-t border-line-soft pt-2 text-lg font-semibold"><dt>Total today</dt><dd data-testid="server-total">{rupees(o.amount)}</dd></div>
      </dl>
      {coinsAsked && !(o.coinDiscount ?? 0) && !(o.coinsUsed ?? 0) && <p className="mt-2 text-sm text-muted" data-testid="no-coins-applied">No coins were applied to this payment.</p>}
      {o.trialDays > 0 && <p className="mt-2 text-sm text-info">{o.trialDays}-day free trial{o.nextChargeAt ? `, first charge ${fmtDate(o.nextChargeAt)}` : ""}.</p>}
      {o.autoRenew && o.nextChargeAt && <p className="mt-2 text-sm text-muted">Then {rupees(o.renewalAmount ?? 0)} each period from {fmtDate(o.nextChargeAt)}.</p>}
    </section>
  );
}

function ChangePreview({ c }: { c: ApiPlanChange }) {
  return (
    <section aria-label="What changes" className="rounded-xl border border-white/15 bg-surface-2 p-5" data-testid="change-preview">
      <p className="text-sm font-semibold text-text">{c.currentPlan.name} → {c.newPlan.name}</p>
      <p className="mt-1" data-testid="change-message">{c.message}</p>
      <dl className="mt-3 grid gap-1 text-sm text-muted">
        <div className="flex justify-between"><dt>New plan starts</dt><dd>{fmtDate(c.effectiveAt)}</dd></div>
        {c.newPlanUntil && <div className="flex justify-between"><dt>New plan until</dt><dd>{fmtDate(c.newPlanUntil)}</dd></div>}
        {c.autoRenew && c.nextChargeAt && <div className="flex justify-between"><dt>Next automatic charge</dt><dd>{rupees(c.renewalAmount ?? 0)} on {fmtDate(c.nextChargeAt)}</dd></div>}
      </dl>
    </section>
  );
}
