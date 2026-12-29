"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, ChevronDown, Download, HelpCircle, LogOut, Menu, Search, Settings, Tv, UserCircle2, Wallet, X, Coins, Crown, Users } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { buttonClass } from "@/ui";
import { api, needsPin, useMe } from "@/lib/client";
import { REAL_AUTH } from "@/lib/flags";
import { useUnreadNotifications } from "./real/RealNotifications";
import { Popover } from "./Popover";
import { BrandMark } from "./home/Brand";
import { SiteFooter } from "./home/SiteFooter";
import { SearchBox } from "./SearchBox";

const NAV = [
  { href: "/", label: "Home", hi: "होम", match: (p: string) => p === "/" },
  { href: "/movies", label: "Movies", hi: "फ़िल्में", match: (p: string) => p.startsWith("/movies") },
  { href: "/series", label: "Series", hi: "सीरीज़", match: (p: string) => p.startsWith("/series") },
  { href: "/my-list", label: "My List", hi: "मेरी सूची", match: (p: string) => p.startsWith("/my-list") },
  { href: "/reels", label: "Reels", hi: "रील्स", match: (p: string) => p.startsWith("/reels") },
  { href: "/live", label: "Live", hi: "लाइव", match: (p: string) => p.startsWith("/live") },
];

function ProfileMenu() {
  const { me, profile, signedIn } = useMe();
  const qc = useQueryClient();
  const router = useRouter();
  const out = useMutation({ mutationFn: api.logout, onSuccess: () => { qc.clear(); router.push("/"); router.refresh(); } });
  const switchTo = useMutation({ mutationFn: (id: string) => api.selectProfile(id), onSuccess: () => qc.invalidateQueries() });
  if (!signedIn) return (
    <div className="flex items-center gap-2">
      <Link href="/login" className={buttonClass("ghost", "sm")}>Log in</Link>
      <Link href="/signup" className={buttonClass("primary", "sm")}>Sign up</Link>
    </div>
  );
  const item = "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-muted hover:bg-white/8 hover:text-text";
  return (
    <Popover label="Profile menu" trigger={({ toggle, props }) => (
      <button onClick={toggle} {...props} className="flex items-center gap-2 rounded-full p-0.5 pr-2 hover:bg-white/8">
        <span className="grid size-8 place-items-center rounded-full text-sm font-bold text-black" style={{ background: profile?.color ?? "#FFB33C" }}>{(profile?.name ?? me?.user.name ?? "?")[0]}</span>
        <span className="hidden text-sm font-medium sm:block">{profile?.name ?? "Choose profile"}</span><ChevronDown className="hidden size-4 text-muted sm:block" aria-hidden />
      </button>)}>
      {(close) => (
        <div className="w-64">
          <p className="px-3 pb-1 pt-2 text-xs text-dim">Profiles</p>
          {me?.profiles.map((p) => (
            <button key={p.id} role="menuitem" className={item} onClick={() => { close(); if (p.id === me.activeProfileId) return; if (me.real ? needsPin(me, p) : p.pinLocked) router.push(`/profiles?next=/&pick=${p.id}`); else switchTo.mutate(p.id); }}>
              <span className="grid size-6 place-items-center rounded-full text-xs font-bold text-black" style={{ background: p.color }}>{p.name[0]}</span>
              <span className="flex-1 truncate">{p.name}{p.kids ? " (Kids)" : ""}</span>{p.id === me.activeProfileId && <span className="text-xs text-amber">Active</span>}
            </button>
          ))}
          <div className="my-1 border-t border-line-soft" />
          {[["/account", UserCircle2, "Account"], ["/account/profiles", Users, "Manage profiles"], ["/account/plans", Crown, "Plans"], ["/account/billing", Wallet, "Billing and AutoPay"], ["/account/rewards", Coins, "Rewards"], ["/downloads", Download, "Downloads"], ["/coming-soon", Bell, "Coming soon"], ["/tv", Tv, "TV preview"], ["/help", HelpCircle, "Help centre"], ["/account/settings", Settings, "Settings"]].map(([href, Icon, label]: any) => (
            <Link key={href} href={href} role="menuitem" onClick={close} className={item}><Icon className="size-4" aria-hidden />{label}</Link>
          ))}
          <div className="my-1 border-t border-line-soft" />
          <button role="menuitem" className={item} onClick={() => { close(); out.mutate(); }}><LogOut className="size-4" aria-hidden />Sign out</button>
        </div>
      )}
    </Popover>
  );
}

function BellLink({ unread: demoUnread }: { unread: number }) {
  const real = useUnreadNotifications(REAL_AUTH);
  const unread = REAL_AUTH ? real : demoUnread;
  return (
    <Link href="/account/notifications" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} className="relative rounded-md p-2 text-muted hover:bg-white/8 hover:text-white">
      <Bell className="size-5" />{!!unread && <span className="absolute right-1 top-1 grid size-4 place-items-center rounded-full bg-amber text-[10px] font-bold text-black">{unread > 99 ? "99+" : unread}</span>}
    </Link>
  );
}

function Header() {
  const pathname = usePathname();
  const { me, signedIn } = useMe();
  const cfg = useQuery({ queryKey: ["config"], queryFn: api.getConfig, staleTime: 600_000 });
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(false);
  const [mSearch, setMSearch] = useState(false);
  const hindi = cfg.data?.optional.menuI18n && (me?.user.language === "Hindi" || me?.user.language === "hi");
  useEffect(() => { const f = () => setScrolled(window.scrollY > 8); f(); window.addEventListener("scroll", f, { passive: true }); return () => window.removeEventListener("scroll", f); }, []);
  useEffect(() => { setMenu(false); setMSearch(false); }, [pathname]);
  return (
    <header className={`sticky top-0 z-40 border-b transition-colors ${scrolled ? "border-line bg-bg/92 backdrop-blur-md" : "border-transparent bg-gradient-to-b from-bg to-bg/60"}`}>
      <div className="mx-auto flex h-16 max-w-[1500px] items-center gap-1.5 px-4 sm:gap-4 sm:px-6 lg:px-10">
        <button className="rounded-md p-2 text-muted hover:bg-white/8 lg:hidden" aria-label={menu ? "Close menu" : "Open menu"} aria-expanded={menu} onClick={() => setMenu((m) => !m)}>{menu ? <X className="size-5" /> : <Menu className="size-5" />}</button>
        <BrandMark />
        <nav aria-label="Primary" className="mx-auto hidden items-center gap-2 lg:flex">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={n.match(pathname) ? "page" : undefined}
              className={`relative rounded-md px-3 py-2 text-sm font-medium transition-colors ${n.match(pathname) ? "text-white" : "text-muted hover:text-white"} ${n.match(pathname) ? "after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-amber" : ""}`}>{hindi ? n.hi : n.label}</Link>
          ))}
        </nav>
        <div className="flex items-center gap-2 max-lg:ml-auto">
          <SearchBox className="hidden w-64 xl:w-80 md:block" />
          <button className="rounded-md p-2 text-muted hover:bg-white/8 md:hidden" aria-label="Search" onClick={() => setMSearch((s) => !s)}><Search className="size-5" /></button>
          {signedIn && <BellLink unread={me?.unreadNotifications ?? 0} />}
          <ProfileMenu />
        </div>
      </div>
      {mSearch && <div className="border-t border-line-soft px-4 py-3 md:hidden"><SearchBox autoFocus onDone={() => setMSearch(false)} /></div>}
      {menu && (
        <nav aria-label="Mobile" className="border-t border-line-soft bg-bg px-4 py-3 lg:hidden">
          <ul className="grid gap-1">
            {[...NAV, { href: "/coming-soon", label: "Coming soon", hi: "जल्द आ रहा", match: () => false }, { href: "/downloads", label: "Downloads", hi: "डाउनलोड", match: () => false }].map((n) => (
              <li key={n.href}><Link href={n.href} className={`block rounded-md px-3 py-3 text-base ${n.match(pathname) ? "bg-white/8 text-white" : "text-muted"}`}>{hindi ? n.hi : n.label}</Link></li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  );
}

export function SiteChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const bare = pathname.startsWith("/tv") || pathname.startsWith("/watch") || pathname === "/pay"; // /pay is a small phone page of its own (no site header)
  if (bare) return <main id="main">{children}</main>;
  const feed = !REAL_AUTH && pathname === "/reels"; // the reels feed fills the viewport, so it has no footer under it
  return (
    <>
      <Header />
      <main id="main" className="min-h-[70dvh]">{children}</main>
      {!feed && <SiteFooter />}
    </>
  );
}
