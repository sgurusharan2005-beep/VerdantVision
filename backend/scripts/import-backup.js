/* Import a Verdant Vision JSON backup (admin portal → Settings → Download backup, or the
   customer app's localStorage `verdant_vision_v1`) into PostgreSQL.
     npm run db:import -- path/to/backup.json [--replace]
   Existing rows with the same id are left untouched (re-runnable); --replace empties the
   marketplace tables first (never admins). Wallet balances are taken from the backup as-is. */
import { readFileSync } from 'node:fs';
import db from '../src/db/index.js';
import config from '../src/config/index.js';

const file = process.argv[2];
const replace = process.argv.includes('--replace');
if (!file) { console.error('Usage: npm run db:import -- backup.json [--replace]'); process.exit(1); }

const ts = v => (v ? new Date(v) : null);
const J = v => JSON.stringify(v ?? null);
const chunk = async (trx, table, rows) => { for (let i = 0; i < rows.length; i += 500) await trx(table).insert(rows.slice(i, i + 500)).onConflict().ignore(); };

try {
  const data = JSON.parse(readFileSync(file, 'utf8'));
  if (data?.version !== 1 || !Array.isArray(data.users)) throw new Error("That file isn't a Verdant Vision backup (version 1).");
  if (replace && config.isProd) throw new Error('--replace is disabled in production.');
  const users = new Set(data.users.map(u => u.id));
  await db.transaction(async trx => {
    if (replace) for (const t of ['post_likes', 'posts', 'crops', 'carts', 'payments', 'risk_cases', 'admin_messages', 'broadcasts', 'adjustments', 'tickets', 'notifications', 'txns', 'deal_messages', 'deals', 'products', 'user_notes', 'users']) await trx(t).del();
    await chunk(trx, 'users', data.users.map(u => ({
      id: u.id, name: u.name, mobile: u.mobile, email: u.email, area: u.area, lat: u.lat, lng: u.lng,
      isBuyer: !!u.roles?.buyer, isSeller: !!u.roles?.seller, buyerWallet: Math.max(0, u.buyerWallet || 0), sellerWallet: u.sellerWallet || 0,
      verification: ['none', 'pending', 'verified'].includes(u.verification) ? u.verification : 'none', supply: J(u.supply || []),
      rating: u.rating || 0, ratingCount: u.ratingCount || 0, status: u.status === 'blocked' ? 'blocked' : 'active', blockReason: u.blockReason || null,
      blockedAt: ts(u.blockedAt), blockedBy: u.blockedBy || null, demo: !!u.demo, createdAt: ts(u.createdAt) || new Date()
    })));
    await chunk(trx, 'user_notes', data.users.flatMap(u => (u.adminNotes || []).map(n => ({ id: n.id, userId: u.id, by: n.by, text: n.text, createdAt: ts(n.at) }))));
    const products = (data.products || []).filter(p => users.has(p.sellerId));
    await chunk(trx, 'products', products.map(p => ({
      id: p.id, sellerId: p.sellerId, name: p.name, category: p.category || 'Other', emoji: p.emoji, unit: p.unit || 'kg', images: J(p.images || []),
      price: p.price || 0, qty: Math.max(0, p.qty || 0), slots: J(p.slots || []), harvestDate: ts(p.harvestDate), description: p.desc || '', pesticideFree: !!p.pesticideFree,
      methods: J(p.methods || []), status: p.status, verifyId: p.verifyId, verifyMode: p.mode, submittedAt: ts(p.submittedAt), verifiedAt: ts(p.verifiedAt),
      reviewOutcome: p.reviewOutcome, declineReason: p.declineReason, reviews: J(p.reviews || []), featured: !!p.featured, hidden: !!p.hidden,
      hiddenReason: p.hiddenReason, hiddenAt: ts(p.hiddenAt), hiddenBy: p.hiddenBy, pausedByAdmin: !!p.pausedByAdmin, createdAt: ts(p.createdAt) || new Date()
    })));
    const pids = new Set(products.map(p => p.id));
    const deals = (data.deals || []).filter(d => users.has(d.buyerId) && users.has(d.sellerId) && d.buyerId !== d.sellerId);
    await chunk(trx, 'deals', deals.map(d => ({
      id: d.id, buyerId: d.buyerId, sellerId: d.sellerId, productId: pids.has(d.productId) ? d.productId : null, name: d.name, emoji: d.emoji, unit: d.unit,
      qty: d.qty, unitPrice: d.unitPrice || 0, amount: d.amount || 0, fee: d.fee || 0, status: d.status, refund: d.refund || 0, commission: d.commission || 0,
      rated: d.rated || 0, review: d.review || null, reviewHidden: d.reviewHidden ? J(d.reviewHidden) : null, reviewChecked: d.reviewChecked ? J(d.reviewChecked) : null,
      cancelledBy: d.cancelledBy, cancelReason: d.cancelReason, dispute: d.dispute ? J(d.dispute) : null, adminNotes: J(d.adminNotes || []),
      createdAt: ts(d.createdAt), acceptedAt: ts(d.acceptedAt), receivedAt: ts(d.receivedAt), closedAt: ts(d.closedAt)
    })));
    await chunk(trx, 'deal_messages', deals.flatMap(d => (d.messages || []).map((m, i) => ({ id: `${d.id}_m${i}`, dealId: d.id, fromId: m.from || m.senderId, text: m.text, createdAt: ts(m.at) }))));
    await chunk(trx, 'txns', (data.txns || []).filter(t => users.has(t.userId)).map(t => ({ id: t.id, userId: t.userId, wallet: t.wallet, amount: t.amount, title: t.title, refId: t.dealId || t.adjustmentId || t.ticketId || null, createdAt: ts(t.at) })));
    await chunk(trx, 'notifications', (data.notifications || []).filter(n => users.has(n.userId)).map(n => ({ id: n.id, userId: n.userId, role: n.role, icon: n.icon, title: n.title, body: n.body, link: n.link ? J(n.link) : null, read: !!n.read, fromAdmin: !!n.fromAdmin, createdAt: ts(n.at) })));
    await chunk(trx, 'tickets', (data.reports || []).filter(r => users.has(r.userId)).map(r => ({
      id: r.id, type: r.type, userId: r.userId, role: r.role, reason: r.reason, details: r.details || '', dealId: r.dealId, productId: r.productId,
      status: r.status || 'open', assignee: r.assignee, resolution: r.resolution, refund: r.refund || 0, resolvedAt: ts(r.resolvedAt), resolvedBy: r.resolvedBy,
      firstResponseAt: ts(r.firstResponseAt), notes: J(r.notes || []), createdAt: ts(r.at)
    })));
    await chunk(trx, 'adjustments', (data.adjustments || []).filter(a => users.has(a.userId)).map(a => ({ id: a.id, userId: a.userId, wallet: a.wallet, amount: a.amount, reason: a.reason, requestedBy: a.requestedBy, status: a.status, decidedBy: a.decidedBy, decidedAt: ts(a.decidedAt), note: a.note, createdAt: ts(a.at) })));
    if (data.settings) await trx('settings').insert({ key: 'rules', value: J(data.settings), updatedBy: 'import' }).onConflict('key').merge();
    if (data.adminConfig) await trx('settings').insert({ key: 'adminConfig', value: J(data.adminConfig), updatedBy: 'import' }).onConflict('key').merge();
    console.log(`✓ Imported ${data.users.length} users, ${products.length} listings, ${deals.length} deals, ${(data.txns || []).length} ledger rows, ${(data.reports || []).length} tickets`);
  });
} catch (e) {
  console.error(`✗ Import failed: ${e.message}`);
  process.exitCode = 1;
} finally { await db.destroy(); }
