/**
 * Service Worker for Firebase Cloud Messaging (FCM) Web Push notifications.
 * Uses standard Web Push API events so zero Firebase config keys are hardcoded
 * inside static public assets.
 */

self.addEventListener("push", (event) => {
  if (!event.data) return;

  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { notification: { title: "Lost & Found Detective", body: event.data.text() } };
  }

  const notification = payload.notification || {};
  const data = payload.data || {};
  const title = notification.title || "Lost & Found Detective";
  const options = {
    body: notification.body || "You have a new match or recovery update.",
    icon: "/favicon.ico",
    badge: "/favicon.ico",
    data: {
      linkUrl: data.linkUrl || "/dashboard#notifications",
      matchId: data.matchId || null,
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification.data && event.notification.data.linkUrl) ||
    "/dashboard#notifications";

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ("focus" in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
