"use client";
import type { Plan, PlanPeriod } from "@/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Badge, buttonClass, ConfirmDialog, ErrorState, Skeleton, useToast } from "@/ui";
import { api, errMsg, fmtDate, money, useMe } from "@/lib/client";

const PERIODS: { id: PlanPeriod; label: string; per: string }[] = [{ id: "monthly", label: "Monthly", per: "month" }, { id: "quarterly", label: "Quarterly", per: "3 months" }, { id: "yearly", label: "Yearly", per: "year" }];

export function PlansView() {
  const sp = useSearchParams(); const router = useRouter(); const { toast } = useToast(); const qc = useQueryClient();
  const next = sp.get("next") ?? "";
  const { signedIn } = useMe();
  const plans = useQuery({ queryKey: ["plans"], queryFn: api.getPlans });
  const billing = useQuery({ queryKey: ["billing"], queryFn: api.getBilling, enabled: signedIn });
  const [period, setPeriod] = useState<PlanPeriod>("monthly");
  const [down, setDown] = useState<Plan | null>(null);
  const cur = billing.data?.plan; const sub = billing.data?.subscription;
  const downgrade = useMutation({ mutationFn: (id: string) => api.downgradePlan(id), onSuccess: () => { toast("Plan change scheduled for your next renewal"); qc.invalidateQueries({ queryKey: ["billing"] }); } });
  if (plans.isLoading) return <div className="mx-auto grid max-w-4xl gap-4 p-6 sm:grid-cols-2"><Skeleton className="h-96" /><Skeleton className="h-96" /></div>;
  if (plans.error) return <div className="mx-auto max-w-xl p-6"><ErrorState message={errMsg(plans.error)} onRetry={() => plans.refetch()} /></div>;
  const tiers = [1, 2].map((tier) => plans.data!.items.find((p) => p.tier === tier && p.period === period)).filter(Boolean) as Plan[];
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-6xl">Choose your plan</h1>
      <p className="mt-1 max-w-xl text-muted">Cancel AutoPay any time. Payments in this prototype are simulated and no real money moves.</p>
      <div role="radiogroup" aria-label="Billing period" className="mt-6 inline-flex rounded-full border border-line bg-surface p-1">
        {PERIODS.map((p) => <button key={p.id} role="radio" aria-checked={period === p.id} onClick={() => setPeriod(p.id)} className={`h-9 rounded-full px-4 text-sm font-medium ${period === p.id ? "bg-amber text-black" : "text-muted hover:text-white"}`}>{p.label}</button>)}
      </div>
      {sub && cur && <p className="mt-4 text-sm text-muted">Current plan: <strong className="text-white">{cur.name} {cur.period}</strong>, renews {fmtDate(sub.renewsAt)}{sub.pendingPlanId ? ` · moves to ${sub.pendingPlanId} at renewal` : ""}.</p>}
      <div className="mt-6 grid gap-5 md:grid-cols-2">
        {tiers.map((p) => {
          const isCur = cur?.id === p.id; const rel = cur ? (p.tier > cur.tier || (p.tier === cur.tier && p.price > cur.price) ? "upgrade" : "downgrade") : "new";
          const href = `/checkout?kind=plan&target=${p.id}${next ? `&next=${encodeURIComponent(next)}` : ""}`;
          return (
            <section key={p.id} aria-labelledby={`plan-${p.id}`} className={`relative flex flex-col rounded-2xl border p-6 ${p.tier === 2 ? "border-amber/60 bg-gradient-to-b from-amber/8 to-surface" : "border-line bg-surface"}`}>
              {p.tier === 2 && <Badge tone="amber" className="absolute right-4 top-4">Most popular</Badge>}
              <h2 id={`plan-${p.id}`} className="text-2xl font-semibold">{p.name}</h2>
              <p className="mt-3 flex items-baseline gap-2"><span className="font-display text-6xl">{money(p.introPrice ?? p.price)}</span><span className="text-muted">/ {PERIODS.find((x) => x.id === period)!.per}</span></p>
              <p className="mt-1 flex flex-wrap gap-2 text-sm text-muted">{p.introPrice !== undefined && <Badge tone="ok">Intro price, then {money(p.price)}</Badge>}{p.trialDays > 0 && <Badge tone="info">{p.trialDays}-day free trial</Badge>}</p>
              <ul className="mt-5 grid gap-2 text-sm">{p.features.map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-amber" aria-hidden />{f}</li>)}</ul>
              <div className="mt-auto pt-6">
                {isCur ? <span className={buttonClass("secondary", "lg", "w-full pointer-events-none opacity-70")}>Current plan</span>
                  : !signedIn ? <Link href={`/login?next=${encodeURIComponent(`/plans${next ? `?next=${next}` : ""}`)}`} className={buttonClass("primary", "lg", "w-full")}>Log in to subscribe</Link>
                  : rel === "downgrade" ? <button onClick={() => setDown(p)} className={buttonClass("secondary", "lg", "w-full")}>Switch at next renewal</button>
                  : <Link href={href} data-testid={`choose-${p.id}`} className={buttonClass("primary", "lg", "w-full")}>{rel === "upgrade" ? "Upgrade now" : p.trialDays ? "Start free trial" : "Subscribe"}</Link>}
              </div>
            </section>
          );
        })}
      </div>
      <ConfirmDialog open={!!down} onClose={() => setDown(null)} title="Downgrade at renewal?" description={`You keep your current plan until ${fmtDate(sub?.renewsAt)}, then move to ${down?.name} ${down?.period}. No payment is taken now.`} confirmLabel="Schedule downgrade" onConfirm={() => downgrade.mutateAsync(down!.id)} />
      <p className="mt-8 text-center text-xs text-dim">Looking for a single title? Open it and choose Rent or Buy. <button className="underline" onClick={() => router.push("/account/billing")}>Billing and AutoPay</button></p>
    </div>
  );
}
