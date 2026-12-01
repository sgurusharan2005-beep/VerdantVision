/* Pure, derived views of the database. No writes here. */
import { round2, sum, median, HOUR, DAY } from '../lib/format';

export const byId = (arr, id) => arr.find(x => x.id === id) || null;
export const userOf = (db, id) => byId(db.users, id);
export const productOf = (db, id) => byId(db.products, id);
export const dealOf = (db, id) => byId(db.deals, id);

/* Same money rules as the marketplace's admin ledger. */
export const dealFeeKept = d => (['accepted', 'received', 'cancelled'].includes(d.status) ? round2(d.fee - (d.refund || 0)) : 0);
export const dealPlatformEarn = d => round2(dealFeeKept(d) + (d.status === 'received' ? d.commission || 0 : 0));
export const dealCategory = (db, d) => productOf(db, d.productId)?.category || 'Other';
export const isStale = (db, d) => d.status === 'pending' && Date.now() - d.createdAt > db.adminConfig.staleDealHours * HOUR;
export const productVisible = p => p.status === 'live' && !p.hidden && p.qty > 0;

export function ticketPriority(r) {
  const high = r.type === 'deal' || /wallet|payment|not received/i.test(r.reason);
  const base = high ? 2 : r.type === 'listing' ? 1 : 0;
  const open = ['open', 'in_progress', 'waiting'].includes(r.status);
  const aged = open && Date.now() - r.at > 24 * HOUR ? 1 : 0;
  const v = Math.min(3, base + aged);
  return { v, label: ['Low', 'Normal', 'High', 'Urgent'][v], tone: ['muted', 'info', 'warn', 'danger'][v] };
}
/** Review text that breaks guidelines: abuse, phone numbers, links. Shared with the Reviews page. */
export const REVIEW_FLAG_RE = /\b(cheat|fraud|scam|idiot|stupid|liar|fake|useless|worst)\b|\b\d{10}\b|\d{5}\s\d{5}|https?:\/\//i;
export const ticketOpen =r => ['open', 'in_progress', 'waiting'].includes(r.status);

export function stats(db) {
  const U = db.users, D = db.deals, done = D.filter(d => d.status === 'received');
  const S = db.settings, C = db.adminConfig;
  return {
    users: U.length, buyers: U.filter(u => u.roles.buyer).length, sellers: U.filter(u => u.roles.seller).length,
    verified: U.filter(u => u.roles.seller && u.verification === 'verified').length,
    blocked: U.filter(u => u.status === 'blocked').length,
    newUsers7: U.filter(u => Date.now() - u.createdAt < 7 * DAY).length,
    products: db.products.length,
    live: db.products.filter(productVisible).length,
    pendingV: db.products.filter(p => p.status === 'pending').length,
    overdueV: db.products.filter(p => p.status === 'pending' && Date.now() - (p.submittedAt || p.createdAt) > C.verifySlaHours * HOUR).length,
    openTickets: db.reports.filter(ticketOpen).length,
    pendingAdj: db.adjustments.filter(a => a.status === 'pending').length,
    deals: D.length, done: done.length,
    active: D.filter(d => ['pending', 'accepted'].includes(d.status)).length,
    pending: D.filter(d => d.status === 'pending').length,
    accepted: D.filter(d => d.status === 'accepted').length,
    cancelled: D.filter(d => d.status === 'cancelled').length,
    rejected: D.filter(d => d.status === 'rejected').length,
    disputed: D.filter(d => d.dispute && !d.dispute.resolvedAt).length,
    stale: D.filter(d => isStale(db, d)).length,
    gmv: sum(done, d => d.amount), comm: sum(done, d => d.commission), fees: sum(D, dealFeeKept),
    refunds: sum(D, d => d.refund || 0), revenue: sum(D, dealPlatformEarn),
    float: sum(U, u => (u.buyerWallet || 0) + (u.sellerWallet || 0)),
    lowSellers: U.filter(u => u.roles.seller && u.status !== 'blocked' && (u.sellerWallet || 0) < S.SELLER_MIN).length,
    lowBuyers: U.filter(u => u.roles.buyer && (u.buyerWallet || 0) < S.BUYER_MIN + S.DEAL_FEE).length,
    // Low ratings (≤2★) or guideline issues not yet checked by a moderator.
    reviewFlags: D.filter(d => d.rated && !d.reviewHidden && !d.reviewChecked && (d.rated <= 2 || REVIEW_FLAG_RE.test(d.review || ''))).length
  };
}

/** Day-by-day series for the last `n` days (local midnight boundaries). */
export function dailySeries(db, n) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i);
    const s = d.getTime(), e = s + DAY;
    const created = db.deals.filter(x => x.createdAt >= s && x.createdAt < e);
    const done = db.deals.filter(x => x.status === 'received' && x.receivedAt >= s && x.receivedAt < e);
    out.push({
      ts: s,
      gmv: round2(sum(done, x => x.amount)),
      revenue: round2(sum(done, x => x.commission) + sum(created, dealFeeKept)),
      requests: created.length,
      completed: done.length,
      signups: db.users.filter(u => u.createdAt >= s && u.createdAt < e).length
    });
  }
  return out;
}

/** Funnel + speed metrics for deals created in the window. */
export function dealFunnel(db, days) {
  const from = Date.now() - days * DAY;
  const D = db.deals.filter(d => d.createdAt >= from);
  const accepted = D.filter(d => d.acceptedAt);
  const completed = D.filter(d => d.status === 'received');
  return {
    requested: D.length, accepted: accepted.length, completed: completed.length,
    cancelled: D.filter(d => d.status === 'cancelled').length, declined: D.filter(d => d.status === 'rejected').length,
    timeToAccept: median(accepted.map(d => d.acceptedAt - d.createdAt)),
    timeToComplete: median(completed.filter(d => d.receivedAt).map(d => d.receivedAt - d.createdAt)),
    avgValue: completed.length ? sum(completed, d => d.amount) / completed.length : 0
  };
}

export function groupSum(db, deals, keyFn, valFn = d => d.amount) {
  const m = {};
  deals.forEach(d => { const k = keyFn(d); if (k) m[k] = (m[k] || 0) + valFn(d); });
  return Object.entries(m).map(([label, value]) => ({ label, value: round2(value) })).sort((a, b) => b.value - a.value);
}

export function sellerLeaderboard(db, days) {
  const from = days ? Date.now() - days * DAY : 0;
  const m = {};
  db.deals.filter(d => d.status === 'received' && (d.receivedAt || d.createdAt) >= from).forEach(d => {
    const s = userOf(db, d.sellerId); if (!s) return;
    (m[s.id] ||= { seller: s, gmv: 0, deals: 0, commission: 0 });
    m[s.id].gmv += d.amount; m[s.id].deals++; m[s.id].commission += d.commission || 0;
  });
  return Object.values(m).sort((a, b) => b.gmv - a.gmv);
}

/**
 * Integrity checks. Registered (non-sample) users start with ₹0 and every balance
 * change writes a transaction, so balance must equal the sum of their transactions.
 * Sample users were seeded with opening balances, so they're excluded from reconciliation.
 */
export function integrity(db) {
  const issues = [];
  db.users.filter(u => !u.demo).forEach(u => {
    for (const w of ['buyer', 'seller']) {
      const bal = round2(u[w + 'Wallet'] || 0);
      const ledger = round2(sum(db.txns.filter(t => t.userId === u.id && t.wallet === w), t => t.amount));
      if (Math.abs(bal - ledger) > 0.009) issues.push({ id: `rec-${u.id}-${w}`, severity: 'critical', kind: 'Ledger mismatch', userId: u.id, detail: `${w} wallet shows ₹${bal} but transactions add up to ₹${ledger} (difference ₹${round2(bal - ledger)}).` });
    }
  });
  db.users.forEach(u => {
    for (const w of ['buyer', 'seller']) if ((u[w + 'Wallet'] || 0) < 0) issues.push({ id: `neg-${u.id}-${w}`, severity: 'serious', kind: 'Negative balance', userId: u.id, detail: `${w} wallet is ₹${round2(u[w + 'Wallet'])}. Commission was deducted below zero; the seller must top up before new deals.` });
  });
  db.deals.forEach(d => {
    if ((d.refund || 0) > d.fee) issues.push({ id: `ref-${d.id}`, severity: 'critical', kind: 'Over-refund', dealId: d.id, detail: `Refund ₹${d.refund} exceeds the ₹${d.fee} deal fee.` });
    if (d.status === 'received' && !(d.commission > 0) && d.amount > 0) issues.push({ id: `com-${d.id}`, severity: 'serious', kind: 'Missing commission', dealId: d.id, detail: `Completed deal of ₹${d.amount} has no commission recorded.` });
    if (d.status === 'accepted' && Date.now() - (d.acceptedAt || d.createdAt) > 3 * DAY) issues.push({ id: `old-${d.id}`, severity: 'warning', kind: 'Accepted > 3 days', dealId: d.id, detail: 'Accepted but not marked received for over 3 days. Follow up with the buyer.' });
  });
  return issues;
}
