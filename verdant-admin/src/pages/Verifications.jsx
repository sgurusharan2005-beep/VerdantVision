import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDB } from '../data/store';
import { useAuth } from '../context/AuthContext';
import { userOf } from '../data/selectors';
import { VERIFY_CHECKS, DECLINE_REASONS } from '../data/constants';
import { approveProduct, declineProduct, setVerifyMode } from '../services/verificationService';
import { ago, fmtDate, fmtDateTime, HOUR } from '../lib/format';
import { PageHead, Card, Segmented, Empty, Button, Chip, Field, Banner, KV, ProductThumb, Avatar, Sample, Lightbox, Tabs, DataTable, DateCell, useAction } from '../components/ui';

function SlaChip({ p, sla }) {
  const age = Date.now() - (p.submittedAt || p.createdAt);
  const tone = age > sla * HOUR ? 'danger' : age > sla * HOUR * 0.5 ? 'warn' : 'ok';
  return <Chip tone={tone} title={`SLA ${sla}h`}>{ago(p.submittedAt || p.createdAt)}</Chip>;
}

function Review({ p, db, onDone }) {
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

  const submit = () => {
    if (mode === 'approve') return exec('approve', () => approveProduct(admin, p.id, { checks, note }), 'Approved. The grower can now set a price.').then(r => r && onDone());
    return exec('decline', () => declineProduct(admin, p.id, { kind: mode, reason, note }), mode === 'reject' ? 'Rejected. The grower has been notified.' : 'Changes requested. The grower will re-upload.').then(r => r && onDone());
  };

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

        <Segmented label="Decision" value={mode} onChange={setMode} options={[['approve', '✓ Approve'], ['changes', 'Request changes'], ['reject', 'Reject']]} />

        {mode === 'approve' ? (
          <fieldset className="checklist">
            <legend>Verification checklist <span className="muted">(all required)</span></legend>
            {VERIFY_CHECKS.map(c => <label key={c.key}><input type="checkbox" checked={!!checks[c.key]} onChange={e => setChecks(x => ({ ...x, [c.key]: e.target.checked }))} />{c.label}</label>)}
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
            disabled={mode === 'approve' ? !allChecked : !reason} onClick={submit}>
            {mode === 'approve' ? 'Approve & notify grower' : mode === 'reject' ? 'Reject listing' : 'Request new photos'}
          </Button>
          {mode === 'approve' && !allChecked && <span className="hint">Tick every checklist item to enable approval.</span>}
        </div>
      </div>
    </div>
  );
}

export default function Verifications() {
  const db = useDB();
  const { admin } = useAuth();
  const [exec] = useAction();
  const [tab, setTab] = useState('queue');
  const queue = useMemo(() => db.products.filter(p => p.status === 'pending').sort((a, b) => (a.submittedAt || a.createdAt) - (b.submittedAt || b.createdAt)), [db]);
  const [sel, setSel] = useState(null);
  const current = queue.find(p => p.id === sel) || queue[0];
  const history = useMemo(() => db.audit.filter(a => /^Verification (approved|rejected|changes)/.test(a.action)), [db]);
  const overdue = queue.filter(p => Date.now() - (p.submittedAt || p.createdAt) > db.adminConfig.verifySlaHours * HOUR).length;

  return (
    <>
      <PageHead kicker="Trust & quality" title="Product verification" sub="First uploads from growers. Approval unlocks pricing so the listing can go live.">
        <div className="stack-xs"><span className="hint">Verification mode</span>
          <Segmented label="Verification mode" value={db.session.verifyMode} onChange={m => exec('mode', () => setVerifyMode(admin, m), m === 'auto' ? 'Automatic verification on' : 'Manual review on: new uploads come to this queue')} options={[['auto', 'Automatic'], ['manual', 'Manual review']]} />
        </div>
      </PageHead>
      {db.session.verifyMode === 'auto' && <Banner tone="info">Automatic mode: the customer app approves new uploads itself after a quick check. Uploads already marked "Manual review" still wait here. Switch to <b>Manual review</b> to check every first upload.</Banner>}
      <Tabs value={tab} onChange={setTab} tabs={[{ v: 'queue', l: 'Queue', n: queue.length }, { v: 'history', l: 'Decision history' }]} />

      {tab === 'queue' ? (queue.length ? (
        <div className="split mt">
          <Card pad={false} className="queue">
            <div className="queue-head">{queue.length} waiting{overdue ? <Chip tone="danger">{overdue} past SLA</Chip> : null}</div>
            <ul>{queue.map(p => { const s = userOf(db, p.sellerId); return (
              <li key={p.id}><button type="button" className={current?.id === p.id ? 'on' : ''} onClick={() => setSel(p.id)}>
                <ProductThumb p={p} size={42} /><span className="grow"><b>{p.name}</b><small>{s?.name} · {s?.area}</small></span><SlaChip p={p} sla={db.adminConfig.verifySlaHours} />
              </button></li>); })}</ul>
          </Card>
          <Card>{current && <Review key={current.id} p={current} db={db} onDone={() => setSel(null)} />}</Card>
        </div>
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
