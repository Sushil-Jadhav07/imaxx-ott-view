import Link from "next/link";

const LOGO = "/imaxx/brand/imaxx-tv-logo.webp";

/**
 * The supplied logo is a 1000px transparent PNG (served as WebP). These wrappers crop it with CSS, no second file.
 */
export function LogoCrop({ part, height, className = "" }: { part: "icon" | "full"; height: string; className?: string }) {
  // icon: x 305-745, y 215-645 of 1024.  full: x 300-750, y 210-800.
  const c = part === "icon" ? { w: 715, h: 715, x: 160, y: 15 } : { w: 735, h: 980, x: 160, y: 15 };
  return (
    <span aria-hidden className={`relative block shrink-0 overflow-hidden ${className}`} style={{ height, width: `calc(${height} * ${c.w / c.h})` }}>
      <img src={LOGO} alt="" className="absolute max-w-none" style={{ width: `${(1000 / c.w) * 100}%`, left: `-${(c.x / c.w) * 100}%`, top: `-${(c.y / c.h) * 100}%` }} />
    </span>
  );
}

/** Compact header lockup: the mark from the supplied logo beside a real-text wordmark. */
export function BrandMark() {
  return (
    <Link href="/" aria-label="IMAXX TV home" className="flex items-center gap-2 rounded-md sm:gap-2.5">
      <LogoCrop part="icon" height="40px" />
      <span className="font-display text-[22px] leading-none sm:text-[26px] tracking-[0.07em] text-text">IMAXX<span className="ml-1.5 text-amber">TV</span></span>
    </Link>
  );
}
