import { Suspense } from "react";
import { AuthFlow } from "@/components/AuthFlow";

export const metadata = { title: "Recover account" };
export default function Page() { return <Suspense><AuthFlow mode="recover" /></Suspense>; }
