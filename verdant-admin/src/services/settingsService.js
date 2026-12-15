/* Settings, team, RBAC and data → /v1/admin/settings|team|rbac|me|backup */
import { call, fail, enc } from './core';
import { getSnapshot, syncFromServer } from '../data/store';
import { DEFAULT_SETTINGS, DEFAULT_ADMIN_CONFIG, getRoles, can } from '../data/constants';
import { readSession, writeSession, api as rawApi } from '../lib/api';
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
  const clean = Object.fromEntries(Object.keys(DEFAULT_SETTINGS).map(k => [k, round2(+S[k])]));
  clean.COMMISSION = Math.round(+S.COMMISSION * 10000) / 10000;
  const err = validateRules(clean); if (err) fail(err);
  const cur = getSnapshot()?.settings || {};
  const changed = Object.keys(clean).filter(k => cur[k] !== clean[k]).length;
  if (!changed) fail('Nothing changed.');
  return call(actor, 'settings.rules', async api => { await api.put('/v1/admin/settings/rules', clean); return changed; });
}

export function savePolicies(actor, C) {
  const clean = {};
  for (const k of Object.keys(DEFAULT_ADMIN_CONFIG)) {
    if (typeof DEFAULT_ADMIN_CONFIG[k] === 'boolean') clean[k] = !!C[k];
    else { const v = +C[k]; if (!Number.isFinite(v) || v <= 0) fail('All policy values must be positive numbers.'); clean[k] = v; }
  }
  if (clean.idleMinutes < 5 || clean.idleMinutes > 480) fail('Idle sign-out must be between 5 and 480 minutes.');
  return call(actor, 'settings.rules', api => api.put('/v1/admin/settings/policies', clean));
}

/* ---------- Team & RBAC ---------- */
const PASS_RE = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;
export const passwordProblem = p => (PASS_RE.test(p || '') ? null : 'Use at least 8 characters with letters and numbers.');
const adminId = email => {
  const a = (getSnapshot()?.admins || []).find(x => x.email === email);
  if (!a?.id) fail('Admin not found.');
  return a.id;
};

export function addAdmin(actor, { name, email, role, password }) {
  email = (email || '').trim().toLowerCase(); name = (name || '').trim();
  if (name.length < 2) fail('Enter a name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('Enter a valid email.');
  if (!getRoles(getSnapshot())[role]) fail('Choose a role.');
  const pp = passwordProblem(password); if (pp) fail(pp);
  return call(actor, 'team.manage', api => api.post('/v1/admin/team', { name, email, role, password }));
}

export function updateAdmin(actor, email, { role, active }) {
  if (email === actor.email && (active === false || (role && role !== actor.role))) fail("You can't change your own role or deactivate yourself.");
  return call(actor, 'team.manage', api => api.patch(`/v1/admin/team/${enc(adminId(email))}`, { ...(role ? { role } : {}), ...(active !== undefined ? { active } : {}) }));
}

export function setAdminOverrides(actor, email, { allow = [], deny = [] }) {
  return call(actor, 'team.manage', api => api.put(`/v1/admin/team/${enc(adminId(email))}/overrides`, { allow, deny }));
}

export function saveRolePermissions(actor, rolePermsMap) {
  return call(actor, 'team.manage', async api => {
    const out = await api.put('/v1/admin/rbac/roles', { roles: rolePermsMap || {} });
    return Object.keys(out?.roles || {}).length;
  });
}

export function createRole(actor, { label, desc, cloneFrom = 'support' }) {
  if ((label || '').trim().length < 2) fail('Role name must be at least 2 characters.');
  return call(actor, 'team.manage', async api => (await api.post('/v1/admin/rbac/roles', { label: label.trim(), desc: (desc || '').trim(), cloneFrom })).key);
}

export function deleteRole(actor, key) {
  return call(actor, 'team.manage', api => api.del(`/v1/admin/rbac/roles/${enc(key)}`));
}

export function resetRbacDefaults(actor) {
  return call(actor, 'team.manage', api => api.post('/v1/admin/rbac/reset'));
}

/**
 * Own password: POST /v1/admin/me/password (current password required, except for the forced change
 * after a reset). The server signs out every other session and returns a fresh one for this tab.
 * Someone else's: POST /v1/admin/team/:id/password (they must change it at next sign-in).
 */
export function setPassword(actor, email, password, { reset = false, current } = {}) {
  const pp = passwordProblem(password); if (pp) fail(pp);
  if (email === actor.email) {
    return call(actor, null, async api => {
      const out = await api.post('/v1/admin/me/password', { currentPassword: current, newPassword: password });
      const s = readSession();
      if (s && out?.session) writeSession({ ...s, accessToken: out.session.accessToken, refreshToken: out.session.refreshToken });
    });
  }
  return call(actor, 'team.manage', api => api.post(`/v1/admin/team/${enc(adminId(email))}/password`, { password, reset }));
}

/* ---------- Data ---------- */
export async function restoreBackup() {
  fail('Restoring a backup replaces the live database, so it is done on the server: `npm run db:import -- backup.json` in the backend folder.');
}
export const logBackup = actor => call(actor, 'data.manage', api => api.post('/v1/admin/backup/downloaded'));

/* ---------- System health & maintenance jobs ---------- */
export function getSystemStatus(actor) {
  if (!can(actor, 'data.manage')) fail("Your admin role doesn't allow this action.");
  return rawApi.get('/v1/admin/system/status');
}
export async function runSystemJob(actor, name) {
  if (!can(actor, 'data.manage')) fail("Your admin role doesn't allow this action.");
  const out = await rawApi.post(`/v1/admin/system/jobs/${enc(name)}`, {});
  if (name === 'auto-verify' && out?.result?.approved > 0) await syncFromServer().catch(() => {});
  return out;
}
