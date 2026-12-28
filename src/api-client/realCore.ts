/**
 * HTTP layer for the real IMAXX API (docs/api/USER_API.md).
 * Envelope unwrapping, Bearer auth, and one shared token refresh. No UI and no React in here.
 */
import { ApiClientError } from "./core";

export interface Tokens { accessToken: string; refreshToken: string }
export type KeyStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const TOKENS_KEY = "imaxx.real.tokens";

/** Codes that mean "this login is over": forget the tokens and show the login screen. */
export const SESSION_END = new Set(["SESSION_REVOKED", "REFRESH_TOKEN_EXPIRED", "INVALID_REFRESH_TOKEN", "UNAUTHORIZED", "INVALID_TOKEN", "ACCOUNT_BLOCKED"]);

export interface RealClientOptions {
  baseUrl: string;
  fetcher?: typeof fetch;
  storage?: KeyStore;
  onSessionEnd?: (code: string) => void;
  /** Serialises refreshes across tabs. Defaults to the Web Locks API when the browser has it. */
  lock?: <T>(fn: () => Promise<T>) => Promise<T>;
  /** How long to wait for another tab to save its new tokens after REFRESH_TOKEN_USED. */
  raceWaitMs?: number;
}

export interface RequestOptions {
  body?: unknown;
  headers?: Record<string, string>;
  /** false for sign-in and other public calls. */
  auth?: boolean;
  /** Do not redirect to /login if this call finds the session over (used by logout). */
  quiet?: boolean;
  /** Answer with the file itself (an invoice PDF) when the call succeeds. Errors are still the JSON envelope. */
  blob?: boolean;
  /** Let the request finish while the page unloads (closing the player). */
  keepalive?: boolean;
}

const browserLock = <T,>(fn: () => Promise<T>): Promise<T> =>
  typeof navigator !== "undefined" && navigator.locks ? (navigator.locks.request("imaxx-token-refresh", fn) as Promise<T>) : fn();

export function waitText(seconds: number) {
  const s = Math.max(1, Math.ceil(seconds));
  return s >= 60 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ""}` : `${s} s`;
}

function toError(status: number, res: Response, error: { code: string; message?: string; details?: any }) {
  const details = { ...(error.details ?? {}) };
  let message = error.message || `Request failed (${status}).`;
  if (status === 429) {
    const retry = Number(details.retryAfter ?? res.headers.get("Retry-After") ?? 0);
    if (retry > 0) { details.retryAfter = retry; message = `${message.replace(/\s*$/, "")} Try again in ${waitText(retry)}.`; }
  }
  if (typeof details.attemptsLeft === "number" && !/attempt|left/i.test(message)) message = `${message} ${details.attemptsLeft} attempt${details.attemptsLeft === 1 ? "" : "s"} left.`;
  if (error.code === "VALIDATION_ERROR" && Array.isArray(details.issues) && details.issues.length) {
    message = details.issues.map((i: { path?: unknown; message?: string }) => [Array.isArray(i.path) ? i.path.join(".") : i.path, i.message].filter(Boolean).join(": ")).join(". ");
  }
  // Every app endpoint answers 503 MAINTENANCE while it is on: let the start-up gate re-read /app/config and show its message.
  if (error.code === "MAINTENANCE" && typeof window !== "undefined") window.dispatchEvent(new Event("imaxx:maintenance"));
  return new ApiClientError(status, error.code, message, details);
}

export function createRealClient(o: RealClientOptions) {
  const store = (): KeyStore => o.storage ?? window.localStorage;
  const lock = o.lock ?? browserLock;
  let refreshing: Promise<void> | null = null;

  const getTokens = (): Tokens | undefined => {
    try {
      const t = JSON.parse(store().getItem(TOKENS_KEY) ?? "null");
      return t?.accessToken && t?.refreshToken ? t : undefined;
    } catch { return undefined; }
  };
  const setTokens = (t: Tokens) => store().setItem(TOKENS_KEY, JSON.stringify({ accessToken: t.accessToken, refreshToken: t.refreshToken }));
  const clearTokens = () => store().removeItem(TOKENS_KEY);

  async function send<T>(method: string, path: string, opts: RequestOptions, accessToken?: string): Promise<T> {
    if (!o.baseUrl) throw new ApiClientError(0, "config", "NEXT_PUBLIC_API_BASE_URL is not set.");
    const headers: Record<string, string> = { ...opts.headers };
    if (opts.body !== undefined) headers["Content-Type"] = "application/json";
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    let res: Response;
    try {
      res = await (o.fetcher ?? fetch)(`${o.baseUrl}${path}`, { method, headers, credentials: "omit", keepalive: opts.keepalive, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) });
    } catch {
      const offline = typeof navigator !== "undefined" && navigator.onLine === false;
      throw new ApiClientError(0, "network", offline ? "You are offline. Check your connection and try again."
        : `Could not reach the IMAXX server. If your connection is fine, the server may not allow requests from ${typeof location !== "undefined" ? location.origin : "this site"} (CORS).`);
    }
    if (opts.blob && res.ok && !/json/i.test(res.headers.get("content-type") ?? "")) return (await res.blob()) as T;
    let json: any;
    try { json = await res.json(); } catch { json = undefined; }
    if (res.ok && json?.success === true) return json.data as T;
    if (!res.ok && json?.success === false && json.error?.code) throw toError(res.status, res, json.error);
    if (res.status === 429) throw toError(429, res, { code: "RATE_LIMITED", message: "Too many requests." });
    throw new ApiClientError(res.status, "api_mismatch", `The server answered in an unexpected way (${res.status} on ${method} ${path.split("?")[0]}).`);
  }

  /** Forget the login, unless someone else has replaced it since `used` was read. */
  function endSession(code: string, used: Tokens | undefined, quiet?: boolean) {
    const now = getTokens();
    if (now && used && now.refreshToken !== used.refreshToken) return;
    clearTokens();
    if (!quiet) o.onSessionEnd?.(code);
  }

  const callRefresh = async (refreshToken: string) => setTokens(await send<Tokens>("POST", "/auth/refresh", { body: { refreshToken } }));

  /** Runs with the cross-tab lock held. A refresh token works once, so always re-read before using one. */
  async function refreshOnce(stale: Tokens) {
    const current = getTokens();
    if (!current) throw new ApiClientError(401, "SESSION_REVOKED", "Please log in again.");
    if (current.refreshToken !== stale.refreshToken) return; // another tab or call already got a new pair
    try {
      await callRefresh(current.refreshToken);
    } catch (e) {
      if (!(e instanceof ApiClientError) || e.code !== "REFRESH_TOKEN_USED") throw e;
      await new Promise((r) => setTimeout(r, o.raceWaitMs ?? 600));
      const latest = getTokens();
      if (latest && latest.refreshToken !== current.refreshToken) return; // the winner saved its pair: use it
      throw new ApiClientError(401, "SESSION_REVOKED", "Please log in again.");
    }
  }

  const refresh = (stale: Tokens) => (refreshing ??= lock(() => refreshOnce(stale)).finally(() => { refreshing = null; }));

  async function request<T>(method: string, path: string, opts: RequestOptions = {}): Promise<T> {
    if (opts.auth === false) return send<T>(method, path, opts);
    let used = getTokens();
    if (!used) {
      endSession("UNAUTHORIZED", undefined, opts.quiet);
      throw new ApiClientError(401, "UNAUTHORIZED", "Please log in.");
    }
    try {
      try {
        return await send<T>(method, path, opts, used.accessToken);
      } catch (e) {
        if (!(e instanceof ApiClientError) || e.code !== "TOKEN_EXPIRED") throw e;
        await refresh(used);
        used = getTokens();
        if (!used) throw new ApiClientError(401, "SESSION_REVOKED", "Please log in again.");
        return await send<T>(method, path, opts, used.accessToken);
      }
    } catch (e) {
      if (e instanceof ApiClientError && SESSION_END.has(e.code)) endSession(e.code, used, opts.quiet);
      throw e;
    }
  }

  return { request, getTokens, setTokens, clearTokens };
}
export type RealClient = ReturnType<typeof createRealClient>;
