import { REAL_AUTH } from "@/lib/flags";
import { LiveList } from "@/components/Live";
import { RealLiveList } from "@/components/real/RealLive";
export const metadata = { title: "Live" };
export default function Page() { return REAL_AUTH ? <RealLiveList /> : <LiveList />; }
