"use client";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { realApi } from "@/api-client/real";
import { REAL_AUTH } from "@/lib/flags";
import { PosterWall } from "./auth/PosterWall";
import { LogoCrop } from "./home/Brand";

/** Terms and Privacy are whichever published pages carry those words; a link is shown only when the server has the page. */
function useLegal() {
  const pages = useQuery({ queryKey: ["pages"], queryFn: () => realApi.pages(), enabled: REAL_AUTH, staleTime: 600_000, retry: false });
  const find = (re: RegExp) => pages.data?.find((p) => re.test(p.slug) || re.test(p.title));
  return { terms: find(/terms/i), privacy: find(/privacy/i) };
}

/** Every sign-in screen: the form on the left, a wall of posters on the right (from 1024px), no navigation or footer. */
export function Shell({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  const router = useRouter();
  const { terms, privacy } = useLegal();
  const link = "underline underline-offset-2 transition-colors duration-150 hover:text-text";
  return (
    <div className="grid min-h-dvh bg-black lg:grid-cols-2">
      <section className="relative flex min-h-dvh flex-col lg:order-2">
        <header className="flex items-center gap-3 px-4 pt-5 sm:px-8 sm:pt-7">
          <button type="button" aria-label="Go back" onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))} className="grid size-11 place-items-center rounded-full text-text transition-colors duration-150 hover:bg-white/10"><ArrowLeft className="size-6" aria-hidden /></button>
          <Link href="/" aria-label="IMAXX TV home" className="flex items-center gap-2"><LogoCrop part="icon" height="34px" /><span className="font-display text-[22px] leading-none tracking-[0.07em]">IMAXX<span className="ml-1.5 text-amber">TV</span></span></Link>
        </header>
        <div className="flex flex-1 items-center justify-center px-5 py-10">
          <div className="w-full max-w-[426px]">
            <h1 className="text-center text-[32px] font-bold leading-tight tracking-[-1px] sm:text-[36px]">{title}</h1>
            {sub && <p className="mt-2 text-center text-[15px] text-muted">{sub}</p>}
            <div className="mt-8 grid gap-4">{children}</div>
          </div>
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-white/10 px-4 py-4 text-[13px] text-muted sm:px-8">
          <p>By continuing you agree to our{" "}
            {terms ? <Link href={`/legal/${encodeURIComponent(terms.slug)}`} className={link}>Terms</Link> : "Terms"}{" and "}
            {privacy ? <Link href={`/legal/${encodeURIComponent(privacy.slug)}`} className={link}>Privacy</Link> : "Privacy"}.</p>
          <Link href="/help" className={link}>Help</Link>
        </footer>
      </section>
      <PosterWall />
    </div>
  );
}
