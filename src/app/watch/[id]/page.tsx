import { Suspense } from "react";
import { WatchPage } from "@/components/WatchPage";

export const metadata = { title: "Watching" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense><WatchPage id={(await params).id} /></Suspense>;
}
