import { Suspense } from "react";
import { PlansView } from "@/components/Plans";
export const metadata = { title: "Plans" };
export default function Page() { return <Suspense><PlansView embedded /></Suspense>; }
