import { FeatureSoon } from "@/components/real/FeatureSoon";
import { REAL_AUTH } from "@/lib/flags";
import { ReferralsPage } from "@/components/account/pages2";
export default function Page() { return REAL_AUTH ? <FeatureSoon name="Referrals" /> : <ReferralsPage />; }
