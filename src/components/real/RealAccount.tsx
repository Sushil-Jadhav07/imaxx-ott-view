"use client";
/** /account, /account/settings and /account/devices against the real API (USER_API.md, section 4). */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Laptop, Smartphone, Tv } from "lucide-react";
import { useState } from "react";
import { Badge, Button, ConfirmDialog, Dialog, EmptyState, ErrorState, Field, Input, Notice, Select, Skeleton, Switch, useToast, PasswordInput } from "@/ui";
import { realApi, type ApiUser, type NotificationPrefs } from "@/api-client/real";
import { errCode, errMsg, fmtDate, fmtDateTime, useMe } from "@/lib/client";
import { OverviewCard } from "../account/pages1";
import { Card, PageHead } from "../account/AccountShell";
import { CodeStep } from "./parts";
import { PushDeviceSwitch } from "./PushDeviceSwitch";
import { useLanguages } from "./useLanguages";
import { useEntitlements } from "./useEntitlements";
import { periodInfo } from "@/api-client/billing";

/** One line for the account overview, from the same entitlements Plans and My Titles use. */
function PlanLine() {
  const ent = useEntitlements();
  if (ent.isLoading) return <p className="text-sm text-text/80">…</p>;
  if (ent.error) return <p className="text-sm text-text/80">{errMsg(ent.error)}</p>;
  const p = ent.data?.plan;
  return <p className="text-sm text-text/80">{p?.active ? `${p.view.name} (${periodInfo(p.view.period).label.toLowerCase()})${p.endsAt ? `, until ${fmtDate(p.endsAt)}` : ""}.` : "No plan yet."}{ent.data && ent.data.rentals.length + ent.data.purchases.length > 0 ? ` ${ent.data.purchases.length} bought, ${ent.data.rentals.length} rented.` : ""}</p>;
}

export function RealOverview() {
  const { me, profile } = useMe();
  const devices = useQuery({ queryKey: ["devices", "real"], queryFn: realApi.devices });
  if (!me?.real) return <Skeleton className="h-64" />;
  const u = me.real.user; const d = devices.data;
  return (
    <>
      <div className="mb-6"><h1 className="font-display text-5xl tracking-wide sm:text-6xl">Hello, {u.name.split(" ")[0] || "there"}</h1><p className="mt-1 text-[15px] text-text/80">Signed in as {u.email ?? u.phone}. Active profile: {profile?.name ?? "none"}.</p></div>
      <div className="grid gap-4 md:grid-cols-2">
        <OverviewCard title="Profiles" art="/imaxx/genres/genre-family.webp" pos="object-[75%_center]" cta="Manage profiles" href="/account/profiles">
          <p className="text-sm text-text/80">{me.profiles.length} of {me.real.maxProfiles} profiles used.</p>
        </OverviewCard>
        <OverviewCard title="Parental controls" art="/imaxx/promos/referral-banner.webp" cta="Parental controls" href="/account/parental">
          <p className="text-sm text-text/80">{me.real.accountHasPin ? "A parental PIN is set." : "No parental PIN yet."}</p>
        </OverviewCard>
        <OverviewCard title="Devices" art="/imaxx/shortcuts/shortcut-new-releases.webp" cta="Manage Devices" href="/account/devices">
          <p className="text-sm text-text/80">{d ? `${d.length} signed-in device${d.length === 1 ? "" : "s"}.` : devices.error ? errMsg(devices.error) : "…"}</p>
        </OverviewCard>
        <OverviewCard title="Plan" art="/imaxx/shortcuts/shortcut-top-10.webp" cta="Plans and billing" href="/account/plans">
          <PlanLine />
        </OverviewCard>
      </div>
    </>
  );
}

export function RealSettings() {
  const { me, error, refetch } = useMe();
  if (error) return <ErrorState message={errMsg(error)} onRetry={() => refetch()} />;
  if (!me?.real) return <Skeleton className="h-96" />;
  const u = me.real.user;
  return (
    <>
      <PageHead title="Settings" sub="Your details, notifications, password and account." />
      <div className="grid max-w-5xl gap-4 xl:grid-cols-2 xl:items-start xl:[&>:not(section)]:col-span-2">
        <ProfileDetails key={u.id} u={u} />
        {u.email && <EmailCard u={u} />}
        <Notifications prefs={u.notificationPrefs} />
        <PasswordCard u={u} />
        <DeleteCard />
      </div>
    </>
  );
}

/**
 * After signing yourself out: a full page load drops every cached query, and the signed-in guard
 * cannot redirect over the top of where we are going.
 */
const leave = (to: string) => window.location.assign(to);

const useRefreshMe = () => { const qc = useQueryClient(); return () => qc.invalidateQueries({ queryKey: ["me"] }); };

function ProfileDetails({ u }: { u: ApiUser }) {
  const refresh = useRefreshMe(); const { toast } = useToast();
  const [name, setName] = useState(u.name); const [phone, setPhone] = useState(u.phone ?? ""); const [language, setLanguage] = useState(u.language);
  const langs = useLanguages(language);
  // Only what changed is sent.
  const changes = {
    ...(name.trim() && name.trim() !== u.name ? { name: name.trim() } : {}),
    ...(phone.trim() && phone.trim() !== (u.phone ?? "") ? { phone: phone.replace(/[\s-]/g, "") } : {}),
    ...(language !== u.language ? { language } : {}),
  };
  const save = useMutation({ mutationFn: () => realApi.patchMe(changes), onSuccess: () => { toast("Settings saved"); refresh(); } });
  return (
    <Card title="Profile details">
      <form className="grid gap-4" noValidate onSubmit={(e) => { e.preventDefault(); if (Object.keys(changes).length) save.mutate(); }}>
        <Field label="Name" error={!name.trim() ? "Enter your name" : undefined}>{(p) => <Input {...p} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <Field label="Phone number" hint="10-digit Indian number">{(p) => <Input {...p} type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />}</Field>
        <Field label="App language" hint={langs.error ? "Could not load the language list." : undefined}>{(p) => <Select {...p} value={language} onChange={setLanguage} options={langs.options} />}</Field>
        {save.error && <Notice tone="bad">{errMsg(save.error)}</Notice>}
        <div><Button type="submit" loading={save.isPending} disabled={!Object.keys(changes).length}>Save changes</Button></div>
      </form>
    </Card>
  );
}

function EmailCard({ u }: { u: ApiUser }) {
  const refresh = useRefreshMe(); const { toast } = useToast();
  const [sent, setSent] = useState<{ expiresIn: number; resendAfter: number } | null>(null);
  const send = useMutation({ mutationFn: realApi.emailVerifySend, onSuccess: setSent });
  return (
    <Card title="Email">
      <p className="flex flex-wrap items-center gap-2 text-sm"><span className="break-all">{u.email}</span>{u.emailVerified ? <Badge tone="ok">Verified</Badge> : <Badge tone="warn">Not verified</Badge>}</p>
      {!u.emailVerified && (sent
        ? <div className="mt-4"><CodeStep sent={sent} onResend={() => realApi.emailVerifySend()} onSubmit={async (code) => { await realApi.emailVerify(code); toast("Email verified"); await refresh(); }} /></div>
        : <><Button variant="secondary" className="mt-3" loading={send.isPending} onClick={() => send.mutate()}>Send verification code</Button>{send.error && <Notice tone="bad" className="mt-3">{errMsg(send.error)}</Notice>}</>)}
    </Card>
  );
}

const TOGGLES: [keyof NotificationPrefs, string, string?][] = [
  ["push", "Push", "Reminders on this account"], ["email", "Email", "Account and security messages"], ["newReleases", "New releases"], ["offers", "Offers"],
];
function Notifications({ prefs }: { prefs: NotificationPrefs }) {
  const refresh = useRefreshMe();
  const save = useMutation({ mutationFn: (change: Partial<NotificationPrefs>) => realApi.patchMe({ notificationPrefs: change }), onSettled: refresh });
  const value = (k: keyof NotificationPrefs) => (save.isPending && save.variables && k in save.variables ? save.variables[k]! : prefs[k]);
  return (
    <Card title="Notifications">
      <div className="grid gap-4">
        {TOGGLES.map(([k, label, description]) => <Switch key={k} checked={value(k)} disabled={save.isPending} onChange={(v) => save.mutate({ [k]: v })} label={label} description={description} />)}
        {save.error && <Notice tone="bad">{errMsg(save.error)}</Notice>}
        <PushDeviceSwitch />
      </div>
    </Card>
  );
}

function PasswordCard({ u }: { u: ApiUser }) {
  const refresh = useRefreshMe();
  const [current, setCurrent] = useState(""); const [next, setNext] = useState(""); const [done, setDone] = useState(""); const [local, setLocal] = useState("");
  const save = useMutation({
    mutationFn: () => realApi.setPassword({ newPassword: next, ...(u.hasPassword ? { currentPassword: current } : {}) }),
    onSuccess: (r) => { setCurrent(""); setNext(""); setDone(r.signedOutDevices ? `Password saved. ${r.signedOutDevices} other device${r.signedOutDevices === 1 ? " was" : "s were"} signed out.` : "Password saved."); refresh(); },
  });
  return (
    <Card title={u.hasPassword ? "Change password" : "Set a password"}>
      <form className="grid gap-4" noValidate onSubmit={(e) => {
        e.preventDefault(); setDone(""); setLocal(""); save.reset();
        if (next.length < 8 || !/[A-Za-z]/.test(next) || !/\d/.test(next)) return setLocal("Use at least 8 characters, with a letter and a number.");
        if (u.hasPassword && !current) return setLocal("Enter your current password.");
        save.mutate();
      }}>
        {u.hasPassword && <Field label="Current password">{(p) => <PasswordInput {...p} autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />}</Field>}
        <Field label="New password" hint="At least 8 characters, with a letter and a number. Other devices are signed out.">{(p) => <PasswordInput {...p} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />}</Field>
        {(local || save.error) && <Notice tone="bad">{local || errMsg(save.error)}</Notice>}
        {done && <Notice tone="ok">{done}</Notice>}
        <div><Button type="submit" loading={save.isPending}>{u.hasPassword ? "Change password" : "Set password"}</Button></div>
      </form>
    </Card>
  );
}

function DeleteCard() {
  const [open, setOpen] = useState(false); const [word, setWord] = useState("");
  const del = useMutation({ mutationFn: realApi.deleteMe, onSuccess: (r) => leave(`/login?deleted=${encodeURIComponent(r.purgeAfter)}`) });
  return (
    <Card title="Delete account" className="border-bad/30">
      <p className="text-sm text-muted">Signs you out everywhere. You can restore the account for 30 days; after that it is removed for good.</p>
      <Button variant="danger" className="mt-3" onClick={() => { setWord(""); del.reset(); setOpen(true); }}>Delete my account</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Delete your account?" description="Type DELETE to confirm."
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button variant="danger" loading={del.isPending} disabled={word.trim() !== "DELETE"} onClick={() => del.mutate()}>Delete account</Button></>}>
        <Field label="Confirmation">{(p) => <Input {...p} value={word} onChange={(e) => setWord(e.target.value)} autoComplete="off" />}</Field>
        {del.error && <Notice tone="bad" className="mt-3">{errMsg(del.error)}</Notice>}
      </Dialog>
    </Card>
  );
}

const platformIcon = (p: string) => (p === "web" ? Laptop : /tv|stb/.test(p) ? Tv : Smartphone);
const PLATFORM: Record<string, string> = { web: "Web", android: "Android", ios: "iOS", android_tv: "Android TV", fire_tv: "Fire TV", jio_stb: "Jio set-top box" };

export function RealDevices() {
  const qc = useQueryClient(); const { toast } = useToast();
  const [target, setTarget] = useState<{ id: string; current: boolean; name: string } | null>(null);
  const q = useQuery({ queryKey: ["devices", "real"], queryFn: realApi.devices, refetchInterval: 30_000 });
  const head = <PageHead title="Devices" sub="Everywhere your account is signed in." />;
  if (q.isLoading) return <>{head}<Skeleton className="h-64" /></>;
  if (q.error) return <>{head}<ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} /></>;
  return (
    <>
      {head}
      {!q.data!.length ? <EmptyState title="No devices">Devices show here after you sign in on them.</EmptyState> : (
        <ul className="grid gap-2">
          {q.data!.map((d) => { const Icon = platformIcon(d.platform); const name = d.deviceName || PLATFORM[d.platform] || d.platform; return (
            <li key={d.id} data-testid="device-row" className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-4"><Icon className="size-6 text-muted" aria-hidden />
              <div className="min-w-0 flex-1"><p className="font-medium">{name} {d.isCurrent && <Badge tone="amber">This device</Badge>}</p>
                <p className="text-xs text-dim">{PLATFORM[d.platform] ?? d.platform}{d.appVersion ? ` ${d.appVersion}` : ""}. Last active {fmtDateTime(d.lastSeenAt)}, signed in {fmtDate(d.loggedInAt)}.</p></div>
              <Button variant="danger" size="sm" onClick={() => setTarget({ id: d.id, current: d.isCurrent, name })}>{d.isCurrent ? "Sign out" : "Remove"}</Button></li>); })}
        </ul>
      )}
      <ConfirmDialog open={!!target} onClose={() => setTarget(null)} danger title={target?.current ? "Sign out of this device?" : `Remove ${target?.name ?? "device"}?`}
        description={target?.current ? "You will need to log in again here." : "It is signed out immediately."} confirmLabel={target?.current ? "Sign out" : "Remove device"}
        onConfirm={async () => {
          try {
            const r = await realApi.removeDevice(target!.id);
            if (r.wasCurrentDevice) { leave("/"); return; }
            toast("Device removed");
          } catch (e) { if (errCode(e) !== "DEVICE_NOT_FOUND") throw e; }
          await qc.invalidateQueries({ queryKey: ["devices"] });
        }} />
    </>
  );
}
