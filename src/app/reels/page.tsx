import { Suspense } from "react";
import { Reels } from "@/components/Reels";
export const metadata = { title: "Reels" };
export default function Page() { return <Suspense><Reels /></Suspense>; }
