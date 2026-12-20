import { Overview } from "@/components/account/pages1";
import { RealOverview } from "@/components/real/RealAccount";
import { REAL_AUTH } from "@/lib/flags";
export const metadata = { title: "Account" };
export default function Page() { return REAL_AUTH ? <RealOverview /> : <Overview />; }
