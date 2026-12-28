import { Help } from "@/components/Help";
import { RealHelp } from "@/components/real/RealHelp";
import { REAL_AUTH } from "@/lib/flags";
export const metadata = { title: "Help centre" };
export default function Page() { return REAL_AUTH ? <RealHelp /> : <Help />; }
