"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { LANGUAGES, ProfileInput, type Profile } from "@/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, Pencil, Plus, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Badge, Button, Dialog, Field, Input, Notice, Select, Skeleton, Switch, useToast } from "@/ui";
import { api, errCode, errMsg, needsPin, useMe } from "@/lib/client";
import { REAL_AUTH } from "@/lib/flags";
import { PinDialog } from "./PinDialog";
import { RealProfileEditor } from "./real/RealProfileEditor";

const COLORS = ["#FFB33C", "#3CC7FF", "#7DD87F", "#FF7A8A", "#B28CFF", "#FF9F5A"];
const Avatar = ({ p, size = 96 }: { p: Pick<Profile, "name" | "color" | "kids">; size?: number }) => (
  <span className="relative grid place-items-center rounded-2xl font-display text-black" style={{ background: p.color, width: size, height: size, fontSize: size * 0.5 }}>{p.name[0]}
    {p.kids && <span className="absolute -bottom-1 -right-1 rounded-full bg-ok px-1.5 py-0.5 font-sans text-[10px] font-bold">KIDS</span>}</span>
);

/** "Who's watching?" picker. Used at /profiles and by the TV preview. */
export function ProfilePicker({ onPicked, tv }: { onPicked?: () => void; tv?: boolean }) {
  const { me, loading } = useMe();
  const qc = useQueryClient(); const router = useRouter(); const sp = useSearchParams();
  const next = sp.get("next") && sp.get("next")!.startsWith("/") ? sp.get("next")! : "/";
  const { toast } = useToast();
  const [pinFor, setPinFor] = useState<Profile | null>(null); const [pin, setPin] = useState(""); const [err, setErr] = useState("");
  const pick = useMutation({
    mutationFn: ({ id, pin }: { id: string; pin?: string }) => api.selectProfile(id, pin),
    onSuccess: async () => { setPinFor(null); await qc.invalidateQueries(); if (onPicked) onPicked(); else { router.replace(next); router.refresh(); } },
    onError: (e, v) => {
      const code = errCode(e);
      if (code === "pin_invalid" || code === "PIN_INVALID" || (pinFor && code === "RATE_LIMITED")) { setErr(errMsg(e)); setPin(""); }
      else if (code === "PROFILE_LOCKED") setPinFor(me?.profiles.find((p) => p.id === v.id) ?? null);
      else toast(errMsg(e), "bad");
    },
  });
  useEffect(() => { const want = sp.get("pick"); if (want && me) { const p = me.profiles.find((x) => x.id === want); if (p && needsPin(me, p)) setPinFor(p); } }, [sp, me]);
  if (loading || !me) return <div className="flex justify-center gap-6 p-12">{[0, 1, 2].map((i) => <Skeleton key={i} className="size-28" />)}</div>;
  return (
    <div className={`mx-auto grid max-w-3xl place-items-center gap-8 px-4 py-12 text-center ${tv ? "min-h-dvh content-center" : ""}`}>
      <h1 className={`font-display ${tv ? "text-7xl" : "text-5xl"}`}>Who is watching?</h1>
      <ul className="flex flex-wrap justify-center gap-6">
        {me.profiles.map((p) => (
          <li key={p.id}>
            <button data-tv data-testid={`profile-${p.name}`} onClick={() => { setErr(""); setPin(""); if (needsPin(me, p)) setPinFor(p); else pick.mutate({ id: p.id }); }}
              className="group grid justify-items-center gap-2 rounded-2xl p-2 outline-offset-4 transition hover:bg-white/5 focus-visible:bg-white/8">
              <Avatar p={p} size={tv ? 140 : 104} />
              <span className="flex items-center gap-1 text-base font-medium group-hover:text-amber">{p.name}{p.pinLocked && <Lock className="size-3.5 text-muted" aria-label="PIN protected" />}</span>
              {p.id === me.activeProfileId && <span className="text-xs text-amber">Active</span>}
            </button>
          </li>
        ))}
      </ul>
      {!tv && <Button variant="secondary" onClick={() => router.push("/account/profiles")}>Manage profiles</Button>}
      <Dialog open={!!pinFor} onClose={() => setPinFor(null)} title={`Enter PIN for ${pinFor?.name ?? ""}`} description={REAL_AUTH ? "This profile is locked. Enter your account's parental PIN." : "This profile is locked. Demo: Meera's PIN is 1234."}
        footer={<><Button variant="ghost" onClick={() => setPinFor(null)}>Cancel</Button><Button loading={pick.isPending} onClick={() => pinFor && pick.mutate({ id: pinFor.id, pin })}>Unlock</Button></>}>
        <form onSubmit={(e) => { e.preventDefault(); pinFor && pick.mutate({ id: pinFor.id, pin }); }}>
          <Field label="4-digit PIN" error={err}>{(p) => <Input {...p} type="password" inputMode="numeric" maxLength={4} autoFocus value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} className="text-center text-2xl tracking-[0.6em]" />}</Field>
        </form>
      </Dialog>
      {REAL_AUTH && !tv && me.profiles.some((p) => p.pinLocked) && <Link href="/account/parental" className="text-sm text-amber underline">Forgot the PIN?</Link>}
    </div>
  );
}

type FormVals = { name: string; kids: boolean; maxAge: number; color: string; language: string; pin?: string; pinLocked: boolean; dailyLimitMin?: number | null; blockedTitleIds?: string[] };

export function ProfileEditor({ profile, open, onClose, parental }: { profile?: Profile; open: boolean; onClose: () => void; parental?: boolean }) {
  const qc = useQueryClient(); const { toast } = useToast();
  const [serverErr, setServerErr] = useState(""); const [pinAsk, setPinAsk] = useState(false);
  const catalog = useQuery({ queryKey: ["titles", "all-for-block"], queryFn: () => api.listTitles({}), enabled: open && !!parental });
  const { register, handleSubmit, control, watch, reset, setValue, formState: { errors, isSubmitting } } = useForm<FormVals>({ resolver: zodResolver(ProfileInput) as never });
  useEffect(() => { if (open) { setServerErr(""); reset({ name: profile?.name ?? "", kids: profile?.kids ?? false, maxAge: profile?.maxAge ?? 18, color: profile?.color ?? COLORS[0], language: profile?.language ?? "English", pin: undefined, pinLocked: profile?.pinLocked ?? false, dailyLimitMin: profile?.dailyLimitMin ?? null, blockedTitleIds: profile?.blockedTitleIds ?? [] }); } }, [open, profile, reset]);
  const kids = watch("kids"); const blocked = watch("blockedTitleIds") ?? [];
  const save = handleSubmit(async (v) => {
    setServerErr("");
    const body = { ...v, pin: v.pin === "" ? undefined : v.pin, dailyLimitMin: v.dailyLimitMin || null };
    try { if (profile) await api.updateProfile(profile.id, body); else await api.createProfile(body); toast(profile ? "Profile saved" : "Profile created"); await qc.invalidateQueries(); onClose(); }
    catch (e) { if (errCode(e) === "pin_required") setPinAsk(true); else setServerErr(errMsg(e)); }
  });
  const remove = async () => { if (!profile) return; try { await api.deleteProfile(profile.id); toast("Profile deleted"); await qc.invalidateQueries(); onClose(); } catch (e) { if (errCode(e) === "pin_required") setPinAsk(true); else setServerErr(errMsg(e)); } };
  return (
    <>
      <Dialog open={open} onClose={onClose} title={profile ? `Edit ${profile.name}` : "Add profile"} description={parental ? "Age limits, PINs, blocked titles and daily screen time." : undefined}
        footer={<>{profile && <Button variant="danger" onClick={remove} className="mr-auto">Delete</Button>}<Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={isSubmitting} onClick={save}>Save</Button></>}>
        <form className="grid gap-4" onSubmit={save} noValidate>
          <Field label="Name" error={errors.name?.message}>{(p) => <Input {...p} {...register("name")} />}</Field>
          <fieldset><legend className="mb-1.5 text-[13px] font-medium text-muted">Colour</legend>
            <Controller control={control} name="color" render={({ field }) => (<div className="flex gap-2">{COLORS.map((c) => <button type="button" key={c} aria-label={`Colour ${c}`} aria-pressed={field.value === c} onClick={() => field.onChange(c)} className={`size-8 rounded-full border-2 ${field.value === c ? "border-white" : "border-transparent"}`} style={{ background: c }} />)}</div>)} />
          </fieldset>
          <Controller control={control} name="kids" render={({ field }) => <Switch checked={field.value} onChange={(v) => { field.onChange(v); if (v) setValue("maxAge", 7); }} label="Kids profile" description="Child-friendly home. Only age-appropriate kids titles, no reviews or purchases." />} />
          <Field label="Allowed age rating" hint={kids ? "Kids profiles top out at 12+" : "Titles rated above this need the profile PIN or are hidden"}>{(p) => (
            <Controller control={control} name="maxAge" render={({ field }) => <Select {...p} value={String(field.value)} onChange={(v) => field.onChange(Number(v))} options={[0, 7, 13, 16, 18].filter((a) => !kids || a <= 12).map((a) => ({ value: String(a), label: a === 0 ? "U (all ages)" : `${a}+` }))} />} />)}</Field>
          <Field label="Language preference">{(p) => <Controller control={control} name="language" render={({ field }) => <Select {...p} value={field.value} onChange={field.onChange} options={[...LANGUAGES]} />} />}</Field>
          <Field label={profile?.pin ? "New PIN (leave blank to keep)" : "PIN (optional)"} hint="4 digits. Protects the profile, restricted titles and purchases." error={errors.pin?.message}>{(p) => <Input {...p} inputMode="numeric" maxLength={4} autoComplete="off" {...register("pin")} />}</Field>
          <Controller control={control} name="pinLocked" render={({ field }) => <Switch checked={field.value} onChange={field.onChange} label="Require PIN to open this profile" />} />
          {parental && (
            <>
              <Field label="Daily screen time (minutes)" hint="Leave empty for no limit. Playback stops and cannot start once reached.">{(p) => <Input {...p} type="number" min={0} max={720} {...register("dailyLimitMin", { setValueAs: (v) => (v === "" || v === null ? null : Number(v)) })} />}</Field>
              <fieldset><legend className="mb-1.5 text-[13px] font-medium text-muted">Blocked titles ({blocked.length})</legend>
                <div className="max-h-44 overflow-y-auto rounded-md border border-line p-2">{catalog.isLoading ? <Skeleton className="h-20" /> : catalog.data?.items.map((t) => (
                  <label key={t.id} className="flex items-center gap-2 rounded px-2 py-1 text-sm hover:bg-white/5"><input type="checkbox" checked={blocked.includes(t.id)} onChange={(e) => setValue("blockedTitleIds", e.target.checked ? [...blocked, t.id] : blocked.filter((x) => x !== t.id))} className="accent-amber" />{t.name}<span className="ml-auto text-xs text-dim">{t.ageRating === 0 ? "U" : `${t.ageRating}+`}</span></label>))}</div>
              </fieldset>
            </>
          )}
          {serverErr && <Notice tone="bad">{serverErr}</Notice>}
        </form>
      </Dialog>
      <PinDialog open={pinAsk} scope="profile" profileId={profile?.id} onClose={() => setPinAsk(false)} onVerified={() => { setPinAsk(false); toast("PIN accepted. Try again."); }} title="PIN needed" description="Enter this profile's PIN to change or delete it." />
    </>
  );
}

export function ProfilesManager({ parental }: { parental?: boolean }) {
  const { me, loading } = useMe();
  const [editing, setEditing] = useState<Profile | undefined>(); const [open, setOpen] = useState(false);
  if (loading || !me) return <Skeleton className="h-48" />;
  return (
    <div className="grid gap-4">
      <ul className="grid gap-3 sm:grid-cols-2">
        {me.profiles.map((p) => <li key={p.id}><ProfileRow p={p} parental={parental} onEdit={() => { setEditing(p); setOpen(true); }} /></li>)}
        {me.profiles.length < (me.real?.maxProfiles ?? 5) && <li><button onClick={() => { setEditing(undefined); setOpen(true); }} className="flex h-full min-h-24 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line text-muted hover:border-amber hover:text-white"><Plus className="size-5" />Add profile</button></li>}
      </ul>
      {REAL_AUTH ? <RealProfileEditor profile={editing} open={open} onClose={() => setOpen(false)} />
        : <ProfileEditor profile={editing} open={open} onClose={() => setOpen(false)} parental={parental} />}
    </div>
  );
}

function ProfileRow({ p, onEdit, parental }: { p: Profile; onEdit: () => void; parental?: boolean }) {
  const act = useQuery({ queryKey: ["activity", p.id], queryFn: () => api.getProfileActivity(p.id), enabled: !!parental && !REAL_AUTH });
  const max = Math.max(1, ...(act.data?.days.map((d) => d.minutes) ?? [1]));
  return (
    <div className="grid gap-3 rounded-xl border border-line bg-surface p-4">
      <div className="flex items-center gap-3">
        <Avatar p={p} size={48} />
        <div className="min-w-0 flex-1"><p className="truncate font-semibold">{p.name}</p>
          <p className="flex flex-wrap gap-1.5 pt-1">{p.kids && <Badge tone="ok">Kids</Badge>}<Badge>Up to {p.maxAge === 0 ? "U" : p.maxAge + "+"}</Badge>{(p.pin || (REAL_AUTH && p.pinLocked)) && <Badge tone="amber"><Lock className="size-3" />PIN{p.pinLocked ? " lock" : ""}</Badge>}{p.dailyLimitMin ? <Badge tone="info">{p.dailyLimitMin} min/day</Badge> : null}{p.blockedTitleIds.length ? <Badge tone="warn">{p.blockedTitleIds.length} blocked</Badge> : null}</p></div>
        <Button variant="secondary" size="sm" onClick={onEdit}>{parental ? <ShieldCheck className="size-4" /> : <Pencil className="size-4" />}{parental ? "Controls" : "Edit"}</Button>
      </div>
      {parental && act.data && (
        <div>
          <p className="mb-1 text-xs text-muted">Watch activity, last 7 days (minutes). Today: {act.data.todayMinutes}{act.data.limitMin ? ` of ${act.data.limitMin}` : ""}</p>
          <div className="flex h-12 items-end gap-1" role="img" aria-label={`Minutes watched per day: ${act.data.days.map((d) => d.minutes).join(", ")}`}>{act.data.days.map((d) => <span key={d.date} title={`${d.date}: ${d.minutes} min`} className="flex-1 rounded-sm bg-amber/70" style={{ height: `${Math.max(6, (d.minutes / max) * 100)}%` }} />)}</div>
          {act.data.recent.length > 0 && <p className="mt-2 truncate text-xs text-dim">Recently: {act.data.recent.map((r) => r.name).join(", ")}</p>}
        </div>
      )}
    </div>
  );
}
