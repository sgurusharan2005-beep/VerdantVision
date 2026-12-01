/* =====================================================================
   Data contract with the customer app (verdant-vision-app/index.html).
   Keys, statuses and defaults here MUST match the marketplace data layer.
   ===================================================================== */
export const STORE_KEY = 'verdant_vision_v1';
export const SESSION_KEY = 'vv_admin_session';
export const LOCK_KEY = 'vv_admin_lock';

/* Business rules from the requirements document (editable in Settings → Marketplace rules). */
export const DEFAULT_SETTINGS = {
  BUYER_MIN: 10, SELLER_MIN: 20, DEAL_FEE: 2, CANCEL_REFUND: 1, REJECT_REFUND: 2,
  SELLER_CANCEL_REFUND: 2, COMMISSION: 0.15, CANCEL_HOURS: 4
};
export const RULE_FIELDS = [
  { key: 'BUYER_MIN', label: 'Buyer minimum wallet', hint: 'Must remain after the deal fee', prefix: '₹', step: 1 },
  { key: 'SELLER_MIN', label: 'Seller minimum wallet', hint: 'Required to accept deals', prefix: '₹', step: 1 },
  { key: 'DEAL_FEE', label: 'Deal initiation fee', hint: 'Charged to the buyer per request', prefix: '₹', step: 0.5 },
  { key: 'COMMISSION', label: 'Commission', hint: 'Of selling amount, after buyer marks Received', prefix: '%', step: 0.5, percent: true },
  { key: 'CANCEL_REFUND', label: 'Refund when buyer cancels', hint: 'The rest is retained by the platform', prefix: '₹', step: 0.5 },
  { key: 'REJECT_REFUND', label: 'Refund when seller declines', hint: 'Usually the full fee', prefix: '₹', step: 0.5 },
  { key: 'SELLER_CANCEL_REFUND', label: 'Refund when seller cancels', hint: 'Usually the full fee', prefix: '₹', step: 0.5 },
  { key: 'CANCEL_HOURS', label: 'Cancellation window', hint: 'Hours from the time of the request', prefix: 'h', step: 0.5 }
];

/* Admin-only operating policies (stored in DB.adminConfig — the marketplace never reads them). */
export const DEFAULT_ADMIN_CONFIG = {
  dualApproval: true,      // wallet adjustments need a second admin to approve (maker–checker)
  adjustmentLimit: 10000,  // max single adjustment ₹
  goodwillCap: 500,        // max goodwill refund when resolving a ticket ₹
  idleMinutes: 30,         // auto sign-out after inactivity
  staleDealHours: 2,       // pending deal requests older than this are flagged
  verifySlaHours: 24,      // verification queue SLA
  ticketSlaHours: 24       // support ticket first-response SLA
};

/* ---------- Roles & permissions (RBAC) ---------- */
export const ROLES = {
  super_admin: { label: 'Super admin', desc: 'Full access, including team, rules and data' },
  operations: { label: 'Operations', desc: 'Verifications, listings, deals, users, broadcasts' },
  finance: { label: 'Finance', desc: 'Wallets, adjustments, ledgers, reconciliation' },
  support: { label: 'Support', desc: 'Tickets, read-only users, deals and listings' }
};
const P = {
  'dashboard.view': ['super_admin', 'operations', 'finance', 'support'],
  'verify.manage': ['super_admin', 'operations'],
  'users.view': ['super_admin', 'operations', 'finance', 'support'],
  'users.suspend': ['super_admin', 'operations'],
  'products.view': ['super_admin', 'operations', 'support'],
  'products.manage': ['super_admin', 'operations'],
  'deals.view': ['super_admin', 'operations', 'finance', 'support'],
  'deals.manage': ['super_admin', 'operations'],
  'deals.flag': ['super_admin', 'operations', 'support'],
  'finance.view': ['super_admin', 'finance'],
  'wallet.request': ['super_admin', 'finance', 'support'],
  'wallet.approve': ['super_admin', 'finance'],
  'support.manage': ['super_admin', 'operations', 'support'],
  'broadcasts.manage': ['super_admin', 'operations'],
  'analytics.view': ['super_admin', 'operations', 'finance'],
  'audit.view': ['super_admin', 'finance', 'operations'],
  'settings.rules': ['super_admin'],
  'team.manage': ['super_admin'],
  'data.manage': ['super_admin'],
  'customers.message': ['super_admin', 'operations', 'support'],
  'reviews.moderate': ['super_admin', 'operations', 'support']
};
export const can = (admin, perm) => !!admin && admin.active !== false && (P[perm] || []).includes(admin.role);

/* Seed staff accounts so every role can be tried out in the demo (passwords upgraded to hashes on first sign-in). */
export const DEMO_STAFF = [
  { email: 'ops@verdantvision.in', pass: 'Ops@12345', name: 'Operations Desk', role: 'operations' },
  { email: 'finance@verdantvision.in', pass: 'Finance@123', name: 'Finance Desk', role: 'finance' },
  { email: 'support@verdantvision.in', pass: 'Support@123', name: 'Support Desk', role: 'support' }
];

/* ---------- Status vocab (same strings as the marketplace) ---------- */
export const DEAL_STATUS = {
  pending: { label: 'Pending', tone: 'warn' },
  accepted: { label: 'Accepted', tone: 'info' },
  received: { label: 'Completed', tone: 'ok' },
  rejected: { label: 'Declined', tone: 'muted' },
  cancelled: { label: 'Cancelled', tone: 'muted' }
};
export const PRODUCT_STATUS = {
  draft: { label: 'Draft', tone: 'muted' },
  pending: { label: 'Under review', tone: 'warn' },
  verified: { label: 'Verified · awaiting price', tone: 'info' },
  declined: { label: 'Photos declined', tone: 'danger' },
  live: { label: 'Live', tone: 'ok' },
  paused: { label: 'Paused', tone: 'muted' },
  soldout: { label: 'Sold out', tone: 'muted' }
};
export const TICKET_STATUS = {
  open: { label: 'Open', tone: 'warn' },
  in_progress: { label: 'In progress', tone: 'info' },
  waiting: { label: 'Waiting for user', tone: 'muted' },
  resolved: { label: 'Resolved', tone: 'ok' },
  closed: { label: 'Closed', tone: 'muted' }
};
export const CATEGORIES = ['Vegetables', 'Leafy Greens', 'Fruits', 'Herbs', 'Microgreens'];
export const CAT_EMOJI = { Vegetables: '🍅', 'Leafy Greens': '🥬', Fruits: '🍌', Herbs: '🌿', Microgreens: '🌱', Other: '🌱' };

export const VERIFY_CHECKS = [
  { key: 'clear', label: 'Photos are clear, well-lit and in focus' },
  { key: 'actual', label: 'Photos show the actual harvested produce' },
  { key: 'homegrown', label: 'Setting looks home-grown (terrace, balcony, backyard)' },
  { key: 'original', label: 'Not a stock or internet image' }
];
export const DECLINE_REASONS = {
  changes: ['Photos are unclear or too dark', 'Photos do not show the actual harvest', 'Need a photo of the growing setup', 'Other — please re-upload'],
  reject: ['Looks commercially farmed, not home-grown', 'Photo appears to be from the internet', 'Prohibited or unsafe produce', 'Suspected chemical pesticides']
};
export const SUSPEND_REASONS = ['Repeated no-shows on accepted deals', 'Fake or misleading listings', 'Abusive behaviour reported by users', 'Suspected fraud or payment abuse', 'Other'];
export const HIDE_REASONS = ['Reported by buyers — under review', 'Photos do not match the listing', 'Price or quantity looks wrong', 'Not home-grown', 'Other'];
