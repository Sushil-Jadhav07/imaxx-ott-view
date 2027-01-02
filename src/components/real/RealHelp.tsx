"use client";
/** Help centre for the real API: FAQs, support contacts from the app config, and support tickets. Chat has no endpoint and says so. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, LifeBuoy, MessageCircle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge, Button, EmptyState, ErrorState, Field, Input, Notice, Select, Skeleton, Textarea, useToast } from "@/ui";
import { accountError, categoryLabel, supportContacts, TICKET_CATEGORIES, TICKET_STATUS } from "@/api-client/account";
import { realApi, type ApiTicketThread, type TicketCategory } from "@/api-client/real";
import { errMsg, fmtDateTime, useMe } from "@/lib/client";
import { FaqItem } from "../Help";
import { useAppConfig } from "./AppGate";

export function RealHelp() {
  const { signedIn } = useMe();
  const [cat, setCat] = useState("all");
  const [q, setQ] = useState("");
  const faqs = useQuery({ queryKey: ["faqs", q], queryFn: () => realApi.faqs(q), placeholderData: (p) => p });
  const groups = faqs.data ?? [];
  const cats = ["all", ...groups.map((g) => g.category)];
  const shown = groups.filter((g) => cat === "all" || g.category === cat);
  const contacts = supportContacts(useAppConfig().data?.support);
  return (
    <div className="max-w-[1240px] px-4 pb-8 pt-8 sm:pt-12 sm:px-6 lg:pl-10 lg:pr-12 lg:pt-5">
      <h1 className="text-[28px] font-bold leading-tight tracking-[-0.75px] sm:text-[32px]">Help centre</h1>
      <p className="mt-1 text-muted">Answers to common questions. If they do not help, send a request to the support team.</p>
      <div className="mt-8">
        <section aria-labelledby="faq-h">
          <h2 id="faq-h" className="mb-3 text-[20px] font-semibold tracking-[-0.5px]">Frequently asked questions</h2>
          <div className="mb-5 flex flex-wrap items-center gap-3">
          <Input aria-label="Search the help centre" placeholder="Search questions" value={q} maxLength={100} onChange={(e) => setQ(e.target.value)} className="w-full sm:max-w-sm" />
          {groups.length > 1 || cat !== "all" ? <div className="flex flex-wrap gap-2">{cats.map((c) => <button key={c} onClick={() => setCat(c)} aria-pressed={cat === c} className={`h-9 rounded-full border px-3 text-sm capitalize ${cat === c ? "border-white bg-white text-black" : "border-line text-muted hover:text-white"}`}>{c}</button>)}</div> : null}
          </div>
          {faqs.isLoading ? <Skeleton className="h-64" /> : faqs.error ? <ErrorState title="Help articles could not load" message={errMsg(accountError(faqs.error))} onRetry={() => faqs.refetch()} /> : !shown.length ? (
            <EmptyState title={q ? "No answers match your search" : "No help articles are published yet"}>{q ? "Try different words, or send a request to support." : "You can still send a request to the support team."}</EmptyState>
          ) : (
            <div className="gap-x-8 lg:columns-2">{shown.map((g) => (
              <div key={g.category} className="mb-6 break-inside-avoid" data-testid="faq-group">
                <h3 className="mb-2 text-sm font-semibold capitalize text-muted">{g.category}</h3>
                <div className="divide-y divide-white/[0.07] rounded-xl border border-white/[0.08] bg-surface">{g.items.map((f) => <FaqItem key={f.id} q={f.question} a={f.answer} />)}</div>
              </div>
            ))}</div>
          )}
        </section>
        <aside className="mt-6 grid content-start gap-4 lg:grid-cols-2 lg:items-start">
          <Notice tone="info" title="Live chat is coming soon">There is no chat yet. Send a request below and the support team will reply here.</Notice>
          {contacts.length > 0 && (
            <section className="rounded-xl border border-white/[0.08] bg-surface p-4" aria-label="Contact support" data-testid="support-contacts">
              <h2 className="mb-2 flex items-center gap-2 font-semibold"><MessageCircle className="size-4 text-muted" aria-hidden />Contact support</h2>
              <ul className="grid gap-1.5 text-sm">{contacts.map((c) => <li key={c.key}><span className="text-muted">{c.label}: </span>{c.href ? <a href={c.href} target={c.href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer" className="text-text underline">{c.value}</a> : c.value}</li>)}</ul>
            </section>)}
        </aside>
      </div>
      {signedIn ? <Tickets /> : <Notice tone="info" className="mt-10" title="Sign in to send a request"><Link href="/login?next=/help" className="text-text underline">Sign in</Link> to contact support and see replies.</Notice>}
    </div>
  );
}

function Tickets() {
  const [open, setOpen] = useState<string | null>(null);
  return open ? <TicketView id={open} onBack={() => setOpen(null)} /> : <TicketList onOpen={setOpen} />;
}

function TicketList({ onOpen }: { onOpen: (id: string) => void }) {
  const qc = useQueryClient(); const { toast } = useToast();
  const [status, setStatus] = useState<"all" | "open" | "closed">("all");
  const [page, setPage] = useState(1);
  const list = useQuery({ queryKey: ["tickets", status, page], queryFn: () => realApi.tickets(page, 10, status === "all" ? undefined : status), placeholderData: (p) => p });
  const [f, setF] = useState<{ category: TicketCategory; subject: string; message: string }>({ category: "playback", subject: "", message: "" });
  const [err, setErr] = useState<{ subject?: string; message?: string }>({});
  const create = useMutation({
    mutationFn: () => realApi.createTicket({ category: f.category, subject: f.subject.trim(), message: f.message.trim() }),
    onSuccess: (t) => { toast("Request sent"); setF({ category: "playback", subject: "", message: "" }); void qc.invalidateQueries({ queryKey: ["tickets"] }); onOpen(t.id); },
    onError: (e) => toast(errMsg(accountError(e)), "bad"),
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const subject = f.subject.trim().length < 3 || f.subject.trim().length > 150 ? "Use 3 to 150 characters." : undefined;
    const message = !f.message.trim() ? "Tell us what happened." : f.message.trim().length > 5000 ? "That is too long. Use up to 5000 characters." : undefined;
    setErr({ subject, message });
    if (!subject && !message) create.mutate();
  };
  return (
    <section className="mt-12 grid gap-x-8 gap-y-10 lg:grid-cols-2" aria-labelledby="tk-h">
      <div><h2 id="tk-h" className="mb-3 flex h-9 items-center gap-2 text-[20px] font-semibold tracking-[-0.5px]"><LifeBuoy className="size-4 text-muted" aria-hidden />Send a request</h2>
        <form onSubmit={submit} className="grid gap-3 rounded-xl border border-white/[0.08] bg-surface p-5" noValidate>
          <Field label="Topic">{(p) => <Select {...p} value={f.category} onChange={(v) => setF({ ...f, category: v as TicketCategory })} options={TICKET_CATEGORIES} />}</Field>
          <Field label="Subject" error={err.subject}>{(p) => <Input {...p} value={f.subject} maxLength={150} onChange={(e) => setF({ ...f, subject: e.target.value })} />}</Field>
          <Field label="What happened?" error={err.message}>{(p) => <Textarea {...p} rows={5} maxLength={5000} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} />}</Field>
          <Button type="submit" loading={create.isPending}>Send request</Button></form></div>
      <div className="flex flex-col"><div className="mb-3 flex h-9 items-center justify-between gap-2"><h2 className="text-[20px] font-semibold tracking-[-0.5px]">Your requests</h2>
        <div className="flex gap-1.5">{(["all", "open", "closed"] as const).map((s) => <button key={s} aria-pressed={status === s} onClick={() => { setStatus(s); setPage(1); }} className={`h-8 rounded-full border px-3 text-xs capitalize ${status === s ? "border-white bg-white text-black" : "border-line text-muted hover:text-white"}`}>{s}</button>)}</div></div>
        {list.isLoading ? <Skeleton className="h-32" /> : list.error ? <ErrorState title="Your requests could not load" message={errMsg(accountError(list.error))} onRetry={() => list.refetch()} /> : !list.data?.items.length ? <EmptyState className="flex-1" title="No requests">Requests you send appear here with replies from the team.</EmptyState> : (
          <>
            <ul className="grid gap-3">{list.data.items.map((t) => (
              <li key={t.id}><button onClick={() => onOpen(t.id)} data-testid="ticket" className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-surface p-4 text-left hover:border-white/30">
                <span className="min-w-0"><span className="block truncate font-medium">#{t.number} {t.subject}</span><span className="text-xs text-dim">{categoryLabel(t.category)} · {fmtDateTime(t.lastMessageAt)}</span></span>
                <Badge tone={TICKET_STATUS[t.status]?.tone ?? "neutral"}>{TICKET_STATUS[t.status]?.label ?? t.status}</Badge></button></li>))}</ul>
            {list.data.total > 10 && <div className="mt-3 flex items-center justify-between text-sm"><Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Newer</Button><span className="text-muted">Page {page} of {Math.ceil(list.data.total / 10)}</span><Button size="sm" variant="secondary" disabled={page * 10 >= list.data.total} onClick={() => setPage((p) => p + 1)}>Older</Button></div>}
          </>)}</div>
    </section>
  );
}

function TicketView({ id, onBack }: { id: string; onBack: () => void }) {
  const qc = useQueryClient(); const { toast } = useToast();
  const q = useQuery({ queryKey: ["ticket", id], queryFn: () => realApi.ticket(id) });
  const [reply, setReply] = useState("");
  const done = (t: ApiTicketThread) => { qc.setQueryData(["ticket", id], t); void qc.invalidateQueries({ queryKey: ["tickets"] }); };
  const send = useMutation({ mutationFn: () => realApi.replyTicket(id, reply.trim()), onSuccess: (t) => { setReply(""); done(t); }, onError: (e) => { toast(errMsg(accountError(e)), "bad"); void q.refetch(); } });
  const close = useMutation({ mutationFn: () => realApi.closeTicket(id), onSuccess: (t) => { toast("Request closed"); done(t); }, onError: (e) => toast(errMsg(accountError(e)), "bad") });
  const t = q.data;
  return (
    <section className="mt-12" aria-label="Request" data-testid="ticket-thread">
      <button onClick={onBack} className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-white"><ArrowLeft className="size-4" aria-hidden />All requests</button>
      {q.isLoading ? <Skeleton className="h-48" /> : q.error || !t ? <ErrorState title="This request could not load" message={errMsg(accountError(q.error))} onRetry={() => q.refetch()} /> : (
        <div className="rounded-xl border border-line bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
            <div className="min-w-0"><h2 className="font-semibold">#{t.number} {t.subject}</h2><p className="text-xs text-dim">{categoryLabel(t.category)} · opened {fmtDateTime(t.createdAt)}</p></div>
            <Badge tone={TICKET_STATUS[t.status]?.tone ?? "neutral"}>{TICKET_STATUS[t.status]?.label ?? t.status}</Badge>
          </div>
          <ul className="space-y-2 p-4">{t.messages.map((m) => (
            <li key={m.id} data-testid="ticket-message" className={`rounded-lg px-3 py-2 text-sm ${m.author === "user" ? "ml-8 bg-white/12" : "mr-8 bg-surface-3"}`}>
              <span className="block text-xs text-dim">{m.author === "user" ? "You" : m.author === "staff" ? (m.staff?.name || "Support team") : "IMAXX TV"} · {fmtDateTime(m.createdAt)}</span>
              <span className="whitespace-pre-line">{m.body}</span></li>))}</ul>
          {t.status === "closed" ? <p className="border-t border-line p-4 text-sm text-muted" data-testid="ticket-closed">This request is closed. Start a new one if you still need help.</p> : (
            <form className="grid gap-3 border-t border-line p-4" onSubmit={(e) => { e.preventDefault(); if (reply.trim()) send.mutate(); }}>
              <Field label={t.status === "resolved" ? "Reply (this reopens the request)" : "Reply"}>{(p) => <Textarea {...p} rows={3} maxLength={5000} value={reply} onChange={(e) => setReply(e.target.value)} />}</Field>
              <div className="flex flex-wrap gap-2"><Button type="submit" loading={send.isPending} disabled={!reply.trim()}>Send reply</Button><Button type="button" variant="secondary" loading={close.isPending} onClick={() => close.mutate()}>Close request</Button></div>
            </form>)}
        </div>)}
    </section>
  );
}
