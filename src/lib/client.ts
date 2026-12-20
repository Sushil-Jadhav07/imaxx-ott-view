"use client";
import { ApiClientError, createViewerApi, type MeResponse } from "@/api-client";
import { useQuery } from "@tanstack/react-query";

export const api = createViewerApi();

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
export const errCode = (e: unknown) => (e instanceof ApiClientError ? e.code : undefined);

export function useMe() {
  const q = useQuery({ queryKey: ["me"], queryFn: api.getMe, staleTime: 10_000 });
  const me = q.data?.signedIn ? (q.data as Extract<MeResponse, { signedIn: true }>) : undefined;
  const profile = me?.profiles.find((p) => p.id === me.activeProfileId);
  return { ...q, me, profile, loading: q.isLoading, signedIn: !!me };
}

/** Whether opening this profile must ask for a PIN first. */
export function needsPin(me: Extract<MeResponse, { signedIn: true }>, p: { id: string; pinLocked: boolean }) {
  // Real API: `requiresPin` says so (an unlocked profile stays open on this device for 12 hours).
  if (me.real) return !!me.real.profiles.find((x) => x.id === p.id)?.requiresPin;
  return p.pinLocked && p.id !== me.activeProfileId;
}

export const money = (n: number) => `₹${n.toLocaleString("en-IN")}`;
export const mins = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`);
export const ageText = (a: number) => (a === 0 ? "U" : `${a}+`);
export const fmtDate = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "");
export const fmtDateTime = (iso?: string) => (iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");
export function timeLeft(ms: number) {
  if (ms <= 0) return "ended";
  const h = Math.floor(ms / 36e5), m = Math.floor((ms % 36e5) / 6e4);
  return h > 0 ? `${h}h ${m}m left` : `${m}m ${Math.floor((ms % 6e4) / 1000)}s left`;
}

/** Simulated network for the demo (a browser cannot read real Wi-Fi vs mobile). Device-local, so localStorage is fine. */
export const getNetwork = (): "wifi" | "cellular" => (typeof window !== "undefined" && window.localStorage.getItem("imaxx.net") === "cellular" ? "cellular" : "wifi");
export const setNetwork = (n: "wifi" | "cellular") => window.localStorage.setItem("imaxx.net", n);
