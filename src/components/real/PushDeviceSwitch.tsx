"use client";
/** Settings → Notifications: "Turn on notifications on this device". Hidden entirely when the Firebase settings are missing. */
import { useEffect, useState } from "react";
import { Notice, Switch, useToast } from "@/ui";
import { errMsg, useMe } from "@/lib/client";
import { PUSH_CONFIG } from "@/lib/flags";
import { disablePush, enablePush, isRegistered, isTurnedOff, pushPermission, PUSH_CHANGED, type PushPermission } from "@/lib/push";

export const PUSH_TEXT = {
  unsupported: "This browser can't receive notifications.",
  blocked: "Notifications are blocked for this site. Click the lock icon next to the address, set Notifications to Allow, then come back and turn this on.",
  dismissed: "Permission was not given, so notifications stay off on this device.",
  serverOff: "Notifications are not set up on the server yet.",
} as const;

export function PushDeviceSwitch() { return PUSH_CONFIG ? <Inner /> : null; }

function Inner() {
  const { me } = useMe(); const { toast } = useToast();
  const userId = me?.user.id ?? ""; const profileId = me?.activeProfileId;
  const [perm, setPerm] = useState<PushPermission | null>(null); // unknown until the browser is asked (after the page is shown)
  const [on, setOn] = useState(false); const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string>(""); const [error, setError] = useState("");

  // On only when the browser allows it, the person did not switch it off, and the API really has this browser's token. Follows the silent refresh too.
  useEffect(() => {
    const read = () => { const p = pushPermission(); setPerm(p); setOn(p === "granted" && !!userId && !isTurnedOff(userId) && isRegistered(userId)); };
    read(); window.addEventListener(PUSH_CHANGED, read); return () => window.removeEventListener(PUSH_CHANGED, read);
  }, [userId]);
  if (perm === null) return null;

  const change = async (next: boolean) => {
    setBusy(true); setError(""); setNote("");
    try {
      if (next) {
        const r = await enablePush({ userId, profileId, ask: true });
        setPerm(pushPermission());
        if (r.status === "on") { setOn(true); if (r.pushConfigured) toast("Notifications are on for this device."); else setNote(PUSH_TEXT.serverOff); }
        else if (r.status === "blocked") { setOn(false); setPerm("denied"); }
        else if (r.status === "dismissed") { setOn(false); setNote(PUSH_TEXT.dismissed); }
        else if (r.status === "unsupported") { setOn(false); setPerm("unsupported"); }
        else { setOn(false); setError(r.message); }
      } else {
        await disablePush({ userId, profileId });
        setOn(false); toast("Notifications are off on this device.");
      }
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  };

  const unsupported = perm === "unsupported"; const blocked = perm === "denied";
  return (
    <div className="grid gap-2 border-t border-line-soft pt-4" data-testid="push-device">
      <Switch checked={on && !blocked && !unsupported} disabled={busy || unsupported || blocked || !userId} onChange={change}
        label="Turn on notifications on this device" description="Alerts from IMAXX TV in this browser, even when the site is closed." />
      {unsupported && <p className="text-xs text-muted" data-testid="push-note">{PUSH_TEXT.unsupported}</p>}
      {blocked && <p className="text-xs text-muted" data-testid="push-note">{PUSH_TEXT.blocked}</p>}
      {note && <p className="text-xs text-muted" data-testid="push-note">{note}</p>}
      {error && <Notice tone="bad">{error}</Notice>}
    </div>
  );
}
