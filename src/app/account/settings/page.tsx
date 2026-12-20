import { SettingsPage } from "@/components/account/pages1";
import { RealSettings } from "@/components/real/RealAccount";
import { REAL_AUTH } from "@/lib/flags";
export default function Page() { return REAL_AUTH ? <RealSettings /> : <SettingsPage />; }
