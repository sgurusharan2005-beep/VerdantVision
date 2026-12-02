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
  ticketSlaHours: 24,      // support ticket first-response SLA
  quietHours: true,        // automations never message users 9 pm – 7 am
  automationCap: 200       // max messages per automation per run
};

/* ---------- Roles & permissions (RBAC) ---------- */
export const ROLES = {
  super_admin: { label: 'Super admin', desc: 'Full access, including team, rules and data' },
  operations: { label: 'Operations', desc: 'Verifications, listings, deals, users, broadcasts' },
  finance: { label: 'Finance', desc: 'Wallets, adjustments, ledgers, reconciliation' },
  support: { label: 'Support', desc: 'Tickets, read-only users, deals and listings' }
};
export const PERMISSIONS = [
  { key: 'dashboard.view', group: 'Overview', label: 'View dashboard', desc: 'Access KPIs, action queue, and marketplace snapshot' },
  { key: 'verify.manage', group: 'Operations', label: 'Manage verifications', desc: 'Approve, request changes, reject, or switch auto/manual mode' },
  { key: 'products.view', group: 'Operations', label: 'View products & reviews', desc: 'Inspect listings and buyer ratings' },
  { key: 'products.manage', group: 'Operations', label: 'Moderate products', desc: 'Feature, unfeature, hide, or unhide listings' },
  { key: 'deals.view', group: 'Operations', label: 'View deals', desc: 'Browse deal timelines, messages, and money breakdowns' },
  { key: 'deals.flag', group: 'Operations', label: 'Flag deal disputes', desc: 'Open or comment on disputed deals' },
  { key: 'deals.manage', group: 'Operations', label: 'Manage deals', desc: 'Resolve disputes or admin-cancel deals with refunds' },
  { key: 'support.manage', group: 'Operations', label: 'Manage support tickets', desc: 'Assign, reply, bulk update, and resolve tickets' },
  { key: 'users.view', group: 'Customers', label: 'View users & insights', desc: 'Inspect user profiles, Customer 360, segments, and cohorts' },
  { key: 'users.suspend', group: 'Customers', label: 'Suspend & reinstate users', desc: 'Block or restore accounts (single or bulk)' },
  { key: 'customers.message', group: 'Customers', label: 'Direct message users', desc: 'Send personalised in-app messages to users or segments' },
  { key: 'reviews.moderate', group: 'Customers', label: 'Moderate reviews', desc: 'Hide, restore, or mark reviews as checked' },
  { key: 'broadcasts.manage', group: 'Customers', label: 'Send broadcasts', desc: 'Send marketplace-wide announcements' },
  { key: 'risk.view', group: 'Trust & automation', label: 'View risk center', desc: 'Inspect fraud/abuse signals and risk scores' },
  { key: 'risk.manage', group: 'Trust & automation', label: 'Act on risk cases', desc: 'Clear, watch, or escalate risk cases' },
  { key: 'automations.manage', group: 'Trust & automation', label: 'Manage automations', desc: 'Create, toggle, edit, and run automated lifecycle rules' },
  { key: 'finance.view', group: 'Money & insight', label: 'View finance & ledger', desc: 'Access revenue ledger, wallet balances, and integrity checks' },
  { key: 'wallet.request', group: 'Money & insight', label: 'Request wallet adjustments', desc: 'Raise credit/debit adjustment requests' },
  { key: 'wallet.approve', group: 'Money & insight', label: 'Approve wallet adjustments', desc: 'Approve or reject maker–checker wallet adjustments' },
  { key: 'analytics.view', group: 'Money & insight', label: 'View analytics, areas & market', desc: 'Access Reports, Areas & demand map, and Market intelligence' },
  { key: 'audit.view', group: 'Governance', label: 'View audit log', desc: 'Inspect append-only admin action trail' },
  { key: 'settings.rules', group: 'Governance', label: 'Edit rules & policies', desc: 'Change marketplace fees, commission, and SLAs' },
  { key: 'team.manage', group: 'Governance', label: 'Manage team & RBAC', desc: 'Add/deactivate admins, edit roles, and configure permissions' },
  { key: 'data.manage', group: 'Governance', label: 'Backup & restore data', desc: 'Download or restore JSON marketplace backups' }
];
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
  'reviews.moderate': ['super_admin', 'operations', 'support'],
  'risk.view': ['super_admin', 'operations', 'finance'],
  'risk.manage': ['super_admin', 'operations'],
  'automations.manage': ['super_admin', 'operations']
};
export const DEFAULT_RBAC = {
  roles: Object.fromEntries(Object.entries(ROLES).map(([key, meta]) => [
    key,
    { ...meta, builtIn: true, perms: PERMISSIONS.filter(p => (P[p.key] || []).includes(key)).map(p => p.key) }
  ]))
};
export function getRoles(db) {
  const out = {};
  for (const [k, v] of Object.entries(DEFAULT_RBAC.roles)) out[k] = { ...v, perms: [...v.perms] };
  const custom = db?.rbac?.roles || {};
  for (const [k, v] of Object.entries(custom)) {
    if (!v) continue;
    out[k] = { label: v.label || k, desc: v.desc || '', builtIn: !!ROLES[k], perms: Array.isArray(v.perms) ? v.perms : (out[k]?.perms || []) };
  }
  out.super_admin = { ...DEFAULT_RBAC.roles.super_admin, builtIn: true, perms: PERMISSIONS.map(p => p.key) };
  return out;
}
export function effectivePerms(admin, db) {
  if (!admin || admin.active === false) return new Set();
  if (admin.role === 'super_admin') return new Set(PERMISSIONS.map(p => p.key));
  const roles = getRoles(db);
  const base = roles[admin.role]?.perms || [];
  const set = new Set(base);
  (admin.permOverrides?.allow || []).forEach(p => set.add(p));
  (admin.permOverrides?.deny || []).forEach(p => set.delete(p));
  return set;
}
export const can = (admin, perm, db) => {
  if (!admin || admin.active === false) return false;
  if (Array.isArray(admin.permissions)) return admin.permissions.includes(perm); // resolved by the server
  if (admin.role === 'super_admin') return true;
  if (db?.rbac || admin.permOverrides) return effectivePerms(admin, db).has(perm);
  return (P[perm] || []).includes(admin.role);
};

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
