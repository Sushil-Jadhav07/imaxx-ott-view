import { FeatureSoon } from "@/components/real/FeatureSoon";
import { REAL_AUTH } from "@/lib/flags";
import { Suspense } from "react";
import { CheckoutPage } from "@/components/Checkout";
export const metadata = { title: "Checkout" };
export default function Page() { return REAL_AUTH ? <FeatureSoon name="Checkout" /> : <Suspense><CheckoutPage /></Suspense>; }
