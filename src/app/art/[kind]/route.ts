import { serveArt } from "@/server/demo";

export const runtime = "nodejs";

export async function GET(req: Request, ctx: { params: Promise<{ kind: string }> }) {
  return serveArt((await ctx.params).kind.replace(/\.svg$/, ""), new URL(req.url));
}
