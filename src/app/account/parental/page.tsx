import { ParentalPage } from "@/components/account/pages1";
import { RealParental } from "@/components/real/RealParental";
import { REAL_AUTH } from "@/lib/flags";
export default function Page() { return REAL_AUTH ? <RealParental /> : <ParentalPage />; }
