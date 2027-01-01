import { Suspense } from "react";
import { REAL_AUTH } from "@/lib/flags";
import { RealPay } from "@/components/real/RealPay";
export const metadata = { title: "Pay for your TV" };
export default function Page() {
  if (!REAL_AUTH) return <div className="mx-auto max-w-md px-4 py-16 text-center"><h1 className="text-[32px] font-bold leading-tight tracking-[-1px]">Pay for your TV</h1><p className="mt-3 text-muted">TV payments are only available with the live IMAXX service.</p></div>;
  return <Suspense><RealPay /></Suspense>;
}
