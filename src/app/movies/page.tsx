import { Suspense } from "react";
import { BrowseView } from "@/components/BrowseView";

export const metadata = { title: "Movies" };
export default function Page() { return <Suspense><BrowseView heading="Movies" type="movie" /></Suspense>; }
