"use client";
/** Coins wallet from GET /me/coins. Daily check-in, badges and redeeming have no endpoint yet, and the page says so. */
import { useQuery } from "@tanstack/react-query";
import { Clock } from "lucide-react";
import { useState } from "react";
import { Button, EmptyState, ErrorState, Skeleton, Table, Td, Th, THead, Tr } from "@/ui";
import { accountError } from "@/api-client/account";
import { realApi } from "@/api-client/real";
import { errMsg, fmtDate, money } from "@/lib/client";
import { Card, PageHead } from "../account/AccountShell";

const PAGE = 20;
const kindLabel = (k: string) => k.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

export function RealRewards() {
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ["coins", page], queryFn: () => realApi.coins(page, PAGE), placeholderData: (p) => p });
  const d = q.data;
  return (
    <>
      <PageHead title="Rewards" sub="Your coins balance and every coin you have earned or used." />
      {q.isLoading ? <Skeleton className="h-64" /> : q.error || !d ? <ErrorState title="Your coins could not load" message={errMsg(accountError(q.error))} onRetry={() => q.refetch()} /> : <>
        <div className="grid gap-4 md:grid-cols-2">
          <Card title="Wallet"><p className="font-display text-6xl text-amber" data-testid="balance">{d.balance}</p>
            <p className="text-xs text-muted" data-testid="coin-value">coins · worth {money(d.rupeeValue)}</p>
            {d.expiringIn30Days > 0 && <p className="mt-2 text-xs text-warn" data-testid="expiring">{d.expiringIn30Days} coins expire in the next 30 days</p>}</Card>
          <Card title="Check-in and redeeming"><p className="flex items-center gap-2 text-sm text-muted"><Clock className="size-4 shrink-0" aria-hidden />Daily check-in and redeeming coins are coming soon. They are not available yet.</p></Card>
        </div>
        <h2 className="mb-3 mt-8 font-semibold">Coin history</h2>
        {!d.items.length ? <EmptyState title="No coins yet">Coins you earn, for example by referring friends, show up here.</EmptyState> : <>
          <Table caption="Coin history"><THead><Th>Date</Th><Th>What</Th><Th>Coins</Th><Th>Expires</Th></THead><tbody>
            {d.items.map((l) => <Tr key={l.id}><Td>{fmtDate(l.createdAt)}</Td><Td>{l.note || kindLabel(l.kind)}</Td><Td className={l.amount > 0 ? "text-ok" : "text-bad"}>{l.amount > 0 ? "+" : ""}{l.amount}</Td><Td className="text-dim">{l.expiresAt ? fmtDate(l.expiresAt) : ""}</Td></Tr>)}</tbody></Table>
          {d.total > PAGE && <div className="mt-4 flex items-center justify-between text-sm"><Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Newer</Button><span className="text-muted">Page {page} of {Math.ceil(d.total / PAGE)}</span><Button size="sm" variant="secondary" disabled={page * PAGE >= d.total} onClick={() => setPage((p) => p + 1)}>Older</Button></div>}
        </>}
      </>}
    </>
  );
}
