import { Suspense } from "react";
import { AuthFlow } from "@/components/AuthFlow";

export const metadata = { title: "Log in" };
export default function Page() { return <Suspense><AuthFlow mode="login" /></Suspense>; }
