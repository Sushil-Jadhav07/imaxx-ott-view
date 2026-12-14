import { LiveWatch } from "@/components/Live";
export const metadata = { title: "Live" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <LiveWatch id={id} />; }
