import type { Notification, User } from "../../contracts";
import { store } from "./store";
import { newId, nowIso } from "./util";

/** In-app notification. Channel "whatsapp" rows are SIMULATED, nothing is sent to WhatsApp. */
export function notify(userId: string, kind: Notification["kind"], title: string, body: string, opts: { channel?: "in_app" | "whatsapp"; simulated?: boolean } = {}) {
  const user = store.get<User>("users", userId);
  if (opts.channel === "whatsapp" && !user?.notifications.whatsapp) return;
  const n: Notification = { id: newId("n"), userId, kind, title, body, createdAt: nowIso(), read: false, simulated: !!opts.simulated || opts.channel === "whatsapp", channel: opts.channel ?? "in_app" };
  store.put("notifications", n);
  return n;
}
