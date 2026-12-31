"use client";
import { Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { GOOGLE_CLIENT_ID } from "@/lib/flags";

const SRC = "https://accounts.google.com/gsi/client";
let loading: Promise<void> | undefined;
const loadScript = () => (loading ??= new Promise<void>((resolve, reject) => {
  const s = document.createElement("script");
  s.src = SRC; s.async = true; s.onload = () => resolve();
  s.onerror = () => { loading = undefined; s.remove(); reject(new Error("load failed")); };
  document.head.appendChild(s);
}));

/** Google's own "G", in its brand colours (required by Google's branding rules, so it is not recoloured). */
function GoogleG({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.9 2.4 30.4 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
      <path fill="#FBBC05" d="M10.5 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
    </svg>
  );
}

/**
 * "Continue with Google" in the site's own button style. Google only gives out a sign-in token through its own button, so the
 * real Google button is drawn invisibly over ours and takes the click. Shown only when a client id is configured.
 */
export function GoogleButton({ onToken }: { onToken: (idToken: string) => void | Promise<void> }) {
  const box = useRef<HTMLDivElement>(null);
  const handler = useRef(onToken);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [busy, setBusy] = useState(false);
  useEffect(() => { handler.current = onToken; }, [onToken]);
  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    let gone = false;
    loadScript().then(() => {
      const gsi = (window as any).google?.accounts?.id;
      if (gone || !box.current || !gsi) { if (!gone) setState("failed"); return; }
      gsi.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: async (r: { credential?: string }) => {
          if (!r.credential) return;
          setBusy(true);
          try { await handler.current(r.credential); } finally { if (!gone) setBusy(false); }
        },
      });
      // Google's button is at most 400 wide and 40 high: draw it at that size, then stretch it over our wider, taller button.
      const cw = box.current.clientWidth || 320, w = Math.min(400, Math.max(200, cw));
      gsi.renderButton(box.current, { theme: "filled_black", size: "large", text: "continue_with", width: w });
      box.current.style.transform = `scale(${cw / w}, 1.2)`;
      setState("ready");
    }).catch(() => { if (!gone) setState("failed"); });
    return () => { gone = true; };
  }, []);
  if (!GOOGLE_CLIENT_ID) return null;
  return (
    <div className="grid gap-4" data-testid="google-signin">
      <div className="flex items-center gap-3 text-xs uppercase tracking-wider text-dim"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>
      {state === "failed" ? (
        <p role="status" className="text-center text-sm text-muted">Google sign-in could not load. Use an email code or your password.</p>
      ) : (
        <div className="group relative h-12 w-full">
          <span aria-hidden={state === "ready"} className={`pointer-events-none flex size-full items-center justify-center gap-3 rounded-md border border-line bg-surface-3 text-base font-semibold text-text transition-colors ${state === "ready" && !busy ? "group-hover:bg-[#33291f]" : ""} ${state === "loading" ? "opacity-60" : ""}`}>
            {state === "loading" || busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <GoogleG />}
            {busy ? "Signing you in…" : "Continue with Google"}
          </span>
          {/* Google's real button, invisible and stretched to the same height, takes the click. */}
          <div className={`absolute inset-0 overflow-hidden rounded-md opacity-[0.001] ${state === "ready" && !busy ? "" : "pointer-events-none"}`}>
            <div ref={box} className="origin-top-left" aria-label="Continue with Google" />
          </div>
        </div>
      )}
    </div>
  );
}
