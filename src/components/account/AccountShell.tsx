"use client";
import { Bell, Coins, CreditCard, Crown, Download, Film, HelpCircle, Laptop, LayoutDashboard, Settings, ShieldCheck, Users, UserPlus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { RequireAuth } from "../Guard";

const LINKS = [
  ["/account", LayoutDashboard, "My Space"], ["/account/settings", Settings, "Settings"], ["/account/profiles", Users, "Profiles"], ["/account/parental", ShieldCheck, "Parental controls"], ["/account/devices", Laptop, "Devices"],
  ["/account/plans", Crown, "Plans"], ["/account/billing", CreditCard, "Billing and AutoPay"], ["/account/titles", Film, "My Titles"], ["/downloads", Download, "Downloads"], ["/account/rewards", Coins, "Rewards"], ["/account/referrals", UserPlus, "Referrals"],
  ["/account/notifications", Bell, "Notifications"], ["/help", HelpCircle, "Help centre"],
] as const;

/** The row across the top of every account page where its heading goes, so the heading starts at the same left edge as the rest of the site. */
const HeadSlot = createContext<HTMLElement | null>(null);

/** My Space (/account) is its own full-width page; every other account page sits beside the list of account pages (on top on phones). */
export function AccountShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  if (path === "/account") return <RequireAuth>{children}</RequireAuth>;
  return (
    <RequireAuth>
      <div className="w-full px-4 pb-12 pt-8 sm:pt-12 sm:px-6 lg:pl-10 lg:pr-12 lg:pt-5">
       <div ref={setSlot} className="mb-6 min-h-[1px]" />
       <div className="grid gap-8 lg:grid-cols-[250px_minmax(0,1fr)]">
        <nav aria-label="Account" className="min-w-0 lg:sticky lg:top-8 lg:self-start">
          <ul className="scrollbar-none -mx-4 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:grid lg:overflow-visible lg:px-0">
            {LINKS.map(([href, Icon, label]) => (
              <li key={href} className="shrink-0"><Link href={href} aria-current={path === href ? "page" : undefined} className={`flex h-11 items-center gap-2.5 whitespace-nowrap rounded-xl px-3 text-sm transition-colors duration-150 ${path === href ? "bg-white/12 font-semibold text-white" : "text-white/70 hover:bg-white/6 hover:text-white"}`}><Icon className="size-4" aria-hidden />{label}</Link></li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0"><HeadSlot.Provider value={slot}>{children}</HeadSlot.Provider></div>
       </div>
      </div>
    </RequireAuth>
  );
}
export function PageHead({ title, sub }: { title: string; sub?: string }) {
  const slot = useContext(HeadSlot);
  const head = (<><h1 className="text-[28px] font-bold leading-tight tracking-[-0.75px] sm:text-[32px]">{title}</h1>{sub && <p className="mt-1 max-w-2xl text-[15px] text-muted">{sub}</p>}</>);
  return slot ? createPortal(head, slot) : <div className="mb-6">{head}</div>;
}
export const Card = ({ title, children, className = "" }: { title?: string; children: ReactNode; className?: string }) => (<section className={`rounded-xl border border-white/[0.08] bg-surface p-5 ${className}`}>{title && <h2 className="mb-3 text-[17px] font-semibold tracking-[-0.3px]">{title}</h2>}{children}</section>);
