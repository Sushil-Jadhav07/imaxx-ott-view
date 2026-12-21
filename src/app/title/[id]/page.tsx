import type { Metadata } from "next";
import { store } from "@/server/demo";
import type { Title } from "@/contracts";
import { TitleView } from "@/components/TitleView";
import { realApi } from "@/api-client/real";
import { REAL_AUTH } from "@/lib/flags";

type Props = { params: Promise<{ id: string }> };

// Public metadata is read on the server; only published titles leak anything.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  if (REAL_AUTH) {
    // Anonymous lookup. If it fails (not found, scheduled, server down) the site's default title is used.
    const real = await realApi.title(id).catch(() => undefined);
    if (!real) return {};
    const text = real.synopsis ?? real.shortSynopsis ?? "";
    return { title: real.title, description: text.slice(0, 155), openGraph: { title: `${real.title} | IMAXX TV`, description: (real.shortSynopsis ?? text).slice(0, 120) } };
  }
  const t = store.get<Title>("titles", id);
  if (!t || t.status !== "published") return { title: "Title not available" };
  return { title: t.name, description: t.synopsis.slice(0, 155), openGraph: { title: `${t.name} | IMAXX TV`, description: t.tagline || t.synopsis.slice(0, 120) } };
}
export default async function Page({ params }: Props) { return <TitleView id={(await params).id} />; }
