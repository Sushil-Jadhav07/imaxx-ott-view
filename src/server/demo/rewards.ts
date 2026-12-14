import type { LedgerEntry, Profile, ReferralConfig, Referral, ReferralOverview, RewardConfig, RewardKind, RewardsOverview, User, Coupon, Subscription, SuspiciousFlag, Review, Progress } from "../../contracts";
import { notify } from "./notify";
import { store } from "./store";
import { ApiError, badRequest, dayKey, daysFromNow, newId, nowIso, nowMs } from "./util";

export const rewardConfig = () => store.get<RewardConfig & { id: string }>("settings", "rewardConfig")!;
export const referralConfig = () => store.get<ReferralConfig & { id: string }>("settings", "referralConfig")!;

const CAPPED: RewardKind[] = ["checkin", "watch", "streak"];
const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };

export function ledgerOf(userId: string) { return store.where<LedgerEntry>("ledger", (l) => l.userId === userId).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)); }
export function balanceOf(userId: string) {
  const now = nowMs();
  const l = ledgerOf(userId);
  const pos = l.filter((e) => e.coins > 0 && (!e.expiresAt || Date.parse(e.expiresAt) > now)).reduce((a, e) => a + e.coins, 0);
  const neg = l.filter((e) => e.coins < 0).reduce((a, e) => a + e.coins, 0);
  return Math.max(0, pos + neg);
}
export const earnedToday = (userId: string) => ledgerOf(userId).filter((e) => CAPPED.includes(e.kind) && e.coins > 0 && Date.parse(e.createdAt) >= startOfToday()).reduce((a, e) => a + e.coins, 0);

/**
 * Credit coins exactly once per (user, dedupeKey). Daily cap applies to check-in, watch and streak rewards.
 * Returns the coins actually credited (0 for duplicates or when the cap is hit).
 */
export function award(userId: string, kind: RewardKind, coins: number, label: string, dedupeKey: string): { granted: number; reason?: "duplicate" | "daily_cap" } {
  const cfg = rewardConfig();
  let amount = coins;
  if (CAPPED.includes(kind)) {
    const room = cfg.dailyCap - earnedToday(userId);
    if (room <= 0) return { granted: 0, reason: "daily_cap" };
    amount = Math.min(amount, room);
  }
  const entry: LedgerEntry = { id: `led:${userId}:${dedupeKey}`, userId, kind, coins: amount, label, dedupeKey, createdAt: nowIso(), expiresAt: amount > 0 ? daysFromNow(cfg.expiryDays) : undefined };
  const inserted = store.insertOnce("ledger", entry);
  if (!inserted) return { granted: 0, reason: "duplicate" };
  if (amount > 0) notify(userId, "reward", `${amount} coins earned`, label);
  if (kind === "watch") detectBurst(userId);
  return { granted: amount };
}

function detectBurst(userId: string) {
  const recent = ledgerOf(userId).filter((e) => e.kind === "watch" && nowMs() - Date.parse(e.createdAt) < 10 * 60_000);
  if (recent.length >= 5 && !store.get("settings", `flag-${userId}-burst`)) {
    const u = store.get<User>("users", userId);
    const f: SuspiciousFlag = { id: `burst-${userId}`, userId, userName: u?.name ?? userId, reason: `${recent.length} watch rewards in 10 minutes`, coins: recent.reduce((a, e) => a + e.coins, 0), at: nowIso(), status: "open" };
    store.put("settings", { id: `flag-${userId}-burst`, flags: [f] });
  }
}

export function streakOf(userId: string) {
  const days = new Set(ledgerOf(userId).filter((e) => e.kind === "checkin").map((e) => e.dedupeKey.replace("checkin:", "")));
  let n = 0; let t = Date.now();
  if (!days.has(dayKey(t))) t -= 864e5;
  while (days.has(dayKey(t))) { n++; t -= 864e5; }
  return n;
}

export function checkIn(userId: string) {
  const cfg = rewardConfig();
  const key = `checkin:${dayKey()}`;
  const r = award(userId, "checkin", cfg.checkin, "Daily check-in", key);
  if (r.reason === "duplicate") throw new ApiError(409, "already_checked_in", "You already checked in today. Come back tomorrow.");
  const streak = streakOf(userId);
  let bonus = 0;
  if (streak > 0 && streak % 7 === 0) bonus = award(userId, "streak", cfg.streak7Bonus, `${streak}-day streak bonus`, `streak:${dayKey()}`).granted;
  return { granted: r.granted, bonus, streak, capped: r.reason === "daily_cap" };
}

/** Called from playback heartbeats: completion reward once per title or episode, plus per 30 minutes watched. */
export function awardWatch(userId: string, profileId: string, titleId: string, episodeId: string | undefined, completed: boolean, secondsToday: number) {
  const cfg = rewardConfig();
  if (completed) award(userId, "watch", cfg.watchPer30Min, "Finished a title", `watch:done:${profileId}:${titleId}:${episodeId ?? ""}`);
  const blocks = Math.floor(secondsToday / 1800);
  if (blocks > 0) award(userId, "watch", cfg.watchPer30Min, "Watched 30 minutes", `watch:${profileId}:${dayKey()}:${blocks}`);
}

export function profileComplete(user: User, profiles: Profile[]) { return !!(user.name && user.language && (user.whatsappPhone || user.phone) && profiles.some((p) => p.interests.length)); }
export function maybeProfileReward(user: User) {
  if (profileComplete(user, store.where<Profile>("profiles", (p) => p.userId === user.id))) award(user.id, "profile", rewardConfig().profileComplete, "Completed your profile", "profile");
}

export function badgesOf(userId: string) {
  const l = ledgerOf(userId);
  const streak = streakOf(userId);
  const profiles = store.where<Profile>("profiles", (p) => p.userId === userId);
  const done = profiles.flatMap((p) => store.where<Progress>("progress", (x) => x.profileId === p.id && x.completed)).length;
  return [
    { id: "first", label: "First check-in", earned: l.some((e) => e.kind === "checkin"), hint: "Check in once" },
    { id: "streak7", label: "7-day streak", earned: l.some((e) => e.kind === "streak") || streak >= 7, hint: "Check in 7 days in a row" },
    { id: "binge", label: "Finisher", earned: done >= 3, hint: "Finish 3 titles" },
    { id: "critic", label: "Critic", earned: store.where<Review>("reviews", (r) => r.userId === userId).length > 0, hint: "Write a review" },
    { id: "connector", label: "Connector", earned: store.where<Referral>("referrals", (r) => r.referrerId === userId && r.status === "qualified").length > 0, hint: "Refer a friend who joins" },
    { id: "complete", label: "All set", earned: l.some((e) => e.kind === "profile"), hint: "Complete your profile" },
  ];
}

export function overview(userId: string): RewardsOverview {
  const cfg = rewardConfig();
  const l = ledgerOf(userId);
  const soon = l.filter((e) => e.coins > 0 && e.expiresAt && Date.parse(e.expiresAt) > nowMs()).sort((a, b) => Date.parse(a.expiresAt!) - Date.parse(b.expiresAt!))[0];
  return {
    balance: balanceOf(userId), ledger: l.slice(0, 40), expiring: { coins: soon?.coins ?? 0, at: soon?.expiresAt }, streak: streakOf(userId),
    checkedInToday: !!store.get("ledger", `led:${userId}:checkin:${dayKey()}`), badges: badgesOf(userId), earnedToday: earnedToday(userId), dailyCap: cfg.dailyCap, config: cfg, coinValueInr: cfg.coinValueInr,
  };
}

export function redeem(userId: string, optionId: string) {
  const cfg = rewardConfig();
  const opt = cfg.redemptions.find((r) => r.id === optionId);
  if (!opt) throw badRequest("Unknown reward");
  if (balanceOf(userId) < opt.cost) throw new ApiError(402, "not_enough_coins", `You need ${opt.cost} coins. You have ${balanceOf(userId)}.`);
  const id = newId("rd");
  const entry: LedgerEntry = { id: `led:${userId}:redeem:${id}`, userId, kind: "redeem", coins: -opt.cost, label: `Redeemed: ${opt.label}`, dedupeKey: `redeem:${id}`, createdAt: nowIso() };
  store.tx(() => {
    store.put("ledger", entry);
    if (opt.kind === "coupon" || opt.kind === "rental") {
      const code = `RWD-${id.slice(3, 9).toUpperCase()}`;
      const c: Coupon = { code, kind: opt.kind === "coupon" ? "flat" : "percent", value: opt.kind === "coupon" ? opt.value : 100, appliesTo: opt.kind === "coupon" ? "all" : "rent", maxUses: 1, uses: 0, active: true,
        expiresAt: daysFromNow(30), description: opt.label, usedBy: [] };
      store.put("coupons", c);
      store.put("settings", { id: `redeemed:${id}`, userId, code });
    } else {
      const sub = store.get<Subscription>("subscriptions", userId);
      if (sub) store.update<Subscription>("subscriptions", userId, (s) => { s.renewsAt = new Date(Date.parse(s.renewsAt) + opt.value * 864e5).toISOString(); if (s.status === "expired") s.status = "active"; });
      else store.put("subscriptions", { id: userId, userId, planId: "premium-monthly", status: "trialing", startedAt: nowIso(), renewsAt: daysFromNow(opt.value), trialEndsAt: daysFromNow(opt.value), cyclesPaid: 0, mandate: { status: "none", method: "UPI AutoPay (demo)" } } satisfies Subscription);
    }
  });
  const code = store.where<{ id: string; code?: string }>("settings", (s) => s.id === `redeemed:${id}`)[0]?.code;
  notify(userId, "reward", "Reward redeemed", code ? `Your coupon code is ${code}. Use it at checkout.` : "Your premium days were added.");
  return { ok: true, code, message: code ? `Coupon ${code} created. Use it at checkout.` : `Added ${opt.value} days to your plan.` };
}

/* ───────────── referrals ───────────── */
export function registerReferral(invitee: User, code: string | undefined) {
  if (!code) return;
  const referrer = store.first<User>("users", (u) => u.referralCode.toUpperCase() === code.toUpperCase() && u.id !== invitee.id);
  if (!referrer) throw badRequest("That referral code does not exist. Check it or leave it blank.");
  store.put("referrals", { id: `ref:${invitee.id}`, referrerId: referrer.id, inviteeId: invitee.id, inviteeName: invitee.name, code: referrer.referralCode, status: "signed_up", createdAt: nowIso() } satisfies Referral);
  store.update<User>("users", invitee.id, (u) => { u.referredBy = referrer.id; });
}

function qualify(ref: Referral) {
  if (ref.status === "qualified") return;
  const cfg = referralConfig();
  const ok1 = award(ref.referrerId, "referral", cfg.referrerCoins, `Friend joined: ${ref.inviteeName}`, `ref:${ref.inviteeId}`);
  award(ref.inviteeId, "referral", cfg.inviteeCoins, "Welcome gift from a friend", `refgift:${ref.referrerId}`);
  store.update<Referral>("referrals", ref.id, (r) => { r.status = "qualified"; r.qualifiedAt = nowIso(); });
  if (ok1.granted || ok1.reason === "duplicate") {
    const qualified = store.where<Referral>("referrals", (r) => r.referrerId === ref.referrerId && r.status === "qualified").length;
    for (const m of cfg.milestones) if (qualified >= m.count) award(ref.referrerId, "milestone", m.bonus, `${m.count} referrals milestone`, `milestone:${m.count}`);
  }
}
/** Account verified. Qualifies the referral when the rule is "verified"; otherwise it waits for a plan purchase. */
export function referralOnVerified(userId: string) {
  const ref = store.get<Referral>("referrals", `ref:${userId}`);
  if (!ref) return;
  if (ref.status === "signed_up") store.update<Referral>("referrals", ref.id, (r) => { r.status = "verified"; });
  if (referralConfig().qualifyOn === "verified") qualify(store.get<Referral>("referrals", ref.id)!);
}
export function referralOnPlan(userId: string) {
  const ref = store.get<Referral>("referrals", `ref:${userId}`);
  if (ref && ref.status !== "qualified" && referralConfig().qualifyOn === "plan") qualify(ref);
}

export function referralOverview(user: User, origin: string): ReferralOverview {
  const cfg = referralConfig();
  const referrals = store.where<Referral>("referrals", (r) => r.referrerId === user.id).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const qualified = referrals.filter((r) => r.status === "qualified").length;
  const earned = ledgerOf(user.id).filter((e) => e.kind === "referral" || e.kind === "milestone").reduce((a, e) => a + e.coins, 0);
  return { code: user.referralCode, link: `${origin}/signup?ref=${user.referralCode}`, config: cfg, referrals, earned, qualified, nextMilestone: cfg.milestones.find((m) => m.count > qualified) };
}
