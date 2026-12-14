"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Laptop, Smartphone, Tv } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Badge, Button, buttonClass, ConfirmDialog, Dialog, EmptyState, ErrorState, Field, Input, Notice, Select, Skeleton, Switch, useToast } from "@/ui";
import { api, errMsg, fmtDate, fmtDateTime, money, useMe } from "@/lib/client";
import { ProfilesManager } from "../Profiles";
import { Card, PageHead } from "./AccountShell";

export function Overview() {
  const { me, profile } = useMe();
  const billing = useQuery({ queryKey: ["billing"], queryFn: api.getBilling });
  const devices = useQuery({ queryKey: ["devices"], queryFn: api.getDevices });
  if (!me) return <Skeleton className="h-64" />;
  const b = billing.data;
  return (
    <>
      <PageHead title={`Hello, ${me.user.name.split(" ")[0]}`} sub={`Signed in as ${me.user.email}. Active profile: ${profile?.name ?? "none"}.`} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Card title="Plan">{b?.plan ? <><p className="text-xl font-semibold">{b.plan.name} {b.plan.period}</p><p className="text-sm text-muted">{b.subscription?.status === "trialing" ? "Free trial until" : "Renews"} {fmtDate(b.subscription?.renewsAt)} · AutoPay {b.subscription?.mandate.status}</p><Link href="/account/billing" className="mt-3 inline-block text-sm text-amber hover:underline">Manage billing</Link></> : <><p className="text-muted">No active plan.</p><Link href="/plans" className={buttonClass("primary", "sm", "mt-3")}>See plans</Link></>}</Card>
        <Card title="Coins"><p className="font-display text-5xl text-amber">{b?.coinBalance ?? "…"}</p><Link href="/account/rewards" className="text-sm text-amber hover:underline">Open rewards wallet</Link></Card>
        <Card title="Devices and screens"><p className="text-sm text-muted">{devices.data ? `${devices.data.devices.length} of ${devices.data.limits.devices} devices registered · ${devices.data.screensInUse} of ${devices.data.limits.screens} screens streaming` : "…"}</p><Link href="/account/devices" className="mt-2 inline-block text-sm text-amber hover:underline">Manage devices</Link></Card>
        <Card title="Family"><p className="text-sm text-muted">{me.profiles.length} profile{me.profiles.length > 1 ? "s" : ""}. Each has its own list, history and recommendations.</p><Link href="/account/parental" className="mt-2 inline-block text-sm text-amber hover:underline">Parental controls</Link></Card>
      </div>
    </>
  );
}

export function SettingsPage() {
  const { me } = useMe(); const qc = useQueryClient(); const { toast } = useToast(); const router = useRouter();
  const [f, setF] = useState<any>(null); const [err, setErr] = useState(""); const [del, setDel] = useState(false); const [confirm, setConfirm] = useState("");
  useEffect(() => { if (me && !f) setF({ name: me.user.name, language: me.user.language, whatsappPhone: me.user.whatsappPhone ?? "", notifications: me.user.notifications, downloads: me.user.downloads, dataSaver: me.user.dataSaver, purchasePinRequired: me.user.purchasePinRequired }); }, [me, f]);
  const save = useMutation({ mutationFn: () => api.updateMe(f), onSuccess: () => { toast("Settings saved"); setErr(""); qc.invalidateQueries({ queryKey: ["me"] }); qc.invalidateQueries({ queryKey: ["rewards"] }); }, onError: (e) => setErr(errMsg(e)) });
  if (!f || !me) return <Skeleton className="h-96" />;
  const n = f.notifications; const setN = (k: string, v: boolean) => setF({ ...f, notifications: { ...n, [k]: v } });
  return (
    <>
      <PageHead title="Settings" sub="Profile details, language and notification choices." />
      <div className="grid max-w-2xl gap-4">
        <Card title="Profile details">
          <div className="grid gap-4">
            <Field label="Name">{(p) => <Input {...p} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field>
            <Field label="Email" hint="Sign-in email cannot be changed in the demo">{(p) => <Input {...p} value={me.user.email} disabled />}</Field>
            <Field label="App language" hint="Used for suggestions. Audio and subtitle languages are chosen in the player.">{(p) => <Select {...p} value={f.language} onChange={(e) => setF({ ...f, language: e.target.value })}>{["English", "Hindi", "Tamil", "Telugu", "Bengali", "Marathi"].map((l) => <option key={l}>{l}</option>)}</Select>}</Field>
            <Field label="WhatsApp number" hint="With country code, digits only. Needed for WhatsApp updates.">{(p) => <Input {...p} inputMode="tel" placeholder="919876543210" value={f.whatsappPhone} onChange={(e) => setF({ ...f, whatsappPhone: e.target.value })} />}</Field>
          </div>
        </Card>
        <Card title="Notifications">
          <div className="grid gap-4">
            <Switch checked={n.email} onChange={(v) => setN("email", v)} label="Email" description="Account and security messages" />
            <Switch checked={n.push} onChange={(v) => setN("push", v)} label="Push" description="Reminders for upcoming titles" />
            <Switch checked={n.releases} onChange={(v) => setN("releases", v)} label="New releases" />
            <Switch checked={n.renewals} onChange={(v) => setN("renewals", v)} label="Renewal and payment alerts" />
            <Switch checked={n.whatsapp} onChange={(v) => setN("whatsapp", v)} label="WhatsApp updates (opt-in)" description="Subscription, renewal and new release messages. Demo: delivery is simulated." />
          </div>
        </Card>
        <Card title="Playback and security">
          <div className="grid gap-4"><Switch checked={f.dataSaver} onChange={(v) => setF({ ...f, dataSaver: v })} label="Data saver" description="Auto quality starts at the lowest rendition." />
            <Switch checked={f.purchasePinRequired} onChange={(v) => setF({ ...f, purchasePinRequired: v })} label="Ask for a PIN before purchases" description="Uses the PIN of a profile. Set one in Profiles first." /></div>
        </Card>
        {err && <Notice tone="bad">{err}</Notice>}
        <div className="flex gap-3"><Button loading={save.isPending} onClick={() => save.mutate()}>Save settings</Button></div>
        <Card title="Delete account" className="border-bad/30"><p className="text-sm text-muted">Removes your profiles, list and history and signs you out everywhere. This cannot be undone.</p><Button variant="danger" className="mt-3" onClick={() => setDel(true)}>Delete my account</Button></Card>
      </div>
      <Dialog open={del} onClose={() => setDel(false)} title="Delete your account?" description={`Type ${me.user.email} to confirm. This cannot be undone.`}
        footer={<><Button variant="ghost" onClick={() => setDel(false)}>Cancel</Button><Button variant="danger" disabled={confirm.trim().toLowerCase() !== me.user.email} onClick={async () => { try { await api.deleteAccount(confirm); qc.clear(); router.push("/"); router.refresh(); } catch (e) { setErr(errMsg(e)); setDel(false); } }}>Delete account</Button></>}>
        <Field label="Confirm email">{(p) => <Input {...p} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />}</Field>
      </Dialog>
    </>
  );
}

export const ProfilesPage = () => (<><PageHead title="Profiles" sub="Up to 5 profiles. Each one has its own list, history and recommendations." /><ProfilesManager /></>);
export const ParentalPage = () => (<><PageHead title="Parental controls" sub="Set age limits, PINs, blocked titles and daily screen time. Kids restrictions apply to browsing, search, direct links and playback." /><ProfilesManager parental /></>);

const kindIcon = { web: Laptop, tv: Tv, mobile: Smartphone } as const;
export function DevicesPage() {
  const qc = useQueryClient(); const { toast } = useToast(); const router = useRouter(); const [target, setTarget] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["devices"], queryFn: api.getDevices, refetchInterval: 15_000 });
  if (q.isLoading) return <Skeleton className="h-64" />;
  if (q.error) return <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} />;
  const d = q.data!;
  return (
    <>
      <PageHead title="Devices" sub="Registered devices and simultaneous screens are two separate limits on your plan." />
      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <Card title="Registered devices"><p className="font-display text-4xl">{d.devices.filter((x) => !x.blocked).length}<span className="text-2xl text-muted"> / {d.limits.devices}</span></p><p className="text-xs text-muted">Browsers and TVs signed in to your account.</p></Card>
        <Card title="Screens streaming now"><p className="font-display text-4xl">{d.screensInUse}<span className="text-2xl text-muted"> / {d.limits.screens}</span></p><p className="text-xs text-muted">Videos playing at the same moment.</p></Card>
      </div>
      <ul className="grid gap-2">
        {d.devices.map((x) => { const Icon = kindIcon[x.kind] ?? Laptop; return (
          <li key={x.id} data-testid="device-row" className="flex items-center gap-3 rounded-xl border border-line bg-surface p-4"><Icon className="size-6 text-muted" aria-hidden />
            <div className="min-w-0 flex-1"><p className="font-medium">{x.name} {x.current && <Badge tone="amber">This device</Badge>} {x.blocked && <Badge tone="bad">Over limit</Badge>}</p><p className="text-xs text-dim">Last active {fmtDateTime(x.lastActive)}</p></div>
            <Button variant="danger" size="sm" onClick={() => setTarget(x.id)}>{x.current ? "Sign out" : "Log out remotely"}</Button></li>); })}
      </ul>
      <ConfirmDialog open={!!target} onClose={() => setTarget(null)} title="Log out this device?" description="Anything playing there stops and it will need to sign in again. Demo: the stream is released immediately." confirmLabel="Log out device" danger
        onConfirm={async () => { const r = await api.removeDevice(target!); toast("Device logged out"); qc.invalidateQueries(); if (r.signedOut) router.push("/"); }} />
    </>
  );
}

export function NotificationsPage() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["notifications"], queryFn: api.getNotifications });
  const read = useMutation({ mutationFn: api.markNotificationsRead, onSuccess: () => { qc.invalidateQueries({ queryKey: ["notifications"] }); qc.invalidateQueries({ queryKey: ["me"] }); } });
  useEffect(() => { if (q.data?.items.some((n) => !n.read)) { const t = setTimeout(() => read.mutate(), 1500); return () => clearTimeout(t); } }, [q.data]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <PageHead title="Notifications" sub="Reminders, renewal and payment alerts, rewards and support replies." />
      {q.isLoading ? <Skeleton className="h-40" /> : q.error ? <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} /> : !q.data!.items.length ? <EmptyState title="All caught up">Reminders and alerts will appear here.</EmptyState> : (
        <ul className="grid gap-2">{q.data!.items.map((n) => (
          <li key={n.id} className={`rounded-xl border p-4 ${n.read ? "border-line bg-surface" : "border-amber/40 bg-amber/5"}`}><div className="flex flex-wrap items-center gap-2"><p className="font-medium">{n.title}</p><Badge tone={n.kind === "failure" ? "bad" : "neutral"}>{n.kind}</Badge>{n.simulated && <Badge tone="warn">Simulated WhatsApp</Badge>}</div><p className="text-sm text-muted">{n.body}</p><p className="mt-1 text-xs text-dim">{fmtDateTime(n.createdAt)}</p></li>))}</ul>
      )}
    </>
  );
}
export { money };
