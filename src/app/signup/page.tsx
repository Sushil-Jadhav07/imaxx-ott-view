import { Suspense } from "react";
import { AuthFlow } from "@/components/AuthFlow";

export const metadata = { title: "Create account" };
export default function Page() { return <Suspense><AuthFlow mode="signup" /></Suspense>; }
