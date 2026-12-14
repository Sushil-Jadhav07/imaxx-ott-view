"use client";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { CheckCircle2, AlertTriangle, Info } from "lucide-react";
import { cn } from "./cn";

type Tone = "ok" | "bad" | "info";
interface T { id: number; text: string; tone: Tone }
const Ctx = createContext<{ toast: (text: string, tone?: Tone) => void }>({ toast: () => {} });
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<T[]>([]);
  const toast = useCallback((text: string, tone: Tone = "ok") => {
    const id = Date.now() + Math.random();
    setItems((l) => [...l.slice(-3), { id, text, tone }]);
    setTimeout(() => setItems((l) => l.filter((x) => x.id !== id)), 4500);
  }, []);
  const v = useMemo(() => ({ toast }), [toast]);
  return (
    <Ctx.Provider value={v}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-[100] flex flex-col items-center gap-2 px-4">
        {items.map((t) => {
          const Icon = t.tone === "ok" ? CheckCircle2 : t.tone === "bad" ? AlertTriangle : Info;
          return (
            <div key={t.id} role={t.tone === "bad" ? "alert" : "status"} className={cn("pointer-events-auto flex max-w-md items-start gap-2 rounded-lg border bg-surface-2 px-4 py-3 text-sm shadow-pop animate-[imaxx-pop_.18s_ease-out]", t.tone === "bad" ? "border-bad/50" : t.tone === "ok" ? "border-ok/40" : "border-info/40")}>
              <Icon className={cn("mt-0.5 size-4 shrink-0", t.tone === "bad" ? "text-bad" : t.tone === "ok" ? "text-ok" : "text-info")} aria-hidden />{t.text}
            </div>
          );
        })}
      </div>
    </Ctx.Provider>
  );
}
