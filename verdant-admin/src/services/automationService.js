/* Automation rules → /v1/admin/automations/*.
   The portal evaluates triggers (segments need the full dataset) and sends the matched user ids;
   the server applies cooldowns and the cap, sends, records the run, and claims scheduled runs with
   a lock so several open admin tabs or browsers never double-send. */
import { call, fail, enc } from './core';
import { getSnapshot } from '../data/store';
import { TRIGGERS, evaluate, isDue } from '../data/automations';
import { TEMPLATES } from './messageService';
import { uid } from '../lib/format';

export const ruleCopy = r => {
  const t = TEMPLATES[r.template] || TEMPLATES.custom;
  return { icon: r.icon || t.icon, title: r.title || t.title, body: r.body || t.body };
};

const find = id => {
  const r = (getSnapshot()?.automations || []).find(x => x.id === id);
  if (!r) fail('Automation not found.');
  return r;
};

async function sendRule(api, rule, mode) {
  const { matched, eligible } = evaluate(getSnapshot(), rule);
  const copy = ruleCopy(rule);
  const out = await api.post(`/v1/admin/automations/${enc(rule.id)}/run`, { mode, userIds: eligible.map(u => u.id), matched: matched.length, ...copy });
  return out?.sent || 0;
}

export function runRuleNow(actor, ruleId) {
  const rule = find(ruleId);
  return call(actor, 'automations.manage', api => sendRule(api, rule, 'manual'));
}

/** Scheduled run: the server decides whether a run is due (and quiet hours); only the tab that wins the claim sends. */
export async function runDueAutomations(actor) {
  const snap = getSnapshot();
  if (!snap || !isDue(snap)) return 0;
  return call(actor, 'automations.manage', async api => {
    const { due } = await api.post('/v1/admin/automations/tick');
    if (!due) return 0;
    let total = 0;
    for (const r of getSnapshot().automations.filter(x => x.enabled)) total += await sendRule(api, r, 'auto');
    return total;
  });
}

const docOf = r => ({ id: r.id, name: r.name, trigger: r.trigger, template: r.template, title: r.title, body: r.body, icon: r.icon, cooldownDays: r.cooldownDays, enabled: !!r.enabled, createdBy: r.createdBy, createdAt: r.createdAt, updatedAt: r.updatedAt, updatedBy: r.updatedBy });

export function saveRule(actor, input) {
  const name = String(input.name || '').trim();
  if (name.length < 3) fail('Give the automation a name.');
  if (!TRIGGERS[input.trigger]) fail('Choose when it should run.');
  const cd = Number(input.cooldownDays);
  if (!Number.isFinite(cd) || cd < 1 || cd > 90) fail('Cooldown must be between 1 and 90 days.');
  if (String(input.title || '').trim().length < 3 || String(input.body || '').trim().length < 10) fail('Write a title and a message.');
  const prev = input.id ? (getSnapshot()?.automations || []).find(x => x.id === input.id) : null;
  const doc = {
    ...(prev ? docOf(prev) : { id: uid('auto'), enabled: false, createdBy: actor.email, createdAt: Date.now() }),
    name, trigger: input.trigger, template: input.template || 'custom', title: input.title.trim(), body: input.body.trim(), icon: input.icon || '📣', cooldownDays: cd,
    ...(prev ? { updatedAt: Date.now(), updatedBy: actor.email } : {})
  };
  return call(actor, 'automations.manage', async api => { await api.put(`/v1/admin/automations/${enc(doc.id)}`, doc); return doc.id; });
}

export function setRuleEnabled(actor, ruleId, enabled) {
  const r = find(ruleId);
  return call(actor, 'automations.manage', api => api.put(`/v1/admin/automations/${enc(r.id)}`, { ...docOf(r), enabled: !!enabled }));
}

export function deleteRule(actor, ruleId) {
  return call(actor, 'automations.manage', api => api.del(`/v1/admin/automations/${enc(ruleId)}`));
}

export function setAutomationConfig(actor, patch) {
  if (patch.automationCap != null && !(patch.automationCap >= 1 && patch.automationCap <= 1000)) fail('Cap must be 1–1000.');
  return call(actor, 'automations.manage', api => api.patch('/v1/admin/automations/config', patch));
}
