import { Suspense } from "react";
import { BrowseView } from "@/components/BrowseView";

export const metadata = { title: "Browse" };
export default function Page() { return <Suspense><BrowseView heading="Browse"  /></Suspense>; }
