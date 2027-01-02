"use client";
import type { Plan, PlanPeriod } from "@/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Minus } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Badge, buttonClass, ConfirmDialog, ErrorState, Skeleton, useToast } from "@/ui";
import { api, errMsg, fmtDate, money, useMe } from "@/lib/client";
import { PageHead } from "./account/AccountShell";
import { PageBand, PillTabs, WRAP } from "./home/parts";

const PERIODS: { key: PlanPeriod; label: string; per: string; months: number }[] = [
  { key: "monthly", label: "Monthly", per: "month", months: 1 },
  { key: "quarterly", label: "Quarterly", per: "3 months", months: 3 },
  { key: "yearly", label: "Yearly", per: "year", months: 12 },
];
const INTRO = "Cancel AutoPay any time. Payments in this prototype are simulated and no real money moves.";

/** Plans and upgrade/downgrade. `embedded` renders inside the Account area (sidebar already there); otherwise it is the public page. */
export function PlansView({ embedded = false }: { embedded?: boolean }) {
  const sp = useSearchParams(); const { toast } = useToast(); const qc = useQueryClient();
  const next = sp.get("next") ?? "";
  const { signedIn } = useMe();
  const plans = useQuery({ queryKey: ["plans"], queryFn: api.getPlans });
  const billing = useQuery({ queryKey: ["billing"], queryFn: api.getBilling, enabled: signedIn });
  const [picked, setPicked] = useState<PlanPeriod | null>(null);
  const [down, setDown] = useState<Plan | null>(null);
  const cur = billing.data?.plan; const sub = billing.data?.subscription;
  const period = picked ?? cur?.period ?? "monthly";
  const downgrade = useMutation({ mutationFn: (id: string) => api.downgradePlan(id), onSuccess: () => { toast("Plan change scheduled for your next renewal"); qc.invalidateQueries({ queryKey: ["billing"] }); } });

  const head = embedded
    ? <PageHead title="Plans" sub={INTRO} />
    : <PageBand title="Choose your plan" sub={INTRO} />;
  const body = (inner: React.ReactNode) => (embedded ? <>{head}{inner}</> : <>{head}<div className={`${WRAP} py-8 sm:py-10`}>{inner}</div></>);

  if (plans.isLoading) return body(<div className="grid gap-5 md:grid-cols-2"><Skeleton className="h-96" /><Skeleton className="h-96" /></div>);
  if (plans.error) return body(<ErrorState message={errMsg(plans.error)} onRetry={() => plans.refetch()} />);

  const all = plans.data!.items;
  const tiers = [1, 2].map((tier) => all.find((p) => p.tier === tier && p.period === period)).filter(Boolean) as Plan[];
  const per = PERIODS.find((x) => x.key === period)!;
  const pending = sub?.pendingPlanId ? all.find((p) => p.id === sub.pendingPlanId) : undefined;
  // How much cheaper the yearly price is than twelve monthly payments, from the real plan prices.
  const saving = (() => { const m = all.find((p) => p.tier === 2 && p.period === "monthly"); const y = all.find((p) => p.tier === 2 && p.period === "yearly"); return m && y ? Math.round((1 - y.price / (m.price * 12)) * 100) : 0; })();

  const yesNo = (v: boolean) => v ? <Check className="mx-auto size-4 text-white" aria-label="Included" /> : <Minus className="mx-auto size-4 text-dim" aria-label="Not included" />;
  const rows: [string, (p: Plan) => React.ReactNode][] = [
    ["Screens at the same time", (p) => p.screens], ["Highest quality", (p) => p.maxQuality], ["Registered devices", (p) => p.devices],
    ["Offline downloads", (p) => yesNo(p.downloads)], ["Free trial", (p) => (p.trialDays ? `${p.trialDays} days` : yesNo(false))],
    [`Price per ${per.per}`, (p) => money(p.price)],
  ];

  return body(<>
    {sub && cur && (
      <section aria-label="Your current plan" className="mx-auto mb-8 max-w-4xl flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border border-white/15 bg-surface-2 p-4 sm:p-5">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-muted">Your plan</p>
          <p className="font-display text-3xl tracking-wide">{cur.name} {cur.period}</p>
          <p className="text-sm text-text/80">{sub.status === "trialing" ? "Free trial until" : "Renews"} {fmtDate(sub.renewsAt)} · AutoPay {sub.mandate.status}{pending ? ` · moves to ${pending.name} ${pending.period} at renewal` : ""}</p>
        </div>
        <Link href="/account/billing" className={buttonClass("secondary", "md")}>Billing and AutoPay</Link>
      </section>
    )}

    <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
      <PillTabs label="Billing period" value={period} onChange={setPicked} items={PERIODS.map((p) => ({ key: p.key, label: p.label }))} />
      {saving > 0 && <p className="text-sm text-muted">{period === "yearly" ? <>You save about <strong className="text-text">{saving}%</strong> on Premium compared with paying monthly.</> : <>Yearly Premium saves about {saving}%.</>}</p>}
    </div>

    <div className="mt-6 flex flex-wrap justify-center gap-5">
      {tiers.map((p) => {
        const isCur = cur?.id === p.id; const rel = cur ? (p.tier > cur.tier || (p.tier === cur.tier && p.price > cur.price) ? "upgrade" : "downgrade") : "new";
        const href = `/checkout?kind=plan&target=${p.id}${next ? `&next=${encodeURIComponent(next)}` : ""}`;
        const here = embedded ? "/account/plans" : `/plans${next ? `?next=${next}` : ""}`;
        const price = p.introPrice ?? p.price; const perMonth = Math.round(p.price / per.months);
        return (
          <section key={p.id} aria-labelledby={`plan-${p.id}`} className={`relative flex w-full max-w-[440px] flex-col rounded-2xl border p-6 sm:w-[400px] ${p.tier === 2 ? "border-white/30 bg-surface-2" : "border-white/[0.08] bg-surface"}`}>
            {p.tier === 2 && <Badge tone="amber" className="absolute right-4 top-4">Most popular</Badge>}
            <h2 id={`plan-${p.id}`} className="text-xl font-semibold">{p.name}</h2>
            <p className="mt-3 flex items-baseline gap-2"><span className="font-display text-6xl leading-none">{money(price)}</span><span className="text-muted">/ {per.per}</span></p>
            <p className="mt-2 flex min-h-6 flex-wrap items-center gap-2 text-sm text-muted">
              {p.introPrice !== undefined && <Badge tone="ok">Intro price, then {money(p.price)}</Badge>}
              {p.trialDays > 0 && <Badge tone="info">{p.trialDays}-day free trial</Badge>}
              {per.months > 1 && <span>About {money(perMonth)} a month</span>}
            </p>
            <ul className="mt-5 grid gap-2.5 text-sm">{p.features.map((f) => <li key={f} className="flex gap-2.5"><Check className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />{f}</li>)}</ul>
            <div className="mt-auto pt-7">
              {isCur ? <span className={buttonClass("secondary", "lg", "pointer-events-none w-full opacity-70")}>Current plan</span>
                : !signedIn ? <Link href={`/login?next=${encodeURIComponent(here)}`} className={buttonClass("primary", "lg", "w-full")}>Log in to subscribe</Link>
                : rel === "downgrade" ? <button type="button" onClick={() => setDown(p)} className={buttonClass("secondary", "lg", "w-full")}>Switch at next renewal</button>
                : <Link href={href} data-testid={`choose-${p.id}`} className={buttonClass("primary", "lg", "w-full")}>{rel === "upgrade" ? "Upgrade now" : p.trialDays ? "Start free trial" : "Subscribe"}</Link>}
            </div>
          </section>
        );
      })}
    </div>

    <section aria-labelledby="cmp-h" className={`mx-auto mt-12 w-full ${tiers.length <= 2 ? "max-w-[620px]" : "max-w-4xl"}`}>
      <h2 id="cmp-h" className="mb-3 text-[20px] font-semibold tracking-[-0.5px]">Compare plans</h2>
      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full text-sm">
          <thead><tr className="border-b border-line text-left"><th scope="col" className="p-3 font-medium text-muted sm:p-4"><span className="sr-only">Feature</span></th>{tiers.map((p) => <th key={p.id} scope="col" className={`p-3 text-center font-semibold sm:p-4 ${p.tier === 2 ? "text-white" : ""}`}>{p.name}{cur?.id === p.id && <span className="ml-1 text-xs font-medium text-muted sm:ml-2">(yours)</span>}</th>)}</tr></thead>
          <tbody>{rows.map(([label, cell]) => <tr key={label} className="border-b border-line-soft last:border-0"><th scope="row" className="p-3 text-left sm:p-4 font-normal text-text/85">{label}</th>{tiers.map((p) => <td key={p.id} className="p-3 text-center sm:p-4 font-medium">{cell(p)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </section>

    <ConfirmDialog open={!!down} onClose={() => setDown(null)} title="Downgrade at renewal?" description={`You keep your current plan until ${fmtDate(sub?.renewsAt)}, then move to ${down?.name} ${down?.period}. No payment is taken now.`} confirmLabel="Schedule downgrade" onConfirm={() => downgrade.mutateAsync(down!.id)} />
    <p className="mx-auto mt-8 max-w-4xl text-center text-sm text-dim">Looking for a single title? Open it and choose Rent or Buy. <Link href="/account/billing" className="text-text underline-offset-2 hover:underline">Billing and AutoPay</Link></p>
  </>);
}
