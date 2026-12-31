/**
 * Build-time switches. Next.js inlines NEXT_PUBLIC_* only when it is referenced literally,
 * so keep these as direct `process.env.NAME` reads.
 */
export const REAL_AUTH = process.env.NEXT_PUBLIC_REAL_AUTH === "true";
export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/+$/, "");
/** Sent to GET /app/config so the server can ask this site to update. next.config.ts sets it from the version in package.json. */
export const APP_VERSION = /^\d+(\.\d+){0,3}$/.test(process.env.NEXT_PUBLIC_APP_VERSION ?? "") ? (process.env.NEXT_PUBLIC_APP_VERSION as string) : "1.0.0";
export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";

/**
 * Firebase Cloud Messaging (web push). Every value must be set, or the whole feature stays hidden.
 * Kept as direct `process.env.NAME` reads so Next.js can inline them. These are public web-app settings, not secrets.
 */
const fb = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
};
const FIREBASE_VAPID_KEY = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY ?? "";
export const PUSH_CONFIG: { firebase: typeof fb; vapidKey: string } | null = REAL_AUTH && Object.values(fb).every(Boolean) && FIREBASE_VAPID_KEY ? { firebase: fb, vapidKey: FIREBASE_VAPID_KEY } : null;
