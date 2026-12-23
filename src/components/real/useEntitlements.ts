"use client";
import { useQuery } from "@tanstack/react-query";
import { toEntitlements } from "@/api-client/billing";
import { realApi } from "@/api-client/real";
import { useMe } from "@/lib/client";

/** GET /me/entitlements, shared by Plans, Billing, My Titles and the title page so they always agree. */
export function useEntitlements() {
  const { signedIn } = useMe();
  return useQuery({
    queryKey: ["entitlements"], enabled: signedIn, staleTime: 10_000, refetchOnWindowFocus: true,
    queryFn: async () => toEntitlements(await realApi.entitlements()),
  });
}
