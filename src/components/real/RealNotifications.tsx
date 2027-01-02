"use client";
/** Notifications from GET /me/notifications. A notification opens its deep link when this site has the place it points to. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellOff, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge, Button, EmptyState, ErrorState, Skeleton, useToast } from "@/ui";
import { accountError, NOTIFICATION_KIND, notificationTarget } from "@/api-client/account";
import { realApi, type ApiNotification } from "@/api-client/real";
import { errMsg, fmtDateTime } from "@/lib/client";
import { PageHead } from "../account/AccountShell";

const PAGE = 20;

/** Unread count for the bell. Counts come from the notifications list the server already sends (`unread`). */
export function useUnreadNotifications(enabled: boolean) {
  const q = useQuery({ queryKey: ["notifications", "unread"], queryFn: () => realApi.notifications(1, 1), enabled, staleTime: 30_000, refetchInterval: 120_000, retry: false });
  return q.data?.unread ?? 0;
}

export function RealNotifications() {
  const qc = useQueryClient(); const { toast } = useToast(); const router = useRouter();
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ["notifications", "list", page], queryFn: () => realApi.notifications(page, PAGE), placeholderData: (p) => p });
  const refresh = () => qc.invalidateQueries({ queryKey: ["notifications"] });
  const read = useMutation({ mutationFn: (id: string) => realApi.markNotificationRead(id), onSuccess: refresh, onError: (e) => toast(errMsg(accountError(e)), "bad") });
  const readAll = useMutation({
    mutationFn: () => realApi.markAllNotificationsRead(),
    onSuccess: (r) => { toast(r.marked ? `${r.marked} marked as read` : "Nothing was unread"); void refresh(); },
    onError: (e) => toast(errMsg(accountError(e)), "bad"),
  });

  const open = (n: ApiNotification) => {
    if (!n.read) read.mutate(n.id);
    const t = notificationTarget(n.deepLink);
    if (t?.kind === "internal") router.push(t.href);
    else if (t?.kind === "external") window.open(t.href, "_blank", "noopener,noreferrer");
  };

  const d = q.data;
  return (
    <>
      <PageHead title="Notifications" sub="Offers, payment and account alerts, new titles and replies from support." />
      {q.isLoading ? <Skeleton className="h-40" /> : q.error ? <ErrorState title="Notifications could not load" message={errMsg(accountError(q.error))} onRetry={() => q.refetch()} /> : !d?.items.length ? (
        <EmptyState icon={<BellOff className="size-8" />} title="All caught up">Offers, payment alerts and replies from support will appear here.</EmptyState>
      ) : <>
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-sm text-muted" data-testid="unread-count">{d.unread ? `${d.unread} unread` : "Everything is read"}</p>
          <Button size="sm" variant="secondary" disabled={!d.unread} loading={readAll.isPending} onClick={() => readAll.mutate()} data-testid="read-all">Mark all as read</Button>
        </div>
        <ul className="grid gap-2">{d.items.map((n) => {
          const t = notificationTarget(n.deepLink);
          return (
            <li key={n.id} data-testid="notification" data-read={n.read} className={`flex gap-3 rounded-xl border p-4 ${n.read ? "border-line bg-surface" : "border-white/15 bg-surface-2"}`}>
              {n.imageUrl && /^https?:\/\//i.test(n.imageUrl) && <img src={n.imageUrl} alt="" className="hidden size-14 shrink-0 rounded-md object-cover sm:block" />}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2"><p className="font-medium">{n.title}</p><Badge>{NOTIFICATION_KIND[n.type] ?? n.type}</Badge>{!n.read && <Badge tone="amber">New</Badge>}</div>
                <p className="mt-0.5 whitespace-pre-line text-sm text-muted">{n.body}</p>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-dim">
                  <span>{fmtDateTime(n.createdAt)}</span>
                  {t && <button type="button" onClick={() => open(n)} className="inline-flex items-center gap-1 text-text hover:underline">{t.kind === "external" ? <>Open link <ExternalLink className="size-3" aria-hidden /></> : "Open"}</button>}
                  {!n.read && <button type="button" onClick={() => read.mutate(n.id)} className="text-muted hover:text-white hover:underline">Mark as read</button>}
                </div>
              </div>
            </li>);
        })}</ul>
        {d.total > PAGE && (
          <div className="mt-4 flex items-center justify-between text-sm">
            <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Newer</Button>
            <span className="text-muted">Page {page} of {Math.ceil(d.total / PAGE)}</span>
            <Button size="sm" variant="secondary" disabled={page * PAGE >= d.total} onClick={() => setPage((p) => p + 1)}>Older</Button>
          </div>)}
      </>}
      <p className="mt-6 text-xs text-dim">Push alerts on your phone are set up in the IMAXX TV mobile app. <Link href="/account/settings" className="text-text underline">Notification settings</Link></p>
    </>
  );
}
