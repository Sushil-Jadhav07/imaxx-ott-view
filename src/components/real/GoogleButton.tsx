"use client";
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

/** Google Identity Services button. Rendered only when a client id is configured. */
export function GoogleButton({ onToken }: { onToken: (idToken: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const handler = useRef(onToken);
  const [failed, setFailed] = useState(false);
  useEffect(() => { handler.current = onToken; }, [onToken]);
  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    let gone = false;
    loadScript().then(() => {
      const gsi = (window as any).google?.accounts?.id;
      if (gone || !box.current || !gsi) return;
      gsi.initialize({ client_id: GOOGLE_CLIENT_ID, callback: (r: { credential?: string }) => { if (r.credential) handler.current(r.credential); } });
      gsi.renderButton(box.current, { theme: "filled_black", size: "large", text: "continue_with", width: Math.min(400, box.current.clientWidth || 320) });
    }).catch(() => { if (!gone) setFailed(true); });
    return () => { gone = true; };
  }, []);
  if (!GOOGLE_CLIENT_ID) return null;
  return (
    <>
      <div className="flex items-center gap-3 text-xs text-dim"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>
      {failed ? <p role="status" className="text-center text-sm text-muted">Google sign-in could not load. Use email code or password.</p> : <div ref={box} className="flex min-h-11 justify-center" />}
    </>
  );
}
