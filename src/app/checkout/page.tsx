import { Suspense } from "react";
import { CheckoutPage } from "@/components/Checkout";
export const metadata = { title: "Checkout" };
export default function Page() { return <Suspense><CheckoutPage /></Suspense>; }
