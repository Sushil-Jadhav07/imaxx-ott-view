/** Tiny framework-free router so Next route handlers stay thin. Uses Web Request/Response only. */
import { ZodError } from "zod";
import { ApiError } from "./util";

export interface Ctx {
  req: Request;
  url: URL;
  params: Record<string, string>;
  query: URLSearchParams;
  cookies: Record<string, string>;
  setCookies: string[];
  json<T = any>(): Promise<T>;
  form(): Promise<FormData>;
  setCookie(name: string, value: string, opts?: { maxAgeSec?: number }): void;
  clearCookie(name: string): void;
  ip: string;
}
export type Handler = (c: Ctx) => unknown | Promise<unknown>;
export type Route = [method: string, pattern: string, handler: Handler];

function parseCookies(h: string | null) {
  const out: Record<string, string> = {};
  for (const part of (h ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function compile(pattern: string) {
  const segs = pattern.split("/").filter(Boolean);
  return (path: string[]): Record<string, string> | null => {
    if (segs.length !== path.length) return null;
    const params: Record<string, string> = {};
    for (let i = 0; i < segs.length; i++) {
      if (segs[i].startsWith(":")) params[segs[i].slice(1)] = decodeURIComponent(path[i]);
      else if (segs[i] !== path[i]) return null;
    }
    return params;
  };
}

export function errorResponse(e: unknown): Response {
  if (e instanceof ApiError) return Response.json({ error: { code: e.code, message: e.message, details: e.details } }, { status: e.status });
  if (e instanceof ZodError) {
    const issues = e.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
    return Response.json({ error: { code: "validation_failed", message: issues[0]?.message ?? "Check the highlighted fields", details: issues } }, { status: 400 });
  }
  console.error("[demo-api]", e);
  return Response.json({ error: { code: "server_error", message: "Something went wrong on the demo server. Try again." } }, { status: 500 });
}

export function createRouter(routes: Route[], opts: { cookieSecure?: boolean } = {}) {
  const table = routes.map(([m, p, h]) => ({ m, match: compile(p), h }));
  return async function handle(req: Request, path: string[]): Promise<Response> {
    const url = new URL(req.url);
    try {
      for (const r of table) {
        if (r.m !== req.method) continue;
        const params = r.match(path);
        if (!params) continue;
        const setCookies: string[] = [];
        let cached: any;
        const ctx: Ctx = {
          req, url, params, query: url.searchParams, cookies: parseCookies(req.headers.get("cookie")), setCookies,
          ip: req.headers.get("x-forwarded-for") ?? "127.0.0.1",
          async json() {
            if (cached !== undefined) return cached;
            const text = await req.text();
            cached = text ? JSON.parse(text) : {};
            return cached;
          },
          form: () => req.formData(),
          setCookie(name, value, o) { setCookies.push(`${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax${o?.maxAgeSec ? `; Max-Age=${o.maxAgeSec}` : ""}${opts.cookieSecure ? "; Secure" : ""}`); },
          clearCookie(name) { setCookies.push(`${name}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`); },
        };
        const out = await r.h(ctx);
        const res = out instanceof Response ? out : Response.json(out ?? { ok: true });
        for (const c of setCookies) res.headers.append("set-cookie", c);
        res.headers.set("cache-control", "no-store");
        return res;
      }
      return Response.json({ error: { code: "not_found", message: `No demo route for ${req.method} /${path.join("/")}` } }, { status: 404 });
    } catch (e) {
      return errorResponse(e);
    }
  };
}
