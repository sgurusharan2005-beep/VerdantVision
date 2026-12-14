/* DTO mappers: database rows → the exact JSON shapes the frontends already use
   (verdant-vision-app DB.users / products / deals …), so wiring the apps to the API
   needs no data-shape changes. Also the single place that decides what is private. */
import { catalogImageUrl, resolveCatalogSlug } from './catalog.js';
import { pickupCode } from '../modules/deals/pickup.js';

/** The signed-in user's own account (includes wallets and contact details). */
export const meDTO = u => u && ({
  id: u.id, name: u.name, mobile: u.mobile, email: u.email, area: u.area, lat: u.lat, lng: u.lng,
  roles: { buyer: u.isBuyer, seller: u.isSeller },
  buyerWallet: u.buyerWallet, sellerWallet: u.sellerWallet, verification: u.verification, supply: u.supply,
  rating: u.rating, ratingCount: u.ratingCount, status: u.status, createdAt: u.createdAt
});

/** What other customers may see about a person. Never mobile, email or wallets. */
export const publicUserDTO = u => u && ({
  id: u.id, name: u.name, area: u.area, lat: u.lat, lng: u.lng, roles: { buyer: u.isBuyer, seller: u.isSeller }, verification: u.verification,
  rating: u.rating, ratingCount: u.ratingCount, status: u.status, demo: u.demo, createdAt: u.createdAt
});

/** Full record for staff. */
export const adminUserDTO = u => u && ({
  ...meDTO(u), blockReason: u.blockReason, blockedAt: u.blockedAt, blockedBy: u.blockedBy, demo: u.demo, lastLoginAt: u.lastLoginAt
});

/* Photos: `images` are the grower's own uploads and are what buyers see (`gallery`, with
   `coverImage` = the first). The platform's catalogue photo is only a stand-in for a listing
   that has no photo of its own. */
export const productDTO = (p, { admin = false } = {}) => p && ({
  id: p.id, sellerId: p.sellerId, name: p.name, category: p.category, emoji: p.emoji, unit: p.unit, images: p.images,
  catalogSlug: p.catalogSlug || null, coverImage: p.images?.[0] || catalogImageUrl(resolveCatalogSlug(p.name, p.catalogSlug)),
  gallery: p.images?.length ? p.images : [catalogImageUrl(resolveCatalogSlug(p.name, p.catalogSlug))].filter(Boolean),
  price: p.price, qty: p.qty, slots: p.slots, harvestDate: p.harvestDate, desc: p.description, pesticideFree: p.pesticideFree,
  methods: p.methods, status: p.status, verifyId: p.verifyId, featured: p.featured, createdAt: p.createdAt, updatedAt: p.updatedAt,
  ...(p.status === 'declined' || admin ? { declineReason: p.declineReason, reviewOutcome: p.reviewOutcome } : {}),
  ...(p.hidden || admin ? { hidden: p.hidden, hiddenReason: p.hiddenReason } : {}),
  ...(admin ? { submittedAt: p.submittedAt, verifiedAt: p.verifiedAt, verifyAt: p.verifyAt, mode: p.verifyMode, reviews: p.reviews, hiddenAt: p.hiddenAt, hiddenBy: p.hiddenBy, pausedByAdmin: p.pausedByAdmin } : {}),
  ...(p.seller ? { seller: p.seller } : {}),
  ...(p.distanceKm != null ? { distanceKm: Math.round(p.distanceKm * 10) / 10 } : {})
});

export const dealDTO = (d, messages, { admin = false, viewerId = null } = {}) => d && ({
  // Only the buyer ever receives the code.
  ...(d.status === 'accepted' && viewerId === d.buyerId ? { pickupCode: pickupCode(d.orderGroupId || d.id) } : {}),
  id: d.id, orderGroupId: d.orderGroupId || null, buyerId: d.buyerId, sellerId: d.sellerId, productId: d.productId, name: d.name, emoji: d.emoji, unit: d.unit,
  qty: d.qty, unitPrice: d.unitPrice, amount: d.amount, fee: d.fee, status: d.status, refund: d.refund, commission: d.commission,
  rated: d.rated, review: d.reviewHidden && !admin ? null : d.review, cancelledBy: d.cancelledBy, cancelReason: d.cancelReason,
  createdAt: d.createdAt, acceptedAt: d.acceptedAt, receivedAt: d.receivedAt, closedAt: d.closedAt,
  // `from` (original app) and `senderId` (React app) carry the same value.
  ...(messages ? { messages: messages.map(m => ({ from: m.fromId, senderId: m.fromId, ...(m.senderName ? { senderName: m.senderName } : {}), text: m.text, at: m.createdAt })) } : {}),
  ...(admin ? { reviewHidden: d.reviewHidden, reviewChecked: d.reviewChecked, dispute: d.dispute, adminNotes: d.adminNotes } : {})
});

export const txnDTO = t => ({ id: t.id, userId: t.userId, wallet: t.wallet, amount: t.amount, balanceAfter: t.balanceAfter, title: t.title, refType: t.refType, refId: t.refId, at: t.createdAt });
export const notifDTO = n => ({ id: n.id, userId: n.userId, role: n.role, icon: n.icon, title: n.title, body: n.body, link: n.link, read: n.read, fromAdmin: n.fromAdmin, at: n.createdAt });

export const ticketDTO = (r, { admin = false } = {}) => ({
  id: r.id, type: r.type, userId: r.userId, role: r.role, reason: r.reason, details: r.details, dealId: r.dealId, productId: r.productId,
  status: r.status, resolution: r.resolution, refund: r.refund, resolvedAt: r.resolvedAt, at: r.createdAt,
  // Customers see the conversation (staff replies + their own messages); internal notes stay internal.
  notes: (r.notes || []).filter(n => admin || n.kind === 'reply' || n.kind === 'customer'),
  ...(admin ? { assignee: r.assignee, resolvedBy: r.resolvedBy, firstResponseAt: r.firstResponseAt, reopenedAt: r.reopenedAt } : {})
});

export const adminDTO = a => a && ({ id: a.id, email: a.email, name: a.name, role: a.role, active: a.active, mustChangePassword: a.mustChangePassword, lastLoginAt: a.lastLoginAt, createdAt: a.createdAt, createdBy: a.createdBy, ...(a.permOverrides ? { permOverrides: a.permOverrides } : {}) });
