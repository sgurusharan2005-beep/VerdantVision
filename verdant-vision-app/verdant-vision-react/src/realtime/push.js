/* Web Push on this device.

   • registerServiceWorker() — at startup; the worker (public/sw.js) shows pushes even when
     the app is closed, and focuses/opens the app when one is tapped.
   • enablePush()            — from a button tap (browsers require a user gesture to ask):
                               permission → subscribe with the server's VAPID key → save on server.
   • syncPush()              — after sign-in / on load: if permission was already granted,
                               make sure the server has this device for the current account.
   • forgetPushDevice()      — on sign-out: stop pushing this account's alerts to this device.

   iPhone/iPad: Safari supports Web Push only for apps added to the Home Screen (iOS 16.4+). */
import { api } from '../api/client';

export const pushSupported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export const pushPermission = () => (pushSupported() ? Notification.permission : 'unsupported');

/** iOS Safari outside an installed Home Screen app: push needs "Add to Home Screen" first. */
export const needsHomeScreenInstall = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.matchMedia?.('(display-mode: standalone)').matches && !navigator.standalone;

let registration = null;
export async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return null;
  try {
    registration = await navigator.serviceWorker.register(new URL('sw.js', document.baseURI), { scope: './' });
    return registration;
  } catch (e) {
    console.warn('Service worker registration failed', e);
    return null;
  }
}

const b64ToBytes = (b64) => {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

async function currentSubscription(create) {
  const reg = registration || (await navigator.serviceWorker.ready);
  let sub = await reg.pushManager.getSubscription();
  if (!sub && create) {
    const cfg = await api.pushConfig();
    if (!cfg?.enabled || !cfg.publicKey) throw new Error('Push notifications are not enabled on the server yet.');
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(cfg.publicKey) });
  }
  return sub;
}

const toBody = (sub) => {
  const j = sub.toJSON();
  return { endpoint: j.endpoint, keys: { p256dh: j.keys.p256dh, auth: j.keys.auth } };
};

/** Ask permission (must run inside a click handler) and register this device. */
export async function enablePush() {
  if (!pushSupported()) throw new Error(needsHomeScreenInstall()
    ? 'On iPhone, add Verdant Vision to your Home Screen first (Share → Add to Home Screen), then enable alerts there.'
    : 'This browser does not support push notifications.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error(perm === 'denied'
    ? 'Notifications are blocked. Allow them for this site in your browser settings.'
    : 'Notifications were not enabled.');
  const sub = await currentSubscription(true);
  await api.pushSubscribe(toBody(sub));
  return true;
}

/** Re-register silently when permission already exists (new login, new key, cleared server row). */
export async function syncPush() {
  if (!pushSupported() || Notification.permission !== 'granted') return false;
  try {
    const sub = await currentSubscription(true);
    await api.pushSubscribe(toBody(sub));
    return true;
  } catch {
    return false;
  }
}

/** Sign-out: the next person using this browser must not get this account's alerts. */
export async function forgetPushDevice() {
  if (!pushSupported()) return;
  try {
    const sub = await currentSubscription(false);
    if (sub) await api.pushUnsubscribe(sub.endpoint);
  } catch { /* offline: the server drops dead endpoints on its own */ }
}
