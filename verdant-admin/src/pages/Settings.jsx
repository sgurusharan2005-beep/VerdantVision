import { useEffect, useState } from 'react';
import { useDB, getSnapshot } from '../data/store';
import { useAuth } from '../context/AuthContext';
import { RULE_FIELDS, DEFAULT_SETTINGS, DEFAULT_ADMIN_CONFIG, ROLES } from '../data/constants';
import { saveRules, validateRules, savePolicies, addAdmin, updateAdmin, setPassword, passwordProblem, restoreBackup, logBackup } from '../services/settingsService';
import { round2, fmtDateTime, ago, todayISO } from '../lib/format';
import { download } from '../lib/files';
import { PageHead, Card, Tabs, Field, Button, Banner, Chip, Modal, Segmented, ConfirmDialog, useAction } from '../components/ui';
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

function Team() {
  const db = useDB();
  const { admin } = useAuth();
  const toast = useToast();
  const [exec, pending] = useAction();
  const [add, setAdd] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', role: 'support', password: '' });
  const [reset, setReset] = useState(null);
  const [pw, setPw] = useState('');
  const [err, setErr] = useState(null);
  const submitAdd = async () => { setErr(null); try { await addAdmin(admin, form); toast('Admin added. They must change the password at first sign-in.'); setAdd(false); setForm({ name: '', email: '', role: 'support', password: '' }); } catch (e) { setErr(e.message); } };
  const submitReset = async () => { setErr(null); try { await setPassword(admin, reset.email, pw, { reset: true }); toast('Password reset. They must change it at next sign-in.'); setReset(null); setPw(''); } catch (e) { setErr(e.message); } };
  return (
    <Card title="Admin team & roles" action={<Button variant="primary" size="sm" icon="plus" onClick={() => { setErr(null); setAdd(true); }}>Add admin</Button>} pad={false}>
      <div className="tbl-wrap"><table className="tbl">
        <thead><tr><th>Admin</th><th>Role</th><th>Last sign-in</th><th>Status</th><th /></tr></thead>
        <tbody>{db.admins.map(a => (
          <tr key={a.email}>
            <td><b>{a.name}</b>{a.email === admin.email && <Chip tone="info">you</Chip>}<small className="block muted">{a.email}</small></td>
            <td><select className="input input-sm" value={a.role} disabled={a.email === admin.email} onChange={e => exec(a.email, () => updateAdmin(admin, a.email, { role: e.target.value }), 'Role updated')}>{Object.entries(ROLES).map(([k, r]) => <option key={k} value={k}>{r.label}</option>)}</select></td>
            <td>{a.lastLoginAt ? ago(a.lastLoginAt) : <span className="muted">never</span>}</td>
            <td>{a.active === false ? <Chip tone="muted">Deactivated</Chip> : <Chip tone="ok">Active</Chip>}{a.mustChangePassword && <Chip tone="warn">must change password</Chip>}</td>
            <td className="r"><span className="row-tight">
              {a.email !== admin.email && <Button size="sm" onClick={() => { setErr(null); setPw(''); setReset(a); }}>Reset password</Button>}
              {a.email !== admin.email && <Button size="sm" variant={a.active === false ? 'outline' : 'danger'} loading={pending === 'act' + a.email} onClick={() => exec('act' + a.email, () => updateAdmin(admin, a.email, { active: a.active === false }), a.active === false ? 'Admin reactivated' : 'Admin deactivated')}>{a.active === false ? 'Reactivate' : 'Deactivate'}</Button>}
            </span></td>
          </tr>))}</tbody>
      </table></div>
      <div className="pad"><h4>What each role can do</h4><ul className="plain">{Object.values(ROLES).map(r => <li key={r.label}><b>{r.label}:</b> {r.desc}</li>)}</ul></div>
      <Modal open={add} onClose={() => setAdd(false)} title="Add admin" footer={<><Button onClick={() => setAdd(false)}>Cancel</Button><Button variant="primary" onClick={submitAdd}>Add admin</Button></>}>
        <Field label="Name"><input className="input" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} /></Field>
        <Field label="Email"><input className="input" type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} /></Field>
        <Field label="Role"><select className="input" value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value }))}>{Object.entries(ROLES).map(([k, r]) => <option key={k} value={k}>{r.label}: {r.desc}</option>)}</select></Field>
        <Field label="Temporary password" hint="They'll be asked to change it at first sign-in"><input className="input" type="text" value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} /></Field>
        {err && <p className="err">{err}</p>}
      </Modal>
      <Modal open={!!reset} onClose={() => setReset(null)} title={`Reset password · ${reset?.name}`} footer={<><Button onClick={() => setReset(null)}>Cancel</Button><Button variant="primary" onClick={submitReset}>Reset</Button></>}>
        <Field label="Temporary password" hint="Share it securely. They must change it at next sign-in."><input className="input" value={pw} onChange={e => setPw(e.target.value)} /></Field>
        {err && <p className="err">{err}</p>}
      </Modal>
    </Card>
  );
}

function Account() {
  const { admin } = useAuth();
  const toast = useToast();
  const [p1, setP1] = useState(''); const [p2, setP2] = useState('');
  const [err, setErr] = useState(null); const [busy, setBusy] = useState(false);
  const submit = async () => {
    const pp = passwordProblem(p1); if (pp) return setErr(pp);
    if (p1 !== p2) return setErr("Passwords don't match.");
    setBusy(true); setErr(null);
    try { await setPassword(admin, admin.email, p1); toast('Password changed'); setP1(''); setP2(''); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <Card title="My account">
      <p><b>{admin.name}</b> · {admin.email} · {ROLES[admin.role]?.label}</p>
      <p className="muted">Last sign-in {fmtDateTime(admin.lastLoginAt)}</p>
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

export default function Settings() {
  const { can } = useAuth();
  const tabs = [{ v: 'rules', l: 'Marketplace rules' }, { v: 'policies', l: 'Policies' }, ...(can('team.manage') ? [{ v: 'team', l: 'Team & roles' }] : []), { v: 'account', l: 'My account' }, ...(can('data.manage') ? [{ v: 'data', l: 'Data' }] : [])];
  const [tab, setTab] = useState('rules');
  return (
    <>
      <PageHead kicker="Configuration" title="Settings" />
      <Tabs value={tab} onChange={setTab} tabs={tabs} />
      <div className="mt">
        {tab === 'rules' && <Rules />}
        {tab === 'policies' && <Policies />}
        {tab === 'team' && can('team.manage') && <Team />}
        {tab === 'account' && <Account />}
        {tab === 'data' && can('data.manage') && <Data />}
      </div>
    </>
  );
}
