/* Admin-portal features: editable RBAC, saved views, automation runs, backup log.
   Mirrors verdant-admin/src/services (settingsService, viewService, automationService). */
import { Router } from 'express';
import db from '../../db/index.js';
import { parse, v, z } from '../../lib/validate.js';
import { rule, notFound } from '../../lib/errors.js';
import { newId } from '../../lib/util.js';
import { audit, getSetting, setSetting, getAdminConfig } from '../../domain/common.js';
import { PERMISSIONS, ROLES, getRoles, permissionsFor } from '../../domain/constants.js';
import { requirePerm as perm, ctx } from '../../middleware/index.js';

const r = Router();
export default r;
const PERM_KEYS = Object.keys(PERMISSIONS);
const permList = z.array(z.string()).max(PERM_KEYS.length).transform(a => [...new Set(a.filter(p => PERMISSIONS[p]))]);

/* ================= RBAC ================= */
r.put('/rbac/roles', perm('team.manage'), async (req, res) => {
  const { roles: incoming } = parse(z.object({ roles: z.record(z.string(), permList) }), req.body);
  const out = await db.transaction(async trx => {
    const rbac = await getSetting(trx, 'rbac');
    const roles = getRoles(rbac);
    const next = { roles: { ...(rbac.roles || {}) } };
    const changes = [];
    for (const [k, perms] of Object.entries(incoming)) {
      if (k === 'super_admin' || !roles[k]) continue;
      const prev = new Set(roles[k].perms);
      const added = perms.filter(p => !prev.has(p)).length, removed = [...prev].filter(p => !perms.includes(p)).length;
      if (added || removed) { next.roles[k] = { label: roles[k].label, desc: roles[k].desc || '', perms }; changes.push(`${roles[k].label} (+${added}/-${removed})`); }
    }
    if (!changes.length) throw rule('No permission changes to save.');
    await setSetting(trx, 'rbac', next, req.admin.email);
    await audit(trx, ctx(req), 'RBAC matrix updated', changes.join(', '));
    return next;
  });
  res.json({ data: out });
});

r.post('/rbac/roles', perm('team.manage'), async (req, res) => {
  const b = parse(z.object({ label: z.string().trim().min(2, 'Role name must be at least 2 characters').max(40), desc: z.string().trim().max(120).default(''), cloneFrom: z.string().default('support') }), req.body);
  const slug = b.label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  if (!slug || slug === 'super_admin') throw rule('Choose a different role name.');
  const out = await db.transaction(async trx => {
    const rbac = await getSetting(trx, 'rbac');
    const roles = getRoles(rbac);
    if (roles[slug]) throw rule('A role with a matching key already exists.');
    const next = { roles: { ...(rbac.roles || {}), [slug]: { label: b.label, desc: b.desc || 'Custom admin role', perms: [...(roles[b.cloneFrom]?.perms || ['dashboard.view'])] } } };
    await setSetting(trx, 'rbac', next, req.admin.email);
    await audit(trx, ctx(req), 'Custom role created', `${b.label} (cloned from ${roles[b.cloneFrom]?.label || b.cloneFrom})`);
    return { key: slug };
  });
  res.status(201).json({ data: out });
});

r.delete('/rbac/roles/:key', perm('team.manage'), async (req, res) => {
  const key = req.params.key;
  if (ROLES[key]) throw rule('Built-in roles cannot be deleted.');
  await db.transaction(async trx => {
    const rbac = await getSetting(trx, 'rbac');
    if (!rbac.roles?.[key]) throw notFound('Role');
    if (await trx('admins').where({ role: key }).first('id')) throw rule('Reassign admins on this role before deleting it.');
    const { [key]: gone, ...rest } = rbac.roles;
    await setSetting(trx, 'rbac', { roles: rest }, req.admin.email);
    await audit(trx, ctx(req), 'Custom role deleted', gone.label || key);
  });
  res.status(204).end();
});

r.post('/rbac/reset', perm('team.manage'), async (req, res) => {
  await db.transaction(async trx => {
    const rbac = await getSetting(trx, 'rbac');
    // Built-in roles back to factory permissions; custom roles are kept.
    const custom = Object.fromEntries(Object.entries(rbac.roles || {}).filter(([k]) => !ROLES[k]));
    await setSetting(trx, 'rbac', { roles: custom }, req.admin.email);
    await audit(trx, ctx(req), 'RBAC defaults restored', 'Built-in roles reset to factory permissions');
  });
  res.status(204).end();
});

r.put('/team/:id/overrides', perm('team.manage'), async (req, res) => {
  const b = parse(z.object({ allow: permList.default([]), deny: permList.default([]) }), req.body);
  const deny = b.deny.filter(p => !b.allow.includes(p));
  await db.transaction(async trx => {
    const a = await trx('admins').where({ id: req.params.id }).forUpdate().first();
    if (!a) throw notFound('Admin');
    if (a.role === 'super_admin') throw rule('Super admins always hold all permissions.');
    const value = b.allow.length || deny.length ? JSON.stringify({ allow: b.allow, deny }) : null;
    await trx('admins').where({ id: a.id }).update({ permOverrides: value, updatedAt: trx.fn.now() });
    await audit(trx, ctx(req), 'Admin permissions overridden', `${a.email}: +${b.allow.length} allowed, -${deny.length} denied`);
  });
  res.status(204).end();
});

/* ================= SAVED VIEWS ================= */
const PAGES = ['users', 'products', 'deals', 'support', 'audit'];
r.post('/views', async (req, res) => {
  const b = parse(z.object({
    page: z.enum(PAGES, { error: 'Invalid page for saved view' }),
    name: z.string().trim().min(2, 'Enter a view name (at least 2 characters)').max(40, 'Keep view names under 40 characters'),
    params: z.record(z.string(), z.any()).default({}), shared: z.boolean().default(false)
  }), req.body);
  const params = Object.fromEntries(Object.entries(b.params).filter(([, x]) => x !== '' && x != null));
  const view = await db.transaction(async trx => {
    const dup = await trx('savedViews').where({ page: b.page }).whereRaw('lower(name) = ?', [b.name.toLowerCase()])
      .where(w => w.where({ shared: true }).orWhere({ owner: req.admin.email })).first('id');
    if (dup) throw rule('A view with that name already exists on this page.');
    const [row] = await trx('savedViews').insert({ id: newId('vw'), page: b.page, name: b.name, shared: b.shared, owner: req.admin.email, params: JSON.stringify(params) }).returning('*');
    await audit(trx, ctx(req), 'Saved view created', `${b.page}: ${b.name}${b.shared ? ' (shared)' : ''}`);
    return row;
  });
  res.status(201).json({ data: view });
});
r.delete('/views/:id', async (req, res) => {
  await db.transaction(async trx => {
    const vw = await trx('savedViews').where({ id: req.params.id }).first();
    if (!vw) throw notFound('Saved view');
    if (vw.owner !== req.admin.email && req.admin.role !== 'super_admin') throw rule('Only the creator or a super admin can remove this view.');
    await trx('savedViews').where({ id: vw.id }).del();
    await audit(trx, ctx(req), 'Saved view deleted', `${vw.page}: ${vw.name}`);
  });
  res.status(204).end();
});

/* ================= AUTOMATIONS =================
   The portal evaluates triggers (segments need the whole dataset) and posts the matched user ids.
   The server decides who actually gets a message: active accounts, outside this rule's cooldown,
   capped at adminConfig.automationCap. The scheduled run is claimed with a row lock, so any number
   of open admin tabs or browsers send at most once per interval. */
const AUTO_INTERVAL_MS = 10 * 60e3;
const TZ = 'Asia/Kolkata';
const hourIn = (tz, d = new Date()) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hour12: false }).format(d)) % 24;
// Same placeholders as the admin portal templates: {name} = first name, {area} = area.
const fill = (s, u) => String(s || '').replace(/\{(name|first)\}/g, (u.name || 'there').split(/\s+/)[0]).replace(/\{area\}/g, u.area || 'your area');

r.post('/automations/tick', perm('automations.manage'), async (req, res) => {
  const out = await db.transaction(async trx => {
    await trx('settings').insert({ key: 'automationState', value: '{}', updatedBy: 'system' }).onConflict('key').ignore();
    const row = await trx('settings').where({ key: 'automationState' }).forUpdate().first('value');
    const state = row.value || {};
    const anyOn = await trx('automations').where({ enabled: true }).first('id');
    if (!anyOn || Date.now() - (state.lastAutoRun || 0) < AUTO_INTERVAL_MS) return { due: false };
    const cfg = await getAdminConfig(trx);
    const h = hourIn(TZ);
    const quiet = cfg.quietHours && (h >= 21 || h < 7);
    await setSetting(trx, 'automationState', { ...state, lastAutoRun: Date.now(), lastSkip: quiet ? 'quiet-hours' : null, claimedBy: req.admin.email }, req.admin.email);
    return { due: !quiet, reason: quiet ? 'quiet-hours' : null };
  });
  res.json({ data: out });
});

r.post('/automations/:id/run', perm('automations.manage'), async (req, res) => {
  const b = parse(z.object({
    mode: z.enum(['manual', 'auto']), userIds: z.array(v.id).max(5000), matched: z.number().int().min(0).default(0),
    title: z.string().trim().min(3).max(120), body: z.string().trim().min(10).max(1000), icon: z.string().max(8).default('📣')
  }), req.body);
  const cfg = await getAdminConfig(db);
  const out = await db.transaction(async trx => {
    const a = await trx('automations').where({ id: req.params.id }).forUpdate().first();
    if (!a) throw notFound('Automation');
    if (b.mode === 'auto' && !a.enabled) return { sent: 0 };
    const doc = a.rule;
    const since = new Date(Date.now() - (doc.cooldownDays || 0) * 86400e3);
    const cooling = new Set((await trx('automationHits').where({ ruleId: a.id }).where('at', '>', since).whereIn('userId', b.userIds).select('userId')).map(x => x.userId));
    const users = await trx('users').whereIn('id', b.userIds.filter(id => !cooling.has(id))).where({ status: 'active' }).select('id', 'name', 'area', 'isBuyer', 'isSeller');
    const cap = cfg.automationCap || 200;
    const batch = users.slice(0, cap);
    const now = new Date();
    const notes = batch.map(u => ({ id: newId('n'), userId: u.id, role: u.isSeller && !u.isBuyer ? 'seller' : 'buyer', icon: b.icon, title: fill(b.title, u), body: fill(b.body, u), fromAdmin: true }));
    for (let i = 0; i < notes.length; i += 500) await trx('notifications').insert(notes.slice(i, i + 500));
    for (let i = 0; i < batch.length; i += 500) {
      await trx('automationHits').insert(batch.slice(i, i + 500).map(u => ({ ruleId: a.id, userId: u.id, at: now }))).onConflict(['ruleId', 'userId']).merge(['at']);
    }
    if (batch.length) await trx('adminMessages').insert({ id: newId('m'), by: b.mode === 'auto' ? `automation (${req.admin.email})` : req.admin.email, title: b.title, body: b.body, icon: b.icon,
      audience: `Automation · ${doc.name}`, template: doc.template || 'custom', userIds: JSON.stringify(batch.map(u => u.id)), delivered: batch.length });
    const runEntry = { at: now.getTime(), mode: b.mode, by: req.admin.email, matched: b.matched || b.userIds.length, sent: batch.length, capped: users.length > cap };
    const next = { ...doc, runs: [runEntry, ...(doc.runs || [])].slice(0, 30), lastRunAt: now.getTime(), totalSent: (doc.totalSent || 0) + batch.length };
    await trx('automations').where({ id: a.id }).update({ rule: JSON.stringify(next), updatedAt: trx.fn.now() });
    await audit(trx, ctx(req), b.mode === 'auto' ? 'Automation ran' : 'Automation run manually', `${doc.name}: ${batch.length} message(s) sent`);
    return { sent: batch.length, cooling: cooling.size };
  });
  res.json({ data: out });
});

r.patch('/automations/config', perm('automations.manage'), async (req, res) => {
  const b = parse(z.object({ quietHours: z.boolean().optional(), automationCap: z.coerce.number().int().min(1, 'Cap must be 1–1000').max(1000, 'Cap must be 1–1000').optional() }), req.body);
  await db.transaction(async trx => {
    const cfg = await getAdminConfig(trx);
    await setSetting(trx, 'adminConfig', { ...cfg, ...b }, req.admin.email);
    await audit(trx, ctx(req), 'Automation settings changed', Object.entries(b).map(([k, x]) => `${k}: ${x}`).join(', '));
  });
  res.status(204).end();
});

/* ================= DATA ================= */
r.post('/backup/downloaded', perm('data.manage'), async (req, res) => {
  await audit(db, ctx(req), 'Backup downloaded', '');
  res.status(204).end();
});

export const rolesFor = async q => getRoles(await getSetting(q, 'rbac'));
export { permissionsFor };
