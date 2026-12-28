import { REAL_AUTH } from "@/lib/flags";
import { RewardsPage } from "@/components/account/pages2";
import { RealRewards } from "@/components/real/RealRewards";
export default function Page() { return REAL_AUTH ? <RealRewards /> : <RewardsPage />; }
