/* =====================================================================
   PAYMENTS adapter (wallet top-ups).  PAYMENT_DRIVER=demo | razorpay

   Flow (same for every provider):
     1. createOrder(amount)          → client opens the provider checkout with the order
     2. client posts the provider's result to /v1/wallet/topups/:id/confirm
        (and/or the provider calls our webhook)
     3. verify…() proves the payment is genuine → wallet credited ONCE
        (payments.provider_payment_id is UNIQUE, so retries and webhook+confirm races are safe)

   • demo     — no money moves; any confirm succeeds. Refused in production by config.
   • razorpay — Orders API + HMAC-SHA256 signature checks (checkout and webhook).
   ===================================================================== */
import config from '../config/index.js';
import { hmac, safeEqual, randomToken } from '../lib/util.js';

const drivers = {
  demo: {
    name: 'demo',
    publicKey: null,
    async createOrder({ amount }) { return { orderId: `demo_order_${randomToken(9)}`, amount, currency: 'INR' }; },
    verifyCheckout({ orderId, paymentId }) {
      return { ok: true, paymentId: paymentId || `demo_pay_${orderId}` };
    },
    verifyWebhook() { return null; }
  },
  razorpay: {
    name: 'razorpay',
    get publicKey() { return config.RAZORPAY_KEY_ID; },
    async createOrder({ amount, receipt }) {
      const auth = Buffer.from(`${config.RAZORPAY_KEY_ID}:${config.RAZORPAY_KEY_SECRET}`).toString('base64');
      const res = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST', signal: AbortSignal.timeout(10000),
        headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: Math.round(amount * 100), currency: 'INR', receipt })
      });
      if (!res.ok) throw new Error(`Razorpay order failed (${res.status})`);
      const o = await res.json();
      return { orderId: o.id, amount, currency: o.currency };
    },
    // https://razorpay.com/docs/payments/server-integration/nodejs/payment-gateway/build-integration/#verify-payment-signature
    verifyCheckout({ orderId, paymentId, signature }) {
      if (!paymentId || !signature) return { ok: false };
      return { ok: safeEqual(hmac(config.RAZORPAY_KEY_SECRET, `${orderId}|${paymentId}`), signature), paymentId };
    },
    /** Returns { orderId, paymentId, paid } for a genuine webhook, or null. `raw` must be the exact request body bytes. */
    verifyWebhook(raw, signature) {
      if (!signature || !safeEqual(hmac(config.RAZORPAY_WEBHOOK_SECRET, raw), signature)) return null;
      const ev = JSON.parse(raw.toString('utf8'));
      const p = ev?.payload?.payment?.entity;
      if (!p) return { ignored: true };
      return { orderId: p.order_id, paymentId: p.id, paid: ev.event === 'payment.captured' || ev.event === 'order.paid', failed: ev.event === 'payment.failed' };
    }
  }
};

export const payments = () => drivers[config.PAYMENT_DRIVER];
export const paymentDriver = name => drivers[name];
