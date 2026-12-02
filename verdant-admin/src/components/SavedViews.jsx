import { useMemo, useState } from 'react';
import { useDB } from '../data/store';
import { useAuth } from '../context/AuthContext';
import { saveView, deleteView } from '../services/viewService';
import { Button, Field, Icon, Modal, useAction } from './ui';

const norm = obj => {
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (v === '' || v == null) continue;
    out[k] = typeof v === 'object' ? norm(v) : String(v);
  }
  return out;
};
const sameParams = (a, b) => JSON.stringify(norm(a), Object.keys(norm(a)).sort()) === JSON.stringify(norm(b), Object.keys(norm(b)).sort());

export default function SavedViews({ page, current, onApply }) {
  const db = useDB();
  const { admin } = useAuth();
  const [exec, pending] = useAction();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [shared, setShared] = useState(false);
  const [err, setErr] = useState(null);

  const views = useMemo(
    () => (db.savedViews || []).filter(v => v.page === page && (v.shared || v.owner === admin.email)),
    [db.savedViews, page, admin.email]
  );

  const submit = async () => {
    setErr(null);
    const r = await exec('saveView', () => saveView(admin, { page, name, params: current, shared }), `Saved view "${name.trim()}"`);
    if (r) { setOpen(false); setName(''); setShared(false); }
  };

  return (
    <div className="saved-views" role="region" aria-label="Saved table views">
      <span className="sv-label"><Icon name="list" />Views</span>
      <div className="sv-list">
        {views.map(v => {
          const active = sameParams(v.params, current);
          const canDel = v.owner === admin.email || admin.role === 'super_admin';
          return (
            <span key={v.id} className={`sv-pill ${active ? 'on' : ''}`}>
              <button type="button" className="sv-go" onClick={() => onApply(v.params)} title={v.shared ? `Shared view by ${v.owner}` : 'Personal view'}>
                {v.shared && <span className="sv-dot" aria-label="Shared" title="Shared with team">●</span>}
                {v.name}
              </button>
              {canDel && (
                <button type="button" className="sv-x" aria-label={`Remove ${v.name}`} disabled={pending === 'del' + v.id}
                  onClick={() => exec('del' + v.id, () => deleteView(admin, v.id), 'View removed')}>×</button>
              )}
            </span>
          );
        })}
        <button type="button" className="sv-add" onClick={() => { setErr(null); setName(''); setOpen(true); }}>
          <Icon name="plus" /> Save view
        </button>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Save current table view"
        footer={<><Button onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" loading={pending === 'saveView'} onClick={submit}>Save view</Button></>}>
        <p className="muted">Captures your current filters, search query, and sort order so you can return to this exact queue in one click.</p>
        <Field label="View name" htmlFor="sv-name" className="mt-s">
          <input id="sv-name" className="input" maxLength={40} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. High-value growers in Velachery" />
        </Field>
        <label className="sv-check">
          <input type="checkbox" checked={shared} onChange={e => setShared(e.target.checked)} />
          <span>Share this view with all admins</span>
        </label>
        {err && <p className="err mt-s">{err}</p>}
      </Modal>
    </div>
  );
}
