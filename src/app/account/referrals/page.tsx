import { REAL_AUTH } from "@/lib/flags";
import { ReferralsPage } from "@/components/account/pages2";
import { RealReferrals } from "@/components/real/RealReferrals";
export default function Page() { return REAL_AUTH ? <RealReferrals /> : <ReferralsPage />; }
