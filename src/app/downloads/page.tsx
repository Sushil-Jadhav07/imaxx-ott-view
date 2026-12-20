import { FeatureSoon } from "@/components/real/FeatureSoon";
import { REAL_AUTH } from "@/lib/flags";
import { Downloads } from "@/components/Downloads";
export const metadata = { title: "Downloads" };
export default function Page() { return REAL_AUTH ? <FeatureSoon name="Downloads" /> : <Downloads />; }
