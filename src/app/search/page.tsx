import { Suspense } from "react";
import { BrowseView } from "@/components/BrowseView";

export const metadata = { title: "Search" };
export default function Page() { return <Suspense><BrowseView heading="Search" searchMode /></Suspense>; }
