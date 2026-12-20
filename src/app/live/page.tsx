import { FeatureSoon } from "@/components/real/FeatureSoon";
import { REAL_AUTH } from "@/lib/flags";
import { LiveList } from "@/components/Live";
export const metadata = { title: "Live" };
export default function Page() { return REAL_AUTH ? <FeatureSoon name="Live" /> : <LiveList />; }
