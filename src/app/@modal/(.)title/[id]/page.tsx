import { TitleModal } from "@/components/title/TitleModal";

/** A title opened from inside the site shows as a popup over the page it was opened from; opening the link directly shows /title/[id] in full. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <TitleModal id={(await params).id} />;
}
