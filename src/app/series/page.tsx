import { Suspense } from "react";
import { BrowseView } from "@/components/BrowseView";

export const metadata = { title: "Series" };
export default function Page() { return <Suspense><BrowseView heading="Series" type="series" /></Suspense>; }
