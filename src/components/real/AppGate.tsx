"use client";
/**
 * Start-up checks from GET /app/config (real mode only):
 *  - maintenance on: a full-screen notice with the server's message and end time, instead of the site;
 *  - update required: a blocking screen with the store link when the server gives one;
 *  - update available: a small notice that can be dismissed for this visit.
 * If the config cannot be read, the site opens as usual, so a failing config call never locks people out.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Wrench, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { buttonClass } from "@/ui";
import { versionBefore } from "@/api-client/account";
import { realApi } from "@/api-client/real";
import { APP_VERSION, REAL_AUTH } from "@/lib/flags";
import { fmtDateTime } from "@/lib/client";
import { safeHref } from "@/lib/markdown";

export function useAppConfig() {
  return useQuery({ queryKey: ["app-config"], queryFn: () => realApi.appConfig(APP_VERSION), staleTime: 300_000, refetchOnWindowFocus: true, retry: false, enabled: REAL_AUTH });
}

export function AppGate({ children }: { children: ReactNode }) {
  if (!REAL_AUTH) return <>{children}</>;
  return <Gate>{children}</Gate>;
}

function Gate({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const cfg = useAppConfig();
  const [dismissed, setDismissed] = useState(false);
  const maintenance = cfg.data?.maintenance.enabled === true;
  // Another call answered MAINTENANCE: re-read the config. While under maintenance, check again every 30 s so the site comes back by itself.
  useEffect(() => {
    const f = () => void qc.invalidateQueries({ queryKey: ["app-config"] });
    window.addEventListener("imaxx:maintenance", f);
    const t = maintenance ? setInterval(f, 30_000) : undefined;
    return () => { window.removeEventListener("imaxx:maintenance", f); if (t) clearInterval(t); };
  }, [qc, maintenance]);

  const c = cfg.data;
  if (c?.maintenance.enabled) {
    return (
      <div className="grid min-h-dvh place-items-center px-6 text-center" role="alert" data-testid="maintenance">
        <div className="max-w-md">
          <Wrench className="mx-auto size-10 text-amber" aria-hidden />
          <h1 className="mt-4 text-[32px] font-bold leading-tight tracking-[-1px]">We will be right back</h1>
          <p className="mt-3 text-muted">{c.maintenance.message || "IMAXX TV is down for maintenance."}</p>
          {c.maintenance.endsAt && <p className="mt-2 text-sm text-dim">Expected back around {fmtDateTime(c.maintenance.endsAt)}.</p>}
          <button className={buttonClass("secondary", "md", "mt-6")} onClick={() => void cfg.refetch()}>Check again</button>
        </div>
      </div>
    );
  }
  const u = c?.update;
  const required = !!u && (u.required || (!!u.minVersion && versionBefore(APP_VERSION, u.minVersion)));
  const store = u?.storeUrl ? safeHref(u.storeUrl) : undefined;
  if (required) {
    return (
      <div className="grid min-h-dvh place-items-center px-6 text-center" role="alert" data-testid="update-required">
        <div className="max-w-md">
          <h1 className="text-[32px] font-bold leading-tight tracking-[-1px]">Please update</h1>
          <p className="mt-3 text-muted">This version of IMAXX TV is no longer supported.{u?.latestVersion ? ` The latest version is ${u.latestVersion}.` : ""}</p>
          {store ? <a href={store} target="_blank" rel="noopener noreferrer" className={buttonClass("primary", "md", "mt-6")}>Get the update</a> : <button className={buttonClass("primary", "md", "mt-6")} onClick={() => window.location.reload()}>Reload</button>}
        </div>
      </div>
    );
  }
  return (
    <>
      {u?.available && !dismissed && (
        <div role="status" data-testid="update-available" className="flex items-center justify-center gap-3 border-b border-amber/30 bg-amber/10 px-4 py-2 text-sm">
          <span>A new version{u.latestVersion ? ` (${u.latestVersion})` : ""} is available.{store && <> <a href={store} target="_blank" rel="noopener noreferrer" className="text-amber underline">Update</a></>}</span>
          <button aria-label="Dismiss" onClick={() => setDismissed(true)} className="rounded p-1 text-muted hover:text-white"><X className="size-4" /></button>
        </div>)}
      {children}
    </>
  );
}
