import { REAL_AUTH } from "@/lib/flags";
import { MyTitlesPage } from "@/components/account/pages2";
import { RealMyTitles } from "@/components/real/RealBilling";
export default function Page() { return REAL_AUTH ? <RealMyTitles /> : <MyTitlesPage />; }
