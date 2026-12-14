import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDB } from '../data/store';
import { useAuth } from '../context/AuthContext';
import { TRIGGERS, evaluate, AUTO_INTERVAL_MIN, inQuietHours } from '../data/automations';
import { runRuleNow, saveRule, setRuleEnabled, deleteRule, setAutomationConfig, ruleCopy } from '../services/automationService';
import { TEMPLATES, fill } from '../services/messageService';
import { TEMPLATE_LABELS } from '../components/MessageComposer';
import { ago, fmtDateTime } from '../lib/format';
import { PageHead, Card, Kpi, Button, Chip, Modal, Field, Empty, ConfirmDialog, DataTable, Avatar, Banner, useAction } from '../components/ui';
import { useToast } from '../context/ToastContext';

function Switch({ on, onChange, label, disabled }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} className={`switch ${on ? 'on' : ''}`} onClick={() => onChange(!on)}><i /></button>;
}

function Editor({ open, onClose, rule }) {
  const { admin } = useAuth();
  const toast = useToast();
  const blank = { name: '', trigger: 'seg:atrisk', template: 'winback', cooldownDays: 14 };
  const [f, setF] = useState(blank);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { const base = rule || blank; setF({ ...base, ...ruleCopy({ ...base, template: base.template || TRIGGERS[base.trigger].template }) }); setErr(null); } }, [open, rule]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const applyTpl = k => { const t = TEMPLATES[k]; setF(x => ({ ...x, template: k, title: t.title, body: t.body, icon: t.icon })); };
  const save = async () => { setBusy(true); setErr(null); try { await saveRule(admin, f); toast(rule ? 'Automation updated' : 'Automation created (off — review, then switch it on)'); onClose(); } catch (e) { setErr(e.message); } finally { setBusy(false); } };
  const groups = [...new Set(Object.values(TRIGGERS).map(t => t.group))];
  return (
    <Modal open={open} onClose={busy ? undefined : onClose} size="wide" title={rule ? 'Edit automation' : 'New automation'}
      footer={<><Button onClick={onClose} disabled={busy}>Cancel</Button><Button variant="primary" loading={busy} onClick={save}>Save</Button></>}>
      <div className="composer-grid">
        <div>
          <Field label="Name" htmlFor="au-name"><input id="au-name" className="input" value={f.name} maxLength={60} onChange={e => set('name', e.target.value)} placeholder="e.g. Win back at-risk buyers" /></Field>
          <Field label="When" hint={TRIGGERS[f.trigger]?.desc}>
            <select className="input" value={f.trigger} onChange={e => { set('trigger', e.target.value); if (!rule) applyTpl(TRIGGERS[e.target.value].template); }}>
              {groups.map(g => <optgroup key={g} label={g}>{Object.entries(TRIGGERS).filter(([, t]) => t.group === g).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}</optgroup>)}
            </select>
          </Field>
          <Field label="Then send" hint="In-app message. {name} and {area} are personalised.">
            <select className="input" value={f.template} onChange={e => applyTpl(e.target.value)}>{Object.keys(TEMPLATES).map(k => <option key={k} value={k}>{TEMPLATE_LABELS[k] || k}</option>)}</select>
          </Field>
          <Field label="Title"><input className="input" value={f.title || ''} maxLength={70} onChange={e => set('title', e.target.value)} /></Field>
          <Field label="Message"><textarea className="input" rows={4} maxLength={400} value={f.body || ''} onChange={e => set('body', e.target.value)} /></Field>
          <Field label="Don't message the same person again for" hint="Cooldown per person for this automation"><div className="prefix"><input className="input" type="number" min={1} max={90} value={f.cooldownDays} onChange={e => set('cooldownDays', e.target.value)} /><span>days</span></div></Field>
          {err && <p className="err" role="alert">{err}</p>}
        </div>
        <div className="phone-col">
          <span className="lbl">Preview</span>
          <div className="phone"><div className="phone-bar"><span>9:41</span><span>Verdant Vision</span></div>
            <div className="notif"><span className="notif-ic">{f.icon}</span><div><b>{fill(f.title, { name: 'Customer', area: 'Their area' }) || 'Title'}</b><p>{fill(f.body, { name: 'Customer', area: 'Their area' })}</p><small>now</small></div></div></div>
          <p className="hint mt-s">Preview with example values: {'{name}'} → the customer's first name, {'{area}'} → their neighbourhood.</p>
        </div>
      </div>
    </Modal>
  );
}

function Preview({ open, onClose, rule, db }) {
  if (!open || !rule) return null;
  const ev = evaluate(db, rule), copy = ruleCopy(rule);
  return (
    <Modal open onClose={onClose} size="wide" title={`Dry run · ${rule.name}`} footer={<Button onClick={onClose}>Close</Button>}>
      <p className="muted">Nothing is sent. This is who would get the message if the automation ran right now.</p>
      <div className="mini-kpis mt-s"><div><small>Match the condition</small><b>{ev.matched.length}</b></div><div><small>Would receive</small><b>{ev.eligible.length}</b></div><div><small>In cooldown</small><b>{ev.cooling.length}</b></div><div><small>Per-run cap</small><b>{db.adminConfig.automationCap}</b></div></div>
      <div className="dry-grid mt">
        <ul className="mini-list dry-list">
          {ev.matched.slice(0, 50).map(u => <li key={u.id}><Link to={`/users/${u.id}`} onClick={onClose}><Avatar name={u.name} size={28} /><span><b>{u.name}</b><small>{u.area}</small></span>{ev.cooling.includes(u) ? <Chip tone="muted">cooldown</Chip> : <Chip tone="ok">will receive</Chip>}</Link></li>)}
          {!ev.matched.length && <li className="hint">Nobody matches right now.</li>}
        </ul>
        {ev.eligible[0] && <div className="notif static"><span className="notif-ic">{copy.icon}</span><div><b>{fill(copy.title, ev.eligible[0])}</b><p>{fill(copy.body, ev.eligible[0])}</p><small>to {ev.eligible[0].name}</small></div></div>}
      </div>
    </Modal>
  );
}

export default function Automations() {
  const db = useDB();
  const { admin, can } = useAuth();
  const [exec, pending] = useAction();
  const [edit, setEdit] = useState(null);
  const [preview, setPreview] = useState(null);
  const [del, setDel] = useState(null);
  const [runConfirm, setRunConfirm] = useState(null);
  const manage = can('automations.manage');
  const rules = db.automations || [];
  const evals = useMemo(() => Object.fromEntries(rules.map(r => [r.id, evaluate(db, r)])), [db, rules]);
  const C = db.adminConfig, st = db.automationState || {};
  const history = rules.flatMap(r => (r.runs || []).map((x, i) => ({ ...x, id: `${r.id}-${i}`, rule: r.name }))).sort((a, b) => b.at - a.at);
  const sent30 = history.filter(h => h.at > Date.now() - 30 * 864e5).reduce((a, h) => a + h.sent, 0);
  const nextRun = st.lastAutoRun ? st.lastAutoRun + AUTO_INTERVAL_MIN * 60e3 : null;
  const quiet = inQuietHours(C);

  return (
    <>
      <PageHead kicker="Customers" title="Automations" sub="Lifecycle messages that send themselves when a customer's situation changes, with cooldowns and quiet hours built in.">
        {manage && <Button variant="primary" icon="plus" onClick={() => setEdit({})}>New automation</Button>}
      </PageHead>
      <div className="kpis">
        <Kpi icon="⚡" label="Active automations" value={`${rules.filter(r => r.enabled).length}/${rules.length}`} sub="Switched on" />
        <Kpi icon="📨" label="Messages sent · 30 days" value={sent30} sub={`${history.length} runs logged`} />
        <Kpi icon="🎯" label="Reachable right now" value={rules.filter(r => r.enabled).reduce((a, r) => a + evals[r.id].eligible.length, 0)} sub="Across active automations, after cooldowns" />
        <Kpi icon={quiet ? '🌙' : '⏱️'} label="Scheduler" value={quiet && C.quietHours ? 'Quiet hours' : rules.some(r => r.enabled) ? 'Running' : 'Idle'} sub={nextRun && rules.some(r => r.enabled) ? `Next check ${nextRun > Date.now() ? 'in ' + Math.ceil((nextRun - Date.now()) / 60e3) + ' min' : 'now'}` : 'Switch an automation on to start'} tone={quiet && C.quietHours ? 'sun' : ''} />
      </div>

      <Banner tone="info" icon="clock">Checks every {AUTO_INTERVAL_MIN} minutes while an Operations or Super admin has the portal open. Safe across tabs (one run only). In production this becomes a server cron job using the same rules.</Banner>

      <div className="grid-3">
        <div className="span-2 stack">
          {!rules.length && <Card><Empty icon="⚡" title="No automations yet" action={manage && <Button variant="primary" onClick={() => setEdit({})}>Create one</Button>} /></Card>}
          {rules.map(r => {
            const ev = evals[r.id], t = TRIGGERS[r.trigger], copy = ruleCopy(r);
            return (
              <div key={r.id} className={`card auto ${r.enabled ? 'on' : ''}`}>
                <div className="auto-head">
                  <span className="auto-ic" aria-hidden="true">{copy.icon}</span>
                  <div className="grow"><b className="auto-name">{r.name}</b>
                    <div className="auto-flow"><span><small>When</small>{t?.label || r.trigger}</span><span className="auto-arrow" aria-hidden="true">→</span><span><small>Send</small>“{copy.title.replace('{name}', '…').replace('{area}', '…')}”</span></div>
                  </div>
                  <Switch on={!!r.enabled} disabled={!manage || pending === 't' + r.id} label={`${r.name} ${r.enabled ? 'on' : 'off'}`} onChange={v => exec('t' + r.id, () => setRuleEnabled(admin, r.id, v), v ? 'Automation on' : 'Automation off')} />
                </div>
                <div className="auto-foot">
                  <span className="row-tight"><Chip tone={ev.eligible.length ? 'info' : 'muted'}>{ev.eligible.length} would receive now</Chip>{ev.cooling.length > 0 && <Chip tone="muted">{ev.cooling.length} in cooldown</Chip>}<span className="hint">Cooldown {r.cooldownDays}d · {r.totalSent || 0} sent total{r.lastRunAt ? ` · last run ${ago(r.lastRunAt)}` : ''}</span></span>
                  <span className="row-tight">
                    <Button size="sm" icon="eye" onClick={() => setPreview(r)}>Dry run</Button>
                    {manage && <Button size="sm" icon="send" disabled={!ev.eligible.length} loading={pending === 'r' + r.id} onClick={() => setRunConfirm(r)}>Run now</Button>}
                    {manage && <Button size="sm" variant="ghost" onClick={() => setEdit(r)}>Edit</Button>}
                    {manage && <Button size="sm" variant="ghost" onClick={() => setDel(r)} aria-label={`Delete ${r.name}`}><span className="danger-text">Delete</span></Button>}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
        <div className="stack">
          <Card title="Guardrails">
            <div className="stack">
              <div className="row-between"><span><b>Quiet hours</b><small className="block muted">No automatic messages 9 pm – 7 am</small></span><Switch on={!!C.quietHours} disabled={!manage} label="Quiet hours" onChange={v => exec('q', () => setAutomationConfig(admin, { quietHours: v }), 'Saved')} /></div>
              <div className="row-between"><span><b>Max per run</b><small className="block muted">Per automation, protects against mistakes</small></span>
                <select className="input input-sm" style={{ minWidth: 90 }} disabled={!manage} value={C.automationCap} onChange={e => exec('c', () => setAutomationConfig(admin, { automationCap: +e.target.value }), 'Saved')}>{[25, 50, 100, 200, 500].map(n => <option key={n} value={n}>{n}</option>)}</select></div>
              <p className="hint">Suspended users are always skipped. New automations start switched off. Every run is in the audit log and the Messages sent list.</p>
            </div>
          </Card>
          <Card title="Run history" pad={false}>
            <DataTable rows={history} pageSize={8} dense empty={<Empty icon="🕒" title="No runs yet" />} columns={[
              { key: 'r', label: 'Automation', render: h => <span><b>{h.rule}</b><small className="block muted">{h.mode === 'auto' ? 'Scheduled' : `Manual · ${h.by.split('@')[0]}`}</small></span> },
              { key: 's', label: 'Sent', align: 'right', render: h => <span title={`${h.matched} matched`}>{h.sent}{h.capped ? ' (cap)' : ''}</span> },
              { key: 'at', label: 'When', render: h => <span title={fmtDateTime(h.at)}>{ago(h.at)}</span>, sort: h => h.at }]} />
          </Card>
        </div>
      </div>

      <Editor open={!!edit} onClose={() => setEdit(null)} rule={edit?.id ? edit : null} />
      <Preview open={!!preview} onClose={() => setPreview(null)} rule={preview} db={db} />
      <ConfirmDialog open={!!runConfirm} onClose={() => setRunConfirm(null)} title={`Run “${runConfirm?.name}” now?`} confirmLabel={`Send to ${runConfirm ? Math.min(evals[runConfirm.id]?.eligible.length || 0, C.automationCap) : 0}`}
        body="Sends the message immediately to everyone eligible (ignores quiet hours, respects cooldowns and the cap)."
        onConfirm={async () => { const r = runConfirm; await exec('r' + r.id, () => runRuleNow(admin, r.id), n => `Sent to ${n} ${n === 1 ? 'person' : 'people'}`); }} />
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} danger title={`Delete “${del?.name}”?`} confirmLabel="Delete" body="Run history for this automation is removed. Messages already sent stay in the outbox."
        onConfirm={async () => { await deleteRule(admin, del.id); }} />
    </>
  );
}
