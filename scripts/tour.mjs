// Visits Viewer pages as a demo user and reports status, horizontal overflow and console errors; saves a screenshot per page.
// Usage: node scripts/tour.mjs <outDir> <width> <height> <path...>      e.g. node scripts/tour.mjs shots 1440 900 / browse account
// Env: EMAIL (default family@imaxx.demo), PROFILE (profile name), VIEWER_URL. Use EMAIL=- to stay signed out.
import { chromium } from "playwright-core";
import fs from "node:fs";
const [outDir, w, h, ...paths] = process.argv.slice(2);
const base = process.env.VIEWER_URL ?? "http://localhost:3000"; const email = process.env.EMAIL ?? "family@imaxx.demo";
fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
const ctx = await browser.newContext({ viewport: { width: +w, height: +h } }); const api = ctx.request;
if (email !== "-") {
  const ch = await (await api.post(base + "/api/demo/auth/login", { data: { email, password: "demo1234" } })).json();
  await api.post(base + "/api/demo/auth/verify-otp", { data: { challengeId: ch.challengeId, code: ch.demoCode } });
  const me = await (await api.get(base + "/api/demo/me")).json();
  const p = process.env.PROFILE ? me.profiles.find((x) => x.name === process.env.PROFILE) : me.profiles[0];
  await api.post(base + `/api/demo/profiles/${p.id}/select`, { data: {} });
}
let bad = 0;
for (const p0 of paths) {
  const p = p0 === "root" || p0 === "/" ? "/" : p0.startsWith("/") ? p0 : "/" + p0;
  const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  page.on("console", (m) => m.type() === "error" && errs.push("console: " + m.text().slice(0, 160)));
  const res = await page.goto(base + p, { waitUntil: "networkidle", timeout: 60000 }).catch((e) => ({ status: () => "ERR " + e.message }));
  await page.waitForTimeout(500);
  const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await page.screenshot({ path: `${outDir}/viewer-${w}-${p.replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "") || "root"}.png` });
  const st = res.status?.(); if (st !== 200 || ov > 0 || errs.length) bad++;
  console.log(`${st} ${p} overflow=${ov} ${errs.length ? JSON.stringify(errs.slice(0, 3)) : "ok"}`);
  await page.close();
}
await browser.close(); process.exit(bad ? 1 : 0);
