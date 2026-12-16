import { ReelDetail } from "@/components/Reels";
export const metadata = { title: "Reel" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <ReelDetail id={id} />; }
