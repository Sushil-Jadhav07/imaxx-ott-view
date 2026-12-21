import { ReelDetail } from "@/components/Reels";
import { FeatureSoon } from "@/components/real/FeatureSoon";
import { REAL_AUTH } from "@/lib/flags";
export const metadata = { title: "Reel" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return REAL_AUTH ? <FeatureSoon name="Reels" /> : <ReelDetail id={id} />; }
