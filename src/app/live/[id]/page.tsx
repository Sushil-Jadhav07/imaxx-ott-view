import { FeatureSoon } from "@/components/real/FeatureSoon";
import { REAL_AUTH } from "@/lib/flags";
import { LiveWatch } from "@/components/Live";
export const metadata = { title: "Live" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return REAL_AUTH ? <FeatureSoon name="Live" /> : <LiveWatch id={id} />; }
