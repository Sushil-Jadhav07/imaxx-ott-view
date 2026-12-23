"use client";
/**
 * The screen shown when GET /titles/{id}/play or /episodes/{id}/play says no. The server's answer picks the message and the actions:
 *   PAYMENT_REQUIRED (402) details.options  ·  SCREEN_LIMIT_REACHED (409) details.activeDevices  ·  VIDEO_NOT_AVAILABLE (409)
 *   EPISODE_REQUIRED (400)  ·  PROFILE_REQUIRED / PROFILE_LOCKED  ·  404  ·  403 (account blocked)
 */
import { useMutation, useQuery } from "@tanstack/react-query";
import { Ban, Clapperboard, Lock, MonitorOff, ShieldAlert, WifiOff } from "lucide-react";
import Link from "next/link";
import { Button, buttonClass, useToast } from "@/ui";
import type { ApiClientError } from "@/api-client";
import { rupees } from "@/api-client/billing";
import { realApi } from "@/api-client/real";
import { api, errMsg } from "@/lib/client";

type Offer = "subscription" | "rent" | "buy";

/** `details.options` is not described in the API document, so it is read loosely: a list or an object that names subscription, rent and/or buy. */
export function offersFrom(options: unknown): Set<Offer> {
  const out = new Set<Offer>();
  const add = (v: unknown) => {
    const s = String(v ?? "").toLowerCase();
    if (/sub|plan/.test(s)) out.add("subscription"); else if (/rent/.test(s)) out.add("rent"); else if (/buy|purchase/.test(s)) out.add("buy");
  };
  if (Array.isArray(options)) for (const o of options) typeof o === "string" ? add(o) : add((o as Record<string, unknown>)?.type ?? (o as Record<string, unknown>)?.kind ?? (o as Record<string, unknown>)?.option);
  else if (options && typeof options === "object") for (const [k, v] of Object.entries(options)) if (v !== false && v != null) add(k);
  return out;
}

interface Device { id: string; name: string }
/** `details.activeDevices` is not described in the API document either: take an id and a name from whichever fields are there. */
export function devicesFrom(list: unknown): Device[] {
  if (!Array.isArray(list)) return [];
  return list.flatMap((d: Record<string, unknown>) => {
    const id = String(d?.deviceId ?? d?.id ?? ""); if (!id) return [];
    return [{ id, name: String(d?.deviceName ?? d?.name ?? d?.platform ?? "Another device") }];
  });
}

export function RealDenied({ e, id, onRetry }: { e: ApiClientError; id: string; onRetry: () => void }) {
  const { toast } = useToast();
  const title = useQuery({ queryKey: ["title", id, "denied"], queryFn: () => api.getTitle(id), retry: false });
  const stop = useMutation({
    mutationFn: (deviceId: string) => realApi.stopDevicePlayback(deviceId),
    onSuccess: () => { toast("Stopped on that device. Starting playback…"); onRetry(); },
    onError: (x) => toast(errMsg(x), "bad"),
  });
  const t = title.data?.title; const here = `/title/${id}`;
  const code = e.code;
  const fromServer = offersFrom(e.details?.options);
  // If the server sent no options we can read, fall back to how the title is sold.
  const types = title.data?.accessTypes ?? [];
  const offers = fromServer.size ? fromServer : new Set<Offer>((["subscription", "rent", "buy"] as const).filter((o) => types.includes(o)));
  const devices = devicesFrom(e.details?.activeDevices);

  const view = (() => {
    if (code === "PAYMENT_REQUIRED") return { icon: <Lock className="size-10" />, heading: offers.has("subscription") && offers.size === 1 ? "Subscribe to watch" : "Get access to watch" };
    if (code === "SCREEN_LIMIT_REACHED") return { icon: <MonitorOff className="size-10" />, heading: "Too many screens" };
    if (code === "VIDEO_NOT_AVAILABLE") return { icon: <Clapperboard className="size-10" />, heading: "Video not ready" };
    if (code === "EPISODE_REQUIRED") return { icon: <Clapperboard className="size-10" />, heading: "Choose an episode" };
    if (code === "PROFILE_REQUIRED" || code === "PROFILE_LOCKED") return { icon: <ShieldAlert className="size-10" />, heading: "Choose who is watching" };
    if (e.status === 404) return { icon: <Ban className="size-10" />, heading: "No longer available" };
    if (e.status === 403) return { icon: <ShieldAlert className="size-10" />, heading: "Cannot play on this account" };
    if (e.status === 0) return { icon: <WifiOff className="size-10" />, heading: "You seem to be offline" };
    return { icon: <Ban className="size-10" />, heading: "Cannot play this right now" };
  })();

  return (
    <div className="grid min-h-dvh place-items-center bg-bg px-4 py-10" data-testid="denied" data-code={code}>
      <div className="grid max-w-lg justify-items-center gap-4 text-center">
        <span className="text-amber">{view.icon}</span>
        <h1 className="font-display text-5xl">{view.heading}</h1>
        <p className="text-muted" data-testid="denied-message">{e.message}</p>
        {code === "SCREEN_LIMIT_REACHED" && devices.length > 0 && (
          <ul className="grid w-full gap-2">{devices.map((d) => <li key={d.id} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface p-3 text-left"><span>{d.name}</span><Button size="sm" variant="danger" loading={stop.isPending && stop.variables === d.id} onClick={() => stop.mutate(d.id)} data-testid="stop-device">Stop playing there</Button></li>)}</ul>
        )}
        <div className="flex flex-wrap justify-center gap-3">
          {code === "PAYMENT_REQUIRED" && <>
            {offers.has("subscription") && <Link href={`/plans?next=${encodeURIComponent(here)}`} data-testid="subscribe-cta" className={buttonClass("primary", "lg")}>See plans</Link>}
            {offers.has("rent") && t?.rentPrice !== undefined && <Link href={`/checkout?kind=rent&target=${id}&next=${encodeURIComponent(here)}`} data-testid="rent-cta" className={buttonClass(offers.has("subscription") ? "secondary" : "primary", "lg")}>Rent {rupees(t.rentPrice)}</Link>}
            {offers.has("buy") && t?.buyPrice !== undefined && <Link href={`/checkout?kind=buy&target=${id}&next=${encodeURIComponent(here)}`} data-testid="buy-cta" className={buttonClass("secondary", "lg")}>Buy {rupees(t.buyPrice)}</Link>}
          </>}
          {(code === "PROFILE_REQUIRED" || code === "PROFILE_LOCKED") && <Link href={`/profiles?next=${encodeURIComponent(`/watch/${id}`)}`} className={buttonClass("primary", "lg")}>Choose a profile</Link>}
          {(code === "SCREEN_LIMIT_REACHED" || code === "VIDEO_NOT_AVAILABLE" || e.status === 0 || e.status >= 500) && <Button size="lg" variant="secondary" onClick={onRetry} data-testid="try-again">Try again</Button>}
          {code === "SCREEN_LIMIT_REACHED" && <Link href="/account/devices" className={buttonClass("outline", "lg")}>Manage devices</Link>}
          <Link href={t ? here : "/"} className={buttonClass("outline", "lg")}>{t ? "Back to title" : "Home"}</Link>
        </div>
      </div>
    </div>
  );
}
