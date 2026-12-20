import { FeatureSoon } from "@/components/real/FeatureSoon";
import { REAL_AUTH } from "@/lib/flags";
import { NotificationsPage } from "@/components/account/pages1";
export default function Page() { return REAL_AUTH ? <FeatureSoon name="Notifications" /> : <NotificationsPage />; }
