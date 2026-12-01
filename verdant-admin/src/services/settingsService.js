import { run, fail, audit } from './core';
import { commit, replaceAll, getSnapshot } from '../data/store';
import { DEFAULT_SETTINGS, DEFAULT_ADMIN_CONFIG, ROLES, can } from '../data/constants';
import { hashPassword, newSalt } from '../lib/files';
import { round2 } from '../lib/format';

export function validateRules(S) {
  if (Object.values(S).some(v => !Number.isFinite(v) || v < 0)) return 'All values must be zero or more.';
  if (S.COMMISSION > 0.5) return 'Commission cannot exceed 50%.';
  if (S.DEAL_FEE <= 0) return 'Deal fee must be more than zero.';
  if ([S.CANCEL_REFUND, S.REJECT_REFUND, S.SELLER_CANCEL_REFUND].some(v => v > S.DEAL_FEE)) return 'Refunds cannot be more than the deal fee.';
  if (S.CANCEL_HOURS < 0.5 || S.CANCEL_HOURS > 72) return 'Cancellation window must be between 0.5 and 72 hours.';
  return null;
}

export function saveRules(actor, S) {
  return run(actor, 'settings.rules', db => {
    const clean = Object.fromEntries(Object.keys(DEFAULT_SETTINGS).map(k => [k, round2(+S[k])]));
    clean.COMMISSION = Math.round(+S.COMMISSION * 10000) / 10000;
    const err = validateRules(clean); if (err) fail(err);
    const changes = Object.keys(clean).filter(k => db.settings[k] !== clean[k]).map(k => `${k}: ${db.settings[k]} → ${clean[k]}`);
    if (!changes.length) fail('Nothing changed.');
    Object.assign(db.settings, clean);
    audit(db, actor, 'Marketplace rules updated', changes.join(', '));
    return changes.length;
  });
}

export function savePolicies(actor, C) {
  return run(actor, 'settings.rules', db => {
    const clean = { ...db.adminConfig };
    for (const k of Object.keys(DEFAULT_ADMIN_CONFIG)) {
      if (typeof DEFAULT_ADMIN_CONFIG[k] === 'boolean') clean[k] = !!C[k];
      else { const v = +C[k]; if (!Number.isFinite(v) || v <= 0) fail('All policy values must be positive numbers.'); clean[k] = v; }
    }
    if (clean.idleMinutes < 5 || clean.idleMinutes > 480) fail('Idle sign-out must be between 5 and 480 minutes.');
    const changes = Object.keys(clean).filter(k => db.adminConfig[k] !== clean[k]).map(k => `${k}: ${db.adminConfig[k]} → ${clean[k]}`);
    if (!changes.length) fail('Nothing changed.');
    db.adminConfig = clean;
    audit(db, actor, 'Admin policies updated', changes.join(', '));
  });
}

/* ---------- Team (RBAC) ---------- */
const PASS_RE = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;
export const passwordProblem = p => (PASS_RE.test(p || '') ? null : 'Use at least 8 characters with letters and numbers.');

export async function addAdmin(actor, { name, email, role, password }) {
  if (!can(actor, 'team.manage')) throw new Error("Your admin role doesn't allow this action.");
  email = (email || '').trim().toLowerCase(); name = (name || '').trim();
  if (name.length < 2) throw new Error('Enter a name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email.');
  if (!ROLES[role]) throw new Error('Choose a role.');
  const pp = passwordProblem(password); if (pp) throw new Error(pp);
  const salt = newSalt(), passHash = await hashPassword(password, salt);
  return run(actor, 'team.manage', db => {
    if (db.admins.some(a => a.email === email)) fail('An admin with this email already exists.');
    db.admins.push({ email, name, role, salt, passHash, active: true, createdAt: Date.now(), createdBy: actor.email, mustChangePassword: true });
    audit(db, actor, 'Admin added', `${name} <${email}> as ${ROLES[role].label}`);
  });
}

const activeSupers = db => db.admins.filter(a => a.role === 'super_admin' && a.active !== false);

export function updateAdmin(actor, email, { role, active }) {
  return run(actor, 'team.manage', db => {
    const a = db.admins.find(x => x.email === email); if (!a) fail('Admin not found.');
    if (email === actor.email && (active === false || (role && role !== a.role))) fail("You can't change your own role or deactivate yourself.");
    const losingSuper = a.role === 'super_admin' && ((role && role !== 'super_admin') || active === false);
    if (losingSuper && activeSupers(db).length <= 1) fail('Keep at least one active super admin.');
    const changes = [];
    if (role && role !== a.role) { if (!ROLES[role]) fail('Unknown role.'); changes.push(`role ${a.role} → ${role}`); a.role = role; }
    if (active !== undefined && active !== a.active) { changes.push(active ? 'reactivated' : 'deactivated'); a.active = active; }
    if (!changes.length) return;
    audit(db, actor, 'Admin updated', `${a.email}: ${changes.join(', ')}`);
  });
}

export async function setPassword(actor, email, password, { reset = false } = {}) {
  const pp = passwordProblem(password); if (pp) throw new Error(pp);
  if (email !== actor.email && !can(actor, 'team.manage')) throw new Error("Your admin role doesn't allow this action.");
  const salt = newSalt(), passHash = await hashPassword(password, salt);
  return run(actor, null, db => {
    const a = db.admins.find(x => x.email === email); if (!a) fail('Admin not found.');
    a.salt = salt; a.passHash = passHash; delete a.pass;
    a.mustChangePassword = reset && email !== actor.email;
    audit(db, actor, reset ? 'Admin password reset' : 'Password changed', email);
  });
}

/* ---------- Data ---------- */
export function restoreBackup(actor, data, filename) {
  if (!can(actor, 'data.manage')) return Promise.reject(new Error("Your admin role doesn't allow this action."));
  return new Promise((resolve, reject) => {
    try {
      if (!data || data.version !== 1 || !Array.isArray(data.users)) throw new Error("That file isn't a valid Verdant Vision backup.");
      // Keep the current admin team so a restore can never lock everyone out.
      const admins = getSnapshot()?.admins || data.admins;
      replaceAll({ ...data, admins });
      commit(db => audit(db, actor, 'Backup restored', filename));
      resolve();
    } catch (e) { reject(e); }
  });
}
export const logBackup = actor => run(actor, 'data.manage', db => audit(db, actor, 'Backup downloaded', ''));
