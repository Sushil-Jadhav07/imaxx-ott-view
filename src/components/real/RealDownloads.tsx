"use client";
/**
 * Download licences from the real API. Licences and signed file links are for the native apps, which keep the file in private storage,
 * so this page lists the licences, renews and deletes them, and says plainly that offline playback is in the mobile app.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DownloadCloud, RefreshCw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge, Button, buttonClass, ConfirmDialog, EmptyState, ErrorState, Notice, Skeleton, useToast } from "@/ui";
import { ApiClientError } from "@/api-client/core";
import { downloadLabel, liveError } from "@/api-client/live";
import { realApi, type ApiDownload } from "@/api-client/real";
import { errMsg, fmtDate, useMe } from "@/lib/client";
import { RequireAuth } from "../Guard";
import { SafeImg } from "../home/parts";

export function RealDownloads() { return <RequireAuth profile><Inner /></RequireAuth>; }

function Inner() {
  const qc = useQueryClient(); const { toast } = useToast(); const { me } = useMe();
  const profileId = me?.activeProfileId;
  const q = useQuery({ queryKey: ["downloads"], queryFn: async () => { const r = await realApi.downloads(); if (!Array.isArray(r)) throw new ApiClientError(200, "api_mismatch", "GET /me/downloads did not return a list."); return r; } });
  const [del, setDel] = useState<ApiDownload | null>(null);
  const renew = useMutation({
    mutationFn: (id: string) => realApi.renewDownload(id, profileId!),
    onSuccess: (r) => { toast(`Renewed until ${fmtDate(r.expiresAt)}`); void qc.invalidateQueries({ queryKey: ["downloads"] }); },
    onError: (e) => { toast(e instanceof ApiClientError && e.code === "PAYMENT_REQUIRED" ? "Your access to this title has ended. Delete this download." : errMsg(liveError(e)), "bad"); void qc.invalidateQueries({ queryKey: ["downloads"] }); },
  });
  const items = q.data ?? [];
  return (
    <div className="max-w-[1100px] px-4 pb-8 pt-8 sm:pt-12 sm:px-6 lg:pl-10 lg:pr-12 lg:pt-5">
      <h1 className="text-[28px] font-bold leading-tight tracking-[-0.75px] sm:text-[32px]">Downloads</h1>
      <Notice tone="info" className="mt-3" title="Offline playback is in the mobile app">A browser cannot keep protected video offline. Downloads are saved by the IMAXX TV mobile app. This page lists the downloads on your account, on all your devices, and lets you renew or delete them to free a slot.</Notice>
      <div className="mt-8">
        {q.isLoading ? <Skeleton className="h-40" /> : q.error ? <ErrorState title="Your downloads could not load" message={errMsg(liveError(q.error))} onRetry={() => q.refetch()} />
          : !items.length ? <EmptyState icon={<DownloadCloud className="size-8" />} title="No downloads yet" action={<Link href="/browse" className={buttonClass()}>Browse titles</Link>}>Titles you download in the mobile app show up here.</EmptyState>
          : <ul className="grid gap-3">{items.map((d) => {
            const l = downloadLabel(d);
            return (
              <li key={d.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-3 sm:flex-nowrap" data-testid="download-row">
                <SafeImg src={d.title.posterUrl ?? undefined} className="h-20 w-14 rounded-md" />
                <div className="min-w-0 flex-1 basis-40"><p className="truncate font-medium">{l.name}{l.episode && <span className="text-muted"> · {l.episode}</span>}</p>
                  <p className="text-sm text-muted">{d.quality} · {l.expired ? <span className="text-bad">Expired {fmtDate(d.expiresAt)}</span> : `Expires ${fmtDate(d.expiresAt)}`} · saved {fmtDate(d.createdAt)}</p></div>
                {l.expired && <Badge tone="bad">Expired</Badge>}
                <Button variant="secondary" size="sm" loading={renew.isPending && renew.variables === d.id} disabled={!profileId} onClick={() => renew.mutate(d.id)} aria-label={`Renew download ${l.name}`}><RefreshCw className="size-4" aria-hidden />Renew</Button>
                <Button variant="ghost" size="sm" aria-label={`Delete download ${l.name}`} onClick={() => setDel(d)}><Trash2 className="size-4" /></Button>
              </li>);
          })}</ul>}
      </div>
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} title="Delete this download?" description="This frees a download slot. The file on the device is removed the next time the mobile app syncs." confirmLabel="Delete"
        onConfirm={async () => { try { await realApi.deleteDownload(del!.id); toast("Download deleted"); void qc.invalidateQueries({ queryKey: ["downloads"] }); } catch (e) { toast(errMsg(liveError(e)), "bad"); void qc.invalidateQueries({ queryKey: ["downloads"] }); } }} />
    </div>
  );
}
