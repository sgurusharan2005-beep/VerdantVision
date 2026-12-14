/* =====================================================================
   Domain constants — the server-side copy of the shared data contract.
   MUST stay in step with verdant-admin/src/data/constants.js and the
   customer app (verdant-vision-app/index.html). The server is the authority:
   rules are read from the `settings` table (editable by admins), these are defaults.
   ===================================================================== */

/** Marketplace money rules (₹). Admins edit them in Settings → Marketplace rules. */
export const DEFAULT_RULES = Object.freeze({
  BUYER_MIN: 10, SELLER_MIN: 20, DEAL_FEE: 2, CANCEL_REFUND: 1, REJECT_REFUND: 2,
  SELLER_CANCEL_REFUND: 2, COMMISSION: 0.15, CANCEL_HOURS: 4
});

/** Admin-only operating policies. */
export const DEFAULT_ADMIN_CONFIG = Object.freeze({
  dualApproval: true, adjustmentLimit: 10000, goodwillCap: 500, idleMinutes: 30, staleDealHours: 2,
  verifySlaHours: 24, ticketSlaHours: 24, quietHours: true, automationCap: 200
});

export const ROLES = {
  super_admin: 'Super admin', operations: 'Operations', finance: 'Finance', support: 'Support'
};

/** RBAC: permission → roles allowed. Identical to the admin portal so the UI and API agree. */
export const PERMISSIONS = Object.freeze({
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
});
export const permissionsFor = role => Object.keys(PERMISSIONS).filter(p => PERMISSIONS[p].includes(role));

/* ---------- Editable RBAC (same model as the admin portal's getRoles / effectivePerms) ----------
   settings.rbac = { roles: { <key>: { label, desc, perms[] } } } overrides built-in roles and adds custom ones.
   admins.perm_overrides = { allow[], deny[] } adjusts one person. Super admins always hold everything. */
export function getRoles(rbac) {
  const out = {};
  for (const [k, label] of Object.entries(ROLES)) out[k] = { label, builtIn: true, perms: permissionsFor(k) };
  for (const [k, r] of Object.entries(rbac?.roles || {})) {
    if (!r || k === 'super_admin') continue;
    out[k] = { label: r.label || out[k]?.label || k, desc: r.desc || '', builtIn: !!ROLES[k], perms: Array.isArray(r.perms) ? r.perms.filter(p => PERMISSIONS[p]) : out[k]?.perms || [] };
  }
  out.super_admin = { label: ROLES.super_admin, builtIn: true, perms: Object.keys(PERMISSIONS) };
  return out;
}
export function effectivePerms(admin, rbac) {
  if (!admin || admin.active === false) return new Set();
  if (admin.role === 'super_admin') return new Set(Object.keys(PERMISSIONS));
  const set = new Set(getRoles(rbac)[admin.role]?.perms || []);
  (admin.permOverrides?.allow || []).forEach(p => PERMISSIONS[p] && set.add(p));
  (admin.permOverrides?.deny || []).forEach(p => set.delete(p));
  return set;
}
/** `admin.perms` is resolved once per request by requireAdmin; falls back to the built-in table. */
export const can = (admin, perm) => !!admin && admin.active !== false && (admin.perms ? admin.perms.has(perm) : (PERMISSIONS[perm] || []).includes(admin.role));

export const DEAL_STATUSES = ['pending', 'accepted', 'received', 'rejected', 'cancelled'];
export const PRODUCT_STATUSES = ['draft', 'pending', 'verified', 'declined', 'live', 'paused', 'soldout'];
export const TICKET_STATUSES = ['open', 'in_progress', 'waiting', 'resolved', 'closed'];
export const CATEGORIES = ['Vegetables', 'Leafy Greens', 'Fruits', 'Herbs', 'Microgreens', 'Other'];
export const CAT_EMOJI = { Vegetables: '🍅', 'Leafy Greens': '🥬', Fruits: '🍌', Herbs: '🌿', Microgreens: '🌱', Other: '🌱' };
export const SLOTS = ['morning', 'afternoon', 'evening'];

/** Greater Chennai: places outside this box are not served. */
export const CHENNAI_BOUNDS = { south: 12.75, north: 13.3, west: 79.95, east: 80.35 };

/** Service areas (Chennai). Coordinates match both frontends. */
export const AREAS = {
  Adyar: [13.0012, 80.2565], 'Anna Nagar': [13.085, 80.2101], 'Besant Nagar': [12.999, 80.2707], Chromepet: [12.9516, 80.1462],
  Guindy: [13.0067, 80.2206], Kotturpuram: [13.0186, 80.2422], Mylapore: [13.0339, 80.2619], Nungambakkam: [13.0569, 80.2425],
  Perungudi: [12.9654, 80.2461], Porur: [13.0382, 80.1565], Saidapet: [13.0213, 80.2231], 'T. Nagar': [13.0418, 80.2341],
  Tambaram: [12.9249, 80.1], Thiruvanmiyur: [12.983, 80.2594], Velachery: [12.9815, 80.218], Kilpauk: [13.0827, 80.242],
  'Ashok Nagar': [13.0373, 80.2123], Vadapalani: [13.05, 80.2121]
};

export const VERIFY_CHECKS = ['clear', 'actual', 'homegrown', 'original'];
export const SUSPEND_REASONS = ['Repeated no-shows on accepted deals', 'Fake or misleading listings', 'Abusive behaviour reported by users', 'Suspected fraud or payment abuse', 'Other'];
