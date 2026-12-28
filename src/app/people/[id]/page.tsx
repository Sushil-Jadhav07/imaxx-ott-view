import { notFound } from "next/navigation";
import { RealPerson } from "@/components/real/RealPerson";
import { REAL_AUTH } from "@/lib/flags";
export const metadata = { title: "Cast and crew" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { if (!REAL_AUTH) notFound(); const { id } = await params; return <RealPerson id={id} />; }
