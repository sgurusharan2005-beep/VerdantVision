import { useMemo, useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useDB } from '../data/store';
import { useAuth } from '../context/AuthContext';
import { userOf, productOf, dealOf, ticketPriority, ticketOpen } from '../data/selectors';
import { TICKET_STATUS, can as canDo } from '../data/constants';
import { assignTicket, setTicketStatus, replyToTicket, addInternalNote, resolveTicket, bulkAssignTickets, bulkSetTicketStatus, bulkResolveTickets } from '../services/supportService';
import { inr, shortId, ago, fmtDateTime, matches, HOUR } from '../lib/format';
import { exportCSV } from '../lib/files';
import { PageHead, Card, DataTable, SearchBox, FilterChips, Button, Chip, TicketStatus, DealStatus, UserCell, Modal, Field, Banner, Segmented, Empty, useAction } from '../components/ui';
import SavedViews from '../components/SavedViews';

const TYPE_IC = { deal: '🤝', listing: '🥬', support: '💬' };

function TicketPanel({ r, db, onClose }) {
  const { admin } = useAuth();
  const [exec, pending] = useAction();
  const [mode, setMode] = useState('reply');
  const [text, setText] = useState('');
  const [refund, setRefund] = useState('');
  useEffect(() => { setText(''); setRefund(''); setMode(ticketOpen(r) ? 'reply' : 'note'); }, [r.id]); // eslint-disable-line
  const u = userOf(db, r.userId), d = r.dealId && dealOf(db, r.dealId), p = r.productId && productOf(db, r.productId);
  const pr = ticketPriority(r);
  const staff = db.admins.filter(a => a.active !== false && canDo(a, 'support.manage', db));
  const isOpen = ticketOpen(r);
  const clear = res => res && setText('');

  const submit = () => {
    if (mode === 'reply') return exec('send', () => replyToTicket(admin, r.id, text), 'Reply sent to user').then(clear);
    if (mode === 'wait') return exec('send', () => replyToTicket(admin, r.id, text, { waitForUser: true }), 'Reply sent: waiting for user').then(clear);
    if (mode === 'note') return exec('send', () => addInternalNote(admin, r.id, text), 'Internal note added').then(clear);
    return exec('send', () => resolveTicket(admin, r.id, { note: text, refund }), 'Ticket resolved: user notified').then(clear);
  };

  return (
    <Modal open onClose={onClose} size="wide" title={<span className="row-tight">{TYPE_IC[r.type] || '🚩'} {r.reason} <TicketStatus r={r} /><Chip tone={pr.tone}>{pr.label}</Chip></span>}>
      <p className="muted">Ticket {shortId(r.id)} · {r.type} · opened {fmtDateTime(r.at)} ({ago(r.at)})</p>
      {r.details && <blockquote className="quote">{r.details}</blockquote>}
      <div className="grid-3 mt">
        <div><span className="lbl">Raised by ({r.role || 'buyer'})</span><UserCell u={u} /></div>
        {d && <div><span className="lbl">Deal</span><Link to={`/deals/${d.id}`}>{d.name} · {inr(d.amount)}</Link><div><DealStatus d={d} /></div></div>}
        {p && <div><span className="lbl">Listing</span><Link to={`/products?open=${p.id}`}>{p.name}</Link><small className="block muted">by {userOf(db, p.sellerId)?.name}{p.hidden ? ' · hidden' : ''}</small></div>}
      </div>
      <div className="row mt">
        <Field label="Assignee"><select className="input input-sm" value={r.assignee || ''} onChange={e => exec('assign', () => assignTicket(admin, r.id, e.target.value), 'Assignee updated')}>
          <option value="">Unassigned</option>{staff.map(a => <option key={a.email} value={a.email}>{a.name} ({a.email})</option>)}</select></Field>
        {!r.assignee && <Button size="sm" onClick={() => exec('assign', () => assignTicket(admin, r.id, admin.email), 'Assigned to you')}>Assign to me</Button>}
        <Field label="Status">{isOpen
          ? <select className="input input-sm" value={r.status} onChange={e => exec('st', () => setTicketStatus(admin, r.id, e.target.value), 'Status updated')}>{['open', 'in_progress', 'waiting'].map(s => <option key={s} value={s}>{TICKET_STATUS[s].label}</option>)}</select>
          : <span className="row-tight"><TicketStatus r={r} />{r.status === 'resolved' && <Button size="sm" onClick={() => exec('st', () => setTicketStatus(admin, r.id, 'closed'), 'Ticket closed')}>Close</Button>}<Button size="sm" onClick={() => exec('st', () => setTicketStatus(admin, r.id, 'open'), 'Ticket reopened')}>Reopen</Button></span>}</Field>
      </div>
      {r.status === 'resolved' || r.status === 'closed' ? <Banner tone="ok" icon="check"><b>Resolved {ago(r.resolvedAt)}{r.resolvedBy ? ` by ${r.resolvedBy}` : ''}:</b> {r.resolution}{r.refund ? ` · goodwill refund ${inr(r.refund)}` : ''}</Banner> : null}

      <div className="composer mt">
        <Segmented label="Compose" value={mode} onChange={setMode} options={isOpen ? [['reply', 'Reply to user'], ['wait', 'Ask user & wait'], ['note', 'Internal note'], ['resolve', 'Resolve']] : [['note', 'Internal note']]} />
        <textarea className="input" rows={3} value={text} maxLength={600} onChange={e => setText(e.target.value)}
          placeholder={mode === 'note' ? 'Only admins see this…' : mode === 'resolve' ? 'What was done to fix this (sent to user)…' : 'Message to the user (sent as an in-app notification)…'} />
        {mode === 'resolve' && <Field label={`Goodwill refund to buyer wallet (optional, max ${inr(db.adminConfig.goodwillCap)})`}><div className="prefix"><span>₹</span><input className="input" type="number" min="0" value={refund} onChange={e => setRefund(e.target.value)} /></div></Field>}
        <Button variant={mode === 'resolve' ? 'primary' : 'outline'} icon={mode === 'note' ? 'note' : mode === 'resolve' ? 'check' : 'send'} loading={pending === 'send'} onClick={submit}>
          {mode === 'note' ? 'Add note' : mode === 'resolve' ? 'Resolve ticket' : 'Send'}</Button>
      </div>

      <h3 className="mt">Activity</h3>
      <ul className="notes">
        {(r.notes || []).map(n => (
          <li key={n.id} className={n.kind === 'internal' ? 'internal' : n.kind === 'customer' ? 'customer' : ''}>
            <p>{n.text}</p>
            <small>{n.kind === 'internal' ? '🔒 Internal · ' : n.kind === 'customer' ? '🙋 From customer · ' : '💬 Sent to user · '}{n.by} · {fmtDateTime(n.at)}</small>
          </li>
        ))}
        {!(r.notes || []).length && <li className="hint">No replies or notes yet.</li>}
      </ul>
    </Modal>
  );
}

function BulkResolveModal({ ids, db, onClose, onDone }) {
  const { admin } = useAuth();
  const [exec, pending] = useAction();
  const [note, setNote] = useState('');
  const [refund, setRefund] = useState('');
  const openCount = ids.filter(id => ticketOpen(db.reports.find(r => r.id === id) || {})).length;
  const submit = async () => {
    const r = await exec('bres', () => bulkResolveTickets(admin, ids, { note, refund }), c => `Resolved ${c} ticket(s)`);
    if (r) { onDone(); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title={`Bulk resolve ${openCount} open ticket(s)`}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" icon="check" loading={pending === 'bres'} disabled={note.trim().length < 5 || !openCount} onClick={submit}>Resolve {openCount} ticket(s)</Button></>}>
      <p className="muted">All open tickets in your selection will be marked resolved and each user will receive this resolution message.</p>
      <Field label="Resolution message (sent to each user)" className="mt-s">
        <textarea className="input" rows={3} maxLength={600} value={note} onChange={e => setNote(e.target.value)} placeholder="Explain what was done to resolve the issue…" />
      </Field>
      <Field label={`Goodwill refund per ticket (optional, max ${inr(db.adminConfig.goodwillCap)})`}>
        <div className="prefix"><span>₹</span><input className="input" type="number" min="0" value={refund} onChange={e => setRefund(e.target.value)} /></div>
      </Field>
    </Modal>
  );
}

export default function Support() {
  const db = useDB();
  const { admin } = useAuth();
  const [exec, pending] = useAction();
  const [sp, setSp] = useSearchParams();
  const f = sp.get('f') || 'active', q = sp.get('q') || '', open = sp.get('open');
  const set = (k, v) => { const n = new URLSearchParams(sp); v ? n.set(k, v) : n.delete(k); setSp(n, { replace: true }); };
  const applyView = params => {
    const n = new URLSearchParams();
    if (params.f && params.f !== 'active') n.set('f', params.f);
    if (params.q) n.set('q', params.q);
    setSp(n, { replace: true });
    setSel(new Set());
  };
  const [sel, setSel] = useState(new Set());
  const [bulkResolveOpen, setBulkResolveOpen] = useState(false);
  const [cursorId, setCursorId] = useState(null);
  const sla = db.adminConfig.ticketSlaHours;
  const staff = useMemo(() => db.admins.filter(a => a.active !== false && canDo(a, 'support.manage', db)), [db]);
  const FILTERS = {
    active: ticketOpen, mine: r => ticketOpen(r) && r.assignee === admin.email, unassigned: r => ticketOpen(r) && !r.assignee,
    breach: r => ticketOpen(r) && !r.firstResponseAt && Date.now() - r.at > sla * HOUR,
    waiting: r => r.status === 'waiting', resolved: r => r.status === 'resolved' || r.status === 'closed', all: () => true
  };
  const rows = useMemo(() => db.reports.filter(r => (FILTERS[f] || FILTERS.active)(r) && matches(q, r.id, shortId(r.id), r.reason, r.details, userOf(db, r.userId)?.name)), [db, f, q]); // eslint-disable-line
  const triageList = useMemo(() => [...rows].sort((a, b) => (ticketPriority(b).v * 1e13 + (1e13 - b.at)) - (ticketPriority(a).v * 1e13 + (1e13 - a.at))), [rows]);
  const n = k => db.reports.filter(FILTERS[k]).length;
  const openR = open && db.reports.find(r => r.id === open);
  const pickedIds = [...sel].filter(id => rows.some(r => r.id === id));

  useEffect(() => {
    if (!triageList.length) { setCursorId(null); return; }
    if (!cursorId || !triageList.some(r => r.id === cursorId)) setCursorId(triageList[0].id);
  }, [triageList, cursorId]);

  useEffect(() => {
    const onKey = e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/input|textarea|select/i.test(e.target.tagName) || e.target.isContentEditable) return;
      if (document.querySelector('.overlay') || openR) return;
      if (!triageList.length) return;
      const idx = Math.max(0, triageList.findIndex(r => r.id === cursorId));
      const key = e.key.toLowerCase();
      if (key === 'j' || e.key === 'ArrowDown') {
        e.preventDefault();
        setCursorId(triageList[Math.min(triageList.length - 1, idx + 1)].id);
      } else if (key === 'k' || e.key === 'ArrowUp') {
        e.preventDefault();
        setCursorId(triageList[Math.max(0, idx - 1)].id);
      } else if (e.key === 'Enter' && triageList[idx]) {
        e.preventDefault();
        set('open', triageList[idx].id);
      } else if (key === 'm' && triageList[idx]) {
        e.preventDefault();
        exec('triage-m', () => assignTicket(admin, triageList[idx].id, admin.email), 'Assigned to you');
      } else if (key === 'x' && triageList[idx]) {
        e.preventDefault();
        const id = triageList[idx].id;
        setSel(s => { const next = new Set(s); next.has(id) ? next.delete(id) : next.add(id); return next; });
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [triageList, cursorId, openR, admin, exec]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <PageHead kicker="Help desk" title="Support tickets" sub={`Reports and support requests from buyers and sellers. First-response target: ${sla}h.`}>
        <Button icon="download" onClick={() => exportCSV('tickets', ['ID', 'Opened', 'Type', 'Reason', 'Details', 'User', 'Status', 'Assignee', 'Resolved', 'Resolution', 'Refund'],
          rows.map(r => [r.id, new Date(r.at).toISOString(), r.type, r.reason, r.details, userOf(db, r.userId)?.name, r.status, r.assignee || '', r.resolvedAt ? new Date(r.resolvedAt).toISOString() : '', r.resolution || '', r.refund || 0]))}>Export CSV</Button>
      </PageHead>
      <SavedViews page="support" current={{ f, q }} onApply={applyView} />
      <div className="toolbar">
        <SearchBox value={q} onChange={v => set('q', v)} placeholder="Ticket ID, reason, user…" />
        <FilterChips value={f} onChange={v => { set('f', v === 'active' ? null : v); setSel(new Set()); }} options={[
          { v: 'active', l: 'Active', n: n('active') }, { v: 'mine', l: 'Assigned to me', n: n('mine') }, { v: 'unassigned', l: 'Unassigned', n: n('unassigned') },
          { v: 'breach', l: `No reply > ${sla}h`, n: n('breach') }, { v: 'waiting', l: 'Waiting for user', n: n('waiting') }, { v: 'resolved', l: 'Resolved', n: n('resolved') }, { v: 'all', l: 'All', n: db.reports.length }]} />
      </div>
      <div className="triage-hint" role="note">
        <span><b>Keyboard triage:</b></span>
        <span><kbd>J</kbd> <kbd>K</kbd> move row</span>
        <span><kbd>X</kbd> select</span>
        <span><kbd>M</kbd> assign to me</span>
        <span><kbd>Enter</kbd> open ticket</span>
      </div>
      {pickedIds.length > 0 && (
        <div className="bulkbar" role="region" aria-label="Bulk ticket actions">
          <b>{pickedIds.length} selected</b>
          <Button size="sm" loading={pending === 'bme'} onClick={() => exec('bme', () => bulkAssignTickets(admin, pickedIds, admin.email), c => `${c} ticket(s) assigned to you`).then(r => r && setSel(new Set()))}>Assign to me</Button>
          <select className="input input-sm" value="" aria-label="Bulk assign to staff" onChange={e => { if (e.target.value) exec('bas', () => bulkAssignTickets(admin, pickedIds, e.target.value === '_none' ? '' : e.target.value), c => `${c} ticket(s) updated`).then(r => r && setSel(new Set())); }}>
            <option value="">Assign to…</option>
            <option value="_none">Unassign</option>
            {staff.map(a => <option key={a.email} value={a.email}>{a.name}</option>)}
          </select>
          <select className="input input-sm" value="" aria-label="Bulk change status" onChange={e => { if (e.target.value) exec('bst', () => bulkSetTicketStatus(admin, pickedIds, e.target.value), c => `${c} ticket(s) updated`).then(r => r && setSel(new Set())); }}>
            <option value="">Set status…</option>
            <option value="in_progress">In progress</option>
            <option value="waiting">Waiting for user</option>
            <option value="closed">Close resolved</option>
          </select>
          <Button size="sm" variant="primary" icon="check" onClick={() => setBulkResolveOpen(true)}>Resolve…</Button>
          <button type="button" className="link" onClick={() => setSel(new Set())}>Clear</button>
        </div>
      )}
      <Card pad={false}>
        <DataTable rows={rows} selectable selected={sel} onSelect={setSel} activeRowId={cursorId} onRowClick={r => { setCursorId(r.id); set('open', r.id); }} initialSort={{ key: 'pri', dir: 'desc' }}
          empty={<Empty icon="🕊️" title={f === 'active' ? 'No active tickets' : 'Nothing here'}>Reports from buyers and sellers appear here.</Empty>}
          columns={[
            { key: 'r', label: 'Ticket', render: r => <span className="ucell"><span className="type-ic" aria-hidden="true">{TYPE_IC[r.type] || '🚩'}</span><span><b>{r.reason}</b><small>{shortId(r.id)} · {r.type}</small></span></span> },
            { key: 'u', label: 'From', render: r => userOf(db, r.userId)?.name || '—' },
            { key: 'pri', label: 'Priority', render: r => { const p = ticketPriority(r); return <Chip tone={p.tone}>{p.label}</Chip>; }, sort: r => ticketPriority(r).v * 1e13 + (1e13 - r.at) },
            { key: 'st', label: 'Status', render: r => <TicketStatus r={r} />, sort: r => r.status },
            { key: 'as', label: 'Assignee', render: r => r.assignee ? r.assignee.split('@')[0] : <span className="muted">—</span> },
            { key: 'at', label: 'Age', render: r => <span className={ticketOpen(r) && !r.firstResponseAt && Date.now() - r.at > sla * HOUR ? 'danger-text' : ''}>{ago(r.at)}</span>, sort: r => r.at }
          ]} />
      </Card>
      {openR && <TicketPanel r={openR} db={db} onClose={() => set('open', null)} />}
      {bulkResolveOpen && <BulkResolveModal ids={pickedIds} db={db} onClose={() => setBulkResolveOpen(false)} onDone={() => setSel(new Set())} />}
    </>
  );
}
