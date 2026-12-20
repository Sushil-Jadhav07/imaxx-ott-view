import { FeatureSoon } from "@/components/real/FeatureSoon";
import { REAL_AUTH } from "@/lib/flags";
import { MyList } from "@/components/Lists";
export const metadata = { title: "My List" };
export default function Page() { return REAL_AUTH ? <FeatureSoon name="My List" /> : <MyList />; }
