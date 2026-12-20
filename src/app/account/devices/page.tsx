import { DevicesPage } from "@/components/account/pages1";
import { RealDevices } from "@/components/real/RealAccount";
import { REAL_AUTH } from "@/lib/flags";
export default function Page() { return REAL_AUTH ? <RealDevices /> : <DevicesPage />; }
