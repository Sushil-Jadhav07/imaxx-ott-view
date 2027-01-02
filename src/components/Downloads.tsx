"use client";
import { QUALITIES, type Quality } from "@/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DownloadCloud, Smartphone, Trash2, Wifi } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge, Button, buttonClass, EmptyState, ErrorState, Field, Notice, Select, Skeleton, Switch, useToast } from "@/ui";
import { api, errMsg, fmtDate, getNetwork, setNetwork, useMe } from "@/lib/client";
import { RequireAuth } from "./Guard";

export function Downloads() { return <RequireAuth profile><Inner /></RequireAuth>; }

function Inner() {
  const qc = useQueryClient(); const { toast } = useToast(); const { me } = useMe();
  const q = useQuery({ queryKey: ["downloads"], queryFn: api.getDownloads });
  const [net, setNet] = useState<"wifi" | "cellular">("wifi");
  useEffect(() => setNet(getNetwork()), []);
  const del = useMutation({ mutationFn: api.deleteDownload, onSuccess: () => { qc.invalidateQueries({ queryKey: ["downloads"] }); toast("Download removed"); } });
  const exp = useMutation({ mutationFn: api.expireDownload, onSuccess: () => qc.invalidateQueries({ queryKey: ["downloads"] }) });
  const settings = useMutation({
    mutationFn: (b: { quality?: Quality; wifiOnly?: boolean }) => api.updateMe({ downloads: { ...me!.user.downloads, ...b } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["me"] }); toast("Download settings saved"); }, onError: (e) => toast(errMsg(e), "bad"),
  });
  const items = q.data?.items ?? [];
  return (
    <div className="max-w-[1100px] px-4 pb-8 pt-8 sm:pt-12 sm:px-6 lg:pl-10 lg:pr-12 lg:pt-5">
      <h1 className="text-[28px] font-bold leading-tight tracking-[-0.75px] sm:text-[32px]">Downloads</h1>
      <Notice tone="info" className="mt-3" title="Simulated downloads">A browser cannot store protected video offline. These entries behave like downloads (quality, expiry, Wi-Fi rules) and play the bundled sample from the server. A native app would store encrypted files.</Notice>
      <div className="mt-6 grid gap-4 rounded-xl border border-line bg-surface p-4 sm:grid-cols-3">
        <Field label="Download quality">{(p) => <Select {...p} value={me?.user.downloads.quality ?? "480p"} onChange={(v) => settings.mutate({ quality: v as Quality })} options={[...QUALITIES]} />}</Field>
        <div className="flex items-end"><Switch checked={!!me?.user.downloads.wifiOnly} onChange={(v) => settings.mutate({ wifiOnly: v })} label="Wi-Fi only" description="Block downloads on mobile data" /></div>
        <div><p className="mb-1.5 text-sm font-medium">Simulated network</p>
          <div className="flex gap-2">{([["wifi", "Wi-Fi", Wifi], ["cellular", "Mobile data", Smartphone]] as const).map(([k, l, I]) => <button key={k} onClick={() => { setNet(k); setNetwork(k); }} aria-pressed={net === k} className={`inline-flex h-10 items-center gap-2 rounded-md border px-3 text-sm ${net === k ? "border-white bg-white text-black" : "border-line text-muted hover:text-white"}`}><I className="size-4" aria-hidden />{l}</button>)}</div></div>
      </div>
      <div className="mt-8">
        {q.isLoading ? <Skeleton className="h-40" /> : q.error ? <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} />
          : !items.length ? <EmptyState icon={<DownloadCloud className="size-8" />} title="No downloads yet" action={<Link href="/browse" className={buttonClass()}>Find titles to download</Link>}>Open a title and choose Download. Premium plans, rentals and purchases can download when the rights holder allows it.</EmptyState>
          : <ul className="grid gap-3">{items.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-3 sm:flex-nowrap" data-testid="download-row">
              <img src={d.poster} alt="" className="h-20 w-14 rounded-md object-cover" />
              <div className="min-w-0 flex-1 basis-40"><p className="truncate font-medium">{d.titleName}{d.episodeLabel && <span className="text-muted"> · {d.episodeLabel}</span>}</p>
                <p className="text-sm text-muted">{d.quality} · {d.sizeMb} MB · {d.expired ? <span className="text-bad">Expired {fmtDate(d.expiresAt)}</span> : `Expires ${fmtDate(d.expiresAt)}`}</p></div>
              {d.expired ? <Badge tone="bad">Renew online</Badge> : <Link href={`/watch/${d.titleId}?${d.episodeId ? `ep=${d.episodeId}&` : ""}download=${encodeURIComponent(d.id)}`} className={buttonClass("primary", "sm")}>Play offline</Link>}
              {!d.expired && <button onClick={() => exp.mutate(d.id)} className="hidden text-xs text-dim underline hover:text-white sm:block" title="Demo tool">Expire now (demo)</button>}
              <Button variant="ghost" size="sm" aria-label={`Delete download ${d.titleName}`} onClick={() => del.mutate(d.id)}><Trash2 className="size-4" /></Button>
            </li>))}</ul>}
      </div>
    </div>
  );
}
