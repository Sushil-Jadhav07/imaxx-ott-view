import { REAL_AUTH } from "@/lib/flags";
import { NotificationsPage } from "@/components/account/pages1";
import { RealNotifications } from "@/components/real/RealNotifications";
export default function Page() { return REAL_AUTH ? <RealNotifications /> : <NotificationsPage />; }
