import { notFound } from "next/navigation";
import { RealPage } from "@/components/real/RealPage";
import { REAL_AUTH } from "@/lib/flags";

export const metadata = { title: "Legal" };
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  if (!REAL_AUTH) notFound();
  const { slug } = await params;
  return <RealPage slug={slug} />;
}
