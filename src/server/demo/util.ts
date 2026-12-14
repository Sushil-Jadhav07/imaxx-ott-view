import { createHash, randomBytes, randomInt } from "node:crypto";

export const nowMs = () => Date.now();
export const nowIso = () => new Date().toISOString();
export const isoAt = (ms: number) => new Date(ms).toISOString();
export const daysAgo = (d: number) => new Date(Date.now() - d * 864e5).toISOString();
export const daysFromNow = (d: number) => new Date(Date.now() + d * 864e5).toISOString();
export const hoursFromNow = (h: number) => new Date(Date.now() + h * 36e5).toISOString();
export const dayKey = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 10);
export const newId = (prefix: string) => `${prefix}_${randomBytes(5).toString("hex")}`;
export const token = () => randomBytes(24).toString("hex");
export const otpCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");
export const hash = (pw: string) => createHash("sha256").update(`imaxx-demo:${pw}`).digest("hex");
export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
export const money = (n: number) => `₹${n.toLocaleString("en-IN")}`;
export const refCode = (name: string) => `${name.replace(/[^a-z]/gi, "").slice(0, 5).toUpperCase().padEnd(3, "X")}${randomInt(100, 999)}`;

/** Typed error carried through the route layer into a consistent JSON body. */
export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}
export const notFound = (what = "Item") => new ApiError(404, "not_found", `${what} not found`);
export const forbidden = (msg = "You do not have access to this") => new ApiError(403, "forbidden", msg);
export const badRequest = (msg: string, details?: unknown) => new ApiError(400, "bad_request", msg, details);
export const unauthorized = (msg = "Sign in to continue") => new ApiError(401, "unauthorized", msg);
