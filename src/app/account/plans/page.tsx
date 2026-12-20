import { FeatureSoon } from "@/components/real/FeatureSoon";
import { REAL_AUTH } from "@/lib/flags";
import { Suspense } from "react";
import { PlansView } from "@/components/Plans";
export const metadata = { title: "Plans" };
export default function Page() { return REAL_AUTH ? <FeatureSoon name="Plans" /> : <Suspense><PlansView embedded /></Suspense>; }
