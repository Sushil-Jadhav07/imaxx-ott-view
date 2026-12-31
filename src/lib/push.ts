/**
 * Web push through Firebase Cloud Messaging and the IMAXX API (PUT / DELETE /me/push-token).
 * Nothing here runs unless every NEXT_PUBLIC_FIREBASE_* setting is present, and the Firebase code is only loaded
 * (dynamic import) when push is actually used, so it is not part of the main bundle.
 * The browser permission is never asked for here unless a person turned the switch on (`ask: true`).
 */
import { ApiClientError } from "@/api-client/core";
import { realApi } from "@/api-client/real";
import { PUSH_CONFIG } from "./flags";

export const SW_URL = "/firebase-messaging-sw.js";
/** Firebase's own scope, so this worker never takes over the pages of the site. */
export const SW_SCOPE = "/firebase-cloud-messaging-push-scope";
/** Fired on `window` whenever push is switched on or off on this device, so other parts of the app can follow. */
export const PUSH_CHANGED = "imaxx:push-changed";

export type PushPermission = "unsupported" | "default" | "granted" | "denied";
export type PushResult =
  | { status: "on"; pushConfigured: boolean }
  | { status: "unsupported" }
  | { status: "blocked" }
  | { status: "dismissed" }
  | { status: "error"; message: string };

/** The Firebase SDK is loaded through this object so that tests can swap it. */
export const sdk = {
  app: () => import("firebase/app"),
  messaging: () => import("firebase/messaging"),
};

export function pushSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window && "serviceWorker" in navigator && "PushManager" in window && window.isSecureContext !== false;
}
export function pushPermission(): PushPermission {
  if (!pushSupported()) return "unsupported";
  return Notification.permission as PushPermission;
}

// A person who switched push off on this device stays off, even though the browser permission is still "granted".
const offKey = (userId: string) => `imaxx.push.off.${userId}`;
export function isTurnedOff(userId: string): boolean { try { return localStorage.getItem(offKey(userId)) === "1"; } catch { return false; } }
/** Remembered when the API accepted this browser's token, so the switch only shows "on" when it really is. */
const regKey = (userId: string) => `imaxx.push.registered.${userId}`;
export function isRegistered(userId: string): boolean { try { return localStorage.getItem(regKey(userId)) === "1"; } catch { return false; } }
function setRegistered(userId: string, v: boolean) { try { if (v) localStorage.setItem(regKey(userId), "1"); else localStorage.removeItem(regKey(userId)); } catch { /* storage blocked */ } }
function setTurnedOff(userId: string, off: boolean) { try { if (off) localStorage.setItem(offKey(userId), "1"); else localStorage.removeItem(offKey(userId)); } catch { /* storage blocked: nothing to remember */ } }
const changed = () => { try { window.dispatchEvent(new Event(PUSH_CHANGED)); } catch { /* no window */ } };

/** The worker reads its Firebase settings from the address it was registered with (a worker cannot read process.env). */
export function workerUrl(): string {
  if (!PUSH_CONFIG) throw new Error("Push is not configured.");
  return `${SW_URL}?${new URLSearchParams(PUSH_CONFIG.firebase).toString()}`;
}
async function registerWorker(): Promise<ServiceWorkerRegistration> {
  const reg = await navigator.serviceWorker.register(workerUrl(), { scope: SW_SCOPE });
  await navigator.serviceWorker.ready.catch(() => undefined);
  return reg;
}

/**
 * Firebase's messaging object, tied to OUR worker registration. Left alone, Firebase registers its own copy of the worker
 * (without the settings in the address) the first time it needs one, which would replace ours; so ours is handed over first.
 */
async function messagingFor() {
  const cfg = PUSH_CONFIG!;
  const [{ getApp, getApps, initializeApp }, m] = await Promise.all([sdk.app(), sdk.messaging()]);
  if (!(await m.isSupported())) return null;
  const app = getApps().length ? getApp() : initializeApp(cfg.firebase);
  const messaging = m.getMessaging(app);
  const reg = await registerWorker();
  (messaging as unknown as { swRegistration?: ServiceWorkerRegistration }).swRegistration = reg;
  return { m, messaging, reg };
}

/** This browser's Firebase token, or null when Firebase says it cannot do push here. */
export async function fetchToken(): Promise<string | null> {
  if (!PUSH_CONFIG) return null;
  const f = await messagingFor(); if (!f) return null;
  return f.m.getToken(f.messaging, { vapidKey: PUSH_CONFIG.vapidKey, serviceWorkerRegistration: f.reg });
}

const plain = (e: unknown) => (e instanceof ApiClientError ? e.message : e instanceof Error && e.message ? e.message : "Something went wrong. Try again.");

/**
 * Get the token and tell the API about it. `ask` says whether the browser may be asked for permission: only true
 * when a person just switched the setting on. With `ask: false` a missing permission is simply "dismissed" (no prompt).
 */
export async function enablePush(o: { userId: string; profileId?: string; ask: boolean }): Promise<PushResult> {
  if (!PUSH_CONFIG || !pushSupported()) return { status: "unsupported" };
  try {
    let perm = Notification.permission as NotificationPermission;
    if (perm === "denied") return { status: "blocked" };
    if (perm === "default") {
      if (!o.ask) return { status: "dismissed" };
      perm = await Notification.requestPermission();
      if (perm === "denied") return { status: "blocked" };
    }
    if (perm !== "granted") return { status: "dismissed" };
    const token = await fetchToken();
    if (token === null) return { status: "unsupported" };
    if (token.length < 20 || token.length > 512) return { status: "error", message: "The browser gave an unusable notification token. Try again." };
    const r = await realApi.registerPushToken(token, o.profileId);
    setTurnedOff(o.userId, false); setRegistered(o.userId, true); changed();
    return { status: "on", pushConfigured: r.pushConfigured };
  } catch (e) { return { status: "error", message: plain(e) }; }
}

/** Switch off: the API forgets this device first (an error is reported and nothing changes), then the browser's token is dropped. */
export async function disablePush(o: { userId: string; profileId?: string }): Promise<void> {
  await realApi.removePushToken(o.profileId);
  setTurnedOff(o.userId, true); setRegistered(o.userId, false);
  try { const f = PUSH_CONFIG && pushSupported() && Notification.permission === "granted" ? await messagingFor() : null; if (f) await f.m.deleteToken(f.messaging); } catch { /* the server already stopped sending */ }
  changed();
}

/** Called before the session is cleared on sign-out. Never throws; the caller should not wait on it for long. */
export async function pushSignOut(): Promise<void> {
  if (!PUSH_CONFIG || !pushSupported() || Notification.permission !== "granted") return;
  try { await realApi.removePushToken(); } catch { /* signing out goes on */ }
  try { const f = await messagingFor(); if (f) await f.m.deleteToken(f.messaging); } catch { /* ignore */ }
}

export interface ForegroundMessage { title: string; body: string; url?: string }
/** A message that arrives while the site is open. Returns the function that stops listening. */
export async function listenForeground(cb: (m: ForegroundMessage) => void): Promise<() => void> {
  const f = PUSH_CONFIG && pushSupported() ? await messagingFor() : null;
  if (!f) return () => {};
  return f.m.onMessage(f.messaging, (p) => {
    const d = (p.data ?? {}) as Record<string, string | undefined>;
    cb({ title: p.notification?.title ?? d.title ?? "IMAXX TV", body: p.notification?.body ?? d.body ?? "", url: d.url });
  });
}

/** The worker tells the page when the browser dropped the subscription, so the new token can be sent to the API. */
export function onResubscribe(cb: () => void): () => void {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return () => {};
  const h = (e: MessageEvent) => { if (e.data?.type === "imaxx-push-resubscribe") cb(); };
  navigator.serviceWorker.addEventListener("message", h);
  return () => navigator.serviceWorker.removeEventListener("message", h);
}
