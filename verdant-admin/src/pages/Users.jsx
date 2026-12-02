import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useDB } from '../data/store';
import { inr, fmtDate, matches } from '../lib/format';
import { exportCSV } from '../lib/files';
import { PageHead, Card, DataTable, SearchBox, FilterChips, Button, Chip, UserCell, UserStatus, Banner, ConfirmDialog, useAction } from '../components/ui';
import SavedViews from '../components/SavedViews';
import { segmentAll, segMeta, healthScore, HEALTH_BAND } from '../data/insights';
import { SUSPEND_REASONS } from '../data/constants';
import { bulkSuspendUsers, bulkReinstateUsers } from '../services/userService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { HealthRing } from '../components/viz';
import MessageComposer from '../components/MessageComposer';

export default function Users() {
  const db = useDB();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const f = sp.get('f') || 'all', q = sp.get('q') || '', segKey = sp.get('seg');
  const { admin, can } = useAuth();
  const toast = useToast();
  const [exec, pending] = useAction();
  const [compose, setCompose] = useState(null);
  const [sel, setSel] = useState(new Set());
  const [suspendDlg, setSuspendDlg] = useState(false);
  const [reinstateDlg, setReinstateDlg] = useState(false);
  const seg = useMemo(() => segmentAll(db), [db]);
  const health = useMemo(() => Object.fromEntries(db.users.map(u => [u.id, healthScore(db, u, seg.profiles)])), [db, seg]);
  const segDef = segKey ? segMeta(segKey) : null;
  const inSeg = u => !segKey || seg.byUser[u.id]?.buyer === segKey || seg.byUser[u.id]?.seller === segKey;
  const set = (k, v) => { const n = new URLSearchParams(sp); v && v !== 'all' ? n.set(k, v) : n.delete(k); setSp(n, { replace: true }); };
  const applyView = params => {
    const n = new URLSearchParams();
    if (params.f && params.f !== 'all') n.set('f', params.f);
    if (params.q) n.set('q', params.q);
    if (params.seg) n.set('seg', params.seg);
    setSp(n, { replace: true });
    setSel(new Set());
  };
  const S = db.settings;

  const dealCount = useMemo(() => {
    const m = {};
    db.deals.forEach(d => { m[d.buyerId] = (m[d.buyerId] || 0) + 1; m[d.sellerId] = (m[d.sellerId] || 0) + 1; });
    return m;
  }, [db]);

  const FILTERS = {
    all: () => true,
    buyers: u => u.roles.buyer,
    sellers: u => u.roles.seller,
    unverified: u => u.roles.seller && u.verification !== 'verified',
    lowwallet: u => (u.roles.seller && u.sellerWallet < S.SELLER_MIN) || (u.roles.buyer && u.buyerWallet < S.BUYER_MIN + S.DEAL_FEE),
    blocked: u => u.status === 'blocked',
    registered: u => !u.demo
  };
  const rows = db.users.filter(u => inSeg(u) && (FILTERS[f] || FILTERS.all)(u) && matches(q, u.name, u.mobile, u.email, u.area, u.id));
  const count = k => db.users.filter(FILTERS[k]).length;
  const pickedUsers = rows.filter(u => sel.has(u.id));
  const pickedIds = pickedUsers.map(u => u.id);
  const canMsg = can('customers.message'), canSuspend = can('users.suspend');
  const activePicked = pickedUsers.filter(u => u.status !== 'blocked').length;
  const blockedPicked = pickedUsers.filter(u => u.status === 'blocked').length;

  const doExport = (list = rows, name = 'users') => exportCSV(name,
    ['ID', 'Name', 'Mobile', 'Email', 'Area', 'Buyer', 'Seller', 'Verification', 'Buyer wallet', 'Seller wallet', 'Rating', 'Deals', 'Status', 'Joined'],
    list.map(u => [u.id, u.name, u.mobile, u.email, u.area, u.roles.buyer, u.roles.seller, u.verification, u.buyerWallet, u.sellerWallet, u.rating, dealCount[u.id] || 0, u.status, new Date(u.createdAt).toISOString()]));

  return (
    <>
      <PageHead kicker="People" title="Users" sub="One account can hold both buyer and seller roles.">
        <Button icon="download" onClick={() => doExport()}>Export CSV</Button>
      </PageHead>
      {segDef && (
        <Banner tone="info" icon="pie">
          <span className="row-between wrap-row"><span>Showing segment <b>{segDef.icon} {segDef.label}</b> · {segDef.desc}.</span>
            <span className="row-tight">{canMsg && <Button size="sm" variant="primary" icon="send" disabled={!rows.length} onClick={() => setCompose({ recipients: rows, audience: `${segDef?.label || 'selected users'} (${rows.length})`, template: segDef?.template || 'custom' })}>Message {rows.length}</Button>}
              <Button size="sm" onClick={() => set('seg', null)}>Clear segment</Button></span></span>
        </Banner>
      )}
      <SavedViews page="users" current={{ f, q, seg: segKey || '' }} onApply={applyView} />
      <div className="toolbar">
        <SearchBox value={q} onChange={v => set('q', v)} placeholder="Name, mobile, email, area…" />
        <FilterChips value={f} onChange={v => { set('f', v); setSel(new Set()); }} options={[
          { v: 'all', l: 'All', n: db.users.length }, { v: 'buyers', l: 'Buyers', n: count('buyers') }, { v: 'sellers', l: 'Sellers', n: count('sellers') },
          { v: 'unverified', l: 'Unverified sellers', n: count('unverified') }, { v: 'lowwallet', l: 'Low wallet', n: count('lowwallet') },
          { v: 'registered', l: 'Registered', n: count('registered') }, { v: 'blocked', l: 'Suspended', n: count('blocked') }]} />
      </div>
      {pickedIds.length > 0 && (
        <div className="bulkbar" role="region" aria-label="Bulk user actions">
          <b>{pickedIds.length} selected</b>
          {canMsg && <Button size="sm" icon="send" onClick={() => setCompose({ recipients: pickedUsers, audience: `${pickedUsers.length} selected user(s)`, template: 'custom' })}>Message</Button>}
          <Button size="sm" icon="download" onClick={() => doExport(pickedUsers, 'users-selected')}>Export</Button>
          {canSuspend && activePicked > 0 && <Button size="sm" variant="danger" onClick={() => setSuspendDlg(true)}>Suspend ({activePicked})</Button>}
          {canSuspend && blockedPicked > 0 && <Button size="sm" loading={pending === 'brein'} onClick={() => setReinstateDlg(true)}>Reinstate ({blockedPicked})</Button>}
          <button type="button" className="link" onClick={() => setSel(new Set())}>Clear</button>
        </div>
      )}
      <Card pad={false}>
        <DataTable rows={rows} selectable={canMsg || canSuspend} selected={sel} onSelect={setSel} onRowClick={u => nav(`/users/${u.id}`)} initialSort={{ key: 'joined', dir: 'desc' }}
          columns={[
            { key: 'name', label: 'User', render: u => <UserCell u={u} />, sort: u => u.name.toLowerCase(), defaultDir: 'asc' },
            { key: 'area', label: 'Area', render: u => u.area, sort: u => u.area },
            { key: 'roles', label: 'Roles', render: u => <span className="row-tight">{u.roles.buyer && <Chip tone="info">Buyer</Chip>}{u.roles.seller && <Chip tone={u.verification === 'verified' ? 'ok' : 'warn'}>Seller{u.verification === 'verified' ? ' ✓' : u.verification === 'pending' ? ' · in review' : ''}</Chip>}</span> },
            { key: 'bw', label: 'Buyer wallet', align: 'right', render: u => (u.roles.buyer ? <span className={u.buyerWallet < S.BUYER_MIN + S.DEAL_FEE ? 'danger-text' : ''}>{inr(u.buyerWallet)}</span> : '—'), sort: u => u.buyerWallet || 0 },
            { key: 'sw', label: 'Seller wallet', align: 'right', render: u => (u.roles.seller ? <span className={u.sellerWallet < S.SELLER_MIN ? 'danger-text' : ''}>{inr(u.sellerWallet)}</span> : '—'), sort: u => u.sellerWallet || 0 },
            { key: 'deals', label: 'Deals', align: 'right', render: u => dealCount[u.id] || 0, sort: u => dealCount[u.id] || 0 },
            { key: 'rating', label: 'Rating', align: 'right', render: u => (u.ratingCount ? `★ ${u.rating.toFixed(1)}` : '—'), sort: u => u.rating || 0 },
            { key: 'health', label: 'Health', render: u => <span className="row-tight" title={HEALTH_BAND[health[u.id].band].label}><HealthRing score={health[u.id].score} band={health[u.id].band} size={30} label={false} /></span>, sort: u => health[u.id].score },
            { key: 'joined', label: 'Joined', render: u => fmtDate(u.createdAt), sort: u => u.createdAt },
            { key: 'status', label: 'Status', render: u => <UserStatus u={u} />, sort: u => u.status }
          ]} />
      </Card>
      {compose && <MessageComposer open onClose={() => setCompose(null)} recipients={compose.recipients} audience={compose.audience} template={compose.template} />}
      <ConfirmDialog open={suspendDlg} onClose={() => setSuspendDlg(false)} danger title={`Suspend ${activePicked} user(s)?`} confirmLabel="Suspend users"
        body="Each active user's live listings will be paused automatically and they will receive an in-app notice."
        reasonLabel="Reason" reasonOptions={SUSPEND_REASONS}
        onConfirm={async ({ reason, note }) => { const r = await bulkSuspendUsers(admin, pickedIds, { reason, note }); toast(`Suspended ${r.count} user(s)${r.paused ? ` · ${r.paused} listing(s) paused` : ''}`); setSel(new Set()); }} />
      <ConfirmDialog open={reinstateDlg} onClose={() => setReinstateDlg(false)} title={`Reinstate ${blockedPicked} user(s)?`} confirmLabel="Reinstate users"
        body="Suspended accounts in your selection will become active again and their admin-paused listings will be restored."
        onConfirm={async () => { const r = await exec('brein', () => bulkReinstateUsers(admin, pickedIds), c => `Reinstated ${c} user(s)`); if (r) setSel(new Set()); }} />
    </>
  );
}
