/* =====================================================================
   AUTOMATIONS — "when <audience condition> then <send message>" rules.
   Pure evaluation lives here; sending happens in automationService.
   Safety rails: per-user cooldown per rule, per-run cap, quiet hours,
   suspended users skipped, and a dry-run preview before anything is sent.
   ===================================================================== */
import { DAY } from '../lib/format';
import { segmentAll, profiles } from './insights';
import { productVisible } from './selectors';

const verifiedSellers = db => db.users.filter(u => u.roles.seller && u.verification === 'verified');

export const TRIGGERS = {
  'seg:atrisk': { group: 'Buyers', label: 'Buyer becomes “At risk”', desc: 'Repeat buyer with no order for 30–60 days', template: 'winback', audience: db => segmentAll(db).buyers.atrisk },
  'seg:promising': { group: 'Buyers', label: 'Buyer completes a first order', desc: 'Exactly one completed order in the last 30 days', template: 'secondOrder', audience: db => segmentAll(db).buyers.promising },
  'seg:new': { group: 'Buyers', label: 'New sign-up hasn’t ordered', desc: 'Joined in the last 14 days, no order yet', template: 'welcome', audience: db => segmentAll(db).buyers.new },
  'seg:never': { group: 'Buyers', label: 'Buyer never purchased', desc: 'Joined 14+ days ago, never completed an order', template: 'firstOrder', audience: db => segmentAll(db).buyers.never },
  buyer_low_wallet: { group: 'Buyers', label: 'Returning buyer can’t afford a request', desc: 'Has ordered before, wallet below the minimum + deal fee', template: 'topUp',
    audience: db => { const P = profiles(db), S = db.settings; return db.users.filter(u => u.roles.buyer && P.get(u.id).orders > 0 && (u.buyerWallet || 0) < S.BUYER_MIN + S.DEAL_FEE); } },
  seller_low_wallet: { group: 'Growers', label: 'Grower wallet below minimum', desc: 'Verified grower who can’t accept new requests', template: 'sellerFix',
    audience: db => verifiedSellers(db).filter(u => (u.sellerWallet || 0) < db.settings.SELLER_MIN) },
  seller_no_stock: { group: 'Growers', label: 'Grower has nothing in stock', desc: 'Verified grower with no listing buyers can request', template: 'sellerDemand',
    audience: db => verifiedSellers(db).filter(u => !db.products.some(p => p.sellerId === u.id && productVisible(p))) },
  seller_onboarding: { group: 'Growers', label: 'Grower stuck in onboarding', desc: 'Not verified 24h+ after sign-up (photos declined or never uploaded)', template: 'sellerOnboard',
    audience: db => db.users.filter(u => u.roles.seller && ['none', 'declined'].includes(u.verification) && Date.now() - u.createdAt > DAY) }
};

export const DEFAULT_AUTOMATIONS = [
  { id: 'auto_winback', name: 'Win back at-risk buyers', trigger: 'seg:atrisk', cooldownDays: 14 },
  { id: 'auto_second', name: 'Nudge the second order', trigger: 'seg:promising', cooldownDays: 10 },
  { id: 'auto_topup', name: 'Top-up reminder for returning buyers', trigger: 'buyer_low_wallet', cooldownDays: 7 },
  { id: 'auto_lowwallet', name: 'Unblock growers with low wallet', trigger: 'seller_low_wallet', cooldownDays: 7 },
  { id: 'auto_onboard', name: 'Help growers finish verification', trigger: 'seller_onboarding', cooldownDays: 5 }
].map(r => ({ ...r, enabled: false, template: TRIGGERS[r.trigger].template, title: null, body: null, icon: null, runs: [], createdBy: 'system', createdAt: Date.now() }));

export const AUTO_INTERVAL_MIN = 10;
export const inQuietHours = (cfg, d = new Date()) => cfg.quietHours && (d.getHours() >= 21 || d.getHours() < 7);

/** Who matches now, and who is still in this rule's cooldown window. */
export function evaluate(db, rule) {
  const t = TRIGGERS[rule.trigger];
  if (!t) return { matched: [], eligible: [], cooling: [] };
  const hits = db.automationHits?.[rule.id] || {}, cd = (rule.cooldownDays || 0) * DAY, now = Date.now();
  const matched = t.audience(db).filter(u => u.status !== 'blocked');
  const cooling = matched.filter(u => hits[u.id] && now - hits[u.id] < cd);
  return { matched, cooling, eligible: matched.filter(u => !cooling.includes(u)) };
}
export const isDue = db => {
  const last = db.automationState?.lastAutoRun || 0;
  return (db.automations || []).some(r => r.enabled) && Date.now() - last >= AUTO_INTERVAL_MIN * 60e3;
};
