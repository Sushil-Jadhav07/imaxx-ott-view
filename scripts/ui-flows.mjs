// Browser (real Chrome) checks of the Viewer's interactive flows. Requires the Viewer running on :3000.
import { chromium } from "playwright-core";
const V = process.env.VIEWER_URL ?? "http://localhost:3000";
const out = process.env.OUT ?? ".";
const browser = await chromium.launch({ channel: "chrome", args: ["--autoplay-policy=no-user-gesture-required"] });
let pass = 0, fail = 0; const ok = (n, c, x = "") => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${n}${c ? "" : "  -> " + x}`); };
async function signIn(ctx, email, profile) {
  const api = ctx.request; const ch = await (await api.post(V + "/api/demo/auth/login", { data: { email, password: "demo1234" } })).json();
  await api.post(V + "/api/demo/auth/verify-otp", { data: { challengeId: ch.challengeId, code: ch.demoCode } });
  const me = await (await api.get(V + "/api/demo/me")).json(); const p = me.profiles.find((x) => x.name === profile) ?? me.profiles[0];
  await api.post(V + `/api/demo/profiles/${p.id}/select`, { data: {} });
}
await (await browser.newContext()).request.post(V + "/api/demo/dev/reset");

/* Player */
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } }); await signIn(ctx, "family@imaxx.demo", "Aarav");
  const page = await ctx.newPage(); const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(V + "/watch/the-last-monsoon", { waitUntil: "networkidle" });
  await page.waitForSelector("video", { timeout: 15000 });
  await page.waitForTimeout(2500);
  const t1 = await page.evaluate(() => document.querySelector("video").currentTime);
  ok("player renders a real <video> that is advancing", t1 > 0.5, `t=${t1}`);
  const resumed = await page.evaluate(() => document.querySelector("video").currentTime);
  await page.keyboard.press("ArrowRight"); await page.waitForTimeout(400);
  const t2 = await page.evaluate(() => document.querySelector("video").currentTime);
  ok("arrow-right seeks forward ~10s", t2 - resumed > 5, `${resumed} -> ${t2}`);
  await page.keyboard.press("k"); await page.waitForTimeout(300);
  ok("k pauses", await page.evaluate(() => document.querySelector("video").paused));
  await page.keyboard.press("k");
  await page.getByTestId("quality-btn").click({ timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(400);
  const menuText = await page.locator('[role="menu"], [data-testid="settings-menu"]').first().innerText().catch(() => "");
  console.log("   settings menu text:", JSON.stringify(menuText.slice(0, 200)));
  ok("quality menu lists only real renditions (no 1080p) and Auto", /Auto/.test(menuText) && /720p/.test(menuText) && !/1080p/.test(menuText.replace(/1080p[^\n]*Needs a higher plan/, "")), menuText);
  await page.screenshot({ path: `${out}/player.png` });
  await page.keyboard.press("Escape");
  await page.evaluate(() => { const v = document.querySelector("video"); v.currentTime = 8; });
  await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelector("video").pause());
  const pos = await page.evaluate(() => Math.round(document.querySelector("video").currentTime));
  await page.waitForTimeout(6000); await page.reload({ waitUntil: "networkidle" }); await page.waitForSelector("video");
  await page.waitForTimeout(1500);
  const after = await page.evaluate(() => document.querySelector("video").currentTime);
  ok("after a hard refresh playback resumes near the last position", Math.abs(after - pos) < 12 && after > 3, `pos=${pos} after=${after}`);
  ok("no page errors in player", errs.length === 0, errs.join("|"));
  await ctx.close();
}

/* TV: keyboard navigation */
{
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } }); await signIn(ctx, "family@imaxx.demo", "Aarav");
  const page = await ctx.newPage(); await page.goto(V + "/tv", { waitUntil: "networkidle" });
  await page.waitForSelector('[data-tv]'); await page.waitForTimeout(500);
  const label = () => page.evaluate(() => document.activeElement?.getAttribute("aria-label") || document.activeElement?.textContent?.trim().slice(0, 30));
  const first = await label();
  await page.keyboard.press("ArrowRight"); const second = await label();
  ok("TV: arrow keys move focus between items", first !== second, `${first} -> ${second}`);
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowDown");
  const deep = await label(); ok("TV: arrow down reaches the poster rows", !!deep && deep !== second, deep);
  await page.keyboard.press("Enter"); await page.waitForTimeout(800);
  ok("TV: Enter on a poster opens the detail dialog", await page.locator('[role="dialog"]').count() > 0);
  await page.screenshot({ path: `${out}/tv-detail.png` });
  await page.keyboard.press("Escape"); await page.waitForTimeout(300);
  ok("TV: Escape closes the detail dialog", await page.locator('[role="dialog"]').count() === 0);
  await ctx.close();
}

/* TV pairing across two browsers */
{
  const tvCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 } }); const tv = await tvCtx.newPage();
  await tv.goto(V + "/tv", { waitUntil: "networkidle" }); await tv.waitForSelector('[data-testid="tv-code"]');
  const code = (await tv.locator('[data-testid="tv-code"]').innerText()).trim();
  ok("TV shows a code and a QR image", /\d{3}-\d{3}/.test(code) && await tv.locator('img[alt*="QR"]').count() === 1, code);
  const phoneCtx = await browser.newContext({ viewport: { width: 390, height: 844 } }); await signIn(phoneCtx, "family@imaxx.demo", "Aarav");
  const phone = await phoneCtx.newPage(); await phone.goto(V + "/activate", { waitUntil: "networkidle" });
  await phone.fill('input[autocomplete="off"]', code); await phone.getByRole("button", { name: "Activate TV" }).click();
  await phone.waitForSelector("text=TV approved", { timeout: 8000 }).then(() => ok("phone approves the TV code", true)).catch(() => ok("phone approves the TV code", false));
  await tv.waitForSelector("text=Who is watching", { timeout: 12000 }).then(() => ok("TV signs itself in and shows the profile picker", true)).catch(() => ok("TV signs itself in and shows the profile picker", false));
  await tv.screenshot({ path: `${out}/tv-profiles.png` });
  const tv2 = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(); await tv2.goto(V + "/tv", { waitUntil: "networkidle" });
  await tv2.getByRole("button", { name: /Expire this code now/ }).click(); await tv2.waitForSelector('[data-testid="tv-expired"]', { timeout: 10000 }).then(() => ok("expired TV code shows the expired state with a new-code action", true)).catch(() => ok("expired TV code shows the expired state", false));
  await tv2.screenshot({ path: `${out}/tv-expired.png` });
  await tv2.getByRole("button", { name: /Get a new code/ }).click(); await tv2.waitForSelector('[data-testid="tv-code"]'); ok("a new code can be requested", true);
}

/* Checkout UI (new user, rent) */
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }); await signIn(ctx, "new@imaxx.demo", "Newcomer");
  const page = await ctx.newPage(); await page.goto(V + "/title/iron-harbor", { waitUntil: "networkidle" });
  const btn = page.getByRole("button", { name: /Rent/ }).or(page.getByRole("link", { name: /Rent/ })).first();
  ok("title page shows a Rent action for a pay-per-title movie", await btn.count() > 0);
  await btn.click(); await page.waitForURL(/checkout/, { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(1200); await page.screenshot({ path: `${out}/checkout.png` });
  ok("checkout page opens", /checkout/.test(page.url()), page.url());
  await ctx.close();
}

console.log(`\n${pass}/${pass + fail} UI checks passed`); await browser.close(); process.exit(fail ? 1 : 0);
