import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '../context/ToastContext';
import { initials, fmtDate } from '../lib/format';
import { DEAL_STATUS, PRODUCT_STATUS, TICKET_STATUS, CAT_EMOJI } from '../data/constants';

/* ---------- Icons ---------- */
const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  shield: '<path d="M12 3 4.5 6v6c0 4.5 3.2 7.8 7.5 9 4.3-1.2 7.5-4.5 7.5-9V6z"/><path d="m8.8 12 2.2 2.2 4.4-4.4"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6"/>',
  box: '<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/>',
  tag: '<path d="M3 12V4h8l9 9-8 8z"/><circle cx="7.5" cy="8.5" r="1.4"/>',
  wallet: '<path d="M3 7a2 2 0 0 1 2-2h13v4"/><path d="M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2z"/><circle cx="16" cy="14.5" r="1.2"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.8 7L4 20.5l1.5-4.8A8 8 0 1 1 21 12z"/>',
  bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  trend: '<path d="m3 17 6-6 4 4 8-8"/><path d="M14 7h7v7"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>', check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  chev: '<path d="m9 6 6 6-6 6"/>', back: '<path d="m15 6-6 6 6 6"/>', down: '<path d="m6 9 6 6 6-6"/>', up: '<path d="m6 15 6-6 6 6"/>',
  logout: '<path d="M15 4h4v16h-4"/><path d="M10 8l-4 4 4 4"/><path d="M6 12h10"/>',
  download: '<path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/>',
  upload: '<path d="M12 20V9"/><path d="m7 14 5-5 5 5"/><path d="M5 4h14"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.8 9.8 0 0 0 5.4-1.6"/>',
  flag: '<path d="M5 21V4h11l-2 4 2 4H5"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17v.5"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  send: '<path d="M4 12 20 4l-6 16-3-7z"/>', plus: '<path d="M12 5v14M5 12h14"/>', menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>', ext: '<path d="M14 4h6v6"/><path d="M20 4 10 14"/><path d="M19 14v6H4V5h6"/>',
  zap: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  map: '<path d="M9 4 3 6.5v13L9 17l6 2.5 6-2.5v-13L15 6.5z"/><path d="M9 4v13M15 6.5v13"/>', pulse: '<path d="M3 12h4l2.5-6 5 12 2.5-6H21"/>',
  pie: '<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>', keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  heart: '<path d="M12 20s-7.5-4.6-9.2-9.2C1.6 7.4 4 4.5 7 4.5c2 0 3.4 1.1 5 3 1.6-1.9 3-3 5-3 3 0 5.4 2.9 4.2 6.3C19.5 15.4 12 20 12 20z"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', note: '<path d="M5 4h14v12l-4 4H5z"/><path d="M15 20v-4h4"/>'
};
export const Icon = ({ name, size, className = '' }) => (
  <svg className={`ic ${className}`} viewBox="0 0 24 24" aria-hidden="true" style={size ? { fontSize: size } : undefined}
    dangerouslySetInnerHTML={{ __html: ICONS[name] || '' }} />
);
export const Logo = ({ size = 34 }) => (
  <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true"><rect width="40" height="40" rx="12" fill="#1E4D3A" /><path d="M7 20.5s5.2-8 13-8 13 8 13 8-5.2 8-13 8-13-8-13-8z" fill="none" stroke="#BFE5C9" strokeWidth="2" /><path d="M19.6 27c-2.6-2.1-3.5-5-2.2-8.2 1.4-3.3 5.4-4.1 7.8-4.1 0 2.2-.5 6-4 8.1-1 .6-1.4 2.2-1.6 4.2z" fill="#6FCF8E" /><circle cx="20" cy="20.5" r="1.6" fill="#F2B33D" /></svg>
);

/* ---------- Primitives ---------- */
export function Button({ variant = 'outline', size, icon, loading, children, className = '', ...rest }) {
  return (
    <button type="button" className={`btn btn-${variant} ${size ? 'btn-' + size : ''} ${className}`} disabled={loading || rest.disabled} aria-busy={loading || undefined} {...rest}>
      {loading ? <span className="spin" aria-hidden="true" /> : icon ? <Icon name={icon} /> : null}
      {children}
    </button>
  );
}
export const Chip = ({ tone = 'muted', children, title }) => <span className={`chip chip-${tone}`} title={title}>{children}</span>;
export const DealStatus = ({ d }) => {
  const s = DEAL_STATUS[d.status] || { label: d.status, tone: 'muted' };
  return <span className="row-tight">
    <Chip tone={s.tone}>{d.cancelledBy === 'admin' ? 'Cancelled by admin' : s.label}</Chip>
    {d.dispute && !d.dispute.resolvedAt && <Chip tone="danger">Disputed</Chip>}
  </span>;
};
export const ProductStatus = ({ p }) => {
  if (p.hidden) return <Chip tone="danger">Hidden</Chip>;
  const s = PRODUCT_STATUS[p.status] || { label: p.status, tone: 'muted' };
  return <Chip tone={s.tone}>{p.status === 'declined' && p.reviewOutcome === 'rejected' ? 'Rejected' : s.label}</Chip>;
};
export const TicketStatus = ({ r }) => { const s = TICKET_STATUS[r.status] || { label: r.status, tone: 'muted' }; return <Chip tone={s.tone}>{s.label}</Chip>; };
export const UserStatus = ({ u }) => u.status === 'blocked' ? <Chip tone="danger">Suspended</Chip> : <Chip tone="ok">Active</Chip>;

export const Card = ({ title, action, children, className = '', pad = true }) => (
  <section className={`card ${pad ? 'pad' : ''} ${className}`}>
    {(title || action) && <div className="card-head">{title && <h3>{title}</h3>}{action}</div>}
    {children}
  </section>
);
export const Kpi = ({ label, value, sub, icon, tone, to }) => {
  const inner = <><div className="kpi-top"><small>{label}</small>{icon && <span className="kpi-ic" aria-hidden="true">{icon}</span>}</div><strong>{value}</strong>{sub && <span>{sub}</span>}</>;
  return to ? <Link to={to} className={`kpi kpi-link ${tone ? 'kpi-' + tone : ''}`}>{inner}</Link> : <div className={`kpi ${tone ? 'kpi-' + tone : ''}`}>{inner}</div>;
};
export const Empty = ({ icon = '📭', title, children, action }) => (
  <div className="empty"><div className="empty-art" aria-hidden="true">{icon}</div><h3>{title}</h3>{children && <p>{children}</p>}{action}</div>
);
export const Banner = ({ tone = 'info', icon = 'info', children }) => <div className={`banner banner-${tone}`}><Icon name={icon} /><div>{children}</div></div>;
export const Avatar = ({ name, tone = '', size }) => <span className={`avatar ${tone}`} style={size ? { width: size, height: size, fontSize: size * 0.36 } : undefined}>{initials(name)}</span>;
export const Sample = ({ u }) => (u?.demo ? <span className="tag" title="Sample account seeded with the demo">sample</span> : null);

export function UserCell({ u, link = true }) {
  if (!u) return <span className="muted">—</span>;
  const body = <span className="ucell"><Avatar name={u.name} tone={u.roles?.seller ? 'sun' : ''} /><span><b>{u.name}</b> <Sample u={u} /><small>+91 {u.mobile}</small></span></span>;
  return link ? <Link className="cell-link" to={`/users/${u.id}`}>{body}</Link> : body;
}
export function ProductThumb({ p, size = 40 }) {
  const img = p?.images?.[0];
  return <span className="thumb" style={{ width: size, height: size }}>{img ? <img src={img} alt="" /> : <span aria-hidden="true" style={{ fontSize: size * 0.5 }}>{p?.emoji || CAT_EMOJI[p?.category] || '🌱'}</span>}</span>;
}
export const ProductCell = ({ p, onClick }) => (
  <button type="button" className="ucell cell-btn" onClick={onClick}><ProductThumb p={p} /><span><b>{p.name}</b>{p.featured && <span className="star" title="Featured"> ★</span>}<small>{p.category}</small></span></button>
);

export function Field({ label, hint, error, children, htmlFor }) {
  return <div className="field">{label && <label htmlFor={htmlFor}>{label}</label>}{children}{error ? <span className="err">{error}</span> : hint ? <span className="hint">{hint}</span> : null}</div>;
}
export function Segmented({ value, onChange, options, label }) {
  return <div className="seg" role="group" aria-label={label}>{options.map(([v, l]) => <button type="button" key={v} className={value === v ? 'on' : ''} aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>)}</div>;
}
export function SearchBox({ value, onChange, placeholder = 'Search…' }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  useEffect(() => { const t = setTimeout(() => v !== value && onChange(v), 180); return () => clearTimeout(t); }, [v]); // eslint-disable-line
  return <label className="search"><Icon name="search" /><input type="search" value={v} placeholder={placeholder} onChange={e => setV(e.target.value)} aria-label={placeholder} />{v && <button type="button" className="search-clear" aria-label="Clear search" onClick={() => { setV(''); onChange(''); }}><Icon name="x" /></button>}</label>;
}
export function FilterChips({ value, onChange, options }) {
  return <div className="fchips" role="tablist">{options.map(o => <button type="button" role="tab" key={o.v} aria-selected={value === o.v} className={`fchip ${value === o.v ? 'on' : ''}`} onClick={() => onChange(o.v)}>{o.l}{o.n != null && <span className="fchip-n">{o.n}</span>}</button>)}</div>;
}
export function Tabs({ value, onChange, tabs }) {
  return <div className="tabs" role="tablist">{tabs.map(t => <button type="button" role="tab" key={t.v} aria-selected={value === t.v} className={value === t.v ? 'on' : ''} onClick={() => onChange(t.v)}>{t.l}{t.n ? <span className="tab-n">{t.n}</span> : null}</button>)}</div>;
}
export const PageHead = ({ kicker, title, sub, children }) => (
  <div className="page-head"><div>{kicker && <p className="kicker">{kicker}</p>}<h1>{title}</h1>{sub && <p className="muted">{sub}</p>}</div>{children && <div className="page-actions">{children}</div>}</div>
);
export const KV = ({ rows }) => <dl className="kv">{rows.filter(Boolean).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v ?? '—'}</dd></div>)}</dl>;

export function Timeline({ events }) {
  return <ol className="timeline">{events.map((e, i) => <li key={i} className={e.done ? 'done' : e.tone || ''}><span className="tl-dot" /><div><b>{e.label}</b>{e.at && <small>{new Date(e.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</small>}{e.note && <p>{e.note}</p>}</div></li>)}</ol>;
}

/* ---------- Modal / confirm ---------- */
export function Modal({ open, onClose, title, children, footer, size = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement;
    const onKey = e => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    setTimeout(() => { const r = ref.current; (r?.querySelector('input:not([type=hidden]),textarea') || r?.querySelector('select,button:not(.modal-x)'))?.focus(); }, 30);
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; prev?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="overlay" onMouseDown={e => e.target === e.currentTarget && onClose?.()}>
      <div className={`modal ${size}`} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined} ref={ref}>
        <div className="modal-head"><h2>{title}</h2><button type="button" className="icon-btn modal-x" onClick={onClose} aria-label="Close"><Icon name="x" /></button></div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

/** Confirmation with an optional required reason. onConfirm(reason) may return a promise. */
export function ConfirmDialog({ open, onClose, title, body, confirmLabel = 'Confirm', danger, reasonLabel, reasonOptions, minReason = 5, onConfirm }) {
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  useEffect(() => { if (open) { setReason(''); setNote(''); setErr(null); } }, [open]);
  const value = reasonOptions ? reason : note;
  const submit = async () => {
    if (reasonLabel && !reasonOptions && note.trim().length < minReason) return setErr(`Please add a reason (at least ${minReason} characters).`);
    if (reasonOptions && !reason) return setErr('Choose a reason.');
    setBusy(true); setErr(null);
    try { await onConfirm(reasonOptions ? { reason, note } : value); onClose(); }
    catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={busy ? undefined : onClose} title={title}
      footer={<><Button onClick={onClose} disabled={busy}>Cancel</Button><Button variant={danger ? 'danger' : 'primary'} loading={busy} onClick={submit}>{confirmLabel}</Button></>}>
      {body && <div className="confirm-body">{body}</div>}
      {reasonOptions && <Field label={reasonLabel}><select className="input" value={reason} onChange={e => setReason(e.target.value)}><option value="">Select…</option>{reasonOptions.map(r => <option key={r}>{r}</option>)}</select></Field>}
      {reasonLabel && <Field label={reasonOptions ? 'Note (optional unless "Other")' : reasonLabel}><textarea className="input" rows={3} value={note} onChange={e => setNote(e.target.value)} maxLength={300} /></Field>}
      {err && <p className="err" role="alert">{err}</p>}
    </Modal>
  );
}

/* ---------- Async action hook: loading state, double-click guard, toasts ---------- */
export function useAction() {
  const toast = useToast();
  const [pending, setPending] = useState(null);
  const inflight = useRef(false);
  const exec = useCallback(async (key, fn, success) => {
    if (inflight.current) return null;
    inflight.current = true; setPending(key);
    try {
      const r = await fn();
      if (success) toast(typeof success === 'function' ? success(r) : success);
      return { value: r }; // truthy on success, even for void actions
    } catch (e) { toast(e.message || 'Something went wrong', 'error'); return null; }
    finally { inflight.current = false; setPending(null); }
  }, [toast]);
  return [exec, pending];
}

/* ---------- Data table: sort, paginate, optional row selection ---------- */
export function DataTable({ columns, rows, rowKey = r => r.id, empty, pageSize = 25, initialSort, sort: controlledSort, onSortChange, activeRowId, selectable, selected, onSelect, onRowClick, dense }) {
  const [innerSort, setInnerSort] = useState(initialSort || null);
  const sort = controlledSort !== undefined ? controlledSort : innerSort;
  const setSort = next => {
    const val = typeof next === 'function' ? next(sort) : next;
    if (onSortChange) onSortChange(val);
    if (controlledSort === undefined) setInnerSort(val);
  };
  const [page, setPage] = useState(0);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find(c => c.key === sort.key);
    if (!col?.sort) return rows;
    const dir = sort.dir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => { const x = col.sort(a), y = col.sort(b); return (x > y ? 1 : x < y ? -1 : 0) * dir; });
  }, [rows, sort, columns]);
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  useEffect(() => { if (page >= pages) setPage(0); }, [pages, page]);
  const shown = sorted.slice(page * pageSize, page * pageSize + pageSize);
  if (!rows.length) return empty || <Empty title="Nothing to show">Try a different filter or search.</Empty>;
  const allOn = selectable && shown.every(r => selected.has(rowKey(r)));
  const toggleAll = () => { const s = new Set(selected); shown.forEach(r => (allOn ? s.delete(rowKey(r)) : s.add(rowKey(r)))); onSelect(s); };
  const toggle = k => { const s = new Set(selected); s.has(k) ? s.delete(k) : s.add(k); onSelect(s); };
  const sortBy = c => setSort(s => (s?.key === c.key ? { key: c.key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key: c.key, dir: c.defaultDir || 'desc' }));
  return (
    <>
      <div className="tbl-wrap">
        <table className={`tbl ${dense ? 'dense' : ''}`}>
          <thead><tr>
            {selectable && <th className="sel"><input type="checkbox" checked={allOn} onChange={toggleAll} aria-label="Select all on this page" /></th>}
            {columns.map(c => (
              <th key={c.key} className={`${c.align === 'right' ? 'r' : ''} ${c.className || ''}`} aria-sort={sort?.key === c.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                {c.sort ? <button type="button" className="th-sort" onClick={() => sortBy(c)}>{c.label}{sort?.key === c.key && <Icon name={sort.dir === 'asc' ? 'up' : 'down'} />}</button> : c.label}
              </th>
            ))}
          </tr></thead>
          <tbody>
            {shown.map(r => {
              const k = rowKey(r);
              return (
                <tr key={k} className={`${onRowClick ? 'clickable' : ''} ${selectable && selected.has(k) ? 'is-sel' : ''} ${activeRowId === k ? 'is-active-row' : ''}`} onClick={onRowClick ? e => { if (!e.target.closest('button,a,input,label')) onRowClick(r); } : undefined}>
                  {selectable && <td className="sel"><input type="checkbox" checked={selected.has(k)} onChange={() => toggle(k)} aria-label="Select row" /></td>}
                  {columns.map(c => <td key={c.key} data-label={c.label} className={`${c.align === 'right' ? 'r' : ''} ${c.className || ''}`}>{c.render(r)}</td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="pager">
          <span className="muted">{page * pageSize + 1}–{Math.min(sorted.length, (page + 1) * pageSize)} of {sorted.length}</span>
          <Button size="sm" icon="back" disabled={page === 0} onClick={() => setPage(p => p - 1)} aria-label="Previous page" />
          <span className="pager-n">Page {page + 1} / {pages}</span>
          <Button size="sm" icon="chev" disabled={page >= pages - 1} onClick={() => setPage(p => p + 1)} aria-label="Next page" />
        </div>
      )}
    </>
  );
}

export const DateCell = ({ ts }) => <span className="nowrap">{fmtDate(ts)}<small className="block muted">{ts ? new Date(ts).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : ''}</small></span>;

/* ---------- Photo lightbox ---------- */
export function Lightbox({ images, index, onClose }) {
  const [i, setI] = useState(index);
  const [zoom, setZoom] = useState(false);
  useEffect(() => setI(index), [index]);
  useEffect(() => {
    if (index == null) return;
    const k = e => { if (e.key === 'ArrowRight') setI(x => (x + 1) % images.length); if (e.key === 'ArrowLeft') setI(x => (x - 1 + images.length) % images.length); if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k);
  }, [index, images.length, onClose]);
  if (index == null) return null;
  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label="Photo viewer" onClick={e => e.target === e.currentTarget && onClose()}>
      <button type="button" className="icon-btn lb-x" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
      <img src={images[i]} alt={`Photo ${i + 1} of ${images.length}`} className={zoom ? 'zoom' : ''} onClick={() => setZoom(z => !z)} />
      {images.length > 1 && <div className="lb-nav"><Button size="sm" variant="light" icon="back" onClick={() => setI(x => (x - 1 + images.length) % images.length)}>Prev</Button><span>{i + 1} / {images.length} · click photo to zoom</span><Button size="sm" variant="light" onClick={() => setI(x => (x + 1) % images.length)}>Next<Icon name="chev" /></Button></div>}
    </div>
  );
}
