import type { ApiErrorBody } from "../contracts";

/** One error type for every failed call so UI code can show `message` and branch on `code`. */
export class ApiClientError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: any) {
    super(message);
    this.name = "ApiClientError";
  }
}

export interface ClientOptions { baseUrl?: string; fetcher?: typeof fetch; credentials?: RequestCredentials }

export function makeRequester(opts: ClientOptions = {}) {
  const base = (opts.baseUrl ?? "") + "/api/demo";
  return async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await (opts.fetcher ?? fetch)(`${base}/${path}`, {
        method, credentials: opts.credentials ?? "include", headers: body instanceof FormData || body === undefined ? undefined : { "content-type": "application/json" },
        body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
      });
    } catch {
      throw new ApiClientError(0, "network", "Could not reach the server. Check your connection and try again.");
    }
    const ct = res.headers.get("content-type") ?? "";
    if (!res.ok) {
      let b: Partial<ApiErrorBody> = {};
      try { b = ct.includes("json") ? await res.json() : {}; } catch { /* ignore */ }
      throw new ApiClientError(res.status, b.error?.code ?? "error", b.error?.message ?? `Request failed (${res.status})`, b.error?.details);
    }
    return (ct.includes("json") ? await res.json() : await res.text()) as T;
  };
}

export const qs = (o: Record<string, string | number | boolean | undefined | null>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
};
