"use client";
import type { PlaybackSource } from "@/contracts";
import { ApiClientError } from "@/api-client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Clock, Lock, MonitorOff, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, buttonClass, Skeleton, useToast } from "@/ui";
import { api, errMsg, money, useMe } from "@/lib/client";
import { RequireAuth } from "./Guard";
import { PinDialog } from "./PinDialog";
import { Player } from "./Player";
import { REAL_AUTH } from "@/lib/flags";
import { RealDenied } from "./real/RealDenied";

export function WatchPage({ id }: { id: string }) {
  return <RequireAuth profile><WatchInner id={id} /></RequireAuth>;
}

function WatchInner({ id }: { id: string }) {
  const sp = useSearchParams(); const router = useRouter();
  const ep = sp.get("ep") ?? undefined; const dl = sp.get("download") ?? undefined;
  const { me } = useMe();
  const detail = useQuery({ queryKey: ["title", id, me?.activeProfileId], queryFn: () => api.getTitle(id), retry: false });
  const [src, setSrc] = useState<PlaybackSource | null>(null);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [pin, setPin] = useState(false);
  const started = useRef<string>("");

  const start = useMutation({
    mutationFn: () => api.startPlayback({ titleId: id, episodeId: ep, downloadId: dl }),
    onSuccess: (s) => { setSrc(s); setError(null); },
    onError: (e) => { setSrc(null); setError(e as ApiClientError); if ((e as ApiClientError).code === "pin_required") setPin(true); },
  });
  // Series without an episode: go to the next-up episode.
  useEffect(() => {
    if (!detail.data || ep || detail.data.title.type !== "series") return;
    const t = detail.data.nextUp?.episodeId ?? detail.data.episodes[0]?.id;
    if (t) router.replace(`/watch/${id}?ep=${t}`);
    else if (REAL_AUTH) setError(new ApiClientError(400, "EPISODE_REQUIRED", "This series has no episodes you can watch yet."));
  }, [detail.data, ep, id, router]);
  useEffect(() => {
    if (detail.isLoading) return;
    if (detail.data?.title.type === "series" && !ep) return;
    const key = `${id}|${ep ?? ""}|${dl ?? ""}`;
    if (started.current === key) return;
    started.current = key; setSrc(null); setError(null); start.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, ep, dl, detail.isLoading, detail.data?.title.type]);

  const retry = () => { started.current = ""; setError(null); start.mutate(); started.current = `${id}|${ep ?? ""}|${dl ?? ""}`; };
  const onNext = useCallback((episodeId: string) => { setSrc(null); router.replace(`/watch/${id}?ep=${episodeId}`); }, [id, router]);

  if (src) return <Player key={src.sessionId} source={src} backHref={`/title/${id}`} onNext={onNext} offline={!!dl} />;
  if (error && REAL_AUTH) return <RealDenied e={error} id={id} onRetry={retry} />;
  if (error) return <Denied e={error} id={id} onRetry={retry} pin={pin} setPin={setPin} />;
  return <div className="grid h-dvh place-items-center bg-black" aria-busy="true" aria-label="Starting playback"><div className="grid gap-3 text-center"><Skeleton className="mx-auto h-8 w-56 bg-white/10" /><p className="text-sm text-muted">Checking your access…</p></div></div>;
}

function Denied({ e, id, onRetry, pin, setPin }: { e: ApiClientError; id: string; onRetry: () => void; pin: boolean; setPin: (b: boolean) => void }) {
  const qc = useQueryClient(); const { toast } = useToast();
  const title = useQuery({ queryKey: ["title", id, "denied"], queryFn: () => api.getTitle(id), retry: false });
  const rm = useMutation({ mutationFn: api.removeDevice, onSuccess: () => { toast("Device removed. Starting playback…"); qc.invalidateQueries(); onRetry(); }, onError: (x) => toast(errMsg(x), "bad") });
  const t = title.data?.title;
  const devices: { id: string; name: string }[] = e.details?.devices ?? [];
  const icon = e.code === "screen_limit" ? <MonitorOff className="size-10" /> : e.code === "screen_time" ? <Clock className="size-10" /> : e.code === "pin_required" ? <Lock className="size-10" /> : e.code === "profile_restricted" || e.code === "age_restricted" || e.code === "not_kids" || e.code === "blocked_title" ? <ShieldAlert className="size-10" /> : <Ban className="size-10" />;
  const heading: Record<string, string> = {
    screen_limit: "Too many screens", rental_expired: "Your rental has ended", purchase_required: "Rent or buy to watch", subscription_required: "Subscribe to watch", screen_time: "Screen time is up",
    pin_required: "PIN needed", device_limit: "Device limit reached", not_published: "No longer available", download_expired: "Download expired", no_media: "Video not ready",
  };
  return (
    <div className="grid min-h-dvh place-items-center bg-bg px-4 py-10" data-testid="denied">
      <div className="grid max-w-lg justify-items-center gap-4 text-center">
        <span className="text-amber">{icon}</span>
        <h1 className="text-[32px] font-bold leading-tight tracking-[-1px]">{heading[e.code] ?? "Cannot play this right now"}</h1>
        <p className="text-muted" data-testid="denied-message">{e.message}</p>
        {e.code === "screen_limit" && devices.length > 0 && (
          <ul className="grid w-full gap-2">{devices.map((d) => <li key={d.id} className="flex items-center justify-between rounded-lg border border-line bg-surface p-3 text-left"><span>{d.name}</span><Button size="sm" variant="danger" loading={rm.isPending} onClick={() => rm.mutate(d.id)} data-testid="remove-device">Sign out that device</Button></li>)}</ul>
        )}
        <div className="flex flex-wrap justify-center gap-3">
          {e.code === "subscription_required" && <Link href={`/plans?next=/title/${id}`} className={buttonClass("primary", "lg")}>See plans</Link>}
          {(e.code === "rental_expired" || e.code === "purchase_required") && t && <>{t.rentPrice !== undefined && <Link href={`/checkout?kind=rent&target=${id}&next=/title/${id}`} className={buttonClass("primary", "lg")}>Rent {money(t.rentPrice)}</Link>}{t.buyPrice !== undefined && <Link href={`/checkout?kind=buy&target=${id}&next=/title/${id}`} className={buttonClass("secondary", "lg")}>Buy {money(t.buyPrice)}</Link>}</>}
          {e.code === "pin_required" && <Button size="lg" onClick={() => setPin(true)}>Enter PIN</Button>}
          {(e.code === "screen_limit" || e.code === "download_expired") && <Button size="lg" variant="secondary" onClick={onRetry}>Try again</Button>}
          {e.code === "screen_limit" && <Link href="/account/devices" className={buttonClass("outline", "lg")}>Manage devices</Link>}
          {e.code === "device_limit" && <Link href="/account/devices" className={buttonClass("primary", "lg")}>Manage devices</Link>}
          <Link href={t ? `/title/${id}` : "/"} className={buttonClass("outline", "lg")}>{t ? "Back to title" : "Home"}</Link>
        </div>
      </div>
      <PinDialog open={pin} scope="title" onClose={() => setPin(false)} onVerified={() => { setPin(false); onRetry(); }} title="Restricted title" description="Enter the profile PIN to watch." />
    </div>
  );
}
