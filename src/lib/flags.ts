/**
 * Build-time switches. Next.js inlines NEXT_PUBLIC_* only when it is referenced literally,
 * so keep these as direct `process.env.NAME` reads.
 */
export const REAL_AUTH = process.env.NEXT_PUBLIC_REAL_AUTH === "true";
export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/+$/, "");
export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";
