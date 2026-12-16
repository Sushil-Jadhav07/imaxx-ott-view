"use client";
import { Bell, Coins, CreditCard, Crown, Download, Film, HelpCircle, Laptop, LayoutDashboard, Settings, ShieldCheck, Users, UserPlus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { RequireAuth } from "../Guard";

const LINKS = [
  ["/account", LayoutDashboard, "Overview"], ["/account/settings", Settings, "Settings"], ["/account/profiles", Users, "Profiles"], ["/account/parental", ShieldCheck, "Parental controls"], ["/account/devices", Laptop, "Devices"],
  ["/account/plans", Crown, "Plans"], ["/account/billing", CreditCard, "Billing and AutoPay"], ["/account/titles", Film, "My Titles"], ["/downloads", Download, "Downloads"], ["/account/rewards", Coins, "Rewards"], ["/account/referrals", UserPlus, "Referrals"],
  ["/account/notifications", Bell, "Notifications"], ["/help", HelpCircle, "Help centre"],
] as const;

export function AccountShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  return (
    <RequireAuth>
      <div className="mx-auto grid max-w-[1500px] gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[250px_1fr] lg:px-10">
        <nav aria-label="Account" className="min-w-0 lg:sticky lg:top-24 lg:self-start">
          <ul className="scrollbar-none -mx-4 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:grid lg:overflow-visible lg:px-0">
            {LINKS.map(([href, Icon, label]) => (
              <li key={href} className="shrink-0"><Link href={href} aria-current={path === href ? "page" : undefined} className={`flex h-10 items-center gap-2.5 whitespace-nowrap rounded-lg px-3 text-sm ${path === href ? "bg-amber font-semibold text-[#14110b]" : "text-text/85 hover:bg-white/6 hover:text-amber"}`}><Icon className="size-4" aria-hidden />{label}</Link></li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0">{children}</div>
      </div>
    </RequireAuth>
  );
}
export const PageHead = ({ title, sub }: { title: string; sub?: string }) => (<div className="mb-6"><h1 className="font-display text-5xl tracking-wide">{title}</h1>{sub && <p className="mt-1 max-w-2xl text-sm text-muted">{sub}</p>}</div>);
export const Card = ({ title, children, className = "" }: { title?: string; children: ReactNode; className?: string }) => (<section className={`rounded-xl border border-line bg-surface p-5 ${className}`}>{title && <h2 className="mb-3 font-semibold">{title}</h2>}{children}</section>);
