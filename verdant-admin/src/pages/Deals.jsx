import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useDB } from '../data/store';
import { useAuth } from '../context/AuthContext';
import { userOf, dealPlatformEarn, isStale } from '../data/selectors';
import { adminBulkCancelDeals } from '../services/dealService';
import { inr, matches, shortId, ago } from '../lib/format';
import { exportCSV } from '../lib/files';
import { PageHead, Card, DataTable, SearchBox, FilterChips, Button, DealStatus, ProductThumb, DateCell, Chip, ConfirmDialog } from '../components/ui';
import SavedViews from '../components/SavedViews';
import { useToast } from '../context/ToastContext';

export default function Deals() {
  const db = useDB();
  const { admin, can } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const [sel, setSel] = useState(new Set());
  const [cancelDlg, setCancelDlg] = useState(false);
  const f = sp.get('f') || 'all', q = sp.get('q') || '';
  const set = (k, v) => { const n = new URLSearchParams(sp); v && v !== 'all' ? n.set(k, v) : n.delete(k); setSp(n, { replace: true }); };
  const applyView = params => {
    const n = new URLSearchParams();
    if (params.f && params.f !== 'all') n.set('f', params.f);
    if (params.q) n.set('q', params.q);
    setSp(n, { replace: true });
    setSel(new Set());
  };

  const FILTERS = {
    all: () => true, pending: d => d.status === 'pending', accepted: d => d.status === 'accepted', received: d => d.status === 'received',
    cancelled: d => d.status === 'cancelled', rejected: d => d.status === 'rejected', stale: d => isStale(db, d),
    disputed: d => d.dispute && !d.dispute.resolvedAt
  };
  const rows = useMemo(() => db.deals.filter(d => (FILTERS[f] || FILTERS.all)(d) && matches(q, d.id, shortId(d.id), d.orderGroupId, d.name, userOf(db, d.buyerId)?.name, userOf(db, d.sellerId)?.name)), [db, f, q]); // eslint-disable-line
  const n = k => db.deals.filter(FILTERS[k]).length;
  const selectedRows = rows.filter(r => sel.has(r.id));
  const openIds = selectedRows.filter(d => ['pending', 'accepted'].includes(d.status)).map(d => d.id);
  const staleIds = rows.filter(d => isStale(db, d)).map(d => d.id);

  const exportRows = list => exportCSV('deals', ['Deal ID', 'Order Group', 'Created', 'Product', 'Qty', 'Unit', 'Unit price', 'Buyer', 'Seller', 'Amount', 'Status', 'Cancelled by', 'Fee', 'Refund', 'Commission', 'Platform earning', 'Accepted at', 'Received at', 'Disputed'],
    list.map(d => [d.id, d.orderGroupId || '', new Date(d.createdAt).toISOString(), d.name, d.qty, d.unit, d.unitPrice, userOf(db, d.buyerId)?.name, userOf(db, d.sellerId)?.name, d.amount, d.status, d.cancelledBy || '', d.fee, d.refund || 0, d.commission || 0, dealPlatformEarn(d),
      d.acceptedAt ? new Date(d.acceptedAt).toISOString() : '', d.receivedAt ? new Date(d.receivedAt).toISOString() : '', d.dispute && !d.dispute.resolvedAt ? 'yes' : '']));

  return (
    <>
      <PageHead kicker="Transactions" title="Deals" sub={`Every request from ₹${db.settings.DEAL_FEE} initiation through to receipt and commission.`}>
        {can('deals.manage') && staleIds.length > 0 && (
          <Button icon="clock" onClick={() => setSel(new Set(staleIds))}>Select stale ({staleIds.length})</Button>
        )}
        <Button icon="download" onClick={() => exportRows(rows)}>Export CSV</Button>
      </PageHead>
      <SavedViews page="deals" current={{ f, q }} onApply={applyView} />
      <div className="toolbar">
        <SearchBox value={q} onChange={v => set('q', v)} placeholder="Deal ID, group, product, buyer, seller…" />
        <FilterChips value={f} onChange={v => { set('f', v); setSel(new Set()); }} options={[
          { v: 'all', l: 'All', n: db.deals.length }, { v: 'pending', l: 'Pending', n: n('pending') }, { v: 'accepted', l: 'Accepted', n: n('accepted') },
          { v: 'received', l: 'Completed', n: n('received') }, { v: 'cancelled', l: 'Cancelled', n: n('cancelled') }, { v: 'rejected', l: 'Declined', n: n('rejected') },
          { v: 'stale', l: `Stale > ${db.adminConfig.staleDealHours}h`, n: n('stale') }, { v: 'disputed', l: 'Disputed', n: n('disputed') }]} />
      </div>
      {can('deals.manage') && selectedRows.length > 0 && (
        <div className="bulkbar" role="region" aria-label="Bulk actions">
          <b>{selectedRows.length} selected</b>
          <Button size="sm" icon="x" variant="danger" disabled={!openIds.length} onClick={() => setCancelDlg(true)}>
            Cancel & refund open ({openIds.length})
          </Button>
          <Button size="sm" icon="download" onClick={() => exportRows(selectedRows)}>Export selected</Button>
          <button type="button" className="link" onClick={() => setSel(new Set())}>Clear</button>
        </div>
      )}
      <Card pad={false}>
        <DataTable rows={rows} selectable={can('deals.manage')} selected={sel} onSelect={setSel} onRowClick={d => nav(`/deals/${d.id}`)} initialSort={{ key: 'at', dir: 'desc' }}
          columns={[
            { key: 'deal', label: 'Deal', render: d => <span className="ucell"><ProductThumb p={{ emoji: d.emoji }} size={36} /><span><b>{d.name} · {d.qty} {d.unit}</b><small>{shortId(d.id)}{d.orderGroupId ? ` · Group ${shortId(d.orderGroupId)}` : ''}</small></span></span> },
            { key: 'buyer', label: 'Buyer', render: d => userOf(db, d.buyerId)?.name || '—', sort: d => userOf(db, d.buyerId)?.name || '' },
            { key: 'seller', label: 'Seller', render: d => userOf(db, d.sellerId)?.name || '—', sort: d => userOf(db, d.sellerId)?.name || '' },
            { key: 'amt', label: 'Amount', align: 'right', render: d => <b>{inr(d.amount)}</b>, sort: d => d.amount },
            { key: 'earn', label: 'Platform', align: 'right', render: d => inr(dealPlatformEarn(d)), sort: d => dealPlatformEarn(d) },
            { key: 'st', label: 'Status', render: d => <span className="row-tight"><DealStatus d={d} />{isStale(db, d) && <Chip tone="warn">waiting {ago(d.createdAt).replace(' ago', '')}</Chip>}</span>, sort: d => d.status },
            { key: 'at', label: 'Created', render: d => <DateCell ts={d.createdAt} />, sort: d => d.createdAt }
          ]} />
      </Card>
      <ConfirmDialog open={cancelDlg} onClose={() => setCancelDlg(false)} danger title={`Cancel ${openIds.length} open deal(s)?`} confirmLabel="Cancel & refund all"
        body={`Refunds remaining deal fees to buyer wallets, releases reserved stock for accepted items, and notifies buyers and growers. Closed deals in your selection are skipped.`}
        reasonLabel="Reason (sent to buyers and growers)"
        onConfirm={async r => { const res = await adminBulkCancelDeals(admin, openIds, r); toast(`${res.cancelled} deal(s) cancelled (${inr(res.totalRefund)} refunded)`); setSel(new Set()); }} />
    </>
  );
}
