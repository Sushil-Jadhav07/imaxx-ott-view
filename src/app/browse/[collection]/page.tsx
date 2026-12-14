import { Suspense } from "react";
import { BrowseView } from "@/components/BrowseView";

const NAMES: Record<string, string> = { new: "New releases", top10: "Top 10 in India", trending: "Trending now" };
export default async function Page({ params }: { params: Promise<{ collection: string }> }) {
  const { collection } = await params;
  return <Suspense><BrowseView heading={NAMES[collection] ?? "Browse"} collection={collection} /></Suspense>;
}
