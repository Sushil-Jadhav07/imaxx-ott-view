"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { TicketInput } from "@/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, ChevronDown, LifeBuoy, MessageCircle, Send } from "lucide-react";
import Link from "next/link";
import { useId, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Badge, Button, buttonClass, EmptyState, ErrorState, Field, Input, Notice, Select, Skeleton, Textarea, useToast } from "@/ui";
import { api, errMsg, fmtDateTime, useMe } from "@/lib/client";
import { REAL_AUTH } from "@/lib/flags";

/** Accordion row built from divs: a button toggles a region, so open/close can animate and match the app styling. */
export function FaqItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false); const id = useId();
  return (
    <div className="group">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between gap-3 rounded-xl p-4 text-left font-medium transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/30">
        <span>{q}</span><ChevronDown className={`size-4 shrink-0 text-muted transition-transform duration-150 ${open ? "rotate-180 text-white" : ""}`} aria-hidden />
      </button>
      <div id={id} role="region" hidden={!open} className="px-4 pb-4"><p className="max-w-prose text-sm text-muted">{a}</p></div>
    </div>
  );
}

export function Help() {
  const { signedIn } = useMe();
  const cfg = useQuery({ queryKey: ["config"], queryFn: api.getConfig });
  const faq = useQuery({ queryKey: ["faqs"], queryFn: api.getHelp });
  const [cat, setCat] = useState("all");
  const cats = ["all", ...Array.from(new Set(faq.data?.faqs.map((f) => f.cat) ?? []))];
  const list = (faq.data?.faqs ?? []).filter((f) => cat === "all" || f.cat === cat);
  const wa = cfg.data?.whatsappSupportNumber;
  return (
    <div className="max-w-[1240px] px-4 pb-8 pt-8 sm:pt-12 sm:px-6 lg:pl-10 lg:pr-12 lg:pt-5">
      <h1 className="text-[28px] font-bold leading-tight tracking-[-0.75px] sm:text-[32px]">Help centre</h1>
      <p className="mt-1 text-muted">{REAL_AUTH ? "Answers to common questions." : "Answers first. If they do not help, ask the assistant or raise a ticket."}</p>
      <div className="mt-8 grid gap-8 lg:grid-cols-2 lg:items-start">
        <section aria-labelledby="faq-h">
          <h2 id="faq-h" className="mb-3 text-[20px] font-semibold tracking-[-0.5px]">Frequently asked questions</h2>
          <div className="mb-3 flex flex-wrap gap-2">{cats.map((c) => <button key={c} onClick={() => setCat(c)} aria-pressed={cat === c} className={`h-9 rounded-full border px-3 text-sm capitalize ${cat === c ? "border-white bg-white text-black" : "border-line text-muted hover:text-white"}`}>{c}</button>)}</div>
          {faq.isLoading ? <Skeleton className="h-64" /> : faq.error ? <ErrorState message={errMsg(faq.error)} onRetry={() => faq.refetch()} /> : REAL_AUTH ? <Notice tone="info" title="Help articles are coming soon">They are not available yet.</Notice> : (
            <div className="divide-y divide-white/[0.07] rounded-xl border border-white/[0.08] bg-surface">{list.map((f) => (
              <FaqItem key={f.q} q={f.q} a={f.a} />))}</div>)}
        </section>
        <aside className="grid content-start gap-4">
          {REAL_AUTH ? <Notice tone="info" title="Chat and tickets are coming soon">They are not available yet.</Notice> : signedIn ? <Chat /> : <Notice tone="info" title="Sign in for chat and tickets"><Link href="/login?next=/help" className="text-text underline">Sign in</Link> to talk to the assistant or raise a ticket.</Notice>}
          {wa ? <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className={buttonClass("secondary", "md", "justify-center")}><MessageCircle className="size-4" aria-hidden />Chat on WhatsApp</a>
            : <p className="text-xs text-dim">{REAL_AUTH ? "WhatsApp support is not available yet." : "WhatsApp support is off in this demo because no support number is configured (IMAXX_SUPPORT_WHATSAPP). The in-app assistant works the same way."}</p>}
        </aside>
      </div>
      {signedIn && !REAL_AUTH && <Tickets />}
    </div>
  );
}

function Chat() {
  const qc = useQueryClient();
  const [log, setLog] = useState<{ from: "me" | "bot"; text: string }[]>([{ from: "bot", text: "Hi, I am the IMAXX help assistant (demo, rule-based). Ask about plans, playback, devices or payments." }]);
  const [msg, setMsg] = useState(""); const end = useRef<HTMLDivElement>(null);
  const send = useMutation({
    mutationFn: (m: string) => api.chat(m),
    onSuccess: (r) => { setLog((l) => [...l, { from: "bot", text: r.handoff ? `${r.reply} A ticket was created for the support team (${r.ticketId}).` : r.reply }]); if (r.handoff) qc.invalidateQueries({ queryKey: ["tickets"] }); setTimeout(() => end.current?.scrollIntoView({ block: "end" }), 30); },
    onError: (e) => setLog((l) => [...l, { from: "bot", text: errMsg(e) }]),
  });
  return (
    <section className="rounded-xl border border-line bg-surface" aria-label="Help assistant">
      <h2 className="flex items-center gap-2 border-b border-line p-3 font-semibold"><Bot className="size-4 text-muted" aria-hidden />Assistant <Badge>demo bot</Badge></h2>
      <div className="max-h-72 space-y-2 overflow-y-auto p-3" aria-live="polite">{log.map((l, i) => <p key={i} className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${l.from === "me" ? "ml-auto bg-white text-black" : "bg-surface-3"}`}>{l.text}</p>)}{send.isPending && <p className="text-xs text-dim">Typing…</p>}<div ref={end} /></div>
      <form className="flex gap-2 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); const m = msg.trim(); if (!m) return; setLog((l) => [...l, { from: "me", text: m }]); setMsg(""); send.mutate(m); }}>
        <Input aria-label="Message" placeholder="Type a message, or ask for an agent" value={msg} onChange={(e) => setMsg(e.target.value)} /><Button type="submit" aria-label="Send" loading={send.isPending}><Send className="size-4" /></Button></form>
    </section>
  );
}

function Tickets() {
  const qc = useQueryClient(); const { toast } = useToast();
  const q = useQuery({ queryKey: ["tickets"], queryFn: api.getTickets });
  const [open, setOpen] = useState<string | null>(null); const [reply, setReply] = useState("");
  const f = useForm<TicketInput>({ resolver: zodResolver(TicketInput), defaultValues: { subject: "", category: "playback", body: "" } });
  const create = useMutation({ mutationFn: api.createTicket, onSuccess: (t) => { toast("Ticket created"); f.reset(); setOpen(t.id); qc.invalidateQueries({ queryKey: ["tickets"] }); }, onError: (e) => toast(errMsg(e), "bad") });
  const rep = useMutation({ mutationFn: ({ id, body }: { id: string; body: string }) => api.replyTicket(id, body), onSuccess: () => { setReply(""); qc.invalidateQueries({ queryKey: ["tickets"] }); }, onError: (e) => toast(errMsg(e), "bad") });
  return (
    <section className="mt-12 grid gap-x-8 gap-y-10 lg:grid-cols-2" aria-labelledby="tk-h">
      <div><h2 id="tk-h" className="mb-3 flex h-9 items-center gap-2 text-[20px] font-semibold tracking-[-0.5px]"><LifeBuoy className="size-4 text-muted" aria-hidden />Raise a ticket</h2>
        <form onSubmit={f.handleSubmit((v) => create.mutate(v))} className="grid gap-3 rounded-xl border border-white/[0.08] bg-surface p-5" noValidate>
          <Field label="Subject" error={f.formState.errors.subject?.message}>{(p) => <Input {...p} {...f.register("subject")} />}</Field>
          <Field label="Topic">{(p) => <Controller control={f.control} name="category" render={({ field }) => <Select {...p} value={field.value} onChange={field.onChange} options={[{ value: "playback", label: "Playback" }, { value: "payments", label: "Payments" }, { value: "login", label: "Login and devices" }, { value: "other", label: "Other" }]} />} />}</Field>
          <Field label="What happened?" error={f.formState.errors.body?.message}>{(p) => <Textarea {...p} rows={4} {...f.register("body")} />}</Field>
          <Button type="submit" loading={create.isPending}>Send ticket</Button></form></div>
      <div className="flex flex-col"><h2 className="mb-3 flex h-9 items-center text-[20px] font-semibold tracking-[-0.5px]">Your tickets</h2>
        {q.isLoading ? <Skeleton className="h-32" /> : !q.data?.items.length ? <EmptyState className="flex-1" title="No tickets">Tickets you raise appear here with replies from the team.</EmptyState> : (
          <ul className="grid gap-3">{q.data.items.map((t) => (
            <li key={t.id} className="rounded-xl border border-line bg-surface" data-testid="ticket">
              <button className="flex w-full items-center justify-between gap-2 p-3 text-left" aria-expanded={open === t.id} onClick={() => setOpen(open === t.id ? null : t.id)}><span className="min-w-0"><span className="block truncate font-medium">{t.subject}</span><span className="text-xs text-dim">{fmtDateTime(t.updatedAt)}</span></span><Badge tone={t.status === "resolved" || t.status === "closed" ? "ok" : t.status === "pending" ? "warn" : "info"}>{t.status}</Badge></button>
              {open === t.id && <div className="border-t border-line p-3"><ul className="space-y-2">{t.messages.map((m) => <li key={m.id} className={`rounded-lg px-3 py-2 text-sm ${m.from === "user" ? "ml-6 bg-white/12" : "mr-6 bg-surface-3"}`}><span className="block text-xs text-dim">{m.author} · {fmtDateTime(m.at)}</span>{m.body}</li>)}</ul>
                {t.status !== "closed" && <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (reply.trim()) rep.mutate({ id: t.id, body: reply.trim() }); }}><Input aria-label="Reply" placeholder="Write a reply" value={reply} onChange={(e) => setReply(e.target.value)} /><Button type="submit" size="md" loading={rep.isPending}>Reply</Button></form>}</div>}
            </li>))}</ul>)}</div>
    </section>
  );
}
