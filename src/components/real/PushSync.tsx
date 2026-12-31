"use client";
/**
 * Keeps web push working in the background of the site, once a signed-in person has it on for this browser:
 *   - silently sends a fresh Firebase token to the API after sign-in (never asks for permission, never when the person switched it off),
 *   - shows a message that arrives while the site is open as a toast, and refreshes the bell and the notifications list.
 * Renders nothing, and does nothing at all unless the NEXT_PUBLIC_FIREBASE_* settings are present.
 */
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useToast } from "@/ui";
import { useMe } from "@/lib/client";
import { PUSH_CONFIG } from "@/lib/flags";
import { enablePush, isTurnedOff, listenForeground, onResubscribe, pushPermission, PUSH_CHANGED } from "@/lib/push";

export function PushSync() { return PUSH_CONFIG ? <Inner /> : null; }

function Inner() {
  const { me, signedIn } = useMe();
  const { toast } = useToast(); const qc = useQueryClient();
  const userId = me?.user.id; const profileId = me?.activeProfileId;
  const [tick, setTick] = useState(0); // bumped when the switch in Settings changes, so this re-checks
  const toastRef = useRef(toast); useEffect(() => { toastRef.current = toast; }, [toast]);

  useEffect(() => { const h = () => setTick((n) => n + 1); window.addEventListener(PUSH_CHANGED, h); return () => window.removeEventListener(PUSH_CHANGED, h); }, []);

  useEffect(() => {
    if (!signedIn || !userId || pushPermission() !== "granted" || isTurnedOff(userId)) return;
    let gone = false; let stop = () => {};
    const refresh = () => { void enablePush({ userId, profileId, ask: false }); };
    refresh(); // silent: a new token goes to the API after sign-in
    const offResub = onResubscribe(refresh); // and again when Firebase hands out a new one
    void listenForeground((m) => {
      toastRef.current(m.body ? `${m.title}: ${m.body}` : m.title);
      void qc.invalidateQueries({ queryKey: ["notifications"] }); // the bell and the list; the browser shows no second popup
    }).then((s) => { if (gone) s(); else stop = s; });
    return () => { gone = true; stop(); offResub(); };
  }, [signedIn, userId, profileId, tick, qc]);

  return null;
}
