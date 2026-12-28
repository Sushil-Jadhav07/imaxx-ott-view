import { REAL_AUTH } from "@/lib/flags";
import { Downloads } from "@/components/Downloads";
import { RealDownloads } from "@/components/real/RealDownloads";
export const metadata = { title: "Downloads" };
export default function Page() { return REAL_AUTH ? <RealDownloads /> : <Downloads />; }
