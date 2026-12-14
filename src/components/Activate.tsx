"use client";
import { useMutation } from "@tanstack/react-query";
import { Tv } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button, Field, Input, Notice } from "@/ui";
import { api, errMsg } from "@/lib/client";
import { RequireAuth } from "./Guard";

export function Activate() { return <RequireAuth><Inner /></RequireAuth>; }
function Inner() {
  const sp = useSearchParams();
  const [code, setCode] = useState((sp.get("code") ?? "").toUpperCase());
  const m = useMutation({ mutationFn: () => api.tvActivate(code) });
  return (
    <div className="mx-auto grid max-w-md gap-4 px-4 py-12">
      <Tv className="size-10 text-amber" aria-hidden /><h1 className="font-display text-5xl">Activate your TV</h1>
      <p className="text-muted">Enter the code shown on your TV. You can also scan the QR code on the TV screen.</p>
      {m.isSuccess ? <Notice tone="ok" title="TV approved">{m.data.message}</Notice> : (
        <form onSubmit={(e) => { e.preventDefault(); m.mutate(); }} className="grid gap-3">
          <Field label="TV code" error={m.error ? errMsg(m.error) : undefined}>{(p) => <Input {...p} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="123-456" autoFocus autoComplete="off" className="text-center font-display text-3xl tracking-widest" />}</Field>
          <Button type="submit" size="lg" loading={m.isPending} disabled={code.length < 3}>Activate TV</Button></form>)}
    </div>
  );
}
