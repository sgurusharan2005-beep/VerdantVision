/* =====================================================================
   PUSH adapter (notifications on the customer's phone / desktop).  PUSH_DRIVER=none | webpush

   • none    — push disabled; notifications still appear in the app (and live via SSE).
   • webpush — standard Web Push with VAPID keys. Works in Chrome, Edge, Firefox and
               Android browsers, and Safari on iOS 16.4+ once the app is added to the
               Home Screen. No third-party account or cloud lock-in: browsers' own push
               services deliver it (FCM for Chrome, Mozilla autopush, Apple for Safari).

   Interface: enabled, publicKey, send(subscription, payload) → { ok } | { gone } | { error }
     `gone` = the browser unsubscribed (404/410): delete that subscription.
   ===================================================================== */
import config from '../config/index.js';

let driver;
export async function push() {
  if (driver) return driver;
  if (config.PUSH_DRIVER !== 'webpush') {
    driver = { name: 'none', enabled: false, publicKey: null, send: async () => ({ error: 'push disabled' }) };
    return driver;
  }
  const { default: webpush } = await import('web-push');
  webpush.setVapidDetails(config.VAPID_SUBJECT, config.VAPID_PUBLIC_KEY, config.VAPID_PRIVATE_KEY);
  driver = {
    name: 'webpush',
    enabled: true,
    publicKey: config.VAPID_PUBLIC_KEY,
    async send(sub, payload) {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify(payload),
          { TTL: 24 * 3600, urgency: 'normal', timeout: 10000, topic: payload.tag?.slice(0, 32).replace(/[^\w-]/g, '') || undefined }
        );
        return { ok: true };
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) return { gone: true };
        return { error: e.statusCode ? `HTTP ${e.statusCode}` : e.message };
      }
    }
  };
  return driver;
}
