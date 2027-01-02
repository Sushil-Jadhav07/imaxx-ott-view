"use client";
import type { Checkout } from "@/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleAlert, Copy, Loader2, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Badge, Button, buttonClass, ErrorState, Field, Input, Notice, Skeleton } from "@/ui";
import { ApiClientError } from "@/api-client";
import { api, errMsg, fmtDate, money } from "@/lib/client";
import { RequireAuth } from "./Guard";
import { PinDialog } from "./PinDialog";

type Phase = "review" | "processing" | "success" | "failure";

export function CheckoutPage() { return <RequireAuth profile><CheckoutInner /></RequireAuth>; }

function CheckoutInner() {
  const sp = useSearchParams(); const qc = useQueryClient();
  const kind = (sp.get("kind") ?? "plan") as "plan" | "rent" | "buy"; const target = sp.get("target") ?? ""; const next = sp.get("next") ?? "/account/titles";
  const [coupon, setCoupon] = useState(""); const [applied, setApplied] = useState(""); const [couponErr, setCouponErr] = useState("");
  const [autopay, setAutopay] = useState(kind === "plan");
  const [outcome, setOutcome] = useState<"success" | "failure">("success");
  const [phase, setPhase] = useState<Phase>("review");
  const [co, setCo] = useState<Checkout | null>(null); const [err, setErr] = useState(""); const [dup, setDup] = useState<string>(""); const [pin, setPin] = useState(false);
  const preview = useQuery({ queryKey: ["price", kind, target, applied], queryFn: () => api.previewPrice({ kind, targetId: target, couponCode: applied || undefined }), retry: false });
  useEffect(() => { if (preview.error && applied) { setCouponErr(errMsg(preview.error)); setApplied(""); } }, [preview.error, applied]);
  const p = preview.data;

  const pay = useMutation({
    mutationFn: async () => {
      setErr(""); setPhase("processing");
      const c = co && co.status !== "failed" ? co : co ? await api.retryCheckout(co.id) : await api.startCheckout({ kind, targetId: target, couponCode: applied || undefined, autopay });
      setCo(c);
      await new Promise((r) => setTimeout(r, 1600)); // visible Processing state
      return api.confirmCheckout(c.id, outcome);
    },
    onSuccess: (r) => { setCo(r.checkout); setPhase(r.checkout.status === "succeeded" ? "success" : "failure"); qc.invalidateQueries(); },
    onError: (e) => {
      if (e instanceof ApiClientError && e.code === "pin_required") { setPin(true); setPhase("review"); return; }
      if (e instanceof ApiClientError && e.code === "checkout_failed") { setCo(e.details?.checkout ?? co); setPhase("failure"); return; }
      setErr(errMsg(e)); setPhase("review");
    },
  });
  const again = useMutation({ mutationFn: () => api.confirmCheckout(co!.id, "success"), onSuccess: (r) => setDup(r.duplicate ? "Duplicate confirmation ignored. No second charge and no second access were created." : "Confirmed."), onError: (e) => setDup(errMsg(e)) });
  const applyCoupon = () => { setCouponErr(""); setApplied(coupon.trim().toUpperCase()); };

  if (preview.isLoading) return <div className="mx-auto max-w-xl space-y-4 p-6"><Skeleton className="h-10" /><Skeleton className="h-64" /></div>;
  if (preview.error && !applied) return <div className="mx-auto max-w-xl p-6"><ErrorState title="Cannot start checkout" message={errMsg(preview.error)} /><Link href={next} className={buttonClass("secondary", "md", "mt-4")}>Go back</Link></div>;
  const needsConsent = kind === "plan";
  return (
    <div className="max-w-2xl px-4 pb-10 pt-8 sm:pt-12 sm:px-6 lg:pl-10 lg:pr-12 lg:pt-5">
      <h1 className="text-[28px] font-bold leading-tight tracking-[-0.75px] sm:text-[32px]">Checkout</h1>
      <Notice tone="warn" className="mt-3" title="Demo payment">No card, UPI or bank details are collected and no money moves. Pick the outcome you want to test below.</Notice>

      {phase === "processing" && <div className="mt-8 grid place-items-center gap-3 rounded-xl border border-line bg-surface p-12 text-center" role="status" aria-live="polite" data-testid="processing"><Loader2 className="size-10 animate-spin text-amber" /><p className="text-lg font-semibold">Processing payment…</p><p className="text-sm text-muted">Do not close this page.</p></div>}

      {phase === "success" && co && (
        <div className="mt-8 grid gap-4 rounded-xl border border-ok/40 bg-ok/8 p-8 text-center" data-testid="success">
          <CheckCircle2 className="mx-auto size-12 text-ok" /><h2 className="text-2xl font-semibold">Payment successful</h2>
          <p className="text-muted">{co.targetName}: {money(co.amount)}{co.trial ? " (free trial started)" : ""}. {kind === "rent" && "Your rental clock started now."}</p>
          <div className="flex flex-wrap justify-center gap-3"><Link href={kind === "plan" ? next : `/watch/${target}`} className={buttonClass("primary", "lg")}>{kind === "plan" ? "Continue" : "Start watching"}</Link><Link href="/account/titles" className={buttonClass("secondary", "lg")}>My Titles</Link><Link href="/account/billing" className={buttonClass("outline", "lg")}>Billing</Link></div>
          <div className="mx-auto mt-2 max-w-md rounded-lg border border-line bg-surface p-3 text-left text-sm"><p className="font-medium">Demo tool: repeat confirmation</p><p className="text-muted">Simulates the gateway sending the same confirmation twice.</p>
            <Button size="sm" variant="secondary" className="mt-2" loading={again.isPending} onClick={() => again.mutate()} data-testid="dup-confirm"><Copy className="size-4" />Send duplicate confirmation</Button>{dup && <p role="status" className="mt-2 text-ok" data-testid="dup-result">{dup}</p>}</div>
        </div>
      )}

      {phase === "failure" && (
        <div className="mt-8 grid gap-4 rounded-xl border border-bad/40 bg-bad/8 p-8 text-center" data-testid="failure" role="alert">
          <CircleAlert className="mx-auto size-12 text-bad" /><h2 className="text-2xl font-semibold">Payment failed</h2>
          <p className="text-muted">{co?.failureReason ?? "The payment did not go through."} Attempt {co?.attempts}.</p>
          <fieldset className="mx-auto"><legend className="mb-2 text-sm text-muted">Demo: outcome for the retry</legend><OutcomeToggle value={outcome} onChange={setOutcome} /></fieldset>
          <div className="flex justify-center gap-3"><Button size="lg" onClick={() => pay.mutate()} data-testid="retry">Retry payment</Button><Link href={next} className={buttonClass("outline", "lg")}>Cancel</Link></div>
        </div>
      )}

      {phase === "review" && p && (
        <div className="mt-8 grid gap-6">
          <section aria-labelledby="sum" className="rounded-xl border border-line bg-surface p-5">
            <h2 id="sum" className="font-semibold">Order summary</h2>
            <dl className="mt-3 grid gap-2 text-sm">
              <div className="flex justify-between"><dt className="text-muted">{p.name}</dt><dd>{money(p.list)}</dd></div>
              {p.credit > 0 && <div className="flex justify-between text-ok"><dt>Credit for unused days on your current plan</dt><dd>included</dd></div>}
              {p.discount > 0 && <div className="flex justify-between text-ok"><dt>Coupon {p.couponCode}</dt><dd>-{money(p.discount)}</dd></div>}
              <div className="flex justify-between border-t border-line-soft pt-2 text-lg font-semibold"><dt>Total today</dt><dd data-testid="total">{money(p.amount)}</dd></div>
            </dl>
            <p className="mt-2 flex flex-wrap gap-2">{p.trial && <Badge tone="info">Free trial</Badge>}{p.intro && <Badge tone="ok">Introductory price</Badge>}{p.change === "upgrade" && <Badge tone="amber">Upgrade: starts now</Badge>}{kind === "rent" && <Badge>Rental starts when payment succeeds</Badge>}</p>
          </section>
          <form onSubmit={(e) => { e.preventDefault(); applyCoupon(); }} className="flex items-end gap-2"><Field label="Coupon code" error={couponErr} hint={applied ? `Applied ${applied}` : "Try WELCOME20 (plans) or RENT50 (rentals)"} className="flex-1">{(f) => <Input {...f} value={coupon} onChange={(e) => setCoupon(e.target.value)} autoCapitalize="characters" />}</Field><Button type="submit" variant="secondary">Apply</Button></form>
          {needsConsent && (
            <label className="flex items-start gap-3 rounded-xl border border-line bg-surface p-4 text-sm"><input type="checkbox" checked={autopay} onChange={(e) => setAutopay(e.target.checked)} className="mt-1 size-4 accent-amber" />
              <span><span className="font-medium">Approve AutoPay (UPI AutoPay, demo)</span><span className="block text-muted">Renews automatically on {fmtDate(new Date(Date.now() + 30 * 864e5).toISOString())} and each period after. Pause or cancel in Billing. <strong>No real mandate is created.</strong></span></span></label>
          )}
          <fieldset className="rounded-xl border border-dashed border-white/20 p-4"><legend className="px-2 text-sm font-semibold text-muted">Demo: simulate the gateway result</legend><OutcomeToggle value={outcome} onChange={setOutcome} /></fieldset>
          {err && <Notice tone="bad">{err}</Notice>}
          <Button size="lg" loading={pay.isPending} onClick={() => pay.mutate()} data-testid="pay"><ShieldCheck className="size-5" />Pay {money(p.amount)}</Button>
          <Link href={next} className="text-center text-sm text-muted hover:text-white">Cancel and go back</Link>
        </div>
      )}
      <PinDialog open={pin} scope="purchase" onClose={() => setPin(false)} onVerified={() => { setPin(false); pay.mutate(); }} title="Purchase PIN" description="Enter your PIN to confirm this purchase." />
    </div>
  );
}

function OutcomeToggle({ value, onChange }: { value: "success" | "failure"; onChange: (v: "success" | "failure") => void }) {
  return (
    <div role="radiogroup" className="inline-flex rounded-lg border border-line p-1">
      {(["success", "failure"] as const).map((o) => <button key={o} type="button" role="radio" aria-checked={value === o} onClick={() => onChange(o)} data-testid={`outcome-${o}`} className={`h-9 rounded-md px-4 text-sm font-medium ${value === o ? (o === "success" ? "bg-ok text-black" : "bg-bad text-black") : "text-muted hover:text-white"}`}>{o === "success" ? "Payment succeeds" : "Payment fails"}</button>)}
    </div>
  );
}
