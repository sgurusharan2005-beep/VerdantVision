import { Fragment, useEffect, useMemo, useState } from 'react';
import { useDB, getSnapshot } from '../data/store';
import { useAuth } from '../context/AuthContext';
import { RULE_FIELDS, DEFAULT_SETTINGS, DEFAULT_ADMIN_CONFIG, PERMISSIONS, getRoles } from '../data/constants';
import { saveRules, validateRules, savePolicies, addAdmin, updateAdmin, setAdminOverrides, saveRolePermissions, createRole, deleteRole, resetRbacDefaults, setPassword, passwordProblem, restoreBackup, logBackup, getSystemStatus, runSystemJob } from '../services/settingsService';
import { round2, fmtDateTime, ago, todayISO } from '../lib/format';
import { download } from '../lib/files';
import { PageHead, Card, Tabs, Field, Button, Banner, Chip, Kpi, Modal, Segmented, ConfirmDialog, useAction } from '../components/ui';
import { useToast } from '../context/ToastContext';

const toForm = S => Object.fromEntries(RULE_FIELDS.map(f => [f.key, f.percent ? round2(S[f.key] * 100) : S[f.key]]));
const fromForm = F => Object.fromEntries(RULE_FIELDS.map(f => [f.key, f.percent ? (+F[f.key]) / 100 : +F[f.key]]));

function Rules() {
  const db = useDB();
  const { admin, can } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState(() => toForm(db.settings));
  const [confirm, setConfirm] = useState(false);
  useEffect(() => setForm(toForm(db.settings)), [db.settings]);
  const next = fromForm(form);
  const err = validateRules(next);
  const changes = RULE_FIELDS.filter(f => round2(next[f.key] * (f.percent ? 100 : 1)) !== round2(db.settings[f.key] * (f.percent ? 100 : 1)));
  const ro = !can('settings.rules');
  return (
    <Card title="Marketplace rules" action={<span className="hint">Applies instantly to every user</span>}>
      {ro && <Banner tone="info" icon="lock">Only super admins can change rules.</Banner>}
      <div className="grid-2">{RULE_FIELDS.map(f => (
        <Field key={f.key} label={f.label} hint={`${f.hint} · default ${f.percent ? DEFAULT_SETTINGS[f.key] * 100 + '%' : DEFAULT_SETTINGS[f.key]}`}>
          <div className="prefix"><span>{f.prefix}</span><input className="input" type="number" min="0" step={f.step} disabled={ro} value={form[f.key]} onChange={e => setForm(x => ({ ...x, [f.key]: e.target.value }))} /></div>
        </Field>))}</div>
      {err && <p className="err">{err}</p>}
      <Banner tone="info">Example with these values: a ₹1,000 sale costs the seller {`₹${round2(1000 * next.COMMISSION)}`} commission after receipt. A buyer who cancels within {next.CANCEL_HOURS}h gets ₹{next.CANCEL_REFUND} of the ₹{next.DEAL_FEE} fee back.</Banner>
      {!ro && <div className="row mt">
        <Button variant="primary" icon="check" disabled={!!err || !changes.length} onClick={() => setConfirm(true)}>Save {changes.length ? `${changes.length} change(s)` : ''}</Button>
        <Button onClick={() => setForm(toForm(DEFAULT_SETTINGS))}>Load defaults</Button>
        {changes.length > 0 && <Button variant="ghost" onClick={() => setForm(toForm(db.settings))}>Discard</Button>}
      </div>}
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} title="Apply new marketplace rules?" confirmLabel="Apply now"
        body={<><p>These take effect immediately for all buyers and sellers:</p><ul className="plain">{changes.map(f => <li key={f.key}>{f.label}: <s>{f.percent ? round2(db.settings[f.key] * 100) : db.settings[f.key]}</s> → <b>{form[f.key]}</b></li>)}</ul></>}
        onConfirm={async () => { await saveRules(admin, next); toast('Marketplace rules saved'); }} />
    </Card>
  );
}

function Policies() {
  const db = useDB();
  const { admin, can } = useAuth();
  const [exec, pending] = useAction();
  const [c, setC] = useState(db.adminConfig);
  useEffect(() => setC(db.adminConfig), [db.adminConfig]);
  const ro = !can('settings.rules');
  const num = (k, label, hint, prefix) => <Field label={label} hint={`${hint} · default ${DEFAULT_ADMIN_CONFIG[k]}`}><div className="prefix"><span>{prefix}</span><input className="input" type="number" min="1" disabled={ro} value={c[k]} onChange={e => setC(x => ({ ...x, [k]: e.target.value }))} /></div></Field>;
  return (
    <Card title="Admin operating policies">
      <Field label="Wallet adjustments need a second approver (maker–checker)" hint="Strongly recommended whenever more than one person has finance access.">
        <Segmented label="Dual approval" value={c.dualApproval ? 'on' : 'off'} onChange={v => !ro && setC(x => ({ ...x, dualApproval: v === 'on' }))} options={[['on', 'On'], ['off', 'Off']]} />
      </Field>
      <div className="grid-2">
        {num('adjustmentLimit', 'Max single adjustment', 'Per request', '₹')}
        {num('goodwillCap', 'Max goodwill refund', 'When resolving a ticket', '₹')}
        {num('idleMinutes', 'Idle sign-out', 'Minutes of inactivity', 'min')}
        {num('staleDealHours', 'Stale deal threshold', 'Pending requests older than this are flagged', 'h')}
        {num('verifySlaHours', 'Verification SLA', 'Queue items turn red after this', 'h')}
        {num('ticketSlaHours', 'Ticket first-response SLA', 'Unanswered tickets flagged after this', 'h')}
      </div>
      {!ro && <Button variant="primary" className="mt" loading={!!pending} onClick={() => exec('p', () => savePolicies(admin, c), 'Policies saved')}>Save policies</Button>}
    </Card>
  );
}

function AdminOverridesModal({ target, roles, onClose }) {
  const { admin } = useAuth();
  const [exec, pending] = useAction();
  const [allow, setAllow] = useState(() => new Set(target?.permOverrides?.allow || []));
  const [deny, setDeny] = useState(() => new Set(target?.permOverrides?.deny || []));
  useEffect(() => {
    setAllow(new Set(target?.permOverrides?.allow || []));
    setDeny(new Set(target?.permOverrides?.deny || []));
  }, [target]);
  if (!target) return null;
  const basePerms = new Set(roles[target.role]?.perms || []);
  const groups = [...new Set(PERMISSIONS.map(p => p.group))];
  const setMode = (key, mode) => {
    const a = new Set(allow), d = new Set(deny);
    a.delete(key); d.delete(key);
    if (mode === 'allow') a.add(key);
    if (mode === 'deny') d.add(key);
    setAllow(a); setDeny(d);
  };
  const save = async () => {
    const r = await exec('ov', () => setAdminOverrides(admin, target.email, { allow: [...allow], deny: [...deny] }), 'Admin permission overrides saved');
    if (r) onClose();
  };
  return (
    <Modal open onClose={onClose} size="wide" title={`Permission overrides · ${target.name}`}
      footer={<><Button onClick={() => { setAllow(new Set()); setDeny(new Set()); }}>Clear all overrides</Button><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={pending === 'ov'} onClick={save}>Save overrides</Button></>}>
      <p className="muted">Base role: <b>{roles[target.role]?.label || target.role}</b>. Override individual permissions for this staff member without changing their role.</p>
      <div className="stack mt">
        {groups.map(g => (
          <div key={g} className="rbac-group">
            <h4>{g}</h4>
            <ul className="rbac-ov-list">
              {PERMISSIONS.filter(p => p.group === g).map(p => {
                const inherited = basePerms.has(p.key);
                const mode = allow.has(p.key) ? 'allow' : deny.has(p.key) ? 'deny' : 'inherit';
                return (
                  <li key={p.key} className="row-between wrap-row">
                    <div><b>{p.label}</b><small className="block muted">{p.desc} · Role default: {inherited ? 'Allowed' : 'Denied'}</small></div>
                    <Segmented label={p.label} value={mode} onChange={v => setMode(p.key, v)}
                      options={[['inherit', `Inherit (${inherited ? '✓' : '—'})`], ['allow', '+ Allow'], ['deny', '− Deny']]} />
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </Modal>
  );
}

function Team() {
  const db = useDB();
  const { admin } = useAuth();
  const toast = useToast();
  const [exec, pending] = useAction();
  const [add, setAdd] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', role: 'support', password: '' });
  const [reset, setReset] = useState(null);
  const [overrideTarget, setOverrideTarget] = useState(null);
  const [pw, setPw] = useState('');
  const [err, setErr] = useState(null);
  const roles = useMemo(() => getRoles(db), [db]);
  const submitAdd = async () => { setErr(null); try { await addAdmin(admin, form); toast('Admin added. They must change the password at first sign-in.'); setAdd(false); setForm({ name: '', email: '', role: 'support', password: '' }); } catch (e) { setErr(e.message); } };
  const submitReset = async () => { setErr(null); try { await setPassword(admin, reset.email, pw, { reset: true }); toast('Password reset. They must change it at next sign-in.'); setReset(null); setPw(''); } catch (e) { setErr(e.message); } };
  return (
    <Card title="Admin team & roles" action={<Button variant="primary" size="sm" icon="plus" onClick={() => { setErr(null); setAdd(true); }}>Add admin</Button>} pad={false}>
      <div className="tbl-wrap"><table className="tbl">
        <thead><tr><th>Admin</th><th>Role</th><th>Last sign-in</th><th>Status</th><th /></tr></thead>
        <tbody>{db.admins.map(a => {
          const al = a.permOverrides?.allow?.length || 0, dn = a.permOverrides?.deny?.length || 0;
          return (
          <tr key={a.email}>
            <td><b>{a.name}</b>{a.email === admin.email && <Chip tone="info">you</Chip>}<small className="block muted">{a.email}</small></td>
            <td><select className="input input-sm" value={a.role} disabled={a.email === admin.email} onChange={e => exec(a.email, () => updateAdmin(admin, a.email, { role: e.target.value }), 'Role updated')}>{Object.entries(roles).map(([k, r]) => <option key={k} value={k}>{r.label}</option>)}</select></td>
            <td>{a.lastLoginAt ? ago(a.lastLoginAt) : <span className="muted">never</span>}</td>
            <td><span className="row-tight">{a.active === false ? <Chip tone="muted">Deactivated</Chip> : <Chip tone="ok">Active</Chip>}{a.mustChangePassword && <Chip tone="warn">must change password</Chip>}{(al > 0 || dn > 0) && <Chip tone="sun" title="Per-admin permission overrides">{al ? `+${al}` : ''}{al && dn ? ' / ' : ''}{dn ? `−${dn}` : ''} override</Chip>}</span></td>
            <td className="r"><span className="row-tight">
              {a.role !== 'super_admin' && <Button size="sm" icon="shield" onClick={() => setOverrideTarget(a)}>Permissions</Button>}
              {a.email !== admin.email && <Button size="sm" onClick={() => { setErr(null); setPw(''); setReset(a); }}>Reset password</Button>}
              {a.email !== admin.email && <Button size="sm" variant={a.active === false ? 'outline' : 'danger'} loading={pending === 'act' + a.email} onClick={() => exec('act' + a.email, () => updateAdmin(admin, a.email, { active: a.active === false }), a.active === false ? 'Admin reactivated' : 'Admin deactivated')}>{a.active === false ? 'Reactivate' : 'Deactivate'}</Button>}
            </span></td>
          </tr>);
        })}</tbody>
      </table></div>
      <div className="pad"><h4>What each role can do</h4><ul className="plain">{Object.entries(roles).map(([k, r]) => <li key={k}><b>{r.label}:</b> {r.desc}</li>)}</ul></div>
      <Modal open={add} onClose={() => setAdd(false)} title="Add admin" footer={<><Button onClick={() => setAdd(false)}>Cancel</Button><Button variant="primary" onClick={submitAdd}>Add admin</Button></>}>
        <Field label="Name"><input className="input" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} /></Field>
        <Field label="Email"><input className="input" type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} /></Field>
        <Field label="Role"><select className="input" value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value }))}>{Object.entries(roles).map(([k, r]) => <option key={k} value={k}>{r.label}: {r.desc}</option>)}</select></Field>
        <Field label="Temporary password" hint="They'll be asked to change it at first sign-in"><input className="input" type="text" value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} /></Field>
        {err && <p className="err">{err}</p>}
      </Modal>
      <Modal open={!!reset} onClose={() => setReset(null)} title={`Reset password · ${reset?.name}`} footer={<><Button onClick={() => setReset(null)}>Cancel</Button><Button variant="primary" onClick={submitReset}>Reset</Button></>}>
        <Field label="Temporary password" hint="Share it securely. They must change it at next sign-in."><input className="input" value={pw} onChange={e => setPw(e.target.value)} /></Field>
        {err && <p className="err">{err}</p>}
      </Modal>
      <AdminOverridesModal target={overrideTarget} roles={roles} onClose={() => setOverrideTarget(null)} />
    </Card>
  );
}

function RbacMatrix() {
  const db = useDB();
  const { admin } = useAuth();
  const toast = useToast();
  const [exec, pending] = useAction();
  const roles = useMemo(() => getRoles(db), [db]);
  const roleKeys = Object.keys(roles);
  const toDraft = r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, new Set(v.perms || [])]));
  const [draft, setDraft] = useState(() => toDraft(roles));
  const [addOpen, setAddOpen] = useState(false);
  const [newRole, setNewRole] = useState({ label: '', desc: '', cloneFrom: 'support' });
  const [resetConfirm, setResetConfirm] = useState(false);
  const [delKey, setDelKey] = useState(null);
  useEffect(() => { setDraft(toDraft(roles)); }, [db.rbac]); // eslint-disable-line react-hooks/exhaustive-deps

  const groups = [...new Set(PERMISSIONS.map(p => p.group))];
  const togglePerm = (rk, pk) => {
    if (rk === 'super_admin') return;
    setDraft(d => {
      const next = new Set(d[rk] || []);
      next.has(pk) ? next.delete(pk) : next.add(pk);
      return { ...d, [rk]: next };
    });
  };
  const changedCount = roleKeys.filter(rk => rk !== 'super_admin').reduce((acc, rk) => {
    const a = new Set(roles[rk]?.perms || []), b = draft[rk] || new Set();
    const diff = [...a].filter(x => !b.has(x)).length + [...b].filter(x => !a.has(x)).length;
    return acc + diff;
  }, 0);

  const saveMatrix = () => {
    const payload = Object.fromEntries(roleKeys.filter(k => k !== 'super_admin').map(k => [k, [...(draft[k] || [])]]));
    return exec('saveRbac', () => saveRolePermissions(admin, payload), 'RBAC permissions updated');
  };
  const submitRole = async () => {
    const res = await exec('addRole', () => createRole(admin, newRole), `Role "${newRole.label}" created`);
    if (res) { setAddOpen(false); setNewRole({ label: '', desc: '', cloneFrom: 'support' }); }
  };

  return (
    <Card title="Custom RBAC permissions matrix" pad={false} action={
      <span className="row-tight">
        <Button size="sm" icon="plus" onClick={() => setAddOpen(true)}>New custom role</Button>
        <Button size="sm" onClick={() => setResetConfirm(true)}>Reset defaults</Button>
      </span>
    }>
      <div className="pad" style={{ paddingBottom: 0 }}>
        <Banner tone="info" icon="shield">Changes apply live across navigation, routes, and every admin service. <b>Super admin</b> always keeps full access to prevent lockout. Per-admin exceptions can be set in <b>Team &amp; roles</b>.</Banner>
      </div>
      <div className="tbl-wrap mt-s">
        <table className="tbl dense rbac-tbl">
          <thead>
            <tr>
              <th>Permission</th>
              {roleKeys.map(rk => (
                <th key={rk} className="rbac-col">
                  <span>{roles[rk].label}</span>
                  {!roles[rk].builtIn && !db.admins.some(a => a.role === rk) && (
                    <button type="button" className="rbac-del" title="Delete unused custom role" onClick={() => setDelKey(rk)}>×</button>
                  )}
                  <small className="block muted" style={{ fontWeight: 500, textTransform: 'none' }}>{db.admins.filter(a => a.role === rk && a.active !== false).length} active</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map(g => (
              <Fragment key={g}>
                <tr className="rbac-group-row"><td colSpan={roleKeys.length + 1}>{g}</td></tr>
                {PERMISSIONS.filter(p => p.group === g).map(p => (
                  <tr key={p.key}>
                    <td><b>{p.label}</b><small className="block muted">{p.desc}</small></td>
                    {roleKeys.map(rk => {
                      const locked = rk === 'super_admin';
                      const on = locked || draft[rk]?.has(p.key);
                      const orig = locked || (roles[rk]?.perms || []).includes(p.key);
                      return (
                        <td key={rk} className={`rbac-cell ${on !== orig ? 'dirty' : ''}`}>
                          <input type="checkbox" checked={!!on} disabled={locked} aria-label={`${roles[rk].label}: ${p.label}`} onChange={() => togglePerm(rk, p.key)} />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <div className="pad row-between wrap-row" style={{ borderTop: '1px solid var(--line-2)' }}>
        <span className="hint">{changedCount ? `${changedCount} unsaved permission change(s)` : 'All changes saved'}</span>
        <span className="row-tight">
          {changedCount > 0 && <Button variant="ghost" onClick={() => setDraft(toDraft(roles))}>Discard</Button>}
          <Button variant="primary" icon="check" disabled={!changedCount} loading={pending === 'saveRbac'} onClick={saveMatrix}>Save permissions</Button>
        </span>
      </div>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Create custom role" footer={<><Button onClick={() => setAddOpen(false)}>Cancel</Button><Button variant="primary" loading={pending === 'addRole'} onClick={submitRole}>Create role</Button></>}>
        <Field label="Role name"><input className="input" value={newRole.label} maxLength={32} placeholder="e.g. Trust Moderator" onChange={e => setNewRole(r => ({ ...r, label: e.target.value }))} /></Field>
        <Field label="Description"><input className="input" value={newRole.desc} maxLength={120} placeholder="What this role is responsible for" onChange={e => setNewRole(r => ({ ...r, desc: e.target.value }))} /></Field>
        <Field label="Start with permissions from">
          <select className="input" value={newRole.cloneFrom} onChange={e => setNewRole(r => ({ ...r, cloneFrom: e.target.value }))}>
            {roleKeys.filter(k => k !== 'super_admin').map(k => <option key={k} value={k}>{roles[k].label}</option>)}
          </select>
        </Field>
      </Modal>
      <ConfirmDialog open={resetConfirm} onClose={() => setResetConfirm(false)} title="Reset built-in role permissions?" confirmLabel="Reset defaults"
        body="This restores factory permissions for Operations, Finance, and Support. Custom roles and per-admin overrides are kept."
        onConfirm={() => resetRbacDefaults(admin).then(() => toast('Built-in role permissions reset'))} />
      <ConfirmDialog open={!!delKey} onClose={() => setDelKey(null)} danger title={`Delete role "${roles[delKey]?.label}"?`} confirmLabel="Delete role"
        body="This custom role has no admins assigned and will be removed permanently."
        onConfirm={() => deleteRole(admin, delKey).then(() => toast('Custom role deleted'))} />
    </Card>
  );
}

function Account() {
  const db = useDB();
  const { admin } = useAuth();
  const toast = useToast();
  const [p0, setP0] = useState(''); const [p1, setP1] = useState(''); const [p2, setP2] = useState('');
  const [err, setErr] = useState(null); const [busy, setBusy] = useState(false);
  const roles = useMemo(() => getRoles(db), [db]);
  const submit = async () => {
    if (!p0) return setErr('Enter your current password.');
    const pp = passwordProblem(p1); if (pp) return setErr(pp);
    if (p1 !== p2) return setErr("Passwords don't match.");
    setBusy(true); setErr(null);
    try { await setPassword(admin, admin.email, p1, { current: p0 }); toast('Password changed. Other sessions were signed out.'); setP0(''); setP1(''); setP2(''); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <Card title="My account">
      <p><b>{admin.name}</b> · {admin.email} · {roles[admin.role]?.label || admin.role}</p>
      <p className="muted">Last sign-in {fmtDateTime(admin.lastLoginAt)}</p>
      <div className="mt" style={{ maxWidth: 360 }}>
        <Field label="Current password"><input className="input" type="password" autoComplete="current-password" value={p0} onChange={e => setP0(e.target.value)} /></Field>
      </div>
      <div className="grid-2 mt">
        <Field label="New password" hint="At least 8 characters with letters and numbers"><input className="input" type="password" autoComplete="new-password" value={p1} onChange={e => setP1(e.target.value)} /></Field>
        <Field label="Confirm new password"><input className="input" type="password" autoComplete="new-password" value={p2} onChange={e => setP2(e.target.value)} /></Field>
      </div>
      {err && <p className="err">{err}</p>}
      <Button variant="primary" loading={busy} onClick={submit}>Change password</Button>
    </Card>
  );
}

function Data() {
  const { admin } = useAuth();
  const toast = useToast();
  const [file, setFile] = useState(null);
  const backup = () => { logBackup(admin).catch(() => {}); download(`verdant-vision-backup-${todayISO()}.json`, JSON.stringify(getSnapshot(), null, 1), 'application/json'); };
  const pick = e => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    const r = new FileReader();
    r.onload = () => { try { setFile({ name: f.name, data: JSON.parse(r.result) }); } catch { toast("That file isn't valid JSON.", 'error'); } };
    r.readAsText(f);
  };
  return (
    <Card title="Data backup & restore">
      <Banner tone="warn" icon="alert">Data lives in this browser until a backend database is connected. Download a backup regularly and before any restore.</Banner>
      <div className="row mt">
        <Button icon="download" onClick={backup}>Download backup (.json)</Button>
        <label className="btn btn-outline"><input type="file" accept="application/json,.json" hidden onChange={pick} />Restore from backup…</label>
      </div>
      <p className="hint mt">Restore keeps the current admin team so nobody gets locked out. Use this to load a backup exported from the live data.</p>
      <ConfirmDialog open={!!file} onClose={() => setFile(null)} danger title="Replace all data?" confirmLabel="Restore"
        body={file && <>Everything (users, listings, deals, wallets) will be replaced with <b>{file.name}</b> ({file.data?.users?.length ?? '?'} users, {file.data?.deals?.length ?? '?'} deals). This cannot be undone.</>}
        onConfirm={async () => { await restoreBackup(admin, file.data, file.name); toast('Backup restored'); }} />
    </Card>
  );
}

function SystemOps() {
  const { admin } = useAuth();
  const toast = useToast();
  const [exec, pending] = useAction();
  const [status, setStatus] = useState(null);
  const [err, setErr] = useState(null);
  const [lastJob, setLastJob] = useState(null);

  const load = async () => {
    setErr(null);
    try {
      const res = await exec('sys-load', () => getSystemStatus(admin));
      if (res?.value) setStatus(res.value);
    } catch (e) { setErr(e.message); }
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const trigger = async (name, label) => {
    const res = await exec(`job-${name}`, () => runSystemJob(admin, name), out => `${label} finished in ${out.ms} ms`);
    if (res?.value) { setLastJob(res.value); load(); }
  };

  const q = status?.queues || {};
  const backlog = (q.abandonedPayments || 0) + (q.expiredOtps || 0) + (q.expiredTokens || 0);
  return (
    <div className="stack">
      <Card title="Live backend diagnostics" action={<Button size="sm" icon="refresh" loading={pending === 'sys-load'} onClick={load}>Refresh</Button>}>
        {err && <Banner tone="danger" icon="alert">{err}</Banner>}
        {status ? (
          <>
            <div className="kpis">
              <Kpi icon="🗄️" label="Database" value={status.db?.ok ? 'Connected' : 'Down'} sub={`${status.db?.latencyMs ?? '—'} ms ping`} tone={status.db?.ok ? undefined : 'danger'} />
              <Kpi icon="📡" label="Realtime SSE" value={status.realtime?.listening ? 'Listening' : 'Idle'} sub={`${status.realtime?.streams ?? 0} live client stream(s)`} tone={status.realtime?.listening ? undefined : 'warn'} />
              <Kpi icon="🔔" label="Push outbox" value={q.pushPending ?? 0} sub={`${q.pushFailed ?? 0} failed · ${q.pushDevices ?? 0} registered device(s)`} tone={q.pushFailed > 0 ? 'warn' : undefined} />
              <Kpi icon="🧹" label="Cleanup backlog" value={backlog} sub={`${q.abandonedPayments ?? 0} stale payments · ${q.expiredOtps ?? 0} old OTPs`} />
            </div>
            <div className="row mt" style={{ flexWrap: 'wrap' }}>
              <span className="lbl" style={{ margin: 0 }}>Active drivers:</span>
              {Object.entries(status.drivers || {}).map(([k, v]) => <Chip key={k} tone="info">{k}: <b>{v}</b></Chip>)}
              <Chip tone="muted">Auto-verify queue: <b>{q.pendingAutoVerify ?? 0}</b></Chip>
              <Chip tone="muted">Expired refresh tokens: <b>{q.expiredTokens ?? 0}</b></Chip>
            </div>
          </>
        ) : <p className="hint">Loading server diagnostics…</p>}
      </Card>
      <Card title="Maintenance jobs" action={<span className="hint">Audited & idempotent</span>}>
        <p className="muted">Trigger scheduled backend tasks immediately. Every run is recorded in the audit log.</p>
        <div className="row mt" style={{ flexWrap: 'wrap' }}>
          <Button icon="shield" loading={pending === 'job-auto-verify'} onClick={() => trigger('auto-verify', 'Auto-verify listings')}>Run auto-verify ({q.pendingAutoVerify ?? 0})</Button>
          <Button icon="bell" loading={pending === 'job-push'} onClick={() => trigger('push', 'Drain push outbox')}>Drain push outbox ({q.pushPending ?? 0})</Button>
          <Button icon="zap" loading={pending === 'job-housekeeping'} onClick={() => trigger('housekeeping', 'Housekeeping cleanup')}>Run housekeeping cleanup ({backlog})</Button>
        </div>
        {lastJob && (
          <Banner tone="ok" icon="check">
            <b>{lastJob.job}</b> completed in {lastJob.ms} ms — <code>{JSON.stringify(lastJob.result)}</code>
          </Banner>
        )}
      </Card>
    </div>
  );
}

export default function Settings() {
  const { can } = useAuth();
  const tabs = [{ v: 'rules', l: 'Marketplace rules' }, { v: 'policies', l: 'Policies' }, ...(can('team.manage') ? [{ v: 'team', l: 'Team & roles' }, { v: 'rbac', l: 'Permissions matrix' }] : []), { v: 'account', l: 'My account' }, ...(can('data.manage') ? [{ v: 'system', l: 'System & jobs' }, { v: 'data', l: 'Data' }] : [])];
  const [tab, setTab] = useState('rules');
  return (
    <>
      <PageHead kicker="Configuration" title="Settings" />
      <Tabs value={tab} onChange={setTab} tabs={tabs} />
      <div className="mt">
        {tab === 'rules' && <Rules />}
        {tab === 'policies' && <Policies />}
        {tab === 'team' && can('team.manage') && <Team />}
        {tab === 'rbac' && can('team.manage') && <RbacMatrix />}
        {tab === 'account' && <Account />}
        {tab === 'system' && can('data.manage') && <SystemOps />}
        {tab === 'data' && can('data.manage') && <Data />}
      </div>
    </>
  );
}
