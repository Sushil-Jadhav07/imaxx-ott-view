"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ToastProvider } from "@/ui";
import { useState, type ReactNode } from "react";
import { AppGate } from "./real/AppGate";

export function Providers({ children }: { children: ReactNode }) {
  const [qc] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true, staleTime: 15_000 } } }));
  return <QueryClientProvider client={qc}><ToastProvider><AppGate>{children}</AppGate></ToastProvider></QueryClientProvider>;
}
