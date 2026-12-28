/**
 * Build-time switches. Next.js inlines NEXT_PUBLIC_* only when it is referenced literally,
 * so keep these as direct `process.env.NAME` reads.
 */
export const REAL_AUTH = process.env.NEXT_PUBLIC_REAL_AUTH === "true";
export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/+$/, "");
/** Sent to GET /app/config so the server can ask this site to update. next.config.ts sets it from the version in package.json. */
export const APP_VERSION = /^\d+(\.\d+){0,3}$/.test(process.env.NEXT_PUBLIC_APP_VERSION ?? "") ? (process.env.NEXT_PUBLIC_APP_VERSION as string) : "1.0.0";
export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";
