import { FeatureSoon } from "@/components/real/FeatureSoon";
import { REAL_AUTH } from "@/lib/flags";
import { Suspense } from "react";
import { WatchPage } from "@/components/WatchPage";

export const metadata = { title: "Watching" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return REAL_AUTH ? <FeatureSoon name="Watching" /> : <Suspense><WatchPage id={(await params).id} /></Suspense>;
}
