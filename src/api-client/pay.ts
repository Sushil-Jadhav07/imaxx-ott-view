/** Pay on the phone for something started on the TV: the code and the plain-words messages. No money maths here: amounts come from the server. */
import { ApiClientError } from "./core";
import { payError } from "./billing";

/** "k7qm 3xpa", "K7QM-3XPA" and "K7QM3XPA" are the same code. The API takes 8 to 12 letters and digits; 8 are shown as XXXX-XXXX. Null if it cannot be one. */
export function normalizePayCode(raw: string | null | undefined): string | null {
  const s = (raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (s.length < 8 || s.length > 12) return null;
  return s.length === 8 ? `${s.slice(0, 4)}-${s.slice(4)}` : s;
}

export const PAY_EXPIRED = "Code expired, start again on the TV.";
export const PAY_USED = "Already paid.";

/** The documented errors of /pay/{code}, checkout and verify; anything else keeps the shared checkout messages. */
export function payPageError(e: unknown): { message: string; code?: string; final: boolean } {
  if (e instanceof ApiClientError) {
    if (e.code === "PAY_CODE_INVALID") return { message: PAY_EXPIRED, code: e.code, final: true };
    if (e.code === "PAY_CODE_USED") return { message: PAY_USED, code: e.code, final: true };
    if (e.code === "PLAN_REQUIRED") return { message: "Choose a plan first.", code: e.code, final: false };
    if (e.code === "PAY_ITEM_MISMATCH") return { message: "That plan is not what the TV asked for. Pick the one shown, or start again on the TV.", code: e.code, final: false };
    if (e.status === 429) return { message: "Too many tries. Wait a minute and try again.", code: e.code, final: false };
    if (e.status === 502) return { message: "The payment service did not answer. Nothing was charged. Try again in a moment.", code: e.code, final: false };
  }
  const p = payError(e);
  return { message: p.message, code: p.code, final: false };
}
