import { useState } from 'react';
import { useDB } from '../data/store';
import { useAuth } from '../context/AuthContext';
import { sendBroadcast, endBroadcast, broadcastTargets } from '../services/broadcastService';
import { ago } from '../lib/format';
import { PageHead, Card, Button, Field, Segmented, Chip, Empty, Banner, ConfirmDialog, useAction } from '../components/ui';
import { useToast } from '../context/ToastContext';

const STYLE = { info: { icon: '📣', label: 'Info' }, promo: { icon: '🎁', label: 'Promotion' }, alert: { icon: '⚠️', label: 'Alert' } };

export default function Broadcasts() {
  const db = useDB();
  const { admin } = useAuth();
  const toast = useToast();
  const [exec, pending] = useAction();
  const [form, setForm] = useState({ title: '', msg: '', audience: 'all', type: 'info' });
  const [confirm, setConfirm] = useState(false);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const reach = broadcastTargets(db, form.audience).length;
  const sampleCount = db.users.filter(u => u.demo && (form.audience === 'all' || u.roles[form.audience])).length;

  return (
    <>
      <PageHead kicker="Communication" title="Broadcasts" sub="Announcements: an in-app notification and a push alert (on devices where the user turned alerts on) for every user in the audience, plus a banner on their home screen until you end it." />
      <div className="grid-2">
        <Card title="New broadcast">
          <Field label="Title" hint={`${form.title.length}/60`}><input className="input" maxLength={60} value={form.title} onChange={e => set('title', e.target.value)} placeholder="e.g. Monsoon tip: raise your pots" /></Field>
          <Field label="Message" hint={`${form.msg.length}/240`}><textarea className="input" rows={3} maxLength={240} value={form.msg} onChange={e => set('msg', e.target.value)} placeholder="Short, friendly and useful…" /></Field>
          <div className="grid-2">
            <Field label="Audience"><Segmented label="Audience" value={form.audience} onChange={v => set('audience', v)} options={[['all', 'Everyone'], ['buyer', 'Buyers'], ['seller', 'Sellers']]} /></Field>
            <Field label="Style"><Segmented label="Style" value={form.type} onChange={v => set('type', v)} options={Object.entries(STYLE).map(([k, s]) => [k, s.label])} /></Field>
          </div>
          <p className="hint">Notifies <b>{reach}</b> registered user(s). Suspended users are skipped{sampleCount ? `, as are ${sampleCount} sample accounts` : ''}. Everyone in the audience sees the home banner.</p>
          <div className="preview-lbl">Preview</div>
          <div className={`bc-preview bc-${form.type}`}><span aria-hidden="true">{STYLE[form.type].icon}</span><div><b>{form.title || 'Your title'}</b><p>{form.msg || 'Your message appears here.'}</p></div></div>
          <Button variant="primary" icon="send" className="mt" disabled={form.title.trim().length < 3 || form.msg.trim().length < 10} onClick={() => setConfirm(true)}>Send broadcast</Button>
        </Card>
        <Card title="Sent">
          {db.broadcasts.length ? <ul className="bc-list">{db.broadcasts.map(b => (
            <li key={b.id} className={`bc-${b.type}`}>
              <div className="row-between"><b>{STYLE[b.type]?.icon} {b.title}</b>{b.active ? <Chip tone="ok">Active</Chip> : <Chip tone="muted">Ended</Chip>}</div>
              <p>{b.msg}</p>
              <div className="row-between"><small className="muted">{b.audience === 'all' ? 'Everyone' : b.audience + 's'} · {b.reach} notified · {ago(b.at)}{b.by ? ` · ${b.by}` : ''}</small>
                {b.active && <Button size="sm" loading={pending === b.id} onClick={() => exec(b.id, () => endBroadcast(admin, b.id), 'Broadcast ended: banner removed')}>End</Button>}</div>
            </li>))}</ul> : <Empty icon="📭" title="No broadcasts yet" />}
        </Card>
      </div>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} title="Send this broadcast?" confirmLabel={`Send to ${reach}`}
        body={<><Banner tone="warn" icon="alert">Notifications can't be recalled once sent. Ending a broadcast only removes the home banner.</Banner><p className="mt-s"><b>{form.title}</b>: {form.msg}</p></>}
        onConfirm={async () => { const c = await sendBroadcast(admin, form); toast(`Broadcast sent to ${c} user(s)`); setForm({ title: '', msg: '', audience: form.audience, type: form.type }); }} />
    </>
  );
}
