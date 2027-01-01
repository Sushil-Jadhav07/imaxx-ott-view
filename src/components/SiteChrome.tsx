"use client";
import { usePathname } from "next/navigation";
import { type ReactNode } from "react";
import { REAL_AUTH } from "@/lib/flags";
import { SiteFooter } from "./home/SiteFooter";
import { BottomBar, MobileTopBar, SideRail, TopActions } from "./nav/nav";
import { BackToTop } from "./nav/BackToTop";
import { Smooth } from "./nav/Smooth";

/** Player, TV and the phone payment page are bare: nothing around them. */
const BARE = (p: string) => p.startsWith("/tv") || p.startsWith("/watch") || p === "/pay";
/** Sign-in and profile screens are full screen too: no rail, no footer. */
const FULL = (p: string) => p === "/login" || p === "/signup" || p === "/recover" || p === "/profiles";

export function SiteChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (BARE(pathname) || FULL(pathname)) return <main id="main">{children}</main>;
  const feed = !REAL_AUTH && pathname === "/reels"; // the reels feed fills the viewport, so it has no footer under it
  return (
    <>
      <SideRail />
      <MobileTopBar />
      <TopActions />
      <Smooth />
      {/* The rail floats over the page: 80px of room on the left keeps it off the content; full-bleed artwork pulls back under it with lg:-ml-20. */}
      <main id="main" className="min-h-[70dvh] pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0 lg:pl-20">{children}</main>
      {!feed && <div className="lg:pl-20"><SiteFooter /></div>}
      <BottomBar />
      <BackToTop />
    </>
  );
}
