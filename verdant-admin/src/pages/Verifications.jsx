import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDB } from '../data/store';
import { useAuth } from '../context/AuthContext';
import { userOf } from '../data/selectors';
import { VERIFY_CHECKS, DECLINE_REASONS } from '../data/constants';
import { approveProduct, declineProduct, bulkApproveProducts, bulkDeclineProducts, setVerifyMode } from '../services/verificationService';
import { ago, fmtDate, fmtDateTime, HOUR } from '../lib/format';
import { PageHead, Card, Segmented, Empty, Button, Chip, Field, Banner, KV, ProductThumb, Avatar, Sample, Lightbox, Tabs, DataTable, DateCell, Modal, ConfirmDialog, useAction } from '../components/ui';
import { useToast } from '../context/ToastContext';

function SlaChip({ p, sla }) {
  const age = Date.now() - (p.submittedAt || p.createdAt);
  const tone = age > sla * HOUR ? 'danger' : age > sla * HOUR * 0.5 ? 'warn' : 'ok';
  return <Chip tone={tone} title={`SLA ${sla}h`}>{ago(p.submittedAt || p.createdAt)}</Chip>;
}

function Review({ p, db, onDone, triage }) {
  const { admin } = useAuth();
  const [exec, pending] = useAction();
  const [checks, setChecks] = useState({});
  const [note, setNote] = useState('');
  const [mode, setMode] = useState('approve'); // approve | changes | reject
  const [reason, setReason] = useState('');
  const [lb, setLb] = useState(null);
  useEffect(() => { setChecks({}); setNote(''); setMode('approve'); setReason(''); }, [p.id]);
  const s = userOf(db, p.sellerId);
  const sellerProducts = db.products.filter(x => x.sellerId === p.sellerId && x.id !== p.id);
  const past = (p.reviews || []).slice().reverse();
  const allChecked = VERIFY_CHECKS.every(c => checks[c.key]);
  const ready = mode === 'approve' ? allChecked : (!!reason && (!reason.startsWith('Other') || note.trim().length >= 5));

  const submit = useCallback(() => {
    if (!ready || pending) return;
    if (mode === 'approve') return exec('approve', () => approveProduct(admin, p.id, { checks, note }), 'Approved. The grower can now set a price.').then(r => r && onDone());
    return exec('decline', () => declineProduct(admin, p.id, { kind: mode, reason, note }), mode === 'reject' ? 'Rejected. The grower has been notified.' : 'Changes requested. The grower will re-upload.').then(r => r && onDone());
  }, [ready, pending, mode, exec, admin, p.id, checks, note, reason, onDone]);

  useEffect(() => {
    if (!triage) return undefined;
    const onKey = e => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        if (ready && !document.querySelector('.overlay')) { e.preventDefault(); submit(); }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/input|textarea|select/i.test(e.target.tagName) || e.target.isContentEditable) return;
      if (document.querySelector('.overlay')) return;
      const k = e.key.toLowerCase();
      if (k >= '1' && k <= String(VERIFY_CHECKS.length)) {
        const c = VERIFY_CHECKS[+k - 1];
        if (c) { e.preventDefault(); setMode('approve'); setChecks(x => ({ ...x, [c.key]: !x[c.key] })); }
      } else if (k === 'c') {
        e.preventDefault();
        setMode('approve');
        setChecks(allChecked ? {} : Object.fromEntries(VERIFY_CHECKS.map(c => [c.key, true])));
      } else if (k === 'a') { e.preventDefault(); setMode('approve'); }
      else if (k === 'r') { e.preventDefault(); setMode('changes'); }
      else if (k === 'x') { e.preventDefault(); setMode('reject'); }
      else if (k === 'z' && p.images?.length) { e.preventDefault(); setLb(0); }
      else if (e.key === 'Enter' && ready && !e.target.closest('button,a')) { e.preventDefault(); submit(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [triage, ready, submit, allChecked, p.images]);

  return (
    <div className="review">
      <div className="review-photos">
        {p.images?.length ? p.images.map((src, i) => <button type="button" key={i} onClick={() => setLb(i)} aria-label={`Open photo ${i + 1}`}><img src={src} alt={`${p.name} photo ${i + 1}`} /></button>)
          : <div className="no-photo"><ProductThumb p={p} size={96} /><p className="hint">No photos were uploaded (sample listing). In production, approval should require at least one photo.</p></div>}
      </div>
      <Lightbox images={p.images || []} index={lb} onClose={() => setLb(null)} />

      <div className="review-body">
        <div className="row-between"><h2>{p.name}</h2><SlaChip p={p} sla={db.adminConfig.verifySlaHours} /></div>
        <KV rows={[['Category', p.category], ['Harvest date', fmtDate(p.harvestDate)], ['Growing methods', (p.methods || []).join(', ') || '—'],
          ['Pesticide-free declared', p.pesticideFree ? 'Yes' : 'No'], ['Photos', p.images?.length || 0], ['Submitted', fmtDateTime(p.submittedAt || p.createdAt)],
          ['Check requested', p.mode === 'manual' ? 'Manual review' : 'Automatic (held)']]} />

        <div className="seller-box">
          <Avatar name={s?.name} tone="sun" />
          <div className="grow"><b>{s?.name || 'Unknown seller'}</b> <Sample u={s} /><small className="block muted">+91 {s?.mobile} · {s?.area} · joined {fmtDate(s?.createdAt)}</small>
            <small className="block muted">{sellerProducts.length} other listing(s) · {s?.ratingCount ? `★ ${s.rating.toFixed(1)} (${s.ratingCount})` : 'no ratings yet'}{s?.status === 'blocked' ? ' · SUSPENDED' : ''}</small>
            {s?.supply?.length ? <small className="block muted">Declared supply: {s.supply.map(x => `${x.name} ${x.qty} ${x.unit}/wk`).join(', ')}</small> : null}</div>
          {s && <Link className="btn btn-outline btn-sm" to={`/users/${s.id}`}>Profile</Link>}
        </div>
        {past.length > 0 && <Banner tone="warn" icon="info">Re-submission. Last decision: <b>{past[0].outcome.replace('_', ' ')}</b> {past[0].reason ? `(${past[0].reason})` : ''} by {past[0].by}, {ago(past[0].at)}.</Banner>}
        {s?.status === 'blocked' && <Banner tone="danger" icon="alert">This seller is suspended. Approving won't make the listing visible until they are reinstated.</Banner>}

        <Segmented label="Decision" value={mode} onChange={setMode} options={[
          ['approve', <>✓ Approve{triage && <> <kbd>A</kbd></>}</>],
          ['changes', <>Request changes{triage && <> <kbd>R</kbd></>}</>],
          ['reject', <>Reject{triage && <> <kbd>X</kbd></>}</>]
        ]} />

        {mode === 'approve' ? (
          <fieldset className="checklist">
            <legend className="row-between"><span>Verification checklist <span className="muted">(all required)</span></span>
              <button type="button" className="link" onClick={() => setChecks(allChecked ? {} : Object.fromEntries(VERIFY_CHECKS.map(c => [c.key, true])))}>
                {allChecked ? 'Uncheck all' : 'Check all'}{triage && <> <kbd>C</kbd></>}
              </button>
            </legend>
            {VERIFY_CHECKS.map((c, idx) => <label key={c.key}><input type="checkbox" checked={!!checks[c.key]} onChange={e => setChecks(x => ({ ...x, [c.key]: e.target.checked }))} /><span className="grow">{c.label}</span>{triage && <kbd>{idx + 1}</kbd>}</label>)}
            <Field label="Internal note (optional)"><input className="input" value={note} onChange={e => setNote(e.target.value)} maxLength={200} /></Field>
          </fieldset>
        ) : (
          <div className="stack">
            <Field label={mode === 'reject' ? 'Rejection reason (sent to grower)' : 'What should the grower fix? (sent to grower)'}>
              <select className="input" value={reason} onChange={e => setReason(e.target.value)}><option value="">Select…</option>{DECLINE_REASONS[mode].map(r => <option key={r}>{r}</option>)}</select>
            </Field>
            <Field label="Extra detail for the grower" hint={reason.startsWith('Other') ? 'Required' : 'Optional'}><textarea className="input" rows={2} value={note} onChange={e => setNote(e.target.value)} maxLength={240} /></Field>
          </div>
        )}
        <div className="row mt">
          <Button variant={mode === 'approve' ? 'primary' : 'danger'} icon={mode === 'approve' ? 'check' : 'x'} loading={!!pending}
            disabled={!ready} onClick={submit}>
            {mode === 'approve' ? 'Approve & notify grower' : mode === 'reject' ? 'Reject listing' : 'Request new photos'}
            {triage && <> <kbd>Ctrl+↵</kbd></>}
          </Button>
          {mode === 'approve' && !allChecked && <span className="hint">Tick every checklist item to enable approval.</span>}
        </div>
      </div>
    </div>
  );
}

function BulkApproveModal({ ids, onClose, onDone }) {
  const { admin } = useAuth();
  const [exec, pending] = useAction();
  const [checks, setChecks] = useState({});
  const [note, setNote] = useState('');
  const allChecked = VERIFY_CHECKS.every(c => checks[c.key]);
  const submit = async () => {
    const r = await exec('bapp', () => bulkApproveProducts(admin, ids, { checks, note }), c => `${c} product(s) approved`);
    if (r) { onDone(); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title={`Bulk approve ${ids.length} product(s)`}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" icon="check" disabled={!allChecked} loading={pending === 'bapp'} onClick={submit}>Approve {ids.length} listing(s)</Button></>}>
      <p className="muted">Confirm that all {ids.length} selected listings meet every photo verification standard:</p>
      <fieldset className="checklist">
        <legend className="row-between"><span>4-point check (required)</span><button type="button" className="link" onClick={() => setChecks(allChecked ? {} : Object.fromEntries(VERIFY_CHECKS.map(c => [c.key, true])))}>{allChecked ? 'Uncheck all' : 'Check all'}</button></legend>
        {VERIFY_CHECKS.map(c => <label key={c.key}><input type="checkbox" checked={!!checks[c.key]} onChange={e => setChecks(x => ({ ...x, [c.key]: e.target.checked }))} />{c.label}</label>)}
      </fieldset>
      <Field label="Shared internal note (optional)" className="mt-s"><input className="input" value={note} maxLength={200} onChange={e => setNote(e.target.value)} /></Field>
    </Modal>
  );
}

export default function Verifications() {
  const db = useDB();
  const { admin } = useAuth();
  const toast = useToast();
  const [exec] = useAction();
  const [tab, setTab] = useState('queue');
  const [triage, setTriage] = useState(true);
  const [picked, setPicked] = useState(new Set());
  const [bulkDlg, setBulkDlg] = useState(null); // null | 'approve' | 'changes' | 'reject'
  const queue = useMemo(() => db.products.filter(p => p.status === 'pending').sort((a, b) => (a.submittedAt || a.createdAt) - (b.submittedAt || b.createdAt)), [db]);
  const [sel, setSel] = useState(null);
  const current = queue.find(p => p.id === sel) || queue[0];
  const history = useMemo(() => db.audit.filter(a => /^Verification (approved|rejected|changes)/.test(a.action)), [db]);
  const slaMs = db.adminConfig.verifySlaHours * HOUR;
  const overdueIds = useMemo(() => queue.filter(p => Date.now() - (p.submittedAt || p.createdAt) > slaMs).map(p => p.id), [queue, slaMs]);
  const pickedIds = [...picked].filter(id => queue.some(p => p.id === id));

  const togglePick = id => setPicked(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const advanceAfterDone = () => {
    const idx = queue.findIndex(p => p.id === current?.id);
    const next = queue[idx + 1] || queue[idx - 1] || null;
    setSel(next ? next.id : null);
  };

  useEffect(() => {
    if (!triage || tab !== 'queue' || !queue.length) return undefined;
    const onKey = e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/input|textarea|select/i.test(e.target.tagName) || e.target.isContentEditable) return;
      if (document.querySelector('.overlay')) return;
      const idx = Math.max(0, queue.findIndex(p => p.id === current?.id));
      const k = e.key.toLowerCase();
      if (k === 'j' || e.key === 'ArrowDown') {
        e.preventDefault();
        setSel(queue[Math.min(queue.length - 1, idx + 1)].id);
      } else if (k === 'k' || e.key === 'ArrowUp') {
        e.preventDefault();
        setSel(queue[Math.max(0, idx - 1)].id);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [triage, tab, queue, current]);

  return (
    <>
      <PageHead kicker="Trust & quality" title="Product verification" sub="First uploads from growers. Approval unlocks pricing so the listing can go live.">
        <div className="stack-xs"><span className="hint">Keyboard triage</span>
          <Segmented label="Keyboard triage" value={triage ? 'on' : 'off'} onChange={v => setTriage(v === 'on')} options={[['on', 'On'], ['off', 'Off']]} />
        </div>
        <div className="stack-xs"><span className="hint">Verification mode</span>
          <Segmented label="Verification mode" value={db.session.verifyMode} onChange={m => exec('mode', () => setVerifyMode(admin, m), m === 'auto' ? 'Automatic verification on' : 'Manual review on: new uploads come to this queue')} options={[['auto', 'Automatic'], ['manual', 'Manual review']]} />
        </div>
      </PageHead>
      {db.session.verifyMode === 'auto' && <Banner tone="info">Automatic mode: the customer app approves new uploads itself after a quick check. Uploads already marked "Manual review" still wait here. Switch to <b>Manual review</b> to check every first upload.</Banner>}
      <Tabs value={tab} onChange={setTab} tabs={[{ v: 'queue', l: 'Queue', n: queue.length }, { v: 'history', l: 'Decision history' }]} />

      {tab === 'queue' ? (queue.length ? (
        <>
          {triage && (
            <div className="triage-hint mt-s" role="note">
              <span><b>Triage keys:</b></span>
              <span><kbd>J</kbd> <kbd>K</kbd> next/prev</span>
              <span><kbd>1</kbd>–<kbd>4</kbd> checks</span>
              <span><kbd>C</kbd> check all</span>
              <span><kbd>A</kbd>/<kbd>R</kbd>/<kbd>X</kbd> decision</span>
              <span><kbd>Z</kbd> zoom photo</span>
              <span><kbd>Ctrl+↵</kbd> submit &amp; advance</span>
            </div>
          )}
          {pickedIds.length > 0 && (
            <div className="bulkbar mt-s" role="region" aria-label="Bulk verification actions">
              <b>{pickedIds.length} selected</b>
              <Button size="sm" variant="primary" icon="check" onClick={() => setBulkDlg('approve')}>Approve ({pickedIds.length})…</Button>
              <Button size="sm" onClick={() => setBulkDlg('changes')}>Request changes…</Button>
              <Button size="sm" variant="danger" onClick={() => setBulkDlg('reject')}>Reject…</Button>
              <button type="button" className="link" onClick={() => setPicked(new Set())}>Clear</button>
            </div>
          )}
          <div className="split mt">
            <Card pad={false} className="queue">
              <div className="queue-head">
                <span>{queue.length} waiting{overdueIds.length ? <> <Chip tone="danger">{overdueIds.length} past SLA</Chip></> : null}</span>
                <span className="row-tight">
                  {overdueIds.length > 0 && <button type="button" className="link" onClick={() => setPicked(new Set(overdueIds))}>Select overdue</button>}
                  <button type="button" className="link" onClick={() => setPicked(pickedIds.length === queue.length ? new Set() : new Set(queue.map(p => p.id)))}>{pickedIds.length === queue.length ? 'None' : 'All'}</button>
                </span>
              </div>
              <ul>{queue.map(p => { const s = userOf(db, p.sellerId); return (
                <li key={p.id} className={current?.id === p.id ? 'on' : ''}>
                  <input type="checkbox" className="queue-chk" checked={picked.has(p.id)} onChange={() => togglePick(p.id)} aria-label={`Select ${p.name}`} />
                  <button type="button" className={current?.id === p.id ? 'on' : ''} onClick={() => setSel(p.id)}>
                    <ProductThumb p={p} size={42} /><span className="grow"><b>{p.name}</b><small>{s?.name} · {s?.area}</small></span><SlaChip p={p} sla={db.adminConfig.verifySlaHours} />
                  </button>
                </li>); })}</ul>
            </Card>
            <Card>{current && <Review key={current.id} p={current} db={db} triage={triage} onDone={advanceAfterDone} />}</Card>
          </div>
          {bulkDlg === 'approve' && <BulkApproveModal ids={pickedIds} onClose={() => setBulkDlg(null)} onDone={() => setPicked(new Set())} />}
          {(bulkDlg === 'changes' || bulkDlg === 'reject') && (
            <ConfirmDialog open onClose={() => setBulkDlg(null)} danger={bulkDlg === 'reject'}
              title={`${bulkDlg === 'reject' ? 'Reject' : 'Request new photos for'} ${pickedIds.length} listing(s)?`}
              confirmLabel={bulkDlg === 'reject' ? `Reject ${pickedIds.length}` : `Request changes (${pickedIds.length})`}
              body="Each selected grower will receive this feedback as an in-app notification."
              reasonLabel={bulkDlg === 'reject' ? 'Rejection reason' : 'What should the growers fix?'}
              reasonOptions={DECLINE_REASONS[bulkDlg]}
              onConfirm={async ({ reason, note }) => {
                const c = await bulkDeclineProducts(admin, pickedIds, { kind: bulkDlg, reason, note });
                setPicked(new Set());
                toast(bulkDlg === 'reject' ? `${c} listing(s) rejected` : `Changes requested for ${c} listing(s)`);
              }} />
          )}
        </>
      ) : <Empty icon="✅" title="All caught up">No products are waiting for verification.</Empty>)
        : (
          <Card pad={false} className="mt">
            <DataTable rows={history} pageSize={20} empty={<Empty title="No decisions yet" />}
              columns={[
                { key: 'at', label: 'When', render: a => <DateCell ts={a.at} />, sort: a => a.at },
                { key: 'action', label: 'Decision', render: a => <Chip tone={/approved/.test(a.action) ? 'ok' : /rejected/.test(a.action) ? 'danger' : 'warn'}>{a.action.replace('Verification ', '')}</Chip> },
                { key: 'detail', label: 'Product & reason', render: a => a.detail },
                { key: 'by', label: 'Reviewer', render: a => a.by }
              ]} />
          </Card>
        )}
    </>
  );
}
