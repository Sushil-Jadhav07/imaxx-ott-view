/* Background notifications for IMAXX TV (Firebase Cloud Messaging).
 * A worker cannot read process.env, so the page registers it as /firebase-messaging-sw.js?apiKey=...&projectId=...
 * and the Firebase settings are read from that address below. Keep the SDK version in step with the "firebase" package. */
importScripts("https://www.gstatic.com/firebasejs/13.5.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging-compat.js");

const q = new URL(self.location.href).searchParams;
const config = { apiKey: q.get("apiKey"), projectId: q.get("projectId"), messagingSenderId: q.get("messagingSenderId"), appId: q.get("appId"), authDomain: q.get("authDomain") };

const DEFAULT_URL = "/account/notifications";

/** Only places on this site are opened; anything else (another site, a script link) falls back to the notifications page. */
function target(data) {
  const d = data || {};
  const raw = d.url || (d.FCM_MSG && d.FCM_MSG.data && d.FCM_MSG.data.url) || (d.FCM_MSG && d.FCM_MSG.fcmOptions && d.FCM_MSG.fcmOptions.link) || DEFAULT_URL;
  try { const u = new URL(raw, self.location.origin); return u.origin === self.location.origin ? u.href : new URL(DEFAULT_URL, self.location.origin).href; }
  catch (e) { return new URL(DEFAULT_URL, self.location.origin).href; }
}

// Registered before Firebase's own click handler, and stops it, so a click opens exactly one place.
self.addEventListener("notificationclick", function (event) {
  event.stopImmediatePropagation();
  event.notification.close();
  const url = target(event.notification.data);
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
    for (const c of list) {
      if (new URL(c.url).origin === self.location.origin && "focus" in c) return c.focus().then(function (f) { return "navigate" in f ? f.navigate(url) : f; });
    }
    return self.clients.openWindow(url);
  }));
});

// The browser dropped the subscription: tell open pages so they can send the new token to the API.
self.addEventListener("pushsubscriptionchange", function () {
  self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
    list.forEach(function (c) { c.postMessage({ type: "imaxx-push-resubscribe" }); });
  });
});

if (config.apiKey && config.projectId && config.messagingSenderId && config.appId) {
  firebase.initializeApp(config);
  const messaging = firebase.messaging();
  // A message with a "notification" part is shown by Firebase itself (title and body from the payload), and only when no
  // IMAXX tab is open (an open tab gets it as a toast instead). A data-only message is shown here from data.title / data.body.
  messaging.onBackgroundMessage(function (payload) {
    if (payload.notification) return;
    const d = payload.data || {};
    if (!d.title && !d.body) return;
    return self.registration.showNotification(d.title || "IMAXX TV", { body: d.body || "", data: d, icon: "/icon.png" });
  });
}
