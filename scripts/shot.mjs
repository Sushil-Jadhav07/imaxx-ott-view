// Usage: node scripts/shot.mjs <url> <out.png> [width=1440] [height=900] [full=0]
import { chromium } from "playwright-core";
const [url, out, w = "1440", h = "900", full = "0"] = process.argv.slice(2);
const browser = await chromium.launch({ channel: "chrome" });
const ctx = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => m.type() === "error" && errors.push("console: " + m.text()));
await page.goto(url, { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(800);
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
await page.screenshot({ path: out, fullPage: full === "1" });
console.log(JSON.stringify({ overflowPx: overflow, errors: errors.slice(0, 5) }));
await browser.close();
