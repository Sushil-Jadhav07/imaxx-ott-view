import type { Metadata, Viewport } from "next";
import "@fontsource/bebas-neue/400.css";
import "@fontsource-variable/inter/index.css";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { SiteChrome } from "@/components/SiteChrome";
import { REAL_AUTH } from "@/lib/flags";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { default: "IMAXX TV: movies, series, reels and live", template: "%s | IMAXX TV" },
  description: REAL_AUTH ? "IMAXX TV: movies and series." : "IMAXX TV is a streaming demo: movies, series, reels and live streams. This site is a frontend prototype with simulated payments.",
};
export const viewport: Viewport = { themeColor: "#080808", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-bg text-text antialiased">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[200] focus:rounded-md focus:bg-amber focus:px-3 focus:py-2 focus:text-black">Skip to content</a>
        <Providers><SiteChrome>{children}</SiteChrome></Providers>
      </body>
    </html>
  );
}
