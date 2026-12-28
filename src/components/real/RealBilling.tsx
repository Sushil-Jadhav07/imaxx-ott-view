"use client";
/** Billing, AutoPay, plan changes and My Titles for the real API. Plan and titles come from GET /me/entitlements, the same data the Plans screen uses. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Film, Lock } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge, Button, buttonClass, ConfirmDialog, EmptyState, ErrorState, Notice, Skeleton, Table, Td, Th, THead, Tr, useToast } from "@/ui";
import { KIND, payError, PAYMENT_STATUS, periodInfo, PURPOSE, rentalActive, rupees, type OwnedTitle } from "@/api-client/billing";
import { realApi, type ApiPayment } from "@/api-client/real";
import { errMsg, fmtDate, fmtDateTime, timeLeft } from "@/lib/client";
import { Card, PageHead } from "../account/AccountShell";
import { SafeImg } from "../home/parts";
import { useEntitlements } from "./useEntitlements";

const PAGE = 10;

export function RealBilling() {
  const qc = useQueryClient(); const { toast } = useToast();
  const ent = useEntitlements();
  const auto = useQuery({ queryKey: ["autopay"], queryFn: () => realApi.autopay() });
  const [page, setPage] = useState(1);
  const history = useQuery({ queryKey: ["billing", page], queryFn: () => realApi.billing(page, PAGE), placeholderData: (p) => p });
  const [cancel, setCancel] = useState(false);
  const stop = useMutation({
    mutationFn: () => realApi.cancelAutopay(),
    onSuccess: () => { toast("AutoPay stopped. Your plan runs to the end of the period you paid for."); void qc.invalidateQueries(); },
    onError: (e) => toast(payError(e).message, "bad"),
  });

  const e = ent.data; const plan = e?.plan; const a = auto.data;
  return (
    <>
      <PageHead title="Billing and AutoPay" sub="Your plan, automatic renewal and every payment, with invoices for the ones that went through." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Plan">
          {ent.isLoading ? <Skeleton className="h-24" /> : ent.error ? <ErrorState title="Your plan could not load" message={errMsg(ent.error)} onRetry={() => ent.refetch()} /> : plan ? <>
            <p className="text-2xl font-semibold" data-testid="plan-name">{plan.view.name} {periodInfo(plan.view.period).label.toLowerCase()} <Badge tone={plan.active ? "ok" : "bad"}>{plan.active ? "active" : "ended"}</Badge></p>
            <p className="mt-1 text-sm text-muted" data-testid="renewal-date">{plan.endsAt ? `${plan.active ? (plan.autoRenew ? "Renews" : "Ends") : "Ended"} ${fmtDate(plan.endsAt)}` : "No end date"} · {rupees(plan.view.price)} per {plan.view.per}</p>
            {e?.upcoming && <Notice tone="info" className="mt-3" title="Plan change scheduled">Moves to {e.upcoming.view.name} ({periodInfo(e.upcoming.view.period).label.toLowerCase()}) on {fmtDate(e.upcoming.startsAt)}.</Notice>}
            {plan.source && plan.source !== "razorpay" && <p className="mt-2 text-xs text-dim">Source: {plan.source}</p>}
            <div className="mt-4 flex gap-2"><Link href="/account/plans" className={buttonClass("secondary", "sm")}>Change plan</Link></div>
          </> : <><p className="text-muted">You do not have a plan.</p><Link href="/account/plans" className={buttonClass("primary", "sm", "mt-3")}>See plans</Link></>}
        </Card>
        <Card title="AutoPay">
          {auto.isLoading ? <Skeleton className="h-24" /> : auto.error ? <ErrorState title="AutoPay could not load" message={errMsg(auto.error)} onRetry={() => auto.refetch()} /> : a ? <>
            <p className="text-sm">Status: <Badge tone={a.renews ? "ok" : "neutral"} className="align-middle">{a.renews ? "renews automatically" : a.status}</Badge></p>
            {a.renews && a.nextChargeAt && <p className="mt-2 text-sm" data-testid="next-charge">Next charge: <strong>{a.renewalAmount !== undefined ? rupees(a.renewalAmount) : "the plan price"}</strong> on {fmtDate(a.nextChargeAt)}{a.plan ? ` for ${a.plan.name}` : ""}.</p>}
            {!a.renews && <p className="mt-2 text-sm text-muted">{a.cancelledAt ? `Stopped ${fmtDate(a.cancelledAt)}. ` : ""}{a.accessUntil ? `Your access continues until ${fmtDate(a.accessUntil)}.` : "No more automatic charges."}</p>}
            {a.renews && <div className="mt-4"><Button size="sm" variant="danger" onClick={() => setCancel(true)} data-testid="cancel-autopay">Stop AutoPay</Button></div>}
          </> : <p className="text-sm text-muted">Nothing renews automatically. {plan ? "Pay again before your plan ends, or subscribe with AutoPay from Plans." : "Subscribe with AutoPay from Plans to renew without thinking about it."}</p>}
        </Card>
      </div>

      <h2 className="mb-3 mt-8 font-semibold">Billing history</h2>
      {history.isLoading ? <Skeleton className="h-40" /> : history.error ? <ErrorState title="Billing history could not load" message={errMsg(history.error)} onRetry={() => history.refetch()} /> : !history.data?.items.length ? (
        <EmptyState title="No payments yet">Plan, rental and purchase receipts show up here.</EmptyState>
      ) : <>
        <Table caption="Billing history"><THead><Th>Date</Th><Th>Item</Th><Th>Amount</Th><Th>Status</Th><Th>Invoice</Th></THead><tbody>
          {history.data.items.map((p) => <PaymentRow key={p.id} p={p} />)}</tbody></Table>
        {history.data.total > PAGE && (
          <nav aria-label="Billing pages" className="mt-3 flex items-center justify-between text-sm text-muted">
            <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((n) => n - 1)}>Newer</Button>
            <span>Page {history.data.page} of {Math.max(1, Math.ceil(history.data.total / history.data.limit))}</span>
            <Button size="sm" variant="secondary" disabled={page * PAGE >= history.data.total} onClick={() => setPage((n) => n + 1)}>Older</Button>
          </nav>
        )}
      </>}

      <ConfirmDialog open={cancel} onClose={() => setCancel(false)} title="Stop AutoPay?"
        description={`No further charges will be made. You keep access${a?.accessUntil ? ` until ${fmtDate(a.accessUntil)}` : " until the end of the period you paid for"}. After that the plan ends unless you subscribe again.`}
        confirmLabel="Stop AutoPay" danger onConfirm={() => stop.mutateAsync()} />
    </>
  );
}

function PaymentRow({ p }: { p: ApiPayment }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const st = PAYMENT_STATUS[p.status] ?? { label: p.status, tone: "neutral" as const };
  // The invoice needs the login, so it cannot be a plain link: fetch it with the token, then hand the file to the browser.
  const download = async () => {
    setBusy(true);
    try {
      const file = await realApi.invoice(p.id);
      if ("url" in file) { window.open(file.url, "_blank", "noopener"); return; }
      const url = URL.createObjectURL(file.blob);
      const a = document.createElement("a");
      a.href = url; a.download = `${(p.invoiceNumber ?? `invoice-${p.id.slice(0, 8)}`).replace(/[\\/]/g, "-")}.pdf`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) { toast(payError(e).message, "bad"); } finally { setBusy(false); }
  };
  return (
    <Tr>
      <Td>{fmtDate(p.paidAt ?? p.createdAt)}</Td>
      <Td>{p.item}<span className="block text-xs text-dim">{KIND[p.kind]} · {PURPOSE[p.purpose]}{p.method ? ` · ${p.method.toUpperCase()}` : ""}{p.status === "failed" && p.failureReason ? ` · ${p.failureReason}` : ""}</span></Td>
      <Td>{rupees(p.amount)}{p.refunded > 0 && <span className="block text-xs text-dim">refunded {rupees(p.refunded)}</span>}</Td>
      <Td><Badge tone={st.tone}>{st.label}</Badge></Td>
      <Td>{p.hasInvoice ? <button type="button" onClick={download} disabled={busy} className="inline-flex items-center gap-1 text-amber hover:underline disabled:opacity-60" data-testid="invoice"><Download className="size-3.5" aria-hidden />{busy ? "Preparing…" : p.invoiceNumber ?? "Invoice"}</button> : <span className="text-dim">None</span>}</Td>
    </Tr>
  );
}

function TitleRow({ t, kind, now }: { t: OwnedTitle; kind: "buy" | "rent"; now: number }) {
  const active = kind === "buy" || rentalActive(t, now);
  const watch = t.type === "series" ? `/title/${t.slug}` : `/watch/${t.id}`;
  return (
    <li className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3" data-testid="my-title">
      <span className="block h-20 w-14 shrink-0 overflow-hidden rounded-md bg-surface-3"><SafeImg src={t.poster ?? ""} className="size-full" /></span>
      <div className="min-w-0 flex-1"><Link href={`/title/${t.slug}`} className="block truncate font-medium hover:text-amber">{t.name}</Link>
        <p className="text-sm text-muted">{kind === "buy" ? `Purchased ${fmtDate(t.at)}` : active ? <span className="text-amber" data-testid="countdown">Rented · {timeLeft(Date.parse(t.expiresAt!) - now)} left</span> : `Rental ended ${fmtDate(t.expiresAt)}`}</p></div>
      {active ? <Link href={watch} className={buttonClass("primary", "sm")}>{t.type === "series" ? "Open" : "Watch"}</Link> : <Link href={`/title/${t.slug}`} className={buttonClass("secondary", "sm")}>Rent again</Link>}
    </li>
  );
}
function Section({ title, items, kind, empty, now }: { title: string; items: OwnedTitle[]; kind: "buy" | "rent"; empty: string; now: number }) {
  return <section className="mb-8"><h2 className="mb-3 font-semibold">{title}</h2>{items.length ? <ul className="grid gap-2">{items.map((t) => <TitleRow key={`${kind}-${t.id}-${t.at}`} t={t} kind={kind} now={now} />)}</ul> : <p className="text-sm text-dim">{empty}</p>}</section>;
}

export function RealMyTitles() {
  const ent = useEntitlements();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  if (ent.isLoading) return <Skeleton className="h-64" />;
  if (ent.error) return <ErrorState title="My Titles could not load" message={errMsg(ent.error)} onRetry={() => ent.refetch()} />;
  const e = ent.data!;
  const live = e.rentals.filter((r) => rentalActive(r, now)); const past = e.rentals.filter((r) => !rentalActive(r, now));
  return (
    <>
      <PageHead title="My Titles" sub="Everything you can watch because of your plan, a purchase or a rental." />
      <section className="mb-8"><h2 className="mb-3 font-semibold">Subscribed</h2>
        {e.plan?.active ? <div className="rounded-xl border border-line bg-surface p-4 text-sm" data-testid="my-plan"><p><strong>{e.plan.view.name} {periodInfo(e.plan.view.period).label.toLowerCase()}</strong> includes every subscription title{e.plan.endsAt ? ` until ${fmtDate(e.plan.endsAt)}` : ""}.</p>{e.upcoming && <p className="mt-1 text-muted">Then {e.upcoming.view.name} from {fmtDate(e.upcoming.startsAt)}.</p>}<Link href="/browse" className="mt-2 inline-block text-amber hover:underline">Browse titles</Link></div>
          : <p className="text-sm text-dim">No plan. <Link href="/plans" className="text-amber hover:underline">See plans</Link></p>}
      </section>
      <Section title="Purchased" items={e.purchases} kind="buy" empty="Titles you buy stay here for good." now={now} />
      <Section title="Rented" items={live} kind="rent" empty="No active rentals." now={now} />
      {past.length > 0 && <Section title="Expired rentals" items={past} kind="rent" empty="None." now={now} />}
      {!e.purchases.length && !live.length && !e.plan?.active && <EmptyState icon={<Film className="size-8" />} title="Nothing here yet" action={<Link href="/browse" className={buttonClass("secondary")}>Browse titles</Link>}>Rent or buy a title from its page, or <Lock className="inline size-3.5" aria-hidden /> subscribe to a plan to unlock the catalogue.</EmptyState>}
    </>
  );
}
