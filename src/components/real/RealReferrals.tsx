"use client";
/** Referral from GET /me/referral and POST /me/referral/apply. Only what the API returns is shown. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, MessageCircle, Share2 } from "lucide-react";
import { useState } from "react";
import { Badge, Button, buttonClass, ErrorState, Field, Input, Notice, Skeleton, useToast } from "@/ui";
import { accountError } from "@/api-client/account";
import { realApi } from "@/api-client/real";
import { errMsg } from "@/lib/client";
import { safeHref } from "@/lib/markdown";
import { Card, PageHead } from "../account/AccountShell";

const QUALIFY: Record<string, string> = { verify: "verifies their account", verified: "verifies their account", plan: "buys a plan", purchase: "buys a plan", subscription: "subscribes to a plan", signup: "signs up" };
const when = (q: string) => QUALIFY[q] ?? `reaches “${q}”`;

export function RealReferrals() {
  const qc = useQueryClient(); const { toast } = useToast();
  const q = useQuery({ queryKey: ["referral"], queryFn: () => realApi.referral() });
  const [copied, setCopied] = useState("");
  const [code, setCode] = useState(""); const [codeErr, setCodeErr] = useState<string>();
  const apply = useMutation({
    mutationFn: () => realApi.applyReferral(code.trim().toUpperCase()),
    onSuccess: (r) => { toast(r.refereeCoins ? `Code added. You get ${r.refereeCoins} coins once you ${when(r.qualifyOn)}.` : "Code added."); setCode(""); setCodeErr(undefined); void qc.invalidateQueries({ queryKey: ["referral"] }); },
    onError: (e) => setCodeErr(errMsg(accountError(e))),
  });
  if (q.isLoading) return <Skeleton className="h-96" />;
  if (q.error || !q.data) return <ErrorState title="Referrals could not load" message={errMsg(accountError(q.error))} onRetry={() => q.refetch()} />;
  const r = q.data;
  const link = safeHref(r.shareUrl) ?? "";
  const msg = `Join me on IMAXX TV and we both get coins. Use my code ${r.code}${link ? `: ${link}` : ""}`;
  const copy = async (what: string, text: string) => { try { await navigator.clipboard.writeText(text); setCopied(what); toast(`${what} copied`); setTimeout(() => setCopied(""), 2000); } catch { toast("Copy is blocked in this browser. Select the text and copy it manually.", "bad"); } };
  const share = async () => { if (navigator.share) { try { await navigator.share({ title: "IMAXX TV", text: msg, ...(link ? { url: link } : {}) }); } catch { /* cancelled */ } } else void copy("Invite message", msg); };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const c = code.trim();
    if (c.length < 4 || c.length > 12) { setCodeErr("A referral code has 4 to 12 characters."); return; }
    setCodeErr(undefined); apply.mutate();
  };
  return (
    <>
      <PageHead title="Refer a friend" sub={r.enabled ? `You get ${r.rules.referrerCoins} coins and your friend gets ${r.rules.refereeCoins} when they ${when(r.rules.qualifyOn)}.` : undefined} />
      {!r.enabled && <Notice tone="warn" className="mb-4" title="Referrals are switched off right now">Your code is below, but no coins are given until referrals are back on.</Notice>}
      <Card><p className="text-xs text-muted">Your referral code</p><p className="font-display text-6xl tracking-wider text-amber" data-testid="ref-code">{r.code}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {link && <input readOnly value={link} aria-label="Referral link" className="h-10 min-w-0 flex-1 rounded-md border border-line bg-surface-2 px-3 text-sm" onFocus={(e) => e.currentTarget.select()} />}
          {link && <Button variant="secondary" onClick={() => copy("Link", link)}>{copied === "Link" ? <Check className="size-4" /> : <Copy className="size-4" />}Copy link</Button>}
          <Button variant="secondary" onClick={() => copy("Code", r.code)}>Copy code</Button>
          <Button onClick={share}><Share2 className="size-4" />Share</Button>
          <a href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary")}><MessageCircle className="size-4" />WhatsApp</a></div></Card>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="ref-stats">
        <Card title="Invited"><p className="font-display text-5xl">{r.stats.invited}</p></Card>
        <Card title="Verified"><p className="font-display text-5xl">{r.stats.verified}</p></Card>
        <Card title="Rewarded"><p className="font-display text-5xl">{r.stats.rewarded}</p></Card>
        <Card title="Coins earned"><p className="font-display text-5xl text-amber">{r.stats.coinsEarned}</p></Card>
      </div>
      <Card title="Have a friend’s code?" className="mt-4">
        {r.referredBy ? (
          <p className="text-sm" data-testid="referred-by">You added a friend’s code. Status: <Badge tone="ok">{r.referredBy.status.replace(/_/g, " ")}</Badge></p>
        ) : (
          <form onSubmit={submit} className="grid max-w-sm gap-3" noValidate>
            <Field label="Referral code" error={codeErr} hint="Codes are added soon after signing up.">{(p) => <Input {...p} value={code} maxLength={12} autoCapitalize="characters" onChange={(e) => setCode(e.target.value.toUpperCase())} />}</Field>
            <Button type="submit" loading={apply.isPending} disabled={!code.trim()}>Add code</Button>
          </form>)}
      </Card>
    </>
  );
}
