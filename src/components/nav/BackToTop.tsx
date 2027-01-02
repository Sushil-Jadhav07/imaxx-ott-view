"use client";
import { ArrowUp } from "lucide-react";
import { useEffect, useState } from "react";
import { scrollTop } from "@/lib/smooth";

/** Appears after the page has been scrolled about two screens. */
export function BackToTop() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const f = () => setShow(window.scrollY > Math.max(900, window.innerHeight * 1.2));
    f(); window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  return (
    <button type="button" aria-label="Back to top" tabIndex={show ? 0 : -1} onClick={scrollTop} data-testid="back-to-top"
      className={`fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-40 grid size-12 place-items-center rounded-full border border-white/20 bg-black/70 text-white backdrop-blur-md transition duration-200 ease-main hover:border-white/60 hover:text-white lg:bottom-8 lg:right-8 ${show ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0"}`}>
      <ArrowUp className="size-5" aria-hidden />
    </button>
  );
}
