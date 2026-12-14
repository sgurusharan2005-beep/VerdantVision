/* =====================================================================
   DEAL ENGINE — the money-critical core. Same rules as the marketplace
   (verdant-vision-app/index.html: createDeal / acceptDeal / rejectDeal /
   cancelDeal / markReceived / rateDeal), now enforced on the server.

   Every action runs in ONE transaction and locks the rows it changes
   (deal, product, wallets) with SELECT … FOR UPDATE, so two taps, two devices
   or two buyers racing for the last kilo can never oversell stock or
   double-charge / double-refund.
   ===================================================================== */
import db from '../../db/index.js';
import { newId, round2, inr } from '../../lib/util.js';
import { rule, notFound, forbidden } from '../../lib/errors.js';
import { moveMoney, notify, getRules } from '../../domain/common.js';
import { pickupCodeMatches } from './pickup.js';

const lockDeal = async (trx, id) => {
  const d = await trx('deals').where({ id }).forUpdate().first();
  if (!d) throw notFound('Deal');
  return d;
};
const mustBe = (cond, msg, code) => { if (!cond) throw rule(msg, code); };
const update = async (trx, id, patch) => (await trx('deals').where({ id }).update({ ...patch, updatedAt: trx.fn.now() }).returning('*'))[0];

export async function createDeal(buyer, { productId, qty, orderGroupId = null }) {
  mustBe(buyer.isBuyer, 'Turn on your buyer account first.', 'NOT_A_BUYER');
  const rules = await getRules(db);
  return db.transaction(async trx => {
    const p = await trx('products').where({ id: productId }).forUpdate().first();
    if (!p || p.hidden) throw notFound('Listing');
    mustBe(p.status === 'live' && p.qty >= qty, 'That quantity is no longer available.', 'OUT_OF_STOCK');
    mustBe(p.sellerId !== buyer.id, "You can't deal on your own listing.", 'OWN_LISTING');
    const s = await trx('users').where({ id: p.sellerId }).first('id', 'name', 'status');
    mustBe(s?.status === 'active', 'This grower is not taking requests right now.', 'SELLER_UNAVAILABLE');
    const open = await trx('deals').where({ buyerId: buyer.id, productId, status: 'pending' }).first('id');
    mustBe(!open, 'You already have a pending request for this listing.', 'DUPLICATE_REQUEST');

    const id = newId('d');
    const amount = round2(p.price * qty);
    // Fee first: fails (and rolls everything back) unless BUYER_MIN remains afterwards.
    await moveMoney(trx, {
      userId: buyer.id, wallet: 'buyer', amount: -rules.DEAL_FEE, title: `Deal fee · ${p.name}`, refType: 'deal', refId: id,
      floor: rules.BUYER_MIN, floorMessage: `Keep at least ${inr(rules.BUYER_MIN)} after the ${inr(rules.DEAL_FEE)} deal fee. Add money to your buyer wallet.`
    });
    const [d] = await trx('deals').insert({
      id, orderGroupId, buyerId: buyer.id, sellerId: p.sellerId, productId: p.id, name: p.name, emoji: p.emoji, unit: p.unit,
      qty, unitPrice: p.price, amount, fee: rules.DEAL_FEE, status: 'pending'
    }).returning('*');
    await notify(trx, buyer.id, 'buyer', '📨', 'Deal request sent', `Waiting for ${s.name} to accept ${qty} ${p.unit} of ${p.name}.`, { deal: id });
    await notify(trx, s.id, 'seller', '🛎️', 'New deal request', `${buyer.name} wants ${qty} ${p.unit} of ${p.name} (${inr(amount)}).`, { deal: id });
    return d;
  });
}

export async function acceptDeal(seller, dealId) {
  const rules = await getRules(db);
  return db.transaction(async trx => {
    const d = await lockDeal(trx, dealId);
    if (d.sellerId !== seller.id) throw forbidden('Only the grower can accept this request.');
    mustBe(d.status === 'pending', 'This deal is no longer pending.', 'WRONG_STATE');
    const s = await trx('users').where({ id: seller.id }).forUpdate().first('sellerWallet', 'name');
    mustBe(s.sellerWallet >= rules.SELLER_MIN, `Keep at least ${inr(rules.SELLER_MIN)} in your seller wallet to accept deals.`, 'SELLER_WALLET_LOW');
    const expectedCommission = round2(Number(d.amount) * rules.COMMISSION);
    const openAccepted = await trx('deals').where({ sellerId: seller.id, status: 'accepted' }).select('amount');
    const committed = round2(openAccepted.reduce((sum, r) => sum + round2(Number(r.amount) * rules.COMMISSION), 0));
    const available = round2(Number(s.sellerWallet) - committed);
    mustBe(
      available >= expectedCommission,
      `Seller wallet needs ${inr(round2(committed + expectedCommission))} to cover ${Math.round(rules.COMMISSION * 100)}% commission on active deals (current balance: ${inr(s.sellerWallet)}). Please top up.`,
      'SELLER_WALLET_LOW'
    );
    const p = d.productId ? await trx('products').where({ id: d.productId }).forUpdate().first() : null;
    mustBe(p && p.qty >= d.qty, 'Not enough stock left for this request.', 'OUT_OF_STOCK');
    const left = round2(p.qty - d.qty);
    await trx('products').where({ id: p.id }).update({ qty: Math.max(0, left), ...(left <= 0 ? { status: 'soldout' } : {}), updatedAt: trx.fn.now() });
    const row = await update(trx, d.id, { status: 'accepted', acceptedAt: trx.fn.now() });
    await notify(trx, d.buyerId, 'buyer', '✅', 'Deal accepted', `${s.name} accepted your request for ${d.name}. Pay ${inr(d.amount)} directly at handover, then give the grower your pickup code.`, { deal: d.id });
    await notify(trx, d.sellerId, 'seller', '🤝', 'You accepted a deal', `Hand over ${d.qty} ${d.unit} of ${d.name}. After you are paid, ask the buyer for their pickup code. Commission is charged only when the handover is confirmed.`, { deal: d.id });
    return row;
  });
}

export async function rejectDeal(seller, dealId) {
  const rules = await getRules(db);
  return db.transaction(async trx => {
    const d = await lockDeal(trx, dealId);
    if (d.sellerId !== seller.id) throw forbidden('Only the grower can decline this request.');
    mustBe(d.status === 'pending', 'This deal is no longer pending.', 'WRONG_STATE');
    const refund = Math.min(rules.REJECT_REFUND, d.fee);
    await moveMoney(trx, { userId: d.buyerId, wallet: 'buyer', amount: refund, title: `Refund · request declined (${d.name})`, refType: 'deal', refId: d.id });
    const row = await update(trx, d.id, { status: 'rejected', closedAt: trx.fn.now(), refund });
    await notify(trx, d.buyerId, 'buyer', '↩️', 'Deal declined', `The grower couldn't take this request. ${inr(refund)} deal fee refunded to your wallet.`, { deal: d.id });
    return row;
  });
}

export async function cancelDeal(user, dealId) {
  const rules = await getRules(db);
  return db.transaction(async trx => {
    const d = await lockDeal(trx, dealId);
    const by = d.buyerId === user.id ? 'buyer' : d.sellerId === user.id ? 'seller' : null;
    if (!by) throw notFound('Deal');
    mustBe(['pending', 'accepted'].includes(d.status), `A ${d.status} deal can't be cancelled.`, 'WRONG_STATE');
    mustBe(Date.now() - d.createdAt < rules.CANCEL_HOURS * 3600e3, `The ${rules.CANCEL_HOURS}-hour cancellation window has closed.`, 'WINDOW_CLOSED');
    const refund = Math.min(by === 'buyer' ? rules.CANCEL_REFUND : rules.SELLER_CANCEL_REFUND, d.fee);
    if (d.status === 'accepted' && d.productId) {
      const p = await trx('products').where({ id: d.productId }).forUpdate().first();
      if (p) await trx('products').where({ id: p.id }).update({ qty: round2(p.qty + d.qty), ...(p.status === 'soldout' ? { status: 'live' } : {}), updatedAt: trx.fn.now() });
    }
    if (refund > 0) await moveMoney(trx, { userId: d.buyerId, wallet: 'buyer', amount: refund, title: `Refund · deal cancelled (${d.name})`, refType: 'deal', refId: d.id });
    const row = await update(trx, d.id, { status: 'cancelled', cancelledBy: by, closedAt: trx.fn.now(), refund });
    const buyer = await trx('users').where({ id: d.buyerId }).first('name');
    if (by === 'buyer') {
      await notify(trx, d.sellerId, 'seller', '🚫', 'Deal cancelled by buyer', `${buyer.name} cancelled the request for ${d.name}.`, { deal: d.id });
      await notify(trx, d.buyerId, 'buyer', '🚫', 'Deal cancelled', `${inr(refund)} refunded. ${inr(d.fee - refund)} is retained as the platform fee.`, { deal: d.id });
    } else {
      await notify(trx, d.buyerId, 'buyer', '🚫', 'Grower cancelled the deal', `${inr(refund)} deal fee refunded to your wallet.`, { deal: d.id });
    }
    return row;
  });
}

export const markReceived = (buyer, dealId) => complete(dealId, d => {
  if (d.buyerId !== buyer.id) throw forbidden('Only the buyer can confirm receipt.');
});

export const completeWithCode = (seller, dealId, code) => complete(dealId, d => {
  if (d.sellerId !== seller.id) throw forbidden('Only the grower can enter the pickup code.');
  mustBe(d.status !== 'accepted' || pickupCodeMatches(d.orderGroupId || d.id, code), "That code doesn't match. Ask the buyer to check their order.", 'WRONG_CODE');
}, { byCode: true });

async function complete(dealId, authorise, { byCode = false } = {}) {
  const rules = await getRules(db);
  return db.transaction(async trx => {
    const d = await lockDeal(trx, dealId);
    authorise(d);
    mustBe(d.status === 'accepted', 'Only accepted deals can be marked received.', 'WRONG_STATE');
    const commission = round2(d.amount * rules.COMMISSION);
    const pct = round2(rules.COMMISSION * 100);
    // Commission is taken even if it pushes the seller wallet below the minimum (marketplace rule); they must top up to accept more.
    const balance = await moveMoney(trx, { userId: d.sellerId, wallet: 'seller', amount: -commission, title: `Commission ${pct}% · ${d.name} (${inr(d.amount)} sale)`, refType: 'deal', refId: d.id });
    const row = await update(trx, d.id, { status: 'received', receivedAt: trx.fn.now(), closedAt: trx.fn.now(), commission });
    await notify(trx, d.sellerId, 'seller', '🎉', 'Sale completed', `Handover of ${d.name} confirmed. Commission ${inr(commission)} deducted from your seller wallet.`, { deal: d.id });
    await notify(trx, d.buyerId, 'buyer', '🧺', byCode ? 'Handover confirmed' : 'Marked as received', byCode ? 'The grower entered your pickup code. Rate the grower to help your neighbours.' : 'Thanks! Rate the grower to help your neighbours.', { deal: d.id });
    if (balance < rules.SELLER_MIN) await notify(trx, d.sellerId, 'seller', '⚠️', 'Seller wallet low', `Balance ${inr(balance)}. Top up to at least ${inr(rules.SELLER_MIN)} to accept new deals.`, { view: 'revenue' });
    return row;
  });
}

export async function rateDeal(buyer, dealId, { stars, review }) {
  return db.transaction(async trx => {
    const d = await lockDeal(trx, dealId);
    if (d.buyerId !== buyer.id) throw forbidden('Only the buyer can rate this deal.');
    mustBe(d.status === 'received', 'You can rate a deal after marking it received.', 'WRONG_STATE');
    mustBe(!d.rated, 'You already rated this deal.', 'ALREADY_RATED');
    const s = await trx('users').where({ id: d.sellerId }).forUpdate().first('rating', 'ratingCount');
    const count = s.ratingCount + 1;
    await trx('users').where({ id: d.sellerId }).update({ rating: round2((s.rating * s.ratingCount + stars) / count), ratingCount: count, updatedAt: trx.fn.now() });
    const row = await update(trx, d.id, { rated: stars, review: review || null });
    await notify(trx, d.sellerId, 'seller', '⭐', 'New rating', `A buyer rated you ${stars}★ for ${d.name}.`, { deal: d.id });
    return row;
  });
}

export async function addMessage(user, dealId, text) {
  const d = await db('deals').where({ id: dealId }).first('buyerId', 'sellerId', 'name', 'status');
  if (!d || ![d.buyerId, d.sellerId].includes(user.id)) throw notFound('Deal');
  mustBe(['pending', 'accepted'].includes(d.status), 'This deal is closed. Open a support ticket if you need help.', 'WRONG_STATE');
  return db.transaction(async trx => {
    const [m] = await trx('deal_messages').insert({ id: newId('m'), dealId, fromId: user.id, text }).returning('*');
    const to = user.id === d.buyerId ? d.sellerId : d.buyerId;
    await notify(trx, to, to === d.buyerId ? 'buyer' : 'seller', '💬', `Message · ${d.name}`, text.slice(0, 140), { deal: dealId });
    return m;
  });
}
