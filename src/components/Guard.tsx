"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Laptop, MonitorSmartphone, Smartphone, Tv } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Badge, Button, ErrorState, Notice, Skeleton, useToast } from "@/ui";
import { api, errMsg, fmtDateTime, useMe } from "@/lib/client";

/** Redirects signed-out visitors to /login and handles the over-the-device-limit state. */
export function RequireAuth({ children, profile = false }: { children: ReactNode; profile?: boolean }) {
  const { me, loading, signedIn, error, refetch } = useMe();
  const router = useRouter();
  const path = usePathname();
  const next = encodeURIComponent(path + (typeof window !== "undefined" ? window.location.search : ""));
  useEffect(() => {
    if (loading) return;
    if (!signedIn) router.replace(`/login?next=${next}`);
    else if (profile && !me?.activeProfileId && !me?.deviceBlocked) router.replace(`/profiles?next=${next}`);
  }, [loading, signedIn, profile, me?.activeProfileId, me?.deviceBlocked, router, next]);
  if (error) return <div className="mx-auto max-w-xl p-6"><ErrorState message={errMsg(error)} onRetry={() => refetch()} /></div>;
  if (loading || !signedIn || (profile && !me?.activeProfileId && !me?.deviceBlocked)) return <div className="mx-auto max-w-5xl space-y-4 p-6"><Skeleton className="h-10 w-64" /><Skeleton className="h-64 w-full" /></div>;
  if (me?.deviceBlocked) return <DeviceBlocked />;
  return <>{children}</>;
}

const kindIcon = { web: Laptop, tv: Tv, mobile: Smartphone } as const;
export function DeviceBlocked() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const devs = useQuery({ queryKey: ["devices"], queryFn: api.getDevices });
  const rm = useMutation({ mutationFn: api.removeDevice, onSuccess: () => { toast("Device removed"); qc.invalidateQueries(); }, onError: (e) => toast(errMsg(e), "bad") });
  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="text-2xl font-semibold">Too many devices</h1>
      <p className="mt-2 text-muted">Your plan allows {devs.data?.limits.devices ?? "a limited number of"} registered devices. Remove one below to use this device. This is separate from how many screens can stream at once.</p>
      <ul className="mt-6 grid gap-2">
        {devs.data?.devices.filter((d) => !d.current).map((d) => { const Icon = kindIcon[d.kind] ?? MonitorSmartphone; return (
          <li key={d.id} className="flex items-center gap-3 rounded-lg border border-line bg-surface p-3"><Icon className="size-5 text-muted" aria-hidden /><div className="flex-1"><p className="font-medium">{d.name}</p><p className="text-xs text-dim">Last active {fmtDateTime(d.lastActive)}</p></div>
            <Button variant="danger" size="sm" loading={rm.isPending && rm.variables === d.id} onClick={() => rm.mutate(d.id)}>Remove</Button></li>); })}
      </ul>
      <Notice tone="info" className="mt-6" title="This device is waiting">It becomes active as soon as a slot is free.</Notice>
      <div className="mt-6"><Badge tone="neutral">Device limit</Badge></div>
    </div>
  );
}
export { fmtDateTime };
