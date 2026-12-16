"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Award, Check, Copy, Download, Flame, Gift, MessageCircle, Share2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge, Button, buttonClass, ConfirmDialog, EmptyState, ErrorState, Notice, Skeleton, Table, Td, Th, THead, Tr, useToast } from "@/ui";
import type { BillingOverview } from "@/contracts";
import { api, errMsg, fmtDate, fmtDateTime, money, timeLeft } from "@/lib/client";
import { Card, PageHead } from "./AccountShell";

export function BillingPage() {
  const qc = useQueryClient(); const { toast } = useToast();
  const q = useQuery({ queryKey: ["billing"], queryFn: api.getBilling });
  const [cancel, setCancel] = useState(false);
  const act = useMutation({ mutationFn: api.mandate, onSuccess: () => { qc.invalidateQueries(); toast("AutoPay updated (demo)"); }, onError: (e) => toast(errMsg(e), "bad") });
  const dev = useMutation({ mutationFn: async (k: "fail" | "renew") => { if (k === "fail") await api.devFailNextRenewal(); await api.devForceRenewal(); }, onSuccess: () => { qc.invalidateQueries(); toast("Renewal simulated"); }, onError: (e) => toast(errMsg(e), "bad") });
  if (q.isLoading) return <Skeleton className="h-96" />;
  if (q.error) return <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} />;
  const b = q.data!; const s = b.subscription; const m = s?.mandate;
  return (
    <>
      <PageHead title="Billing and AutoPay" sub="Plan, renewal date, AutoPay mandate and invoices. Everything here is a demo: no real mandate or payment exists." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Plan">
          {b.plan && s ? <>
            <p className="text-2xl font-semibold">{b.plan.name} {b.plan.period} <Badge tone={s.status === "active" ? "ok" : s.status === "past_due" ? "bad" : "info"}>{s.status.replace("_", " ")}</Badge></p>
            <p className="mt-1 text-sm text-muted" data-testid="renewal-date">{s.status === "cancelled" ? "Ends" : s.status === "trialing" ? "Trial ends" : "Next renewal"} {fmtDate(s.renewsAt)}{s.pendingPlanId ? ` · changes to ${s.pendingPlanId}` : ""}</p>
            {s.lastFailure && <Notice tone="bad" className="mt-3" title="Last renewal failed">{s.lastFailure.reason}. Retry from AutoPay below.</Notice>}
            <div className="mt-4 flex gap-2"><Link href="/account/plans" className={buttonClass("secondary", "sm")}>Upgrade or downgrade</Link></div>
          </> : <><p className="text-muted">You do not have a plan.</p><Link href="/account/plans" className={buttonClass("primary", "sm", "mt-3")}>See plans</Link></>}
        </Card>
        <Card title="AutoPay mandate (demo)">
          <p className="text-sm">Status: <Badge tone={m?.status === "active" ? "ok" : m?.status === "paused" ? "warn" : "neutral"}>{m?.status ?? "none"}</Badge> <span className="text-muted">{m?.method}</span></p>
          {m?.consentedAt && <p className="mt-1 text-xs text-dim">Approved {fmtDateTime(m.consentedAt)}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {s && m?.status !== "active" && <Button size="sm" loading={act.isPending} onClick={() => act.mutate(m?.status === "paused" ? "resume" : "consent")}>{m?.status === "paused" ? "Resume AutoPay" : "Approve AutoPay"}</Button>}
            {m?.status === "active" && <Button size="sm" variant="secondary" onClick={() => act.mutate("pause")}>Pause</Button>}
            {s && m?.status !== "cancelled" && m?.status !== "none" && <Button size="sm" variant="danger" onClick={() => setCancel(true)}>Cancel AutoPay</Button>}
          </div>
        </Card>
      </div>
      {b.notifications.length > 0 && <Card title="Renewal and failure alerts" className="mt-4"><ul className="grid gap-2">{b.notifications.map((n) => <li key={n.id} className="text-sm"><Badge tone={n.kind === "failure" ? "bad" : "neutral"}>{n.kind}</Badge> <span className="font-medium">{n.title}</span> <span className="text-muted">{n.body}</span> <span className="text-xs text-dim">{fmtDateTime(n.createdAt)}</span></li>)}</ul></Card>}
      <h2 className="mb-3 mt-8 font-semibold">Billing history</h2>
      {b.transactions.length === 0 ? <EmptyState title="No payments yet">Plan and purchase receipts show up here.</EmptyState> : (
        <Table caption="Billing history"><THead><Th>Date</Th><Th>Item</Th><Th>Amount</Th><Th>Status</Th><Th>Invoice</Th></THead><tbody>
          {b.transactions.map((t) => <Tr key={t.id}><Td>{fmtDate(t.createdAt)}</Td><Td>{t.targetName}{t.note && <span className="block text-xs text-dim">{t.note}</span>}</Td><Td>{money(t.amount)}</Td><Td><Badge tone={t.status === "succeeded" ? "ok" : t.status === "failed" ? "bad" : "neutral"}>{t.status}</Badge></Td>
            <Td>{t.status !== "failed" ? <a href={api.invoiceUrl(t.id)} download className="inline-flex items-center gap-1 text-amber hover:underline"><Download className="size-3.5" aria-hidden />DEMO PDF</a> : <span className="text-dim">None</span>}</Td></Tr>)}</tbody></Table>
      )}
      {s && <Card title="Demo tools" className="mt-8 border-amber/30"><p className="mb-3 text-sm text-muted">Simulate what a payment provider would do at renewal time.</p><div className="flex flex-wrap gap-2"><Button size="sm" variant="secondary" onClick={() => dev.mutate("renew")} loading={dev.isPending}>Run renewal now (success)</Button><Button size="sm" variant="secondary" onClick={() => dev.mutate("fail")} loading={dev.isPending}>Run renewal now (fails)</Button></div></Card>}
      <ConfirmDialog open={cancel} onClose={() => setCancel(false)} title="Cancel AutoPay?" description={`You keep access until ${fmtDate(s?.renewsAt)}. After that the plan ends unless you approve AutoPay again.`} confirmLabel="Cancel AutoPay" danger onConfirm={() => act.mutateAsync("cancel")} />
    </>
  );
}

type Ent = BillingOverview["entitlements"][number];
function TitleRow({ e, now, onExpire }: { e: Ent; now: number; onExpire: (titleId: string) => void }) {
  return (
    <li className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3" data-testid="my-title"><img src={e.poster} alt="" className="h-20 w-14 rounded-md object-cover" /><div className="min-w-0 flex-1"><p className="truncate font-medium">{e.titleName}</p>
      <p className="text-sm text-muted">{e.kind === "buy" ? "Purchased" : e.active ? <span className="text-amber" data-testid="countdown">Rented · {timeLeft(Date.parse(e.expiresAt!) - now)}</span> : `Rental ended ${fmtDate(e.expiresAt)}`}</p></div>
      {e.active ? <Link href={`/watch/${e.titleId}`} className={buttonClass("primary", "sm")}>Watch</Link> : <Link href={`/title/${e.titleId}`} className={buttonClass("secondary", "sm")}>Rent again</Link>}
      {e.kind === "rent" && e.active && <button onClick={() => onExpire(e.titleId)} className="text-xs text-dim underline hover:text-white" title="Demo tool">Expire now (demo)</button>}</li>
  );
}
function TitleSection({ title, items, empty, now, onExpire }: { title: string; items: Ent[]; empty: string; now: number; onExpire: (titleId: string) => void }) {
  return <section className="mb-8"><h2 className="mb-3 font-semibold">{title}</h2>{items.length ? <ul className="grid gap-2">{items.map((e) => <TitleRow key={e.id} e={e} now={now} onExpire={onExpire} />)}</ul> : <p className="text-sm text-dim">{empty}</p>}</section>;
}

export function MyTitlesPage() {
  const qc = useQueryClient(); const { toast } = useToast();
  const q = useQuery({ queryKey: ["billing"], queryFn: api.getBilling });
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const expire = useMutation({ mutationFn: api.devExpireRental, onSuccess: () => { qc.invalidateQueries(); toast("Rental expired (demo)"); } });
  if (q.isLoading) return <Skeleton className="h-64" />;
  if (q.error) return <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} />;
  const b = q.data!;
  const group = (k: "rent" | "buy", active: boolean) => b.entitlements.filter((e) => e.kind === k && (k === "buy" || e.active === active));
  return (
    <>
      <PageHead title="My Titles" sub="Everything you can watch because of your plan, a purchase or a rental." />
      <section className="mb-8"><h2 className="mb-3 font-semibold">Subscribed</h2>{b.plan && b.subscription ? <div className="rounded-xl border border-line bg-surface p-4 text-sm"><p><strong>{b.plan.name} {b.plan.period}</strong> includes all subscription titles until {fmtDate(b.subscription.renewsAt)}.</p><Link href="/browse" className="mt-2 inline-block text-amber hover:underline">Browse included titles</Link></div> : <p className="text-sm text-dim">No plan. <Link href="/plans" className="text-amber hover:underline">See plans</Link></p>}</section>
      <TitleSection title="Purchased" items={group("buy", true)} empty="Titles you buy stay here for good." now={now} onExpire={expire.mutate} />
      <TitleSection title="Rented" items={group("rent", true)} empty="No active rentals." now={now} onExpire={expire.mutate} />
      <TitleSection title="Expired rentals" items={group("rent", false)} empty="None." now={now} onExpire={expire.mutate} />
    </>
  );
}

export function RewardsPage() {
  const qc = useQueryClient(); const { toast } = useToast();
  const q = useQuery({ queryKey: ["rewards"], queryFn: api.getRewards });
  const [redeem, setRedeem] = useState<string | null>(null);
  const checkin = useMutation({ mutationFn: api.checkIn, onSuccess: (r) => { toast(r.capped ? "Checked in. Daily cap reached, no coins added." : `+${r.granted + r.bonus} coins. ${r.streak}-day streak!`); qc.invalidateQueries({ queryKey: ["rewards"] }); qc.invalidateQueries({ queryKey: ["me"] }); }, onError: (e) => toast(errMsg(e), "bad") });
  if (q.isLoading) return <Skeleton className="h-96" />;
  if (q.error) return <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} />;
  const r = q.data!; const opt = r.config.redemptions.find((x) => x.id === redeem);
  return (
    <>
      <PageHead title="Rewards" sub="Earn coins for signing up, checking in, watching and completing your profile. Daily earning is capped." />
      <div className="grid gap-4 md:grid-cols-3">
        <Card title="Wallet"><p className="font-display text-6xl text-amber" data-testid="balance">{r.balance}</p><p className="text-xs text-muted">coins · about {money(Math.round(r.balance * r.coinValueInr))} value</p>{r.expiring.coins > 0 && <p className="mt-2 text-xs text-warn">{r.expiring.coins} coins expire {fmtDate(r.expiring.at)}</p>}</Card>
        <Card title="Daily check-in"><p className="flex items-center gap-2 text-lg font-semibold"><Flame className="size-5 text-amber" aria-hidden />{r.streak}-day streak</p><Button className="mt-3" loading={checkin.isPending} disabled={r.checkedInToday} onClick={() => checkin.mutate()} data-testid="checkin">{r.checkedInToday ? "Checked in today" : `Check in (+${r.config.checkin})`}</Button></Card>
        <Card title="Today"><p className="text-sm text-muted">Earned from check-ins and watching: <strong className="text-white">{r.earnedToday}</strong> of {r.dailyCap} daily cap.</p><div className="mt-2 h-2 rounded-full bg-surface-3"><div className="h-full rounded-full bg-amber" style={{ width: `${Math.min(100, (r.earnedToday / r.dailyCap) * 100)}%` }} /></div></Card>
      </div>
      <h2 className="mb-3 mt-8 font-semibold">Badges</h2>
      <ul className="grid gap-3 sm:grid-cols-3">{r.badges.map((b) => <li key={b.id} className={`flex items-center gap-3 rounded-xl border p-3 ${b.earned ? "border-amber/50 bg-amber/8" : "border-line bg-surface opacity-70"}`}><Award className={`size-8 ${b.earned ? "text-amber" : "text-dim"}`} aria-hidden /><div><p className="text-sm font-medium">{b.label}</p><p className="text-xs text-muted">{b.earned ? "Earned" : b.hint}</p></div></li>)}</ul>
      <h2 className="mb-3 mt-8 font-semibold">Redeem coins</h2>
      <ul className="grid gap-3 sm:grid-cols-3">{r.config.redemptions.map((o) => <li key={o.id} className="grid gap-2 rounded-xl border border-line bg-surface p-4"><Gift className="size-5 text-amber" aria-hidden /><p className="font-medium">{o.label}</p><p className="text-xs text-muted">{o.description}</p><Button size="sm" variant="secondary" disabled={r.balance < o.cost} onClick={() => setRedeem(o.id)}>{o.cost} coins</Button></li>)}</ul>
      <h2 className="mb-3 mt-8 font-semibold">Earning history</h2>
      {r.ledger.length === 0 ? <EmptyState title="No activity yet" /> : <Table caption="Coin ledger"><THead><Th>Date</Th><Th>What</Th><Th>Coins</Th><Th>Expires</Th></THead><tbody>{r.ledger.map((l) => <Tr key={l.id}><Td>{fmtDate(l.createdAt)}</Td><Td>{l.label}</Td><Td className={l.coins > 0 ? "text-ok" : "text-bad"}>{l.coins > 0 ? "+" : ""}{l.coins}</Td><Td className="text-dim">{l.expiresAt ? fmtDate(l.expiresAt) : ""}</Td></Tr>)}</tbody></Table>}
      <ConfirmDialog open={!!opt} onClose={() => setRedeem(null)} title={`Redeem ${opt?.label}?`} description={`This uses ${opt?.cost} coins.`} confirmLabel="Redeem" onConfirm={async () => { const res = await api.redeem(opt!.id); toast(res.message); qc.invalidateQueries(); }} />
    </>
  );
}

export function ReferralsPage() {
  const { toast } = useToast();
  const q = useQuery({ queryKey: ["referrals"], queryFn: api.getReferrals });
  const [copied, setCopied] = useState("");
  if (q.isLoading) return <Skeleton className="h-96" />;
  if (q.error) return <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} />;
  const r = q.data!;
  const link = typeof window !== "undefined" ? r.link.replace(/^https?:\/\/[^/]+/, window.location.origin) : r.link;
  const msg = `Join me on IMAXX TV and we both get coins. Use my code ${r.code}: ${link}`;
  const copy = async (what: string, text: string) => { try { await navigator.clipboard.writeText(text); setCopied(what); toast(`${what} copied`); setTimeout(() => setCopied(""), 2000); } catch { toast("Copy is blocked in this browser. Select the text and copy it manually.", "bad"); } };
  const share = async () => { if (navigator.share) { try { await navigator.share({ title: "IMAXX TV", text: msg, url: link }); } catch { /* cancelled */ } } else copy("Invite message", msg); };
  const status: Record<string, { tone: "neutral" | "warn" | "ok"; text: string }> = { signed_up: { tone: "neutral", text: "Signed up" }, verified: { tone: "warn", text: r.config.qualifyOn === "plan" ? "Verified, waiting for a plan" : "Verified" }, qualified: { tone: "ok", text: "Rewarded" } };
  return (
    <>
      <PageHead title="Refer a friend" sub={`You get ${r.config.referrerCoins} coins and your friend gets ${r.config.inviteeCoins} when they ${r.config.qualifyOn === "plan" ? "buy a plan" : "verify their account"}.`} />
      <Card><p className="text-xs text-muted">Your referral code</p><p className="font-display text-6xl tracking-wider text-amber" data-testid="ref-code">{r.code}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2"><input readOnly value={link} aria-label="Referral link" className="h-10 min-w-0 flex-1 rounded-md border border-line bg-surface-2 px-3 text-sm" onFocus={(e) => e.currentTarget.select()} />
          <Button variant="secondary" onClick={() => copy("Link", link)}>{copied === "Link" ? <Check className="size-4" /> : <Copy className="size-4" />}Copy link</Button><Button variant="secondary" onClick={() => copy("Code", r.code)}>Copy code</Button><Button onClick={share}><Share2 className="size-4" />Share</Button>
          <a href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer" className={buttonClass("secondary")}><MessageCircle className="size-4" />WhatsApp</a></div></Card>
      <div className="mt-4 grid gap-4 sm:grid-cols-3"><Card title="Invited"><p className="font-display text-5xl">{r.referrals.length}</p></Card><Card title="Rewarded"><p className="font-display text-5xl">{r.qualified}</p></Card><Card title="Coins earned"><p className="font-display text-5xl text-amber">{r.earned}</p></Card></div>
      <Card title="Milestones" className="mt-4"><ul className="grid gap-2 sm:grid-cols-3">{r.config.milestones.map((m) => <li key={m.count} className={`rounded-lg border p-3 text-sm ${r.qualified >= m.count ? "border-amber/50 bg-amber/8" : "border-line"}`}><p className="font-medium">{m.count} friends</p><p className="text-muted">+{m.bonus} bonus coins {r.qualified >= m.count && <Badge tone="ok">Done</Badge>}</p></li>)}</ul></Card>
      <h2 className="mb-3 mt-8 font-semibold">Invite status</h2>
      {!r.referrals.length ? <EmptyState title="No invites yet">Share your link to get started.</EmptyState> : <Table caption="Invites"><THead><Th>Friend</Th><Th>Joined</Th><Th>Status</Th></THead><tbody>{r.referrals.map((x) => <Tr key={x.id}><Td>{x.inviteeName}</Td><Td>{fmtDate(x.createdAt)}</Td><Td><Badge tone={status[x.status].tone}>{status[x.status].text}</Badge></Td></Tr>)}</tbody></Table>}
    </>
  );
}
