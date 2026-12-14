"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Download, HelpCircle, LogOut, Menu, Search, Settings, Tv, UserCircle2, Wallet, X, Coins, Users } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { buttonClass } from "@/ui";
import { api, useMe } from "@/lib/client";
import { Popover } from "./Popover";
import { SearchBox } from "./SearchBox";

const NAV = [
  { href: "/", label: "Home", hi: "होम", match: (p: string) => p === "/" },
  { href: "/movies", label: "Movies", hi: "फ़िल्में", match: (p: string) => p.startsWith("/movies") },
  { href: "/series", label: "Series", hi: "सीरीज़", match: (p: string) => p.startsWith("/series") },
  { href: "/my-list", label: "My List", hi: "मेरी सूची", match: (p: string) => p.startsWith("/my-list") },
  { href: "/reels", label: "Reels", hi: "रील्स", match: (p: string) => p.startsWith("/reels") },
  { href: "/live", label: "Live", hi: "लाइव", match: (p: string) => p.startsWith("/live") },
];

export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link href="/" aria-label="IMAXX TV home" className={`font-display text-[28px] leading-none tracking-[0.06em] text-white ${className}`}>
      IMAXX<span className="ml-1.5 text-amber">TV</span>
    </Link>
  );
}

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
        <span className="hidden text-sm font-medium xl:block">{profile?.name ?? "Choose profile"}</span>
      </button>)}>
      {(close) => (
        <div className="w-64">
          <p className="px-3 pb-1 pt-2 text-xs text-dim">Profiles</p>
          {me?.profiles.map((p) => (
            <button key={p.id} role="menuitem" className={item} onClick={() => { close(); if (p.id === me.activeProfileId) return; if (p.pinLocked) router.push(`/profiles?next=/&pick=${p.id}`); else switchTo.mutate(p.id); }}>
              <span className="grid size-6 place-items-center rounded-full text-xs font-bold text-black" style={{ background: p.color }}>{p.name[0]}</span>
              <span className="flex-1 truncate">{p.name}{p.kids ? " (Kids)" : ""}</span>{p.id === me.activeProfileId && <span className="text-xs text-amber">Active</span>}
            </button>
          ))}
          <div className="my-1 border-t border-line-soft" />
          {[["/account", UserCircle2, "Account"], ["/account/profiles", Users, "Manage profiles"], ["/account/billing", Wallet, "Billing and AutoPay"], ["/account/rewards", Coins, "Rewards"], ["/downloads", Download, "Downloads"], ["/coming-soon", Bell, "Coming soon"], ["/tv", Tv, "TV preview"], ["/help", HelpCircle, "Help centre"], ["/account/settings", Settings, "Settings"]].map(([href, Icon, label]: any) => (
            <Link key={href} href={href} role="menuitem" onClick={close} className={item}><Icon className="size-4" aria-hidden />{label}</Link>
          ))}
          <div className="my-1 border-t border-line-soft" />
          <button role="menuitem" className={item} onClick={() => { close(); out.mutate(); }}><LogOut className="size-4" aria-hidden />Sign out</button>
        </div>
      )}
    </Popover>
  );
}

function Header() {
  const pathname = usePathname();
  const { me, signedIn } = useMe();
  const cfg = useQuery({ queryKey: ["config"], queryFn: api.getConfig, staleTime: 600_000 });
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(false);
  const [mSearch, setMSearch] = useState(false);
  const hindi = cfg.data?.optional.menuI18n && me?.user.language === "Hindi";
  useEffect(() => { const f = () => setScrolled(window.scrollY > 8); f(); window.addEventListener("scroll", f, { passive: true }); return () => window.removeEventListener("scroll", f); }, []);
  useEffect(() => { setMenu(false); setMSearch(false); }, [pathname]);
  return (
    <header className={`sticky top-0 z-40 border-b transition-colors ${scrolled ? "border-line bg-bg/92 backdrop-blur-md" : "border-transparent bg-gradient-to-b from-bg to-bg/60"}`}>
      <div className="mx-auto flex h-16 max-w-[1500px] items-center gap-4 px-4 sm:px-6 lg:px-10">
        <button className="rounded-md p-2 text-muted hover:bg-white/8 lg:hidden" aria-label={menu ? "Close menu" : "Open menu"} aria-expanded={menu} onClick={() => setMenu((m) => !m)}>{menu ? <X className="size-5" /> : <Menu className="size-5" />}</button>
        <Logo />
        <nav aria-label="Primary" className="ml-2 hidden items-center gap-1 lg:flex">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={n.match(pathname) ? "page" : undefined}
              className={`rounded-md px-3 py-2 text-sm font-medium transition-colors ${n.match(pathname) ? "text-white" : "text-muted hover:text-white"} ${n.match(pathname) ? "shadow-[inset_0_-2px_0_var(--color-amber)]" : ""}`}>{hindi ? n.hi : n.label}</Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <SearchBox className="hidden w-64 xl:w-80 md:block" />
          <button className="rounded-md p-2 text-muted hover:bg-white/8 md:hidden" aria-label="Search" onClick={() => setMSearch((s) => !s)}><Search className="size-5" /></button>
          {signedIn && (
            <Link href="/account/notifications" aria-label={`Notifications${me?.unreadNotifications ? `, ${me.unreadNotifications} unread` : ""}`} className="relative rounded-md p-2 text-muted hover:bg-white/8 hover:text-white">
              <Bell className="size-5" />{!!me?.unreadNotifications && <span className="absolute right-1 top-1 grid size-4 place-items-center rounded-full bg-amber text-[10px] font-bold text-black">{me.unreadNotifications}</span>}
            </Link>
          )}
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

function Footer() {
  return (
    <footer className="mt-20 border-t border-line-soft bg-surface/50">
      <div className="mx-auto grid max-w-[1500px] gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr] lg:px-10">
        <div>
          <Logo />
          <p className="mt-3 max-w-sm text-sm text-muted">A streaming prototype. Everything here runs on local demo data: payments, AutoPay, WhatsApp and the TV app are simulated.</p>
        </div>
        <nav aria-label="Footer" className="grid content-start gap-2 text-sm text-muted">
          <Link className="hover:text-white" href="/help">Help centre</Link><Link className="hover:text-white" href="/coming-soon">Coming soon</Link><Link className="hover:text-white" href="/tv">TV preview</Link><Link className="hover:text-white" href="/about">About and credits</Link>
        </nav>
        <nav aria-label="Account" className="grid content-start gap-2 text-sm text-muted">
          <Link className="hover:text-white" href="/plans">Plans</Link><Link className="hover:text-white" href="/account/referrals">Refer a friend</Link><Link className="hover:text-white" href="/account/rewards">Rewards</Link><Link className="hover:text-white" href="/activate">Activate a TV</Link>
        </nav>
      </div>
    </footer>
  );
}

export function SiteChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const bare = pathname.startsWith("/tv") || pathname.startsWith("/watch");
  if (bare) return <main id="main">{children}</main>;
  return (
    <>
      <Header />
      <main id="main" className="min-h-[70dvh]">{children}</main>
      <Footer />
    </>
  );
}
