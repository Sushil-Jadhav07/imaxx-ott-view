"use client";
/** Plans for the real API: GET /plans (public) and GET /me/entitlements (signed in). Same layout as the demo Plans screen. */
import { useQuery } from "@tanstack/react-query";
import { Check, CreditCard, Minus } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Badge, buttonClass, EmptyState, ErrorState, Notice, Skeleton } from "@/ui";
import { fmtDate, useMe } from "@/lib/client";
import { PERIODS, periodInfo, rupees, toPlanList, type PlanView } from "@/api-client/billing";
import type { ApiPeriod } from "@/api-client/real";
import { realApi } from "@/api-client/real";
import { errMsg } from "@/lib/client";
import { PageHead } from "../account/AccountShell";
import { PageBand, PillTabs, WRAP } from "../home/parts";
import { useEntitlements } from "./useEntitlements";

const INTRO = "Pick the plan that fits your home. You can change it later, and you can cancel AutoPay any time.";

export function RealPlans({ embedded = false }: { embedded?: boolean }) {
  const sp = useSearchParams();
  const next = sp.get("next") ?? "";
  const { signedIn, loading: meLoading } = useMe();
  const plans = useQuery({ queryKey: ["plans"], queryFn: async () => toPlanList(await realApi.plans()) });
  const ent = useEntitlements();
  const [picked, setPicked] = useState<ApiPeriod | null>(null);

  const body = (inner: React.ReactNode) => embedded
    ? <><PageHead title="Plans" sub={INTRO} />{inner}</>
    : <><PageBand title="Choose your plan" sub={INTRO} /><div className={`${WRAP} py-8 sm:py-10`}>{inner}</div></>;

  if (plans.isLoading) return body(<div className="grid gap-5 md:grid-cols-2" aria-busy="true"><Skeleton className="h-96" /><Skeleton className="h-96" /></div>);
  if (plans.error) return body(<ErrorState title="Plans could not load" message={errMsg(plans.error)} onRetry={() => plans.refetch()} />);

  const all = plans.data ?? [];
  if (!all.length) return body(<EmptyState icon={<CreditCard className="size-8" />} title="No plans are on sale right now" action={<Link href="/browse" className={buttonClass("secondary")}>Browse titles</Link>}>Check back soon. Single titles can still be rented or bought from their pages.</EmptyState>);

  const current = ent.data?.plan?.active ? ent.data.plan : undefined;
  const upcoming = ent.data?.upcoming;
  // Tabs only for the periods that exist, in the usual order; the plans inside keep the order the backend gave.
  const periods = PERIODS.filter((p) => all.some((x) => x.period === p.key));
  const period = (picked && periods.some((p) => p.key === picked) ? picked : undefined) ?? (current && periods.some((p) => p.key === current.view.period) ? current.view.period : undefined) ?? periods[0].key;
  const shown = all.filter((p) => p.period === period);
  const here = embedded ? "/account/plans" : `/plans${next ? `?next=${encodeURIComponent(next)}` : ""}`;

  const yesNo = (v: boolean) => v ? <Check className="mx-auto size-4 text-white" aria-label="Included" /> : <Minus className="mx-auto size-4 text-dim" aria-label="Not included" />;
  const rows: [string, (p: PlanView) => React.ReactNode][] = [
    ["Screens at the same time", (p) => p.screens], ["Highest quality", (p) => p.quality],
    ["Offline downloads", (p) => p.downloads ? <span title={`Up to ${p.maxDownloads} at a time`}>{p.maxDownloads > 0 ? `Up to ${p.maxDownloads}` : yesNo(true)}</span> : yesNo(false)],
    ["Ad-free", (p) => yesNo(!p.ads)], [`Price per ${periodInfo(period).per}`, (p) => rupees(p.price)],
  ];

  const action = (p: PlanView) => {
    const checkout = (kind: "plan" | "change") => `/checkout?kind=${kind}&target=${p.id}${next ? `&next=${encodeURIComponent(next)}` : ""}`;
    if (meLoading) return <span className={buttonClass("secondary", "lg", "pointer-events-none w-full opacity-60")}>Checking your plan…</span>;
    if (!signedIn) return <Link href={`/login?next=${encodeURIComponent(checkout("plan"))}`} data-testid={`signin-${p.id}`} className={buttonClass("primary", "lg", "w-full")}>Sign in to subscribe</Link>;
    if (ent.isLoading) return <span className={buttonClass("secondary", "lg", "pointer-events-none w-full opacity-60")}>Checking your plan…</span>;
    if (current?.view.id === p.id) return <span className={buttonClass("secondary", "lg", "pointer-events-none w-full opacity-70")}>Current plan</span>;
    if (upcoming?.view.id === p.id) return <span className={buttonClass("secondary", "lg", "pointer-events-none w-full opacity-70")}>Starts {fmtDate(upcoming.startsAt)}</span>;
    if (current) return <Link href={checkout("change")} data-testid={`choose-${p.id}`} className={buttonClass("primary", "lg", "w-full")}>Change to this plan</Link>;
    // A failed entitlement load must not hide the plans: the server refuses a second plan with SUBSCRIPTION_ACTIVE and checkout says so.
    return <Link href={checkout("plan")} data-testid={`choose-${p.id}`} className={buttonClass("primary", "lg", "w-full")}>Subscribe</Link>;
  };

  return body(<>
    {ent.error && signedIn && <Notice tone="warn" className="mx-auto mb-6 max-w-4xl" title="Your current plan could not load">{errMsg(ent.error)} <button type="button" className="ml-1 text-text underline" onClick={() => ent.refetch()}>Try again</button></Notice>}
    {current && (
      <section aria-label="Your current plan" className="mx-auto mb-8 flex max-w-4xl flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border border-white/15 bg-surface-2 p-4 sm:p-5">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-muted">Your plan</p>
          <p className="font-display text-3xl tracking-wide">{current.view.name} {periodInfo(current.view.period).label.toLowerCase()}</p>
          <p className="text-sm text-text/80">
            {current.endsAt ? `${current.autoRenew ? "Renews" : "Ends"} ${fmtDate(current.endsAt)}` : "No end date"} · AutoPay {current.autoRenew ? "on" : "off"}
            {upcoming ? ` · moves to ${upcoming.view.name} on ${fmtDate(upcoming.startsAt)}` : ""}
          </p>
        </div>
        <Link href="/account/billing" className={buttonClass("secondary", "md")}>Billing and AutoPay</Link>
      </section>
    )}

    {periods.length > 1 && <div className="flex justify-center"><PillTabs label="Billing period" value={period} onChange={setPicked} items={periods.map((p) => ({ key: p.key, label: p.label }))} /></div>}

    <div className={`${periods.length > 1 ? "mt-6" : ""} flex flex-wrap justify-center gap-5`} data-testid="plan-list">
      {shown.map((p, i) => (
        <section key={p.id} aria-labelledby={`plan-${p.id}`} className={`relative flex w-full max-w-[440px] flex-col rounded-2xl border p-6 sm:w-[400px] ${current?.view.id === p.id ? "border-white/30 bg-surface-2" : "border-white/[0.08] bg-surface"}`}>
          {current?.view.id === p.id && <Badge tone="amber" className="absolute right-4 top-4">Your plan</Badge>}
          <h2 id={`plan-${p.id}`} className="text-xl font-semibold">{p.name}</h2>
          {p.description && <p className="mt-1 text-sm text-muted">{p.description}</p>}
          <p className="mt-3 flex flex-wrap items-baseline gap-x-2"><span className="font-display text-6xl leading-none" data-testid={`price-${i}`}>{rupees(p.price)}</span><span className="text-muted">/ {p.per}</span>{p.was !== undefined && <s className="text-sm text-dim">{rupees(p.was)}</s>}</p>
          <p className="mt-2 flex min-h-6 flex-wrap items-center gap-2 text-sm text-muted">
            {p.months > 1 && <span>About {rupees(p.perMonth)} a month</span>}
            {p.was !== undefined && <Badge tone="ok">Save {rupees(p.was - p.price)}</Badge>}
          </p>
          <ul className="mt-5 grid gap-2.5 text-sm">
            {[`${p.screens} screen${p.screens === 1 ? "" : "s"} at the same time`, `Up to ${p.quality}`, p.downloads ? (p.maxDownloads > 0 ? `Downloads, up to ${p.maxDownloads} titles` : "Offline downloads") : "No offline downloads", p.ads ? "Includes ads" : "Ad-free", ...p.features].map((f) => <li key={f} className="flex gap-2.5"><Check className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />{f}</li>)}
          </ul>
          <div className="mt-auto pt-7">{action(p)}</div>
        </section>
      ))}
    </div>

    <section aria-labelledby="cmp-h" className={`mx-auto mt-12 w-full ${shown.length <= 2 ? "max-w-[620px]" : "max-w-4xl"}`}>
      <h2 id="cmp-h" className="mb-3 text-[20px] font-semibold tracking-[-0.5px]">Compare plans</h2>
      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full text-sm">
          <thead><tr className="border-b border-line text-left"><th scope="col" className="p-3 font-medium text-muted sm:p-4"><span className="sr-only">Feature</span></th>{shown.map((p) => <th key={p.id} scope="col" className="p-3 text-center font-semibold sm:p-4">{p.name}{current?.view.id === p.id && <span className="ml-1 text-xs font-medium text-muted sm:ml-2">(yours)</span>}</th>)}</tr></thead>
          <tbody>{rows.map(([label, cell]) => <tr key={label} className="border-b border-line-soft last:border-0"><th scope="row" className="p-3 text-left font-normal text-text/85 sm:p-4">{label}</th>{shown.map((p) => <td key={p.id} className="p-3 text-center font-medium sm:p-4">{cell(p)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </section>
    <p className="mx-auto mt-8 max-w-4xl text-center text-sm text-dim">Looking for a single title? Open it and choose Rent or Buy. {signedIn && <Link href="/account/billing" className="text-text underline-offset-2 hover:underline">Billing and AutoPay</Link>}{!signedIn && <Link href={`/login?next=${encodeURIComponent(here)}`} className="text-text underline-offset-2 hover:underline">Sign in</Link>}</p>
  </>);
}
