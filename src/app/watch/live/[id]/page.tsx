import { notFound } from "next/navigation";
import { RealLivePlay } from "@/components/real/RealLive";
import { REAL_AUTH } from "@/lib/flags";
export const metadata = { title: "Live" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { if (!REAL_AUTH) notFound(); const { id } = await params; return <RealLivePlay id={id} />; }
