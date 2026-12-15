import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useDB } from '../data/store';
import { useAuth } from '../context/AuthContext';
import { userOf, productOf, dealFeeKept, dealPlatformEarn } from '../data/selectors';
import { adminCancelDeal, adminBulkCancelDeals, flagDispute, resolveDispute, addDealNote } from '../services/dealService';
import { inr, shortId, fmtDateTime, fmtTime, HOUR } from '../lib/format';
import { Card, Button, Banner, KV, Timeline, DealStatus, UserCell, ProductThumb, Empty, ConfirmDialog, Chip, useAction } from '../components/ui';
import { useToast } from '../context/ToastContext';

export default function DealDetail() {
  const { id } = useParams();
  const db = useDB();
  const { admin, can } = useAuth();
  const toast = useToast();
  const [exec, pending] = useAction();
  const [dlg, setDlg] = useState(null);
  const [note, setNote] = useState('');
  const d = db.deals.find(x => x.id === id);
  if (!d) return <Empty icon="🔎" title="Deal not found" action={<Link className="btn btn-primary" to="/deals">Back to deals</Link>} />;

  const b = userOf(db, d.buyerId), s = userOf(db, d.sellerId), p = productOf(db, d.productId);
  const S = db.settings;
  const txns = db.txns.filter(t => t.dealId === d.id || ((t.userId === d.buyerId || t.userId === d.sellerId) && t.title.includes(d.name) && Math.abs(t.at - d.createdAt) < 7 * 24 * HOUR));
  const reports = db.reports.filter(r => r.dealId === d.id);
  const open = ['pending', 'accepted'].includes(d.status);
  const windowEnd = d.createdAt + S.CANCEL_HOURS * HOUR;
  const dispute = d.dispute && !d.dispute.resolvedAt ? d.dispute : null;
  const groupSiblings = d.orderGroupId ? db.deals.filter(x => x.orderGroupId === d.orderGroupId && x.id !== d.id) : [];
  const openGroupIds = d.orderGroupId ? db.deals.filter(x => x.orderGroupId === d.orderGroupId && ['pending', 'accepted'].includes(x.status)).map(x => x.id) : [];

  const events = [
    { label: `Deal requested · ${inr(d.fee)} fee charged to buyer`, at: d.createdAt, done: true },
    d.acceptedAt && { label: 'Seller accepted · stock reserved', at: d.acceptedAt, done: true },
    d.status === 'rejected' && { label: `Seller declined · ${inr(d.refund || 0)} refunded`, at: d.closedAt, tone: 'bad' },
    d.status === 'cancelled' && { label: `Cancelled by ${d.cancelledBy || 'buyer'} · ${inr(d.refund || 0)} refunded`, at: d.closedAt, tone: 'bad', note: d.cancelReason },
    d.receivedAt && { label: 'Buyer marked received', at: d.receivedAt, done: true },
    d.status === 'received' && { label: `Commission ${inr(d.commission || 0)} deducted from seller wallet`, at: d.receivedAt, done: true },
    d.rated && { label: `Buyer rated ${d.rated}★`, note: d.review },
    d.status === 'pending' && { label: 'Waiting for seller to accept or decline', tone: 'now' },
    d.status === 'accepted' && { label: 'Handover & payment directly between buyer and seller', tone: 'now' },
    d.dispute && { label: `Dispute raised by ${d.dispute.by}`, at: d.dispute.at, tone: 'bad', note: d.dispute.reason },
    d.dispute?.resolvedAt && { label: `Dispute resolved by ${d.dispute.resolvedBy}`, at: d.dispute.resolvedAt, done: true, note: d.dispute.resolution }
  ].filter(Boolean)
    // Chronological; undated "current state" rows stay at the end.
    .map((e, i) => ({ ...e, i })).sort((a, b) => (a.at ?? Infinity) - (b.at ?? Infinity) || a.i - b.i);

  return (
    <>
      <p className="crumb"><Link to="/deals">Deals</Link> / {shortId(d.id)}</p>
      <div className="profile card pad">
        <ProductThumb p={p || { emoji: d.emoji }} size={64} />
        <div className="grow">
          <h1>{d.name} · {d.qty} {d.unit}</h1>
          <p className="muted">{inr(d.unitPrice)} / {d.unit} · Deal {shortId(d.id)} · {fmtDateTime(d.createdAt)}</p>
          <div className="row-tight mt-s"><DealStatus d={d} />{open && Date.now() < windowEnd && <Chip tone="info">Buyer can cancel until {fmtTime(windowEnd)}</Chip>}</div>
        </div>
        <div className="big-amt"><small>Deal value</small><strong>{inr(d.amount)}</strong></div>
      </div>

      {dispute && <Banner tone="danger" icon="flag"><b>Open dispute</b> raised by {dispute.by}: {dispute.reason}</Banner>}
      {reports.length > 0 && <Banner tone="warn" icon="chat">{reports.length} support ticket(s) linked: {reports.map(r => <Link key={r.id} to={`/support?open=${r.id}`}>{r.reason} </Link>)}</Banner>}

      <div className="grid-3 mt">
        <Card title="Parties" className="span-1">
          <div className="stack"><div><span className="lbl">Buyer</span><UserCell u={b} /><small className="block muted">{b?.area}</small></div>
            <div><span className="lbl">Seller</span><UserCell u={s} /><small className="block muted">{s?.area} · seller wallet {inr(s?.sellerWallet || 0)}</small></div>
            {p && <div><span className="lbl">Listing</span><Link to={`/products?open=${p.id}`}>{p.name} · {p.qty} {p.unit} left</Link></div>}</div>
        </Card>
        <Card title="Money" className="span-1">
          <KV rows={[['Deal fee charged', inr(d.fee)], ['Refunded to buyer', inr(d.refund || 0)], ['Fee kept by platform', inr(dealFeeKept(d))],
            ['Commission', d.status === 'received' ? `${inr(d.commission || 0)} (${d.amount ? Math.round((d.commission / d.amount) * 1000) / 10 : 0}%)` : 'Charged after receipt'],
            ['Platform earning', <b key="e">{inr(dealPlatformEarn(d))}</b>], ['Seller net', d.status === 'received' ? inr(d.amount - (d.commission || 0)) : '—']]} />
          <p className="hint">The buyer pays the produce amount to the seller directly at handover. Only the fee and commission go through wallets.</p>
        </Card>
        <Card title="Timeline" className="span-1"><Timeline events={events} /></Card>
      </div>

      <div className="grid-2 mt">
        <Card title={`Messages (${d.messages.length})`}>
          {d.messages.length ? <div className="chat">{d.messages.map((m, i) => <div key={i} className={`msg ${m.from === d.sellerId ? 'right' : ''}`}><p>{m.text}</p><small>{userOf(db, m.from)?.name || '—'} · {fmtDateTime(m.at)}</small></div>)}</div> : <p className="hint">No messages between buyer and seller.</p>}
        </Card>
        <Card title="Related wallet transactions">
          {txns.length ? <ul className="mini-list">{txns.map(t => <li key={t.id}><span className="grow">{t.title}<small>{userOf(db, t.userId)?.name} · {t.wallet} · {fmtDateTime(t.at)}</small></span><b className={t.amount < 0 ? 'danger-text' : 'ok-text'}>{t.amount > 0 ? '+' : ''}{inr(t.amount)}</b></li>)}</ul>
            : <p className="hint">No transactions recorded. Sample deals are seeded without wallet history.</p>}
        </Card>
      </div>

      <div className="grid-2 mt">
        <Card title="Admin actions">
          <div className="stack">
            {can('deals.manage') && open && <div><Button variant="danger" icon="x" onClick={() => setDlg('cancel')}>Cancel deal & refund buyer {inr(d.fee - (d.refund || 0))}</Button><p className="hint">Releases reserved stock and notifies both parties.</p></div>}
            {can('deals.manage') && openGroupIds.length > 1 && <div><Button variant="danger" icon="x" onClick={() => setDlg('cancelGroup')}>Cancel whole order group ({openGroupIds.length} open items)</Button><p className="hint">Cancels and refunds all open items in Order #{shortId(d.orderGroupId)} together.</p></div>}
            {can('deals.flag') && !dispute && <div><Button icon="flag" onClick={() => setDlg('dispute')}>Flag as disputed</Button><p className="hint">Marks the deal for follow-up. Use when buyer and seller disagree about receipt or quality.</p></div>}
            {can('deals.flag') && dispute && <div><Button variant="primary" icon="check" onClick={() => setDlg('resolve')}>Resolve dispute</Button></div>}
            {!open && !can('deals.flag') && <p className="hint">No actions available for your role.</p>}
            {groupSiblings.length > 0 && (
              <div>
                <span className="lbl">Other items in Order #{shortId(d.orderGroupId)}</span>
                <ul className="mini-list">
                  {groupSiblings.map(g => (
                    <li key={g.id}><Link to={`/deals/${g.id}`}><span className="grow"><b>{g.name} · {g.qty} {g.unit}</b><small>{inr(g.amount)}</small></span><DealStatus d={g} /></Link></li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Card>
        <Card title="Internal notes" action={<span className="hint">Admins only</span>}>
          <div className="note-form"><textarea className="input" rows={2} value={note} maxLength={500} onChange={e => setNote(e.target.value)} placeholder="Called buyer, confirmed pickup tomorrow…" />
            <Button variant="primary" loading={pending === 'note'} onClick={() => exec('note', () => addDealNote(admin, d.id, note), 'Note added').then(r => r && setNote(''))}>Add</Button></div>
          <ul className="notes">{(d.adminNotes || []).map(n => <li key={n.id}><p>{n.text}</p><small>{n.by} · {fmtDateTime(n.at)}</small></li>)}</ul>
        </Card>
      </div>

      <ConfirmDialog open={dlg === 'cancel'} onClose={() => setDlg(null)} danger title={`Cancel deal ${shortId(d.id)}?`} confirmLabel="Cancel & refund"
        body={<>The buyer gets back the remaining {inr(d.fee - (d.refund || 0))} of the deal fee.{d.status === 'accepted' ? ` ${d.qty} ${d.unit} returns to the listing.` : ''} This cannot be undone.</>}
        reasonLabel="Reason (shown to buyer and seller)" onConfirm={async r => { await adminCancelDeal(admin, d.id, r); toast('Deal cancelled and buyer refunded'); }} />
      <ConfirmDialog open={dlg === 'cancelGroup'} onClose={() => setDlg(null)} danger title={`Cancel entire order group (${openGroupIds.length} open items)?`} confirmLabel="Cancel & refund group"
        body={<>Cancels all {openGroupIds.length} open item(s) in this order group, refunds fees to the buyer, and releases any reserved stock.</>}
        reasonLabel="Reason (shown to buyer and seller)" onConfirm={async r => { const res = await adminBulkCancelDeals(admin, openGroupIds, r); toast(`${res.cancelled} order item(s) cancelled (${inr(res.totalRefund)} refunded)`); }} />
      <ConfirmDialog open={dlg === 'dispute'} onClose={() => setDlg(null)} title="Flag this deal as disputed" confirmLabel="Flag dispute"
        reasonLabel="What is disputed?" onConfirm={async r => { await flagDispute(admin, d.id, r); toast('Deal flagged as disputed'); }} />
      <ConfirmDialog open={dlg === 'resolve'} onClose={() => setDlg(null)} title="Resolve dispute" confirmLabel="Mark resolved"
        reasonLabel="How was it resolved?" onConfirm={async r => { await resolveDispute(admin, d.id, r); toast('Dispute resolved'); }} />
    </>
  );
}
