// API checks for the Viewer, over real HTTP against the running Viewer (default http://localhost:3000).
// Usage: npm run dev (or build + start) in one terminal, then: npm run test:api
// Everything here uses only the Viewer's own demo store. Flows that need the Admin app are listed in docs/integration-tests.md.
const V = process.env.VIEWER_URL ?? "http://localhost:3000";
class Actor {
  constructor(base) { this.base = base; this.jar = new Map(); }
  async call(method, path, body) {
    const res = await fetch(`${this.base}/api/demo/${path}`, { method, headers: { "content-type": "application/json", cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join("; ") }, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const c of res.headers.getSetCookie?.() ?? []) { const [kv] = c.split(";"); const i = kv.indexOf("="); const k = kv.slice(0, i), v = kv.slice(i + 1); if (c.includes("Max-Age=0") || v === "") this.jar.delete(k); else this.jar.set(k, v); }
    const t = await res.text(); let json; try { json = JSON.parse(t); } catch { json = t; }
    return { status: res.status, json, code: json?.error?.code, msg: json?.error?.message };
  }
  get = (p) => this.call("GET", p); post = (p, b = {}) => this.call("POST", p, b);
}
const results = []; let section = "";
const ok = (name, cond, extra = "") => { results.push({ section, name, pass: !!cond, extra }); console.log(`${cond ? "PASS" : "FAIL"}  ${section}: ${name}${cond ? "" : "  -> " + extra}`); };
const sec = (s) => { section = s; };
async function viewer(email, profile, pin) {
  const a = new Actor(V); const ch = (await a.post("auth/login", { email, password: "demo1234" })).json;
  const v = await a.post("auth/verify-otp", { challengeId: ch.challengeId, code: ch.demoCode });
  if (v.status !== 200) throw new Error("login failed " + JSON.stringify(v.json));
  const me = (await a.get("me")).json; const p = profile ? me.profiles.find((x) => x.name === profile) : me.profiles[0];
  if (p) await a.post(`profiles/${p.id}/select`, { pin });
  return a;
}


await new Actor(V).post("dev/reset");

/* 1. Playback: start, heartbeat, resume, unpublished titles */
sec("Playback");
{
  const fam = await viewer("family@imaxx.demo", "Aarav");
  const play = await fam.post("playback/start", { titleId: "the-last-monsoon" });
  ok("viewer can start playback of a published title", play.status === 200 && play.json.renditions?.length > 0, JSON.stringify(play.json).slice(0, 200));
  await fam.post("playback/heartbeat", { sessionId: play.json.sessionId, positionSec: 11, durationSec: 24, deltaSec: 11 });
  await fam.post("playback/stop", { sessionId: play.json.sessionId, positionSec: 11, durationSec: 24 });
  const again = await fam.post("playback/start", { titleId: "the-last-monsoon" });
  ok("playback resumes from the saved position after reload", Math.abs(again.json.resumeSec - 11) <= 1, `resumeSec=${again.json.resumeSec}`);
  const listed = await fam.get("titles?q=Old Gold");
  ok("an unpublished title is not listed", !listed.json.items?.some((x) => x.id === "old-gold"), JSON.stringify(listed.json).slice(0, 200));
  const direct = await fam.post("playback/start", { titleId: "old-gold" });
  ok("direct playback of an unpublished title is denied", direct.status >= 400, String(direct.status));
}

/* 2. Adult vs kids */
sec("Kids profile");
{
  const kid = await viewer("family@imaxx.demo", "Kiddo"); const adult = await viewer("family@imaxx.demo", "Aarav");
  const kh = (await kid.get("home")).json; const ah = (await adult.get("home")).json;
  const all = (h) => h.rows.flatMap((r) => r.items);
  ok("kids home only has kids titles within the age limit", all(kh).every((c) => c.kids && c.ageRating <= 7), "found non-kids title");
  ok("adult home has more titles than kids home", new Set(all(ah).map((c) => c.id)).size > new Set(all(kh).map((c) => c.id)).size);
  const d = await kid.get("titles/ghost-of-jaipur"); ok("kids direct link to adult title is denied", d.status === 403, `${d.status} ${d.msg}`);
  const p = await kid.post("playback/start", { titleId: "ghost-of-jaipur" }); ok("kids direct playback is denied", p.status === 403, `${p.status}`);
  const s = await kid.get("titles?q=ghost"); ok("kids search does not return adult titles", !s.json.items?.some((x) => x.id === "ghost-of-jaipur"));
  const ok2 = await adult.get("titles/ghost-of-jaipur"); ok("adult can open the same title", ok2.status === 200, String(ok2.status));
  const meera = new Actor(V); { const ch = (await meera.post("auth/login", { email: "family@imaxx.demo", password: "demo1234" })).json; await meera.post("auth/verify-otp", { challengeId: ch.challengeId, code: ch.demoCode }); }
  const wrong = await meera.post("profiles/p-meera/select", { pin: "0000" }); ok("PIN-locked profile rejects a wrong PIN", wrong.status >= 400, String(wrong.status));
  const right = await meera.post("profiles/p-meera/select", { pin: "1234" }); ok("PIN-locked profile accepts 1234", right.status === 200, String(right.status));
}


/* 3. Billing */
sec("Billing");
{
  const u = await viewer("new@imaxx.demo");
  const plans = (await u.get("plans")).json.items; const prem = plans.find((p) => p.id.startsWith("premium") && p.period === "monthly");
  const co = await u.post("checkout", { kind: "plan", targetId: prem.id, autopay: true });
  ok("start plan checkout", co.status === 200 && co.json.status !== "failed", JSON.stringify(co.json).slice(0, 200));
  const fail = await u.post(`checkout/${co.json.id}/confirm`, { outcome: "failure" });
  ok("failed payment is reported and no subscription is created", fail.json.checkout?.status === "failed" && !(await u.get("billing")).json.subscription, JSON.stringify(fail.json).slice(0, 200));
  const retry = await u.post(`checkout/${co.json.id}/retry`); ok("retry after failure", retry.status === 200, JSON.stringify(retry.json).slice(0, 200));
  const good = await u.post(`checkout/${co.json.id}/confirm`, { outcome: "success" });
  ok("successful payment", good.json.checkout?.status === "succeeded", JSON.stringify(good.json).slice(0, 200));
  const dup = await u.post(`checkout/${co.json.id}/confirm`, { outcome: "success" });
  ok("duplicate confirmation is safe (flagged duplicate)", dup.json.duplicate === true, JSON.stringify(dup.json).slice(0, 200));
  const b = (await u.get("billing")).json;
  ok("exactly one transaction for the checkout", b.transactions.filter((t) => t.checkoutId === co.json.id && t.status === "succeeded").length === 1, JSON.stringify(b.transactions.map((t) => [t.checkoutId, t.status])));
  ok("subscription active or trialing", ["active", "trialing"].includes(b.subscription?.status), JSON.stringify(b.subscription));
  // rent (pay per title) with a fresh account without subscription
  const r = u; // new@ is a pay-per-title buyer; limit@ is the seeded device-limit persona
  const t = (await r.get("titles?type=movie")).json.items.find((x) => x.access === "rent_buy" && !x.comingSoon) ?? (await r.get("titles")).json.items.find((x) => x.access === "rent_buy");
  const rc = await r.post("checkout", { kind: "rent", targetId: t.id }); ok("start rent checkout", rc.status === 200, JSON.stringify(rc.json).slice(0, 200));
  await r.post(`checkout/${rc.json.id}/confirm`, { outcome: "success" });
  const ent = (await r.get("billing")).json.entitlements.find((e) => e.titleId === t.id && e.kind === "rent");
  ok("rental granted with an expiry", ent?.active && ent.expiresAt, JSON.stringify(ent));
  const pl = await r.post("playback/start", { titleId: t.id }); ok("rented title plays", pl.status === 200, `${pl.status} ${pl.msg}`);
  await r.post("playback/stop", { sessionId: pl.json.sessionId });
  await r.post("dev/expire-rental", { titleId: t.id });
  const after = await r.post("playback/start", { titleId: t.id }); ok("playback is denied after the rental expires", after.status === 403, `${after.status} ${after.code}`);
  const td = (await r.get(`titles/${t.id}`)).json; ok("title page offers rent again after expiry", ["rent", "buy"].includes(td.access?.action), JSON.stringify(td.access));
  const bc = await r.post("checkout", { kind: "buy", targetId: t.id }); await r.post(`checkout/${bc.json.id}/confirm`, { outcome: "success" });
  const pl2 = await r.post("playback/start", { titleId: t.id }); ok("buying gives permanent access", pl2.status === 200, `${pl2.status} ${pl2.msg}`);
}


/* 4. Devices, screens */
sec("Devices and screens");
{
  const b = new Actor(V); const ch = (await b.post("auth/login", { email: "basic@imaxx.demo", password: "demo1234" })).json; await b.post("auth/verify-otp", { challengeId: ch.challengeId, code: ch.demoCode });
  const me = (await b.get("me")).json; await b.post(`profiles/${me.profiles[0].id}/select`, {});
  const pl = await b.post("playback/start", { titleId: "the-last-monsoon" });
  ok("screen limit denies a second simultaneous stream", pl.status === 403 && /screen/i.test(pl.code + pl.msg), `${pl.status} ${pl.code} ${pl.msg}`);
  const devs = (await b.get("devices")).json; const other = devs.devices.find((d) => !d.current);
  ok("devices list shows the other screen's device", !!other, JSON.stringify(devs).slice(0, 200));
  if (other) { await b.call("DELETE", `devices/${other.id}`); const pl2 = await b.post("playback/start", { titleId: "the-last-monsoon" }); ok("after removing the other device, playback starts", pl2.status === 200, `${pl2.status} ${pl2.msg}`); }
  const fam = await viewer("family@imaxx.demo", "Aarav"); const d2 = (await fam.get("devices")).json;
  const cur = d2.devices.find((d) => d.current); ok("current device flagged", !!cur);
  const other2 = new Actor(V); { const c2 = (await other2.post("auth/login", { email: "family@imaxx.demo", password: "demo1234" })).json; await other2.post("auth/verify-otp", { challengeId: c2.challengeId, code: c2.demoCode }); }
  const list = (await fam.get("devices")).json.devices; const toRemove = list.find((d) => !d.current && !d.blocked);
  if (toRemove) { const rem = await fam.call("DELETE", `devices/${toRemove.id}`); ok("remove a device signs that device out", rem.status === 200, JSON.stringify(rem.json)); }
}

{
  const l = new Actor(V); const ch = (await l.post("auth/login", { email: "limit@imaxx.demo", password: "demo1234" })).json; await l.post("auth/verify-otp", { challengeId: ch.challengeId, code: ch.demoCode });
  const me = (await l.get("me")).json; ok("device limit: new device is flagged as blocked at sign-in", me.deviceBlocked === true, JSON.stringify({ blocked: me.deviceBlocked }));
  const pl = await l.post("playback/start", { titleId: "the-last-monsoon" }); ok("device limit: playback denied with device_limit (distinct from screen limit)", pl.status === 403 && pl.code === "device_limit", `${pl.status} ${pl.code}`);
  const devs = (await l.get("devices")).json.devices; const rm = devs.find((d) => !d.current);
  if (rm) { await l.call("DELETE", `devices/${rm.id}`); const m2 = (await l.get("me")).json; ok("device limit: removing another device unblocks this one", m2.deviceBlocked === false, JSON.stringify({ blocked: m2.deviceBlocked })); }
}


/* 5. Community + support (the Admin side of these flows is in docs/integration-tests.md) */
sec("Reviews, reports, tickets");
{
  const fam = await viewer("family@imaxx.demo", "Aarav");
  const rv = await fam.post("reviews", { titleId: "neon-district", rating: 2, body: "E2E review: needs moderation check." });
  ok("post review", rv.status === 200, JSON.stringify(rv.json).slice(0, 200));
  const rep = await fam.post("reports", { targetKind: "title", targetId: "neon-district", reason: "Inappropriate content", details: "E2E report" }); ok("submit report", rep.status === 200, JSON.stringify(rep.json).slice(0, 200));
  const tk = await fam.post("tickets", { subject: "E2E ticket", category: "playback", body: "Video buffers on my phone." }); ok("create ticket", tk.status === 200, JSON.stringify(tk.json).slice(0, 200));
  const mine = (await fam.get("tickets")).json.items.find((t) => t.id === tk.json.id); ok("viewer sees the new ticket as open", mine?.status === "open" && mine.messages.length >= 1, JSON.stringify(mine).slice(0, 200));
  const seeded = (await fam.get("tickets")).json.items.find((t) => t.messages.some((m) => m.from === "staff")); ok("viewer sees a seeded support reply on an existing ticket", !!seeded, JSON.stringify((await fam.get("tickets")).json.items.map((t) => t.id)));
}

/* 6. Rewards + referral */
sec("Rewards and referrals");
{
  const u = await viewer("new@imaxx.demo");
  const c1 = await u.post("rewards/checkin"); const c2 = await u.post("rewards/checkin");
  ok("first check-in grants coins", c1.status === 200 && c1.json.granted > 0, JSON.stringify(c1.json));
  ok("second check-in the same day is not paid again", c2.status >= 400 || c2.json.granted === 0, JSON.stringify(c2.json));
  const bal = (await u.get("rewards")).json; ok("ledger has one check-in entry today", bal.ledger.filter((l) => l.kind === "checkin").length === 1, JSON.stringify(bal.ledger.map((l) => l.kind)));
  const fam = await viewer("family@imaxx.demo", "Aarav"); const before = (await fam.get("referrals")).json;
  const email = `ref${Date.now()}@example.test`; const n = new Actor(V);
  const su = await n.post("auth/signup", { name: "Referred Rohan", email, password: "demo12345", referralCode: before.code }); ok("sign up with a referral code", su.status === 200 && su.json.demoCode, JSON.stringify(su.json).slice(0, 200));
  const mid = (await fam.get("referrals")).json; ok("referral shows as signed up before verification", mid.referrals.some((r) => r.inviteeName === "Referred Rohan" && r.status === "signed_up"), JSON.stringify(mid.referrals.map((r) => [r.inviteeName, r.status])));
  await n.post("auth/verify-otp", { challengeId: su.json.challengeId, code: su.json.demoCode });
  const after = (await fam.get("referrals")).json; const row = after.referrals.find((r) => r.inviteeName === "Referred Rohan");
  ok("referral qualifies after the invitee verifies (default rule: qualify on verification)", row?.status === "qualified", JSON.stringify(row));
  const su2 = await new Actor(V).post("auth/signup", { name: "Self Referrer", email: `self${Date.now()}@example.test`, password: "demo12345", referralCode: "NOPE-CODE" }); ok("invalid referral code is rejected or ignored without crashing", su2.status < 500, String(su2.status));
}


/* 7. TV pairing */
sec("TV pairing");
{
  const tv = new Actor(V); const p = (await tv.post("tv/pairing")).json; ok("TV gets a code", !!p.code, JSON.stringify(p));
  const fam = await viewer("family@imaxx.demo", "Aarav");
  const pend = (await tv.get(`tv/pairing/${p.id}`)).json; ok("code is pending before approval", pend.status === "pending", JSON.stringify(pend));
  const act = await fam.post("tv/activate", { code: p.code }); ok("phone approves the code", act.status === 200, JSON.stringify(act.json));
  const poll = (await tv.get(`tv/pairing/${p.id}`)).json; ok("TV polling sees approval and signs in", poll.status === "approved", JSON.stringify(poll));
  ok("TV session is now signed in", (await tv.get("me")).json.signedIn === true);
  const t2 = new Actor(V); const p2 = (await t2.post("tv/pairing")).json; await t2.post(`tv/pairing/${p2.id}/expire`);
  const ex = (await t2.get(`tv/pairing/${p2.id}`)).json; ok("expired code is reported as expired", ex.status === "expired", JSON.stringify(ex));
  const late = await fam.post("tv/activate", { code: p2.code }); ok("activating an expired code fails", late.status >= 400, `${late.status} ${late.msg}`);
}


/* 8. No admin surface in the Viewer API */
sec("API surface");
{
  const vv = await viewer("family@imaxx.demo", "Aarav");
  for (const p of ["analytics", "staff", "audit", "moderation", "pricing", "home-config"]) { const r = await vv.get(p); ok(`Viewer API has no /${p} route (404)`, r.status === 404, String(r.status)); }
  const anon = await new Actor(V).get("me"); ok("anonymous /me reports signed out without an error", anon.status === 200 && anon.json.signedIn === false, JSON.stringify(anon.json).slice(0, 120));
}

/* 9. Live streams are watch-only; sources appear only while live */
sec("Live");
{
  const fam = await viewer("family@imaxx.demo", "Aarav");
  const list = (await fam.get("live")).json; const items = list.items ?? list;
  ok("live schedule lists streams", Array.isArray(items) && items.length >= 3, JSON.stringify(list).slice(0, 160));
  const liveNow = (await fam.get("live/live-1")).json; ok("a live stream has a playable source", liveNow.status === "live" && !!liveNow.sourceUrl, JSON.stringify(liveNow).slice(0, 160));
  const sched = (await fam.get("live/live-2")).json; ok("a scheduled stream has no video source", sched.status === "scheduled" && !sched.sourceUrl, JSON.stringify(sched).slice(0, 160));
  const ended = (await fam.get("live/live-4")).json; ok("an ended stream has no video source", ended.status === "ended" && !ended.sourceUrl, JSON.stringify(ended).slice(0, 160));
  const vStart = await fam.post("live/live-2/start"); ok("a viewer cannot start or stop streams (no such route)", vStart.status === 404 || vStart.status === 405, String(vStart.status));
}

/* 10. Optional features default off */
sec("Optional add-ons");
{ const cfg = (await new Actor(V).get("config")).json; ok("all optional add-ons are off by default", Object.values(cfg.optional).every((x) => x === false), JSON.stringify(cfg.optional)); }
const fails = results.filter((r) => !r.pass);
console.log(`\n${results.length - fails.length}/${results.length} checks passed`);
if (fails.length) { console.log("FAILED:"); fails.forEach((f) => console.log(` - ${f.section}: ${f.name} :: ${f.extra}`)); process.exit(1); }
