import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDB } from '../data/store';
import { useAuth } from '../context/AuthContext';
import { inr, shortId } from '../lib/format';
import { NAV } from './nav';
import { Icon } from './ui';

/** Ctrl/⌘+K: jump to any page, user, deal, product or ticket. */
export default function CommandPalette({ open, onClose }) {
  const db = useDB();
  const { can } = useAuth();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const input = useRef(null);
  useEffect(() => { if (open) { setQ(''); setI(0); setTimeout(() => input.current?.focus(), 20); } }, [open]);

  const results = useMemo(() => {
    if (!db) return [];
    const s = q.trim().toLowerCase();
    const hit = (...p) => p.join(' ').toLowerCase().includes(s);
    const out = NAV.filter(n => (!n.perm || can(n.perm)) && (!s || hit(n.label))).map(n => ({ k: 'nav' + n.to, icon: n.icon, label: n.label, sub: 'Page', to: n.to }));
    if (s.length >= 2) {
      if (can('users.view')) db.users.filter(u => hit(u.name, u.mobile, u.email, u.area, u.id)).slice(0, 6).forEach(u => out.push({ k: u.id, icon: 'users', label: u.name, sub: `User · +91 ${u.mobile} · ${u.area}`, to: `/users/${u.id}` }));
      if (can('deals.view')) db.deals.filter(d => hit(d.id, shortId(d.id), d.name)).slice(0, 6).forEach(d => out.push({ k: d.id, icon: 'tag', label: `${d.name} · ${inr(d.amount)}`, sub: `Deal ${shortId(d.id)} · ${d.status}`, to: `/deals/${d.id}` }));
      if (can('products.view')) db.products.filter(p => hit(p.name, p.category, p.verifyId || '')).slice(0, 6).forEach(p => out.push({ k: p.id, icon: 'box', label: p.name, sub: `Product · ${p.category} · ${p.status}`, to: `/products?open=${p.id}` }));
      if (can('support.manage')) db.reports.filter(r => hit(r.id, shortId(r.id), r.reason, r.details)).slice(0, 4).forEach(r => out.push({ k: r.id, icon: 'chat', label: r.reason, sub: `Ticket ${shortId(r.id)} · ${r.status}`, to: `/support?open=${r.id}` }));
    }
    return out.slice(0, 18);
  }, [db, q, can]);

  useEffect(() => setI(0), [q]);
  if (!open) return null;
  const go = r => { onClose(); nav(r.to); };
  const onKey = e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setI(x => Math.min(results.length - 1, x + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setI(x => Math.max(0, x - 1)); }
    else if (e.key === 'Enter' && results[i]) go(results[i]);
    else if (e.key === 'Escape') onClose();
  };
  return (
    <div className="overlay top-aligned" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Search">
        <label className="palette-in"><Icon name="search" /><input ref={input} value={q} onChange={e => setQ(e.target.value)} onKeyDown={onKey} placeholder="Type a name, mobile, deal ID, product…" aria-label="Search" /><kbd>Esc</kbd></label>
        <ul className="palette-list" role="listbox">
          {results.map((r, x) => (
            <li key={r.k} role="option" aria-selected={x === i} className={x === i ? 'on' : ''} onMouseEnter={() => setI(x)} onClick={() => go(r)}>
              <Icon name={r.icon} /><span><b>{r.label}</b><small>{r.sub}</small></span>
            </li>
          ))}
          {!results.length && <li className="palette-empty">No matches. Try a mobile number or a deal ID like #A1B2C3.</li>}
        </ul>
      </div>
    </div>
  );
}
