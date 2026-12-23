import { REAL_AUTH } from "@/lib/flags";
import { Suspense } from "react";
import { PlansView } from "@/components/Plans";
import { RealPlans } from "@/components/real/RealPlans";
export const metadata = { title: "Plans" };
export default function Page() { return <Suspense>{REAL_AUTH ? <RealPlans embedded /> : <PlansView embedded />}</Suspense>; }
