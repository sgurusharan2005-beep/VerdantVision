/* Verdant Vision service worker — push notifications only (no offline caching, so
   app updates are never served stale).

   push              → show the notification (the API sends { title, body, tag, icon, data })
                       and tell open tabs to refresh their data.
   notificationclick → focus an open Verdant Vision tab (or open one) at data.url. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let p = {};
  try { p = event.data ? event.data.json() : {}; } catch { p = { title: 'Verdant Vision', body: event.data?.text() || '' }; }
  const scope = self.registration.scope;
  const title = p.title || 'Verdant Vision';
  const options = {
    body: p.body || '',
    tag: p.tag,                      // same tag = replace, not stack, if re-sent
    icon: new URL(p.icon || 'icon-192.png', scope).href,
    badge: new URL(p.badge || 'badge-72.png', scope).href,
    data: { ...(p.data || {}), url: new URL((p.data && p.data.url) || './', scope).href },
    renotify: false,
  };
  event.waitUntil((async () => {
    await self.registration.showNotification(title, options);
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    tabs.forEach((c) => c.postMessage({ type: 'vv:push', notificationId: p.data && p.data.notificationId }));
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || self.registration.scope;
  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const mine = tabs.find((c) => c.url.startsWith(self.registration.scope));
    if (mine) {
      await mine.focus();
      mine.postMessage({ type: 'vv:open-notifications' });
      return;
    }
    await self.clients.openWindow(url);
  })());
});
