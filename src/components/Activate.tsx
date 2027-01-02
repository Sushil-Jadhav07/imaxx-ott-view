"use client";
import { useMutation } from "@tanstack/react-query";
import { Tv } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button, Field, Input, Notice } from "@/ui";
import { api, errCode, errMsg } from "@/lib/client";
import { REAL_AUTH } from "@/lib/flags";
import { RequireAuth } from "./Guard";

const TV_ERRORS: Record<string, string> = {
  TV_CODE_INVALID: "That code is not valid or has expired. Check the code on the TV.",
  TV_CODE_ALREADY_USED: "That code was already used. Get a new code on the TV.",
};

export function Activate() { return <RequireAuth><Inner /></RequireAuth>; }
function Inner() {
  const sp = useSearchParams();
  const [code, setCode] = useState((sp.get("code") ?? "").toUpperCase());
  const m = useMutation({ mutationFn: () => api.tvActivate(code) });
  return (
    <div className="mx-auto grid max-w-md gap-4 px-4 pb-12 pt-20">
      <Tv className="size-10 text-muted" aria-hidden /><h1 className="text-[32px] font-bold leading-tight tracking-[-1px]">Activate your TV</h1>
      <p className="text-muted">Enter the code shown on your TV. You can also scan the QR code on the TV screen.</p>
      {m.isSuccess ? <Notice tone="ok" title="TV approved">{m.data.message}</Notice> : (
        <form onSubmit={(e) => { e.preventDefault(); m.mutate(); }} className="grid gap-3">
          <Field label="TV code" error={m.error ? TV_ERRORS[errCode(m.error) ?? ""] ?? errMsg(m.error) : undefined}>{(p) => <Input {...p} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder={REAL_AUTH ? "K7QM-3XPA" : "123-456"} autoFocus autoComplete="off" className="text-center font-display text-3xl tracking-widest" />}</Field>
          <Button type="submit" size="lg" loading={m.isPending} disabled={code.length < 3}>Activate TV</Button></form>)}
    </div>
  );
}
