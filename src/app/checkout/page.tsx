import { REAL_AUTH } from "@/lib/flags";
import { Suspense } from "react";
import { CheckoutPage } from "@/components/Checkout";
import { RealCheckoutPage } from "@/components/real/RealCheckout";
export const metadata = { title: "Checkout" };
export default function Page() { return <Suspense>{REAL_AUTH ? <RealCheckoutPage /> : <CheckoutPage />}</Suspense>; }
