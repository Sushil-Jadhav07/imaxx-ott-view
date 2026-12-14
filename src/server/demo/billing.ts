import type { BillingOverview, Checkout, CheckoutInput, Coupon, Entitlement, Notification, Plan, Subscription, Title, Transaction, User } from "../../contracts";
import { subscriptionOf } from "./access";
import { notify } from "./notify";
import { referralOnPlan } from "./rewards";
import { balanceOf } from "./rewards";
import { store } from "./store";
import { ApiError, badRequest, daysFromNow, forbidden, money, newId, notFound, nowIso, nowMs } from "./util";

/**
 * DEMO RULE: a rental clock starts when payment succeeds (not at first play) and lasts the title's rentHours.
 * The title page countdown, the player denial and My Titles all read the same entitlement.expiresAt.
 */
export const PERIOD_DAYS = { monthly: 30, quarterly: 90, yearly: 365 } as const;

export function validateCoupon(code: string | undefined, kind: "plan" | "rent" | "buy", amount: number, userId: string): { coupon?: Coupon; discount: number } {
  if (!code) return { discount: 0 };
  const c = store.get<Coupon>("coupons", code.trim().toUpperCase());
  if (!c || !c.active) throw badRequest("That coupon code is not valid.");
  if (c.expiresAt && Date.parse(c.expiresAt) < nowMs()) throw badRequest(`Coupon ${c.code} expired on ${new Date(c.expiresAt).toLocaleDateString("en-IN")}.`);
  if (c.uses >= c.maxUses) throw badRequest(`Coupon ${c.code} has been fully redeemed.`);
  if (c.usedBy.includes(userId)) throw badRequest("You have already used this coupon.");
  if (c.appliesTo !== "all" && c.appliesTo !== kind) throw badRequest(`Coupon ${c.code} only applies to ${c.appliesTo === "plan" ? "plans" : c.appliesTo === "rent" ? "rentals" : "purchases"}.`);
  const discount = Math.min(amount, c.kind === "percent" ? Math.round((amount * c.value) / 100) : c.value);
  return { coupon: c, discount };
}

function planChange(userId: string, target: Plan): { change: Checkout["change"]; credit: number } {
  const { sub, plan, active } = subscriptionOf(userId);
  if (!sub || !plan || !active) return { change: "new", credit: 0 };
  if (plan.id === target.id) throw badRequest("You are already on this plan.");
  const remaining = Math.max(0, (Date.parse(sub.renewsAt) - nowMs()) / (PERIOD_DAYS[plan.period] * 864e5));
  const credit = Math.round(plan.price * Math.min(1, remaining));
  const up = target.tier > plan.tier || (target.tier === plan.tier && target.price > plan.price);
  return { change: up ? "upgrade" : "downgrade", credit };
}

export function previewPrice(userId: string, input: Pick<CheckoutInput, "kind" | "targetId" | "couponCode">) {
  let list = 0, name = "", trial = false, intro = false, change: Checkout["change"] = "new", credit = 0;
  if (input.kind === "plan") {
    const p = store.get<Plan>("plans", input.targetId);
    if (!p || !p.active) throw notFound("Plan");
    name = `${p.name} ${p.period}`; list = p.price;
    const pc = planChange(userId, p); change = pc.change; credit = pc.credit;
    const prior = store.get<Subscription>("subscriptions", userId);
    if (change === "new" && p.trialDays > 0 && !prior) { trial = true; list = 0; }
    else if (change === "new" && p.introPrice !== undefined && p.introCycles > 0) { intro = true; list = p.introPrice; }
    else if (change !== "new") list = Math.max(0, p.price - credit);
  } else {
    const t = store.get<Title>("titles", input.targetId);
    if (!t || t.status !== "published") throw notFound("Title");
    if (t.access !== "rent_buy") throw badRequest("This title is not sold separately.");
    const price = input.kind === "rent" ? t.rentPrice : t.buyPrice;
    if (price === undefined) throw badRequest(`This title cannot be ${input.kind === "rent" ? "rented" : "bought"}.`);
    list = price; name = `${t.name} (${input.kind})`;
  }
  const { coupon, discount } = validateCoupon(input.couponCode, input.kind, list, userId);
  return { name, list, discount, amount: list - discount, trial, intro, change, credit, couponCode: coupon?.code };
}

export function startCheckout(user: User, profileId: string | undefined, input: CheckoutInput): Checkout {
  if (input.kind !== "plan") {
    const existing = store.where<Entitlement>("entitlements", (e) => e.userId === user.id && e.titleId === input.targetId);
    if (existing.some((e) => e.kind === "buy")) throw new ApiError(409, "already_owned", "You already own this title.");
    if (input.kind === "rent" && existing.some((e) => e.kind === "rent" && e.expiresAt && Date.parse(e.expiresAt) > nowMs())) throw new ApiError(409, "already_rented", "You already have an active rental.");
  }
  const p = previewPrice(user.id, input);
  const now = nowIso();
  const co: Checkout = { id: newId("co"), userId: user.id, profileId, kind: input.kind, targetId: input.targetId, targetName: p.name, listAmount: p.list, discount: p.discount, amount: p.amount,
    couponCode: p.couponCode, trial: p.trial, intro: p.intro, change: p.change, status: "created", attempts: 0, createdAt: now, updatedAt: now, autopayConsent: !!input.autopay };
  return store.put("checkouts", co);
}

/**
 * Confirm payment. DEMO: `outcome` stands in for the gateway result. Idempotent: confirming a succeeded checkout
 * again returns the same result and never grants a second entitlement or transaction.
 */
export function confirmCheckout(user: User, id: string, outcome: "success" | "failure"): { checkout: Checkout; duplicate: boolean } {
  return store.tx(() => {
    const co = store.get<Checkout>("checkouts", id);
    if (!co || co.userId !== user.id) throw notFound("Checkout");
    if (co.status === "succeeded") return { checkout: co, duplicate: true };
    if (co.status === "processing") return { checkout: co, duplicate: true };
    if (co.status === "failed") throw new ApiError(409, "checkout_failed", "This payment failed. Use Retry to try again.", { checkout: co });
    co.attempts += 1; co.updatedAt = nowIso();
    if (outcome === "failure") {
      co.status = "failed"; co.failureReason = "The demo bank declined this payment (simulated). No money moved.";
      store.put("checkouts", co);
      store.put("transactions", { id: newId("tx"), userId: user.id, checkoutId: co.id, kind: co.kind, targetName: co.targetName, amount: co.amount, status: "failed", invoiceNo: `DEMO-INV-F${co.attempts}-${co.id.slice(3, 7)}`, createdAt: nowIso(), note: co.failureReason } satisfies Transaction);
      notify(user.id, "failure", "Payment failed", `${co.targetName}: ${co.failureReason}`);
      return { checkout: co, duplicate: false };
    }
    const txId = newId("tx");
    const entKey = `ent:${co.id}`;
    // Unique entitlement key per checkout is the guard against duplicate grants.
    if (co.kind !== "plan") {
      const t = store.get<Title>("titles", co.targetId)!;
      const ent: Entitlement = { id: entKey, userId: user.id, titleId: t.id, kind: co.kind, grantedAt: nowIso(), expiresAt: co.kind === "rent" ? new Date(nowMs() + t.rentHours * 36e5).toISOString() : undefined, checkoutId: co.id };
      store.insertOnce("entitlements", ent);
      co.entitlementId = entKey;
    } else {
      applyPlan(user.id, co);
    }
    if (co.couponCode) {
      store.update<Coupon>("coupons", co.couponCode, (c) => { c.uses += 1; if (!c.usedBy.includes(user.id)) c.usedBy.push(user.id); });
    }
    const tx: Transaction = { id: txId, userId: user.id, checkoutId: co.id, kind: co.kind, targetName: co.targetName, amount: co.amount, status: "succeeded", invoiceNo: `DEMO-INV-${(4000 + store.count("transactions")).toString()}`, createdAt: nowIso() };
    store.put("transactions", { ...tx, id: `tx:${co.id}` }, `tx:${co.id}`);
    co.transactionId = `tx:${co.id}`;
    co.status = "succeeded"; co.failureReason = undefined;
    store.put("checkouts", co);
    notify(user.id, "system", "Payment successful", `${co.targetName}: ${money(co.amount)}${co.trial ? " (free trial started)" : ""}. Demo payment, no money moved.`);
    return { checkout: co, duplicate: false };
  });
}

function applyPlan(userId: string, co: Checkout) {
  const plan = store.get<Plan>("plans", co.targetId)!;
  const existing = store.get<Subscription>("subscriptions", userId);
  const days = PERIOD_DAYS[plan.period];
  if (co.change === "downgrade" && existing) {
    existing.pendingPlanId = plan.id; store.put("subscriptions", existing, userId);
    return;
  }
  const sub: Subscription = {
    id: userId, userId, planId: plan.id, status: co.trial ? "trialing" : "active", startedAt: nowIso(), renewsAt: co.trial ? daysFromNow(plan.trialDays) : daysFromNow(days),
    trialEndsAt: co.trial ? daysFromNow(plan.trialDays) : undefined, cyclesPaid: co.trial ? 0 : 1,
    mandate: co.autopayConsent ? { status: "active", method: "UPI AutoPay (demo)", consentedAt: nowIso() } : existing?.mandate?.status === "active" ? existing.mandate : { status: "none", method: "UPI AutoPay (demo)" },
  };
  store.put("subscriptions", sub, userId);
  referralOnPlan(userId);
}

export function retryCheckout(user: User, id: string): Checkout {
  const co = store.get<Checkout>("checkouts", id);
  if (!co || co.userId !== user.id) throw notFound("Checkout");
  if (co.status !== "failed") throw new ApiError(409, "not_failed", "Only a failed payment can be retried.");
  co.status = "created"; co.updatedAt = nowIso(); co.failureReason = undefined;
  return store.put("checkouts", co);
}

/** Schedule a downgrade for the next renewal without a payment. */
export function scheduleDowngrade(user: User, planId: string) {
  const { sub, plan } = subscriptionOf(user.id);
  const target = store.get<Plan>("plans", planId);
  if (!sub || !plan || !target) throw notFound("Plan");
  if (target.id === plan.id) throw badRequest("You are already on this plan.");
  store.update<Subscription>("subscriptions", user.id, (s) => { s.pendingPlanId = target.id; });
  notify(user.id, "system", "Plan change scheduled", `You will move to ${target.name} ${target.period} on ${new Date(sub.renewsAt).toLocaleDateString("en-IN")}.`);
}

export type MandateAction = "consent" | "pause" | "resume" | "cancel";
export function mandateAction(user: User, action: MandateAction) {
  const sub = store.get<Subscription>("subscriptions", user.id);
  if (!sub) throw badRequest("You do not have a plan yet.");
  store.update<Subscription>("subscriptions", user.id, (s) => {
    const at = nowIso();
    if (action === "consent") { s.mandate = { status: "active", method: "UPI AutoPay (demo)", consentedAt: at }; if (s.status === "cancelled") { s.status = "active"; s.cancelledAt = undefined; } }
    if (action === "pause") s.mandate.status = "paused";
    if (action === "resume") s.mandate.status = "active";
    if (action === "cancel") { s.mandate.status = "cancelled"; s.status = "cancelled"; s.cancelledAt = at; }
  });
  notify(user.id, "renewal", `AutoPay ${action === "consent" ? "enabled" : action === "pause" ? "paused" : action === "resume" ? "resumed" : "cancelled"} (demo)`, "No real mandate was created.");
}

/**
 * Lazy renewal tick. Runs when the account is read. DEMO: renewal succeeds unless the user flagged
 * `demo:failRenewal` via the demo tools. Replace with provider webhooks.
 */
export function tickSubscription(userId: string) {
  const sub = store.get<Subscription>("subscriptions", userId);
  if (!sub || sub.status === "expired") return;
  if (Date.parse(sub.renewsAt) > nowMs() || sub.status === "past_due") return;
  const plan = store.get<Plan>("plans", sub.pendingPlanId ?? sub.planId);
  if (!plan) return;
  if (sub.mandate.status !== "active") {
    store.update<Subscription>("subscriptions", userId, (s) => { s.status = "expired"; });
    notify(userId, "renewal", "Your plan ended", "AutoPay was off, so the plan was not renewed.");
    return;
  }
  const fail = store.get<{ id: string }>("settings", `demo:failRenewal:${userId}`);
  if (fail) {
    store.del("settings", `demo:failRenewal:${userId}`);
    store.update<Subscription>("subscriptions", userId, (s) => { s.status = "past_due"; s.lastFailure = { at: nowIso(), reason: "AutoPay debit declined (simulated)" }; });
    store.put("transactions", { id: newId("tx"), userId, kind: "renewal", targetName: `${plan.name} ${plan.period}`, amount: plan.price, status: "failed", invoiceNo: `DEMO-INV-F${Date.now() % 10000}`, createdAt: nowIso(), note: "AutoPay debit declined (simulated)" } satisfies Transaction);
    notify(userId, "failure", "Renewal failed", "We could not renew by AutoPay. Update payment or retry within 3 days (demo).");
    return;
  }
  const trialEnd = sub.status === "trialing";
  store.update<Subscription>("subscriptions", userId, (s) => {
    s.planId = plan.id; s.pendingPlanId = undefined; s.status = "active"; s.cyclesPaid += 1; s.renewsAt = new Date(Date.parse(s.renewsAt) + PERIOD_DAYS[plan.period] * 864e5).toISOString();
    if (Date.parse(s.renewsAt) < nowMs()) s.renewsAt = daysFromNow(PERIOD_DAYS[plan.period]);
  });
  store.put("transactions", { id: newId("tx"), userId, kind: "renewal", targetName: `${plan.name} ${plan.period}`, amount: plan.price, status: "succeeded", invoiceNo: `DEMO-INV-${4000 + store.count("transactions")}`, createdAt: nowIso(), note: trialEnd ? "Trial converted" : undefined } satisfies Transaction);
  notify(userId, "renewal", "Plan renewed (demo)", `${plan.name} ${plan.period} renewed for ${money(plan.price)}.`, {});
  notify(userId, "renewal", "WhatsApp: renewal receipt", `Renewed ${plan.name} ${plan.period}.`, { channel: "whatsapp" });
}

export function overview(user: User): BillingOverview {
  tickSubscription(user.id);
  const { sub, plan } = subscriptionOf(user.id);
  const ents = store.where<Entitlement>("entitlements", (e) => e.userId === user.id).map((e) => {
    const t = store.get<Title>("titles", e.titleId);
    return { ...e, titleName: t?.name ?? e.titleId, poster: t?.poster ?? "", active: e.kind === "buy" || (!!e.expiresAt && Date.parse(e.expiresAt) > nowMs()) };
  }).sort((a, b) => Date.parse(b.grantedAt) - Date.parse(a.grantedAt));
  return {
    subscription: sub, plan, plans: store.all<Plan>("plans").filter((p) => p.active).sort((a, b) => a.tier - b.tier || a.price - b.price), entitlements: ents,
    transactions: store.where<Transaction>("transactions", (t) => t.userId === user.id).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
    notifications: store.where<Notification>("notifications", (n) => n.userId === user.id && (n.kind === "renewal" || n.kind === "failure")).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 8), coinBalance: balanceOf(user.id),
  };
}

/** DEMO tool: expire a rental now so the countdown, player denial and My Titles can be checked. */
export function expireRental(userId: string, titleId: string) {
  const e = store.first<Entitlement>("entitlements", (x) => x.userId === userId && x.titleId === titleId && x.kind === "rent");
  if (!e) throw notFound("Rental");
  store.update<Entitlement>("entitlements", e.id, (x) => { x.expiresAt = new Date(nowMs() - 60_000).toISOString(); });
}

/** Minimal one-page PDF invoice marked DEMO (no dependency). */
export function invoicePdf(tx: Transaction, user: User): Uint8Array {
  const esc = (s: string) => s.replace(/[\\()]/g, "\\$&").replace(/[^\x20-\x7E]/g, "-");
  const lines: [number, number, string, number][] = [
    [50, 780, "IMAXX TV - SAMPLE INVOICE (DEMO)", 18], [50, 752, "This is a demo document. No payment was taken and it is not a tax invoice.", 10],
    [50, 710, `Invoice no: ${tx.invoiceNo}`, 12], [50, 690, `Date: ${new Date(tx.createdAt).toLocaleString("en-IN")}`, 12], [50, 670, `Billed to: ${user.name} <${user.email}>`, 12],
    [50, 630, `Item: ${tx.targetName}`, 12], [50, 610, `Amount: INR ${tx.amount}`, 12], [50, 590, `Status: ${tx.status.toUpperCase()}`, 12],
    [50, 540, "DEMO - simulated payment. Replace with the real billing provider invoice.", 10],
  ];
  const content = "BT\n" + lines.map(([x, y, t, s]) => `/F1 ${s} Tf 1 0 0 1 ${x} ${y} Tm (${esc(t)}) Tj`).join("\n") + "\nET";
  const objs = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  let out = "%PDF-1.4\n"; const offs: number[] = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(out);
}

export function assertOwnsTx(user: User, id: string) {
  const tx = store.get<Transaction>("transactions", id);
  if (!tx) throw notFound("Invoice");
  if (tx.userId !== user.id) throw forbidden();
  return tx;
}
