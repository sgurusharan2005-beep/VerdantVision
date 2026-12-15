/* Admin settings, team, audit, automations, dashboard and the transition snapshot. */
import { Router } from 'express';
import db, { ping } from '../../db/index.js';
import config from '../../config/index.js';
import { realtimeStatus } from '../../realtime/index.js';
import { JOBS, runJob } from '../../jobs/index.js';
import { parse, v, z, page } from '../../lib/validate.js';
import { rule, notFound } from '../../lib/errors.js';
import { newId, round2 } from '../../lib/util.js';
import { audit, getRules, getAdminConfig, getSetting, setSetting } from '../../domain/common.js';
import { DEFAULT_RULES, DEFAULT_ADMIN_CONFIG, can, getRoles } from '../../domain/constants.js';
import { adminDTO, adminUserDTO, productDTO, dealDTO, txnDTO, ticketDTO, notifDTO } from '../../domain/dto.js';
import { requirePerm as perm, ctx } from '../../middleware/index.js';
import { PASSWORD_RULE, hashPassword } from './auth.js';
import { revokeAllFor } from '../auth/tokens.js';

const r = Router();
export default r;

/* ================= MARKETPLACE RULES & POLICIES ================= */
export function validateRules(S) {
  if (Object.values(S).some(x => !Number.isFinite(x) || x < 0)) return 'All values must be zero or more.';
  if (S.COMMISSION > 0.5) return 'Commission cannot exceed 50%.';
  if (S.DEAL_FEE <= 0) return 'Deal fee must be more than zero.';
  if ([S.CANCEL_REFUND, S.REJECT_REFUND, S.SELLER_CANCEL_REFUND].some(x => x > S.DEAL_FEE)) return 'Refunds cannot be more than the deal fee.';
  if (S.CANCEL_HOURS < 0.5 || S.CANCEL_HOURS > 72) return 'Cancellation window must be between 0.5 and 72 hours.';
  return null;
}

r.get('/settings', perm('dashboard.view'), async (req, res) => {
  res.json({ data: { rules: await getRules(db), adminConfig: await getAdminConfig(db), verifyMode: await getSetting(db, 'verifyMode') } });
});

r.put('/settings/rules', perm('settings.rules'), async (req, res) => {
  const S = parse(z.object(Object.fromEntries(Object.keys(DEFAULT_RULES).map(k => [k, z.coerce.number()]))), req.body);
  const clean = Object.fromEntries(Object.entries(S).map(([k, x]) => [k, round2(x)]));
  clean.COMMISSION = Math.round(S.COMMISSION * 10000) / 10000;
  const err = validateRules(clean); if (err) throw rule(err);
  const cur = await getRules(db);
  const changes = Object.keys(clean).filter(k => cur[k] !== clean[k]).map(k => `${k}: ${cur[k]} → ${clean[k]}`);
  if (!changes.length) throw rule('Nothing changed.');
  await db.transaction(async trx => { await setSetting(trx, 'rules', clean, req.admin.email); await audit(trx, ctx(req), 'Marketplace rules updated', changes.join(', ')); });
  res.json({ data: clean });
});

r.put('/settings/policies', perm('settings.rules'), async (req, res) => {
  const shape = Object.fromEntries(Object.entries(DEFAULT_ADMIN_CONFIG).map(([k, d]) => [k, typeof d === 'boolean' ? z.boolean() : z.coerce.number().positive('All policy values must be positive numbers')]));
  const C = parse(z.object(shape).refine(c => c.idleMinutes >= 5 && c.idleMinutes <= 480, { path: ['idleMinutes'], message: 'Idle sign-out must be between 5 and 480 minutes' }), req.body);
  const cur = await getAdminConfig(db);
  const changes = Object.keys(C).filter(k => cur[k] !== C[k]).map(k => `${k}: ${cur[k]} → ${C[k]}`);
  if (!changes.length) throw rule('Nothing changed.');
  await db.transaction(async trx => { await setSetting(trx, 'adminConfig', C, req.admin.email); await audit(trx, ctx(req), 'Admin policies updated', changes.join(', ')); });
  res.json({ data: C });
});

/* ================= TEAM (RBAC) ================= */
r.get('/team', perm('team.manage'), async (req, res) => res.json({ data: (await db('admins').orderBy('createdAt')).map(adminDTO) }));

r.post('/team', perm('team.manage'), async (req, res) => {
  const roles = getRoles(await getSetting(db, 'rbac'));
  const b = parse(z.object({ name: v.name, email: v.email, role: z.string().refine(k => roles[k], 'Choose a role'), password: PASSWORD_RULE }), req.body);
  if (await db('admins').whereRaw('lower(email) = ?', [b.email]).first('id')) throw rule('An admin with this email already exists.', 'DUPLICATE');
  const passwordHash = await hashPassword(b.password);
  const a = await db.transaction(async trx => {
    const [row] = await trx('admins').insert({ id: newId('adm'), email: b.email, name: b.name, role: b.role, passwordHash, mustChangePassword: true, createdBy: req.admin.email }).returning('*');
    await audit(trx, ctx(req), 'Admin added', `${b.name} <${b.email}> as ${roles[b.role].label}`);
    return row;
  });
  res.status(201).json({ data: adminDTO(a) });
});

r.patch('/team/:id', perm('team.manage'), async (req, res) => {
  const roles = getRoles(await getSetting(db, 'rbac'));
  const b = parse(z.object({ role: z.string().refine(k => roles[k], 'Unknown role').optional(), active: z.boolean().optional() }), req.body);
  const a = await db.transaction(async trx => {
    const a = await trx('admins').where({ id: req.params.id }).forUpdate().first();
    if (!a) throw notFound('Admin');
    if (a.id === req.admin.id && (b.active === false || (b.role && b.role !== a.role))) throw rule("You can't change your own role or deactivate yourself.");
    const losingSuper = a.role === 'super_admin' && ((b.role && b.role !== 'super_admin') || b.active === false);
    if (losingSuper) {
      const [{ n }] = await trx('admins').where({ role: 'super_admin', active: true }).count({ n: '*' });
      if (n <= 1) throw rule('Keep at least one active super admin.');
    }
    const changes = [];
    if (b.role && b.role !== a.role) changes.push(`role ${a.role} → ${b.role}`);
    if (b.active !== undefined && b.active !== a.active) changes.push(b.active ? 'reactivated' : 'deactivated');
    if (!changes.length) return a;
    const [row] = await trx('admins').where({ id: a.id }).update({ ...b, updatedAt: trx.fn.now() }).returning('*');
    if (b.active === false || b.role) await revokeAllFor(trx, 'admin', a.id); // new permissions take effect on next sign-in
    await audit(trx, ctx(req), 'Admin updated', `${a.email}: ${changes.join(', ')}`);
    return row;
  });
  res.json({ data: adminDTO(a) });
});

r.post('/team/:id/password', perm('team.manage'), async (req, res) => {
  const { password } = parse(z.object({ password: PASSWORD_RULE }), req.body);
  const hash = await hashPassword(password);
  await db.transaction(async trx => {
    const a = await trx('admins').where({ id: req.params.id }).first('id', 'email');
    if (!a) throw notFound('Admin');
    await trx('admins').where({ id: a.id }).update({ passwordHash: hash, mustChangePassword: a.id !== req.admin.id, failedLogins: 0, lockedUntil: null, updatedAt: trx.fn.now() });
    await revokeAllFor(trx, 'admin', a.id);
    await audit(trx, ctx(req), 'Admin password reset', a.email);
  });
  res.status(204).end();
});

/* ================= AUDIT ================= */
r.get('/audit', perm('audit.view'), async (req, res) => {
  const q = parse(page.extend({ by: z.string().optional(), refId: z.string().optional(), action: z.string().max(80).optional() }), req.query);
  const rows = await db('auditLog').modify(x => {
    if (q.by) x.where({ by: q.by });
    if (q.refId) x.whereRaw("ref->>'id' = ?", [q.refId]);
    if (q.action) x.whereILike('action', `%${q.action}%`);
  }).orderBy('at', 'desc').limit(q.limit).offset(q.offset);
  res.json({ data: rows.map(a => ({ ...a, id: String(a.id) })) });
});

/* ================= AUTOMATIONS (rule documents; evaluation runs in the admin portal for now) ================= */
r.get('/automations', perm('automations.manage'), async (req, res) => res.json({ data: (await db('automations').orderBy('createdAt')).map(a => ({ ...a.rule, id: a.id, enabled: a.enabled })) }));
r.put('/automations/:id', perm('automations.manage'), async (req, res) => {
  const ruleDoc = parse(z.object({ name: z.string().trim().min(3).max(80), enabled: z.boolean().default(false) }).passthrough(), req.body);
  const { enabled, ...doc } = ruleDoc;
  const id = req.params.id;
  await db.transaction(async trx => {
    const prev = await trx('automations').where({ id }).forUpdate().first();
    // Run history and counters are owned by the server (POST …/run); a save never overwrites them.
    if (prev) Object.assign(doc, { runs: prev.rule.runs || [], lastRunAt: prev.rule.lastRunAt, totalSent: prev.rule.totalSent || 0 });
    await trx('automations').insert({ id, rule: JSON.stringify({ ...doc, id }), enabled, updatedBy: req.admin.email }).onConflict('id').merge(['rule', 'enabled', 'updatedBy', 'updatedAt']);
    if (enabled && !prev?.enabled) {
      const st = await getSetting(trx, 'automationState');
      await setSetting(trx, 'automationState', { ...st, lastAutoRun: Date.now() }, req.admin.email);
    }
    await audit(trx, ctx(req), prev ? (prev.enabled !== enabled ? (enabled ? 'Automation turned on' : 'Automation turned off') : 'Automation edited') : 'Automation created', doc.name);
  });
  res.json({ data: { ...doc, id, enabled } });
});
r.delete('/automations/:id', perm('automations.manage'), async (req, res) => {
  await db.transaction(async trx => {
    const a = await trx('automations').where({ id: req.params.id }).first();
    if (!a) throw notFound('Automation');
    await trx('automations').where({ id: a.id }).del();
    await audit(trx, ctx(req), 'Automation deleted', a.rule?.name || a.id);
  });
  res.status(204).end();
});

/* ================= DASHBOARD ================= */
r.get('/dashboard', perm('dashboard.view'), async (req, res) => {
  const cfg = await getAdminConfig(db);
  const since = new Date(Date.now() - 30 * 86400e3);
  const [[u], [p], [d], [t], [adj], [stale]] = await Promise.all([
    db('users').select(db.raw('count(*) as total, count(*) filter (where is_buyer) as buyers, count(*) filter (where is_seller) as sellers, count(*) filter (where status = \'blocked\') as blocked, count(*) filter (where created_at > ?) as new30', [since])),
    db('products').select(db.raw('count(*) filter (where status = \'live\' and not hidden) as live, count(*) filter (where status = \'pending\') as pending_verification')),
    db('deals').where('createdAt', '>', since).select(db.raw('count(*) as requests30, count(*) filter (where status = \'received\') as completed30, coalesce(sum(amount) filter (where status = \'received\'), 0) as gmv30, coalesce(sum(commission), 0) as commission30, coalesce(sum(fee - refund), 0) as fees30')),
    db('tickets').whereIn('status', ['open', 'in_progress', 'waiting']).count({ openTickets: '*' }),
    db('adjustments').where({ status: 'pending' }).count({ pendingAdjustments: '*' }),
    db('deals').where({ status: 'pending' }).where('createdAt', '<', new Date(Date.now() - cfg.staleDealHours * 3600e3)).count({ staleDeals: '*' })
  ]);
  res.json({ data: { users: u, products: p, deals: d, ...t, ...adj, ...stale } });
});

/* ================= SNAPSHOT (transition bridge) =================
   The whole dataset in the exact shape of the admin portal's localStorage DB, so the
   portal can switch its data adapter (src/data/store.js) to the API in one step and keep
   its client-side analytics (segments, risk, forecasts) unchanged. Fields the caller's
   role may not see are left empty. Fine for thousands of rows; move heavy pages to the
   paginated endpoints above as data grows. */
r.get('/snapshot', perm('dashboard.view'), async (req, res) => {
  const A = req.admin;
  const [views, hits] = await Promise.all([
    db('savedViews').where(w => w.where({ shared: true }).orWhere({ owner: A.email })).orderBy('createdAt'),
    can(A, 'automations.manage') ? db('automationHits').select() : []
  ]);
  const automationHits = {}; hits.forEach(h => { (automationHits[h.ruleId] ||= {})[h.userId] = h.at; });
  const [users, notes, products, deals, messages, tickets, txns, adjustments, auditRows, broadcasts, adminMessages, automations, risk, admins, notifications] = await Promise.all([
    db('users'), db('userNotes').orderBy('createdAt', 'desc'), db('products'), db('deals').orderBy('createdAt', 'desc'), db('dealMessages').orderBy('createdAt'),
    db('tickets').orderBy('createdAt', 'desc'),
    can(A, 'finance.view') || can(A, 'users.view') ? db('txns').orderBy('createdAt', 'desc').limit(20000) : [],
    can(A, 'finance.view') || can(A, 'wallet.request') ? db('adjustments').orderBy('createdAt', 'desc') : [],
    can(A, 'audit.view') ? db('auditLog').orderBy('at', 'desc').limit(2000) : [],
    db('broadcasts').orderBy('createdAt', 'desc'), db('adminMessages').orderBy('createdAt', 'desc').limit(500),
    db('automations'), db('riskCases'), db('admins').orderBy('createdAt'),
    db('notifications').where({ fromAdmin: true }).orderBy('createdAt', 'desc').limit(5000)
  ]);
  const notesBy = {}; notes.forEach(n => (notesBy[n.userId] ||= []).push({ id: n.id, by: n.by, text: n.text, at: n.createdAt }));
  const msgsBy = {}; messages.forEach(m => (msgsBy[m.dealId] ||= []).push(m));
  res.json({ data: {
    version: 1,
    settings: await getRules(db),
    adminConfig: await getAdminConfig(db),
    session: { verifyMode: await getSetting(db, 'verifyMode') },
    rbac: await getSetting(db, 'rbac'),
    savedViews: views,
    automationHits,
    automationState: await getSetting(db, 'automationState'),
    me: { id: A.id, email: A.email, name: A.name, role: A.role, mustChangePassword: A.mustChangePassword, permissions: [...A.perms] },
    users: users.map(u => ({ ...adminUserDTO(u), adminNotes: notesBy[u.id] || [] })),
    products: products.map(p => productDTO(p, { admin: true })),
    deals: deals.map(d => dealDTO(d, msgsBy[d.id] || [], { admin: true })),
    reports: tickets.map(t => ticketDTO(t, { admin: true })),
    txns: txns.map(txnDTO),
    adjustments: adjustments.map(a => ({ ...a, at: a.createdAt })),
    audit: auditRows.map(a => ({ ...a, id: String(a.id) })),
    broadcasts: broadcasts.map(b => ({ ...b, at: b.createdAt })),
    messages: adminMessages.map(m => ({ ...m, at: m.createdAt })),
    notifications: notifications.map(notifDTO),
    automations: automations.map(a => ({ ...a.rule, id: a.id, enabled: a.enabled })),
    riskCases: Object.fromEntries(risk.map(x => [x.userId, { status: x.status, signature: x.signature, note: x.note, by: x.by, at: x.at }])),
    admins: can(A, 'team.manage') ? admins.map(adminDTO) : admins.filter(a => a.active).map(a => ({ id: a.id, email: a.email, name: a.name, role: a.role, active: a.active, ...(a.permOverrides ? { permOverrides: a.permOverrides } : {}) }))
  } });
});

/* ================= SYSTEM DIAGNOSTICS & MAINTENANCE JOBS ================= */
r.get('/system/status', perm('data.manage'), async (req, res) => {
  const t0 = Date.now();
  await ping();
  const latencyMs = Date.now() - t0;
  const [auto, pushP, pushF, subs, pays, otps, toks] = await Promise.all([
    db('products').where({ status: 'pending', verifyMode: 'auto' }).count({ n: '*' }),
    db('notifications').whereIn('pushStatus', ['pending', 'sending']).count({ n: '*' }),
    db('notifications').where({ pushStatus: 'failed' }).count({ n: '*' }),
    db('pushSubscriptions').count({ n: '*' }),
    db('payments').where({ status: 'created' }).where('createdAt', '<', new Date(Date.now() - 2 * 86400e3)).count({ n: '*' }),
    db('otpCodes').where('createdAt', '<', new Date(Date.now() - 7 * 86400e3)).count({ n: '*' }),
    db('refreshTokens').where('expiresAt', '<', new Date(Date.now() - 86400e3)).count({ n: '*' })
  ]);
  res.json({
    data: {
      db: { ok: true, latencyMs },
      realtime: realtimeStatus(),
      drivers: { storage: config.STORAGE_DRIVER, sms: config.SMS_DRIVER, payments: config.PAYMENT_DRIVER, push: config.PUSH_DRIVER },
      queues: {
        pendingAutoVerify: Number(auto[0].n),
        pushPending: Number(pushP[0].n),
        pushFailed: Number(pushF[0].n),
        pushDevices: Number(subs[0].n),
        abandonedPayments: Number(pays[0].n),
        expiredOtps: Number(otps[0].n),
        expiredTokens: Number(toks[0].n)
      },
      jobs: Object.keys(JOBS)
    }
  });
});

r.post('/system/jobs/:name', perm('data.manage'), async (req, res) => {
  const out = await runJob(req.params.name);
  await audit(db, ctx(req), 'Maintenance job run', `${out.job} (${out.ms} ms) — ${JSON.stringify(out.result)}`);
  res.json({ data: out });
});
