"use client";
/** /account: the signed-in home base. Greeting, profiles, what to resume, your list, and a door to every account page. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Bookmark, ChevronRight, Coins, CreditCard, Crown, Download, Film, HelpCircle, Laptop, LogOut, Plus, Settings, ShieldCheck, Tv, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, errMsg, needsPin, useMe } from "@/lib/client";
import { Skeleton, useToast } from "@/ui";
import { HRail, HOME_SECTION, PosterTile, WideTile, WRAP } from "../home/parts";
import { ProfileAvatar } from "../Avatar";
import { ProfileWizard } from "../profile/ProfileWizard";

const LINKS = [
  ["/account/settings", Settings, "Settings", "Your details, notifications, password"],
  ["/account/profiles", Users, "Manage profiles", "Edit, add or remove profiles"],
  ["/account/parental", ShieldCheck, "Parental controls", "PIN, age limits, screen time"],
  ["/account/devices", Laptop, "Devices", "Where you are signed in"],
  ["/account/plans", Crown, "Plans", "Your plan and what it includes"],
  ["/account/billing", CreditCard, "Billing and AutoPay", "Payments and renewals"],
  ["/account/titles", Film, "My Titles", "Titles you bought or rented"],
  ["/downloads", Download, "Downloads", "Titles saved on this device"],
  ["/account/rewards", Coins, "Rewards", "Coins and check-ins"],
  ["/account/referrals", UserPlus, "Referrals", "Invite friends"],
  ["/account/notifications", Bell, "Notifications", "Reminders and updates"],
  ["/coming-soon", Film, "Coming soon", "Upcoming releases"],
  ["/tv", Tv, "TV preview", "See the big-screen app"],
  ["/help", HelpCircle, "Help centre", "Answers and support"],
] as const;

function Profiles() {
  const { me } = useMe(); const qc = useQueryClient(); const router = useRouter(); const { toast } = useToast();
  const [adding, setAdding] = useState(false);
  const switchTo = useMutation({ mutationFn: (id: string) => api.selectProfile(id), onSuccess: () => qc.invalidateQueries(), onError: (e) => toast(errMsg(e), "bad") });
  if (!me) return <Skeleton className="h-28" />;
  const max = me.real?.maxProfiles ?? 5;
  return (
    <section aria-label="Profiles" className="mt-8">
      <div className="mb-4 flex items-end justify-between gap-4"><h2 className="text-[20px] font-semibold tracking-[-0.5px]">Profiles</h2><Link href="/account/profiles" className="text-[13px] font-medium text-muted transition-colors duration-150 hover:text-text">Edit <span aria-hidden>→</span></Link></div>
      <ul className="flex flex-wrap gap-x-6 gap-y-5">
        {me.profiles.map((p) => {
          const active = p.id === me.activeProfileId;
          return (
            <li key={p.id}>
              <button type="button" data-testid={`space-profile-${p.name}`} aria-current={active ? "true" : undefined}
                onClick={() => { if (active) return; if (needsPin(me, p)) router.push(`/profiles?next=/account&pick=${p.id}`); else switchTo.mutate(p.id); }}
                className="group grid w-24 justify-items-center gap-2 rounded-xl p-1 outline-offset-4 transition-transform duration-150 hover:scale-[1.04]">
                <span className={`rounded-full p-[3px] ${active ? "ring-2 ring-white" : "ring-1 ring-transparent"}`}><ProfileAvatar p={p} className="size-[72px]" /></span>
                <span className="max-w-full truncate text-sm font-medium">{p.name}</span>
                <span className="-mt-1.5 text-[11px] text-muted">{active ? "Watching now" : p.kids ? "Kids" : "\u00a0"}</span>
              </button>
            </li>
          );
        })}
        {me.profiles.length < max && (
          <li>
            <button type="button" data-testid="space-add-profile" onClick={() => setAdding(true)} className="group grid w-24 justify-items-center gap-2 rounded-xl p-1 outline-offset-4 transition-transform duration-150 hover:scale-[1.04]">
              <span className="grid size-[78px] place-items-center rounded-full border border-dashed border-white/30 text-white/70 transition-colors duration-150 group-hover:border-white group-hover:text-white"><Plus className="size-7" aria-hidden /></span>
              <span className="text-sm font-medium">Add profile</span>
            </button>
          </li>
        )}
      </ul>
      <ProfileWizard open={adding} onClose={() => setAdding(false)} />
    </section>
  );
}

function Rails() {
  const { me, profile, loading } = useMe();
  const home = useQuery({ queryKey: ["home", me?.activeProfileId ?? "guest"], queryFn: api.getHome, enabled: !loading });
  const wl = useQuery({ queryKey: ["watchlist", profile?.id], queryFn: api.getWatchlist, enabled: !!profile });
  const cont = home.data?.rows.filter((r) => r.kind === "continue" && r.items.length) ?? [];
  const list = wl.data?.items ?? [];
  return (
    <>
      {cont.map((r) => <HRail key={r.id} id={`sp-${r.id}`} title={r.title || "Continue watching"} link="/my-list" linkLabel="History" variant="wide" count={r.items.length}>{r.items.map((c) => <WideTile key={c.id} card={c} />)}</HRail>)}
      {wl.isLoading ? null : list.length > 0
        ? <HRail id="sp-list" title="My List" link="/my-list" count={list.length}>{list.map((c) => <PosterTile key={c.id} card={c} />)}</HRail>
        : wl.error ? null : (
          <section aria-labelledby="sp-list" className={`${HOME_SECTION} ${WRAP}`}>
            <h2 id="sp-list" className="mb-2 text-[20px] font-semibold tracking-[-0.5px]">My List</h2>
            <p className="flex items-center gap-2 text-[15px] text-muted"><Bookmark className="size-4" aria-hidden />Nothing saved yet. Tap the bookmark on any title to keep it here. <Link href="/movies" className="text-text underline underline-offset-2">Browse movies</Link></p>
          </section>
        )}
    </>
  );
}

export function MySpace() {
  const { me, profile } = useMe(); const qc = useQueryClient(); const router = useRouter();
  const out = useMutation({ mutationFn: api.logout, onSuccess: () => { qc.clear(); router.push("/"); router.refresh(); } });
  if (!me) return <div className={`${WRAP} pt-20`}><Skeleton className="h-64" /></div>;
  const real = me.real?.user;
  const first = (real?.name ?? me.user.name ?? "").split(" ")[0] || "there";
  const contact = real ? real.email ?? real.phone : me.user.email;
  return (
    <div className="pb-12 pt-8 sm:pt-12 lg:pt-5">
      <div className={WRAP}>
        <h1 className="text-[28px] font-bold leading-tight tracking-[-0.75px] sm:text-[32px]">Hello, {first}</h1>
        <p className="mt-1 text-[15px] text-muted">Signed in as {contact}. Active profile: {profile?.name ?? "none"}.</p>
        <Profiles />
      </div>
      <Rails />
      <div className={`${WRAP} mt-10`}>
        <h2 className="mb-4 text-[20px] font-semibold tracking-[-0.5px]">Your account</h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {LINKS.map(([href, Icon, label, sub]) => (
            <li key={href}>
              <Link href={href} className="group flex h-full items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 transition-colors duration-150 hover:border-white/30 hover:bg-white/[0.07]">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/10"><Icon className="size-5" aria-hidden /></span>
                <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">{label}</span><span className="block truncate text-[13px] text-muted">{sub}</span></span>
                <ChevronRight className="size-4 shrink-0 text-muted transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden />
              </Link>
            </li>
          ))}
          <li>
            <button type="button" data-testid="sign-out" onClick={() => out.mutate()} disabled={out.isPending} className="flex h-full w-full items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-left transition-colors duration-150 hover:border-white/30 hover:bg-white/[0.07] disabled:opacity-60">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/10"><LogOut className="size-5" aria-hidden /></span>
              <span><span className="block text-[15px] font-semibold">Sign out</span><span className="block text-[13px] text-muted">Leave this device</span></span>
            </button>
          </li>
        </ul>
      </div>
    </div>
  );
}
