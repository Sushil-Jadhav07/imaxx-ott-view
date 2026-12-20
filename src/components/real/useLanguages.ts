"use client";
import { useQuery } from "@tanstack/react-query";
import { realApi } from "@/api-client/real";

/** Language names come from GET /languages; accounts and profiles store the ISO code. */
export function useLanguages(current?: string) {
  const q = useQuery({ queryKey: ["languages"], queryFn: realApi.languages, staleTime: 5 * 60_000 });
  const options = (q.data ?? []).map((l) => ({ value: l.code, label: l.nativeName && l.nativeName !== l.name ? `${l.name} (${l.nativeName})` : l.name }));
  // Keep the saved code selectable even if the list is still loading, failed, or no longer has it.
  if (current && !options.some((o) => o.value === current)) options.unshift({ value: current, label: current });
  return { options, error: q.error };
}
