// Runs in the background for members and the installed app. It does two things:
// shows a screen when there is no connection, and shows notifications.
//
// It must never save pages or chapter data: phones get lent, lost and shared,
// and nothing private may be left on one after a log out. So it has no cache,
// and the offline screen is written out below.

const OFFLINE_PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0b3038">
<title>No connection | GreekDash</title>
<style>
  body { margin: 0; min-height: 100vh; min-height: 100dvh; display: flex; flex-direction: column;
    align-items: center; justify-content: center; gap: 24px; padding: 32px; box-sizing: border-box;
    background: #f3f7f8; color: #0b3038; font: 17px/1.5 system-ui, Arial, sans-serif; text-align: center; }
  h1 { margin: 0 0 8px; font-size: 28px; line-height: 1.15; letter-spacing: -0.02em; }
  p { margin: 0; max-width: 34ch; color: #486066; }
  button { min-height: 48px; padding: 0 24px; border: 0; border-radius: 4px; background: #0b3038;
    color: #fff; font: inherit; font-weight: 700; }
  button:focus-visible { outline: 3px solid #0b3038; outline-offset: 3px; }
</style>
</head>
<body>
<svg aria-hidden="true" width="64" height="64" viewBox="0 0 64 64">
  <path fill="#0b3038" d="M4 12H20V24A12 12 0 0 0 32 36H40V60H4Z"/>
  <path fill="#f4732a" d="M24 4H60V52H44V32H32A8 8 0 0 1 24 24Z"/>
</svg>
<main>
  <h1>You're offline</h1>
  <p>GreekDash needs a connection to show your chapter. This page will reload when you're back online.</p>
</main>
<button type="button">Try again</button>
<script>
  const reload = () => location.reload();
  document.querySelector("button").addEventListener("click", reload);
  addEventListener("online", reload);
</script>
</body>
</html>`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  // Only whole pages. Everything else goes straight to the network.
  if (event.request.mode !== "navigate" || event.request.method !== "GET") return;
  event.respondWith(
    fetch(event.request).catch(
      () =>
        new Response(OFFLINE_PAGE, {
          status: 503,
          headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
        })
    )
  );
});

self.addEventListener("push", (event) => {
  let notice = {};
  try {
    notice = event.data.json();
  } catch {
    // Phones require something to be shown for every message
  }
  event.waitUntil(
    self.registration.showNotification(notice.title || "GreekDash", {
      body: notice.body || "Open GreekDash to see what's new.",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-monochrome-512.png",
      data: { path: notice.path || "/login" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  let url = new URL(event.notification.data.path, self.location.origin);
  if (url.origin !== self.location.origin) url = new URL("/login", self.location.origin);
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window" });
      // Don't move a window someone may be typing in
      const open = windows.find((client) => client.url === url.href);
      return open ? open.focus() : self.clients.openWindow(url.href);
    })()
  );
});
