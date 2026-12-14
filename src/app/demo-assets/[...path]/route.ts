import { serveDemoAsset } from "@/server/demo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  return serveDemoAsset(req, (await ctx.params).path);
}
export { GET as HEAD };
