/** Razorpay Checkout: loads the official script on demand and opens it with the options the IMAXX API returned. */
import type { ApiRazorpayOptions } from "@/api-client/real";

export interface RazorpayPaid { razorpay_payment_id: string; razorpay_order_id?: string; razorpay_subscription_id?: string; razorpay_signature: string }
interface RazorpayFailure { error?: { description?: string; reason?: string; code?: string } }
interface RazorpayInstance { open(): void; close(): void; on(event: "payment.failed", cb: (r: RazorpayFailure) => void): void }
declare global { interface Window { Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance } }

const SRC = "https://checkout.razorpay.com/v1/checkout.js";
let loading: Promise<void> | undefined;

export function loadRazorpay(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("Razorpay can only open in the browser."));
  if (window.Razorpay) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SRC; s.async = true;
    s.onload = () => (window.Razorpay ? resolve() : reject(new Error("The payment window did not start.")));
    s.onerror = () => { s.remove(); loading = undefined; reject(new Error("Could not load the payment window. Check your connection (or an ad blocker) and try again.")); };
    document.head.appendChild(s);
  });
  return loading;
}

export interface RazorpayHandlers {
  /** Razorpay says the payment went through. The server still has to verify it. */
  onPaid: (r: RazorpayPaid) => void;
  /** The window was closed without paying. */
  onDismiss: () => void;
  /** A payment attempt failed. The window stays open so the person can try another method. */
  onFailed: (reason: string) => void;
}

/** Opens Razorpay Checkout. Exactly one of onPaid / onDismiss is called, once. */
export async function openRazorpay(o: ApiRazorpayOptions, h: RazorpayHandlers): Promise<void> {
  await loadRazorpay();
  let settled = false;
  const once = (fn: () => void) => { if (!settled) { settled = true; fn(); } };
  const rzp = new window.Razorpay!({
    ...o,
    theme: { color: "#FFB33C" },
    handler: (r: RazorpayPaid) => once(() => h.onPaid(r)),
    modal: { ondismiss: () => once(h.onDismiss) },
  });
  rzp.on("payment.failed", (r) => h.onFailed(r.error?.description || r.error?.reason || "The payment did not go through."));
  rzp.open();
}
