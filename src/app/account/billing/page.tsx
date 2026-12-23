import { REAL_AUTH } from "@/lib/flags";
import { BillingPage } from "@/components/account/pages2";
import { RealBilling } from "@/components/real/RealBilling";
export default function Page() { return REAL_AUTH ? <RealBilling /> : <BillingPage />; }
