import { Suspense } from "react";
import { Activate } from "@/components/Activate";
export const metadata = { title: "Activate your TV" };
export default function Page() { return <Suspense><Activate /></Suspense>; }
