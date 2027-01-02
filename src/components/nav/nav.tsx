"use client";
/**
 * Site navigation. Desktop (1024px and up): a fixed left rail, 80px closed and 240px open over the page (content never moves).
 * Phone and tablet: a slim top bar and a fixed bottom bar. The bell and the signed-out buttons float top right on desktop.
 */
import { useQuery } from "@tanstack/react-query";
import { Bell, Bookmark, Film, House, LayoutGrid, MonitorPlay, Radio, Search, UserRound, Zap, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type FocusEvent } from "react";
import { buttonClass } from "@/ui";
import { api, useMe } from "@/lib/client";
import { REAL_AUTH } from "@/lib/flags";
import { ProfileAvatar } from "../Avatar";
import { LogoCrop } from "../home/Brand";
import { useUnreadNotifications } from "../real/RealNotifications";

type Item = { href: string; label: string; hi: string; icon: LucideIcon; match: (p: string) => boolean };
const is = (...prefixes: string[]) => (p: string) => prefixes.some((x) => p === x || p.startsWith(x + "/"));

export const NAV: Item[] = [
  { href: "/", label: "Home", hi: "होम", icon: House, match: (p) => p === "/" },
  { href: "/search", label: "Search", hi: "खोजें", icon: Search, match: is("/search") },
  { href: "/movies", label: "Movies", hi: "फ़िल्में", icon: Film, match: is("/movies") },
  { href: "/series", label: "Series", hi: "सीरीज़", icon: MonitorPlay, match: is("/series") },
  { href: "/live", label: "Live", hi: "लाइव", icon: Radio, match: is("/live") },
  { href: "/reels", label: "Reels", hi: "रील्स", icon: Zap, match: is("/reels") },
  { href: "/categories", label: "Categories", hi: "श्रेणियाँ", icon: LayoutGrid, match: is("/categories", "/browse") },
  { href: "/my-list", label: "My List", hi: "मेरी सूची", icon: Bookmark, match: is("/my-list") },
];
const SPACE = { href: "/account", label: "My Space", hi: "मेरा स्पेस", match: is("/account", "/profiles", "/downloads", "/coming-soon", "/help", "/plans", "/checkout", "/activate") };
/** Phone bottom bar. Movies, Series, Reels and Categories sit on Home and Search as shortcuts. */
const BOTTOM = ["/", "/search", "/live", "/my-list"].map((h) => NAV.find((n) => n.href === h)!);

/** Menu words follow the language of the account when the server turns menu translation on. */
function useHindi() {
  const { me } = useMe();
  const cfg = useQuery({ queryKey: ["config"], queryFn: api.getConfig, staleTime: 600_000 });
  return !!cfg.data?.optional.menuI18n && (me?.user.language === "Hindi" || me?.user.language === "hi");
}

function SpaceAvatar({ className }: { className: string }) {
  const { me, profile, signedIn } = useMe();
  if (signedIn && profile) return <ProfileAvatar p={profile} className={className} />;
  return <span aria-hidden className={`grid place-items-center rounded-full bg-white/12 text-text ${className}`}>{signedIn && me?.user.name ? me.user.name[0].toUpperCase() : <UserRound className="size-1/2" />}</span>;
}

export function BellLink({ unread: demoUnread, className = "" }: { unread: number; className?: string }) {
  const real = useUnreadNotifications(REAL_AUTH);
  const unread = REAL_AUTH ? real : demoUnread;
  return (
    <Link href="/account/notifications" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} className={`relative grid size-11 place-items-center rounded-full text-text transition-colors duration-150 hover:bg-white/15 ${className}`}>
      <Bell className="size-5" aria-hidden />{!!unread && <span className="absolute right-0.5 top-0.5 grid min-w-4 place-items-center rounded-full bg-amber px-1 text-[10px] font-bold leading-4 text-black">{unread > 99 ? "99+" : unread}</span>}
    </Link>
  );
}

/** Top right, in the page heading row: the bell with its count, or Log in and Sign up. It scrolls away with the page, so it never floats over content. */
export function TopActions() {
  const { me, signedIn, loading } = useMe();
  return (
    <div className="absolute right-6 top-5 z-40 hidden items-center gap-2 lg:flex xl:right-10">
      {signedIn ? <BellLink unread={me?.unreadNotifications ?? 0} className="bg-black/45 backdrop-blur-md" /> : !loading && (
        <>
          <Link href="/login" className={buttonClass("ghost", "md", "bg-black/45 backdrop-blur-md")}>Log in</Link>
          <Link href="/signup" className={buttonClass("primary", "md")}>Sign up</Link>
        </>
      )}
    </div>
  );
}

const CLOSED = "[clip-path:inset(0_160px_0_0)]";

export function SideRail() {
  const pathname = usePathname();
  const hindi = useHindi();
  const [open, setOpen] = useState(false);
  // Opens for a mouse hovering it or for keyboard focus inside it; a click that only focuses a link does not hold it open.
  const onFocus = (e: FocusEvent<HTMLElement>) => { if (e.target.matches(":focus-visible")) setOpen(true); };
  const onBlur = (e: FocusEvent<HTMLElement>) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false); };
  const label = (n: { label: string; hi: string }) => (hindi ? n.hi : n.label);
  const row = "relative mx-[15px] flex h-[50px] items-center gap-4 rounded-xl pl-[13px] pr-3 text-[15px] transition-colors duration-200 ease-main";
  const words = "whitespace-nowrap opacity-0 transition duration-300 ease-main -translate-x-2 group-data-[open=true]/rail:translate-x-0 group-data-[open=true]/rail:opacity-100";
  return (
    <aside data-testid="side-rail" data-open={open} onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)} onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(false)} onFocus={onFocus} onBlur={onBlur}
      onKeyDown={(e) => { if (e.key === "Escape") { setOpen(false); (document.activeElement as HTMLElement | null)?.blur(); } }}
      className={`group/rail fixed inset-y-0 left-0 z-50 hidden w-60 transition-[clip-path] duration-300 ease-main data-[open=true]:[clip-path:inset(0)] lg:block ${CLOSED}`}>
      {/* A soft black edge so icons stay readable over artwork, and the open state's black-to-clear wash. */}
      <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-20 bg-gradient-to-r from-black/60 to-transparent" />
      <span aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black via-black/85 to-transparent opacity-0 transition-opacity duration-300 ease-main group-data-[open=true]/rail:opacity-100" />
      <div className="relative flex h-full flex-col py-6">
        <Link href="/" aria-label="IMAXX TV home" className="mx-[15px] flex h-[50px] items-center gap-3 rounded-xl pl-[5px]">
          <LogoCrop part="icon" height="40px" />
          <span className={`font-display text-[24px] leading-none tracking-[0.07em] ${words}`}>IMAXX<span className="ml-1.5 text-amber">TV</span></span>
        </Link>
        <nav aria-label="Primary" className="my-auto">
          <ul className="grid gap-1">
            {NAV.map((n) => {
              const on = n.match(pathname);
              return (
                <li key={n.href} className="relative">
                  {on && <span aria-hidden className="absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-amber" />}
                  <Link href={n.href} aria-current={on ? "page" : undefined} className={`${row} ${on ? "text-white" : "text-white/70 hover:text-white"} hover:bg-white/8`}>
                    <n.icon className="size-6 shrink-0" strokeWidth={on ? 2.2 : 1.8} aria-hidden />
                    <span className={`${words} ${on ? "font-bold" : "font-medium"}`}>{label(n)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="relative">
          {SPACE.match(pathname) && <span aria-hidden className="absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-amber" />}
          <Link href={SPACE.href} aria-current={pathname === "/account" ? "page" : undefined} aria-label="My Space" className={`${row} pl-[7px] hover:bg-white/8 ${SPACE.match(pathname) ? "text-white" : "text-white/70 hover:text-white"}`}>
            <SpaceAvatar className="size-9 shrink-0 ring-1 ring-white/25" />
            <span className={`${words} ${SPACE.match(pathname) ? "font-bold" : "font-medium"}`}>{label(SPACE)}</span>
          </Link>
        </div>
      </div>
    </aside>
  );
}

/** Slim top bar for phones and tablets: logo, and the bell (or Log in). */
export function MobileTopBar() {
  const { me, signedIn, loading } = useMe();
  return (
    <header className="sticky top-0 z-40 flex h-14 items-center justify-between bg-gradient-to-b from-black via-black/85 to-black/0 pl-4 pr-2 pt-[env(safe-area-inset-top)] lg:hidden" style={{ height: "calc(3.5rem + env(safe-area-inset-top))" }}>
      <Link href="/" aria-label="IMAXX TV home" className="flex items-center gap-2">
        <LogoCrop part="icon" height="34px" />
        <span className="font-display text-[22px] leading-none tracking-[0.07em]">IMAXX<span className="ml-1.5 text-amber">TV</span></span>
      </Link>
      {signedIn ? <BellLink unread={me?.unreadNotifications ?? 0} /> : !loading && <Link href="/login" className={buttonClass("primary", "sm")}>Log in</Link>}
    </header>
  );
}

export function BottomBar() {
  const pathname = usePathname();
  const hindi = useHindi();
  const tab = "relative flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors duration-150";
  return (
    <nav aria-label="Primary mobile" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-white/10 bg-black/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden">
      {BOTTOM.map((n) => {
        const on = n.match(pathname);
        return (
          <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined} className={`${tab} ${on ? "text-white" : "text-white/60"}`}>
            {on && <span aria-hidden className="absolute top-0 h-[3px] w-8 rounded-b-full bg-amber" />}
            <n.icon className="size-6" strokeWidth={on ? 2.2 : 1.8} aria-hidden />{hindi ? n.hi : n.label}
          </Link>
        );
      })}
      <Link href={SPACE.href} aria-current={pathname === "/account" ? "page" : undefined} className={`${tab} ${SPACE.match(pathname) ? "text-white" : "text-white/60"}`}>
        {SPACE.match(pathname) && <span aria-hidden className="absolute top-0 h-[3px] w-8 rounded-b-full bg-amber" />}
        <SpaceAvatar className="size-6" />{hindi ? SPACE.hi : SPACE.label}
      </Link>
    </nav>
  );
}

/** Shortcuts to the lists the phone's bottom bar has no room for. Shown on Home and Search below 1024px. */
export function QuickLinks({ className = "" }: { className?: string }) {
  const hindi = useHindi();
  const items = ["/movies", "/series", "/reels", "/categories"].map((h) => NAV.find((n) => n.href === h)!);
  return (
    <nav aria-label="Browse shortcuts" className={`lg:hidden ${className}`}>
      <ul className="scrollbar-none flex gap-2 overflow-x-auto">
        {items.map((n) => <li key={n.href} className="shrink-0"><Link href={n.href} className="inline-flex h-10 items-center gap-2 rounded-full border border-white/20 bg-white/6 px-4 text-sm font-medium transition-colors duration-150 hover:border-white/60 hover:text-white"><n.icon className="size-4" aria-hidden />{hindi ? n.hi : n.label}</Link></li>)}
      </ul>
    </nav>
  );
}
