import type { Metadata } from "next";
import { store } from "@/server/demo";
import type { Title } from "@/contracts";
import { TitleView } from "@/components/TitleView";

type Props = { params: Promise<{ id: string }> };

// Public metadata is read on the server; only published titles leak anything.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const t = store.get<Title>("titles", id);
  if (!t || t.status !== "published") return { title: "Title not available" };
  return { title: t.name, description: t.synopsis.slice(0, 155), openGraph: { title: `${t.name} | IMAXX TV`, description: t.tagline || t.synopsis.slice(0, 120) } };
}
export default async function Page({ params }: Props) { return <TitleView id={(await params).id} />; }
