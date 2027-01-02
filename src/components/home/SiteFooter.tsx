"use client";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { realApi } from "@/api-client/real";
import { REAL_AUTH } from "@/lib/flags";
import { LogoCrop } from "./Brand";
import { WRAP } from "./parts";

const GROUPS: { title: string; links: [string, string][] }[] = [
  { title: "Explore", links: [["Home", "/"], ["Movies", "/movies"], ["Series", "/series"], ["Reels", "/reels"], ["Live", "/live"], ["Coming soon", "/coming-soon"], ["Plans", "/plans"]] },
  { title: "Help", links: [["Help centre", "/help"], ["Activate a TV", "/activate"], ["TV preview", "/tv"], ["Downloads", "/downloads"], ["Refer a friend", "/account/referrals"]] },
  { title: "Legal", links: [["About and credits", "/about"]] },
];

/** Legal links in real mode: the pages the server has published, plus About. */
function useGroups() {
  const pages = useQuery({ queryKey: ["pages"], queryFn: () => realApi.pages(), enabled: REAL_AUTH, staleTime: 600_000, retry: false });
  if (!REAL_AUTH || !pages.data?.length) return GROUPS;
  const links: [string, string][] = pages.data.filter((p) => p.slug !== "about").map((p) => [p.title, `/legal/${encodeURIComponent(p.slug)}`]);
  return GROUPS.map((g) => (g.title === "Legal" ? { ...g, links: [...g.links, ...links] } : g));
}

export function SiteFooter() {
  const groups = useGroups();
  return (
    <footer className="mt-16 pb-8 sm:mt-20">
      <div className="imx-rule" aria-hidden />
      <div className={`${WRAP} grid gap-10 pt-10 md:grid-cols-[auto_auto] md:justify-between`}>
        <div className="flex items-center gap-4 md:items-start">
          <Link href="/" aria-label="IMAXX TV home"><LogoCrop part="full" height="clamp(128px, 14vw, 156px)" /></Link>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 md:gap-x-20">
          {groups.map((g) => (
            <div key={g.title} className={g.title === "Legal" ? "max-sm:col-span-2" : ""}>
              <h2 className="text-sm font-semibold text-white">{g.title}</h2>
              <ul className="mt-3 grid gap-2 text-sm text-muted">{g.links.map(([l, h]) => <li key={h}><Link href={h} className="transition hover:text-text">{l}</Link></li>)}</ul>
            </div>
          ))}
        </nav>
      </div>
      <div className={`${WRAP} mt-10 border-t border-line-soft pt-5 text-xs text-dim`}>
        <p>© {new Date().getFullYear()} IMAXX TV Digital Private Limited.{REAL_AUTH ? "" : " A streaming prototype: payments, AutoPay and the TV app are simulated."}</p>
      </div>
    </footer>
  );
}
