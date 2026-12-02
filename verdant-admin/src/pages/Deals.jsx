import { useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useDB } from '../data/store';
import { userOf, dealPlatformEarn, isStale } from '../data/selectors';
import { inr, matches, shortId, ago } from '../lib/format';
import { exportCSV } from '../lib/files';
import { PageHead, Card, DataTable, SearchBox, FilterChips, Button, DealStatus, ProductThumb, DateCell, Chip } from '../components/ui';
import SavedViews from '../components/SavedViews';

export default function Deals() {
  const db = useDB();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const f = sp.get('f') || 'all', q = sp.get('q') || '';
  const set = (k, v) => { const n = new URLSearchParams(sp); v && v !== 'all' ? n.set(k, v) : n.delete(k); setSp(n, { replace: true }); };
  const applyView = params => {
    const n = new URLSearchParams();
    if (params.f && params.f !== 'all') n.set('f', params.f);
    if (params.q) n.set('q', params.q);
    setSp(n, { replace: true });
  };

  const FILTERS = {
    all: () => true, pending: d => d.status === 'pending', accepted: d => d.status === 'accepted', received: d => d.status === 'received',
    cancelled: d => d.status === 'cancelled', rejected: d => d.status === 'rejected', stale: d => isStale(db, d),
    disputed: d => d.dispute && !d.dispute.resolvedAt
  };
  const rows = useMemo(() => db.deals.filter(d => (FILTERS[f] || FILTERS.all)(d) && matches(q, d.id, shortId(d.id), d.name, userOf(db, d.buyerId)?.name, userOf(db, d.sellerId)?.name)), [db, f, q]); // eslint-disable-line
  const n = k => db.deals.filter(FILTERS[k]).length;

  const doExport = () => exportCSV('deals', ['Deal ID', 'Created', 'Product', 'Qty', 'Unit', 'Unit price', 'Buyer', 'Seller', 'Amount', 'Status', 'Cancelled by', 'Fee', 'Refund', 'Commission', 'Platform earning', 'Accepted at', 'Received at', 'Disputed'],
    rows.map(d => [d.id, new Date(d.createdAt).toISOString(), d.name, d.qty, d.unit, d.unitPrice, userOf(db, d.buyerId)?.name, userOf(db, d.sellerId)?.name, d.amount, d.status, d.cancelledBy || '', d.fee, d.refund || 0, d.commission || 0, dealPlatformEarn(d),
      d.acceptedAt ? new Date(d.acceptedAt).toISOString() : '', d.receivedAt ? new Date(d.receivedAt).toISOString() : '', d.dispute && !d.dispute.resolvedAt ? 'yes' : '']));

  return (
    <>
      <PageHead kicker="Transactions" title="Deals" sub={`Every request from ₹${db.settings.DEAL_FEE} initiation through to receipt and commission.`}>
        <Button icon="download" onClick={doExport}>Export CSV</Button>
      </PageHead>
      <SavedViews page="deals" current={{ f, q }} onApply={applyView} />
      <div className="toolbar">
        <SearchBox value={q} onChange={v => set('q', v)} placeholder="Deal ID, product, buyer, seller…" />
        <FilterChips value={f} onChange={v => set('f', v)} options={[
          { v: 'all', l: 'All', n: db.deals.length }, { v: 'pending', l: 'Pending', n: n('pending') }, { v: 'accepted', l: 'Accepted', n: n('accepted') },
          { v: 'received', l: 'Completed', n: n('received') }, { v: 'cancelled', l: 'Cancelled', n: n('cancelled') }, { v: 'rejected', l: 'Declined', n: n('rejected') },
          { v: 'stale', l: `Stale > ${db.adminConfig.staleDealHours}h`, n: n('stale') }, { v: 'disputed', l: 'Disputed', n: n('disputed') }]} />
      </div>
      <Card pad={false}>
        <DataTable rows={rows} onRowClick={d => nav(`/deals/${d.id}`)} initialSort={{ key: 'at', dir: 'desc' }}
          columns={[
            { key: 'deal', label: 'Deal', render: d => <span className="ucell"><ProductThumb p={{ emoji: d.emoji }} size={36} /><span><b>{d.name} · {d.qty} {d.unit}</b><small>{shortId(d.id)}</small></span></span> },
            { key: 'buyer', label: 'Buyer', render: d => userOf(db, d.buyerId)?.name || '—', sort: d => userOf(db, d.buyerId)?.name || '' },
            { key: 'seller', label: 'Seller', render: d => userOf(db, d.sellerId)?.name || '—', sort: d => userOf(db, d.sellerId)?.name || '' },
            { key: 'amt', label: 'Amount', align: 'right', render: d => <b>{inr(d.amount)}</b>, sort: d => d.amount },
            { key: 'earn', label: 'Platform', align: 'right', render: d => inr(dealPlatformEarn(d)), sort: d => dealPlatformEarn(d) },
            { key: 'st', label: 'Status', render: d => <span className="row-tight"><DealStatus d={d} />{isStale(db, d) && <Chip tone="warn">waiting {ago(d.createdAt).replace(' ago', '')}</Chip>}</span>, sort: d => d.status },
            { key: 'at', label: 'Created', render: d => <DateCell ts={d.createdAt} />, sort: d => d.createdAt }
          ]} />
      </Card>
    </>
  );
}
