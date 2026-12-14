import { handleViewer } from "@/server/demo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ path: string[] }> };
const run = async (req: Request, ctx: Ctx) => handleViewer(req, (await ctx.params).path);
export { run as GET, run as POST, run as PUT, run as PATCH, run as DELETE };
