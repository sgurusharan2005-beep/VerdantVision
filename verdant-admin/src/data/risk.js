/* =====================================================================
   RISK ENGINE — explainable fraud & abuse signals (pure, no writes).

   Each signal has a fixed weight and produces human-readable evidence with
   links, so an admin can verify before acting. Score = sum of weights (0–100).
   A case's "signature" (which signals fired) lets a cleared case reopen
   automatically when a NEW signal appears, but not for the same old ones.
   ===================================================================== */
import { DAY, HOUR, inr } from '../lib/format';

export const SIGNALS = {
  cancel_abuse: { label: 'Cancel abuse', sev: 'high', pts: 30, who: 'buyer', desc: 'Buyer self-cancels 40%+ of 3 or more requests. Locks growers’ stock and wastes their time.' },
  burst_new: { label: 'New-account burst', sev: 'medium', pts: 20, who: 'buyer', desc: 'Account under 3 days old with 4+ deal requests.' },
  big_wallet_new: { label: 'Large wallet on new account', sev: 'medium', pts: 20, who: 'buyer', desc: 'More than ₹1,000 in the wallet within 7 days of sign-up. Common with stolen-card top-ups.' },
  shared_phone: { label: 'Shared phone number', sev: 'high', pts: 35, who: 'any', desc: 'Two or more accounts use the same mobile number (ban evasion or referral abuse).' },
  review_ring: { label: 'Possible review ring', sev: 'high', pts: 35, who: 'any', desc: '3+ quick 5★ deals between the same buyer and grower with near-identical review text.' },
  decline_abuse: { label: 'Declines most requests', sev: 'medium', pts: 25, who: 'seller', desc: 'Grower declines 40%+ of 5 or more requests in 30 days (platform norm is about 12%). Often ghost listings or cherry-picking.' },
  off_platform: { label: 'Off-platform payment attempt', sev: 'high', pts: 30, who: 'any', desc: 'Phone number, UPI or "pay direct" in deal chat. Bypasses fees and buyer protection.' },
  review_bomb: { label: 'Review bombing', sev: 'medium', pts: 20, who: 'buyer', desc: '2+ ratings of 1–2★ to different growers within 7 days.' }
};
export const SEV_TONE = { high: 'danger', medium: 'warn', low: 'info' };
const OFFP = /(\b\d{10}\b|\d{5}\s?\d{5}|gpay|g pay|phonepe|paytm|upi|pay (me )?direct|skip the app|outside the app|whatsapp)/i;

export function riskSignals(db, windowDays = 30) {
  const now = Date.now(), from = now - windowDays * DAY;
  const byUser = new Map();
  const add = (uid, key, evidence, refs = []) => {
    if (!byUser.has(uid)) byUser.set(uid, []);
    const list = byUser.get(uid);
    if (!list.some(s => s.key === key)) list.push({ key, ...SIGNALS[key], evidence, refs });
  };
  const U = db.users, D = db.deals;
  const dealsBy = (f) => D.filter(f);

  // Shared phone numbers
  const phones = {};
  U.forEach(u => { if (u.mobile) (phones[u.mobile] ||= []).push(u); });
  Object.values(phones).filter(g => g.length > 1).forEach(g => g.forEach(u => add(u.id, 'shared_phone',
    `+91 ${u.mobile} is also used by ${g.filter(x => x !== u).map(x => x.name).join(', ')}.`, g.filter(x => x !== u).map(x => ({ type: 'user', id: x.id, label: x.name })))));

  U.forEach(u => {
    const age = now - u.createdAt;
    if (u.roles.buyer) {
      const req = dealsBy(d => d.buyerId === u.id && d.createdAt >= from);
      const canc = req.filter(d => d.status === 'cancelled' && d.cancelledBy === 'buyer');
      if (req.length >= 3 && canc.length / req.length >= 0.4) add(u.id, 'cancel_abuse', `${canc.length} of ${req.length} requests self-cancelled in ${windowDays} days.`, canc.slice(0, 4).map(d => ({ type: 'deal', id: d.id, label: d.name })));
      if (age < 3 * DAY && req.length >= 4) add(u.id, 'burst_new', `${req.length} requests within ${Math.max(1, Math.round(age / HOUR))} hours of signing up.`);
      if (age < 7 * DAY && (u.buyerWallet || 0) > 1000) add(u.id, 'big_wallet_new', `${inr(u.buyerWallet)} in wallet, account ${Math.max(1, Math.round(age / DAY))} day(s) old.`);
      const low = D.filter(d => d.buyerId === u.id && d.rated && d.rated <= 2 && (d.receivedAt || d.createdAt) >= now - 7 * DAY);
      if (low.length >= 2 && new Set(low.map(d => d.sellerId)).size >= 2) add(u.id, 'review_bomb', `${low.length} low ratings to ${new Set(low.map(d => d.sellerId)).size} growers in 7 days.`, low.map(d => ({ type: 'deal', id: d.id, label: `${d.rated}★ ${d.name}` })));
    }
    if (u.roles.seller) {
      const rec = dealsBy(d => d.sellerId === u.id && d.createdAt >= from && d.status !== 'pending');
      const dec = rec.filter(d => d.status === 'rejected');
      if (rec.length >= 5 && dec.length / rec.length >= 0.4) add(u.id, 'decline_abuse', `Declined ${dec.length} of ${rec.length} requests in ${windowDays} days.`, dec.slice(0, 4).map(d => ({ type: 'deal', id: d.id, label: d.name })));
    }
  });

  // Review rings: same pair, 3+ fast 5★ deals with repetitive text.
  const pairs = {};
  D.filter(d => d.rated === 5 && d.receivedAt && d.receivedAt - d.createdAt < 2 * HOUR).forEach(d => { (pairs[`${d.buyerId}|${d.sellerId}`] ||= []).push(d); });
  Object.values(pairs).filter(g => g.length >= 3).forEach(g => {
    const texts = new Set(g.map(d => (d.review || '').toLowerCase().replace(/\W/g, '')));
    if (texts.size > Math.ceil(g.length / 2)) return;
    const b = U.find(x => x.id === g[0].buyerId), s = U.find(x => x.id === g[0].sellerId);
    const ev = `${g.length} five-star deals between ${b?.name} and ${s?.name}, each completed in under 2 hours, ${texts.size === 1 ? 'identical' : 'near-identical'} review text.`;
    const refs = g.slice(0, 4).map(d => ({ type: 'deal', id: d.id, label: d.name }));
    add(g[0].buyerId, 'review_ring', ev, [{ type: 'user', id: g[0].sellerId, label: s?.name }, ...refs]);
    add(g[0].sellerId, 'review_ring', ev, [{ type: 'user', id: g[0].buyerId, label: b?.name }, ...refs]);
  });

  // Off-platform contact in chats or reviews.
  D.forEach(d => {
    d.messages?.forEach(m => { if (OFFP.test(m.text)) add(m.from, 'off_platform', `In deal chat: “${m.text}”`, [{ type: 'deal', id: d.id, label: d.name }]); });
  });

  return byUser;
}

export const signature = sigs => sigs.map(s => s.key).sort().join(',');

/** One case per flagged user, merged with its stored review status. */
export function riskCases(db) {
  const sig = riskSignals(db);
  const stored = db.riskCases || {};
  return [...sig.entries()].map(([userId, signals]) => {
    const u = db.users.find(x => x.id === userId);
    if (!u) return null;
    const score = Math.min(100, signals.reduce((a, s) => a + s.pts, 0));
    const st = stored[userId];
    const sigKey = signature(signals);
    // A decision only sticks while the same signals are present; a new signal reopens the case.
    const status = u.status === 'blocked' ? 'actioned' : st && st.signature === sigKey ? st.status : st && st.status !== 'open' ? 'reopened' : 'open';
    return { userId, u, signals, score, level: score >= 50 ? 'high' : score >= 25 ? 'medium' : 'low', status, decision: st || null, sigKey };
  }).filter(Boolean).sort((a, b) => b.score - a.score);
}
export const CASE_STATUS = {
  open: { label: 'Open', tone: 'danger' }, reopened: { label: 'Reopened', tone: 'danger' }, watch: { label: 'Watching', tone: 'warn' },
  cleared: { label: 'Cleared', tone: 'ok' }, actioned: { label: 'Suspended', tone: 'muted' }
};
