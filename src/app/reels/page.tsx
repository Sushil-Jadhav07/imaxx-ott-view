import { Suspense } from "react";
import { Reels } from "@/components/Reels";
import { FeatureSoon } from "@/components/real/FeatureSoon";
import { REAL_AUTH } from "@/lib/flags";
export const metadata = { title: "Reels" };
export default function Page() { return REAL_AUTH ? <FeatureSoon name="Reels" /> : <Suspense><Reels /></Suspense>; }
