import { REAL_AUTH } from "@/lib/flags";
import { LiveWatch } from "@/components/Live";
import { RealLiveWatch } from "@/components/real/RealLive";
export const metadata = { title: "Live" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return REAL_AUTH ? <RealLiveWatch id={id} /> : <LiveWatch id={id} />; }
