import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useDB } from '../data/store';
import { useAuth } from '../context/AuthContext';
import { stats, userOf, dealFeeKept, dealPlatformEarn, integrity } from '../data/selectors';
import { decideAdjustment, withdrawAdjustment } from '../services/walletService';
import { inr, shortId, matches, ago, round2 } from '../lib/format';
import { exportCSV } from '../lib/files';
import { PageHead, Card, Kpi, Tabs, DataTable, SearchBox, FilterChips, Button, Chip, DealStatus, UserCell, DateCell, Empty, Banner, ConfirmDialog, useAction } from '../components/ui';
import { useToast } from '../context/ToastContext';

const SEV = { critical: 'danger', serious: 'warn', warning: 'muted' };

export default function Finance() {
  const db = useDB();
  const { admin, can } = useAuth();
  const toast = useToast();
  const [exec, pending] = useAction();
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') || 'ledger';
  const setTab = t => setSp(t === 'ledger' ? {} : { tab: t }, { replace: true });
  const [q, setQ] = useState('');
  const [wf, setWf] = useState('all');
  const [rejecting, setRejecting] = useState(null);
  const st = useMemo(() => stats(db), [db]);
  const issues = useMemo(() => integrity(db), [db]);
  const S = db.settings;

  const ledger = db.deals.filter(d => dealPlatformEarn(d) > 0 || d.refund);
  const txns = db.txns.filter(t => (wf === 'all' || t.wallet === wf || (wf === 'admin' && /^Admin adjustment|^Support refund/.test(t.title))) && matches(q, t.title, userOf(db, t.userId)?.name));
  const pendingAdj = db.adjustments.filter(a => a.status === 'pending');
  const doneAdj = db.adjustments.filter(a => a.status !== 'pending');
  const canApprove = a => can('wallet.approve') && (!db.adminConfig.dualApproval || a.requestedBy !== admin.email);

  const exportTab = () => {
    if (tab === 'txns') exportCSV('wallet-transactions', ['When', 'User', 'Mobile', 'Wallet', 'Description', 'Amount'], txns.map(t => { const u = userOf(db, t.userId); return [new Date(t.at).toISOString(), u?.name, u?.mobile, t.wallet, t.title, t.amount]; }));
    else if (tab === 'balances') exportCSV('wallet-balances', ['User', 'Mobile', 'Buyer wallet', 'Seller wallet', 'Total'], db.users.map(u => [u.name, u.mobile, u.buyerWallet, u.sellerWallet, round2((u.buyerWallet || 0) + (u.sellerWallet || 0))]));
    else if (tab === 'adjustments') exportCSV('wallet-adjustments', ['Requested', 'User', 'Wallet', 'Amount', 'Reason', 'Requested by', 'Status', 'Decided by', 'Decided at', 'Note'], db.adjustments.map(a => [new Date(a.at).toISOString(), userOf(db, a.userId)?.name, a.wallet, a.amount, a.reason, a.requestedBy, a.status, a.decidedBy || '', a.decidedAt ? new Date(a.decidedAt).toISOString() : '', a.note || '']));
    else if (tab === 'integrity') exportCSV('integrity-issues', ['Severity', 'Type', 'User', 'Deal', 'Detail'], issues.map(i => [i.severity, i.kind, userOf(db, i.userId)?.name || '', i.dealId || '', i.detail]));
    else exportCSV('revenue-ledger', ['Deal ID', 'Created', 'Product', 'Status', 'Sale', 'Fee', 'Refund', 'Fee kept', 'Commission', 'Platform total'], ledger.map(d => [d.id, new Date(d.createdAt).toISOString(), d.name, d.status, d.amount, d.fee, d.refund || 0, dealFeeKept(d), d.status === 'received' ? d.commission : 0, dealPlatformEarn(d)]));
  };

  return (
    <>
      <PageHead kicker="Money" title="Wallets & finance" sub="Deal fees, refunds, commission and wallet balances. Balances only change through rules or approved adjustments.">
        <Button icon="download" onClick={exportTab}>Export this tab</Button>
      </PageHead>
      <div className="kpis">
        <Kpi icon="🏦" label="Platform revenue" value={inr(st.revenue)} sub="Fees kept + commission" tone="sun" />
        <Kpi icon="📈" label={`Commission (${round2(S.COMMISSION * 100)}%)`} value={inr(st.comm)} sub={`From ${st.done} completed sales`} />
        <Kpi icon="🧾" label="Deal fees kept" value={inr(st.fees)} sub={`${inr(st.refunds)} refunded to buyers`} />
        <Kpi icon="👛" label="Wallet float" value={inr(st.float)} sub={`${st.lowSellers} seller(s) below ₹${S.SELLER_MIN}`} />
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[
        { v: 'ledger', l: 'Revenue ledger' }, { v: 'txns', l: 'Wallet transactions' }, { v: 'balances', l: 'Balances' },
        { v: 'adjustments', l: 'Adjustments', n: pendingAdj.length }, { v: 'integrity', l: 'Integrity checks', n: issues.filter(i => i.severity !== 'warning').length }]} />

      {tab === 'ledger' && <Card pad={false} className="mt"><DataTable rows={ledger} initialSort={{ key: 'at', dir: 'desc' }} empty={<Empty title="No earnings yet" />} columns={[
        { key: 'deal', label: 'Deal', render: d => <Link className="cell-link" to={`/deals/${d.id}`}><b>{d.name}</b><small className="block muted">{shortId(d.id)}</small></Link> },
        { key: 'st', label: 'Status', render: d => <DealStatus d={d} /> },
        { key: 'sale', label: 'Sale', align: 'right', render: d => inr(d.amount), sort: d => d.amount },
        { key: 'fee', label: 'Fee kept', align: 'right', render: d => inr(dealFeeKept(d)), sort: dealFeeKept },
        { key: 'ref', label: 'Refunded', align: 'right', render: d => (d.refund ? inr(d.refund) : '—'), sort: d => d.refund || 0 },
        { key: 'com', label: 'Commission', align: 'right', render: d => (d.status === 'received' ? inr(d.commission) : '—'), sort: d => (d.status === 'received' ? d.commission : 0) },
        { key: 'tot', label: 'Platform', align: 'right', render: d => <b>{inr(dealPlatformEarn(d))}</b>, sort: dealPlatformEarn },
        { key: 'at', label: 'Date', render: d => <DateCell ts={d.createdAt} />, sort: d => d.createdAt }]} /></Card>}

      {tab === 'txns' && <>
        <div className="toolbar mt"><SearchBox value={q} onChange={setQ} placeholder="User or description…" />
          <FilterChips value={wf} onChange={setWf} options={[{ v: 'all', l: 'All' }, { v: 'buyer', l: 'Buyer wallets' }, { v: 'seller', l: 'Seller wallets' }, { v: 'admin', l: 'Admin & support' }]} /></div>
        <Card pad={false}><DataTable rows={txns} initialSort={{ key: 'at', dir: 'desc' }} empty={<Empty title="No wallet transactions">Transactions appear as registered users top up, start deals and complete sales.</Empty>} columns={[
          { key: 'at', label: 'When', render: t => <DateCell ts={t.at} />, sort: t => t.at },
          { key: 'u', label: 'User', render: t => <UserCell u={userOf(db, t.userId)} /> },
          { key: 'w', label: 'Wallet', render: t => <Chip tone={t.wallet === 'seller' ? 'ok' : 'info'}>{t.wallet}</Chip> },
          { key: 'd', label: 'Description', render: t => t.title },
          { key: 'a', label: 'Amount', align: 'right', render: t => <b className={t.amount < 0 ? 'danger-text' : 'ok-text'}>{t.amount > 0 ? '+' : ''}{inr(t.amount)}</b>, sort: t => t.amount }]} /></Card>
      </>}

      {tab === 'balances' && <Card pad={false} className="mt"><DataTable rows={db.users} initialSort={{ key: 'tot', dir: 'desc' }} columns={[
        { key: 'u', label: 'User', render: u => <UserCell u={u} />, sort: u => u.name, defaultDir: 'asc' },
        { key: 'b', label: 'Buyer wallet', align: 'right', render: u => (u.roles.buyer ? <span className={u.buyerWallet < S.BUYER_MIN + S.DEAL_FEE ? 'danger-text' : ''}>{inr(u.buyerWallet)}</span> : '—'), sort: u => u.buyerWallet || 0 },
        { key: 's', label: 'Seller wallet', align: 'right', render: u => (u.roles.seller ? <span className={u.sellerWallet < S.SELLER_MIN ? 'danger-text' : ''}>{inr(u.sellerWallet)}</span> : '—'), sort: u => u.sellerWallet || 0 },
        { key: 'tot', label: 'Total', align: 'right', render: u => <b>{inr((u.buyerWallet || 0) + (u.sellerWallet || 0))}</b>, sort: u => (u.buyerWallet || 0) + (u.sellerWallet || 0) },
        { key: 'go', label: '', render: u => <Link className="btn btn-outline btn-sm" to={`/users/${u.id}`}>Open</Link> }]} /></Card>}

      {tab === 'adjustments' && <>
        <Banner tone="info" icon="lock">{db.adminConfig.dualApproval ? 'Dual approval is ON: requests must be approved by a different Finance or Super admin. Raise requests from a user\'s profile.' : 'Dual approval is OFF (Settings → Policies). Finance and Super admins apply adjustments immediately.'}</Banner>
        <Card title={`Waiting for approval (${pendingAdj.length})`} className="mt" pad={!pendingAdj.length}>
          {pendingAdj.length ? <DataTable rows={pendingAdj} columns={[
            { key: 'u', label: 'User', render: a => <UserCell u={userOf(db, a.userId)} /> },
            { key: 'amt', label: 'Adjustment', align: 'right', render: a => <b className={a.amount < 0 ? 'danger-text' : 'ok-text'}>{a.amount > 0 ? '+' : ''}{inr(a.amount)} <small className="muted">{a.wallet}</small></b> },
            { key: 'bal', label: 'Balance now → after', align: 'right', render: a => { const b = userOf(db, a.userId)?.[a.wallet + 'Wallet'] || 0; const after = round2(b + a.amount); return <span className={after < 0 ? 'danger-text' : ''}>{inr(b)} → {inr(after)}</span>; } },
            { key: 'r', label: 'Reason', render: a => a.reason },
            { key: 'by', label: 'Requested', render: a => <span>{a.requestedBy}<small className="block muted">{ago(a.at)}</small></span> },
            { key: 'x', label: '', render: a => <span className="row-tight">
              {canApprove(a) && <Button size="sm" variant="primary" icon="check" loading={pending === a.id} onClick={() => exec(a.id, () => decideAdjustment(admin, a.id, true), 'Approved: balance updated and user notified')}>Approve</Button>}
              {canApprove(a) && <Button size="sm" onClick={() => setRejecting(a)}>Reject</Button>}
              {!canApprove(a) && can('wallet.approve') && <Chip tone="muted" title="Dual approval">needs another approver</Chip>}
              {(a.requestedBy === admin.email || admin.role === 'super_admin') && <Button size="sm" variant="ghost" onClick={() => exec('w' + a.id, () => withdrawAdjustment(admin, a.id), 'Request withdrawn')}>Withdraw</Button>}
            </span> }]} /> : <p className="hint">Nothing waiting. 🎉</p>}
        </Card>
        <Card title="History" pad={false} className="mt"><DataTable rows={doneAdj} pageSize={15} empty={<Empty title="No decided requests yet" />} columns={[
          { key: 'at', label: 'Requested', render: a => <DateCell ts={a.at} />, sort: a => a.at },
          { key: 'u', label: 'User', render: a => userOf(db, a.userId)?.name || '—' },
          { key: 'amt', label: 'Amount', align: 'right', render: a => `${a.amount > 0 ? '+' : ''}${inr(a.amount)} ${a.wallet}` },
          { key: 'r', label: 'Reason', render: a => a.reason },
          { key: 'st', label: 'Outcome', render: a => <Chip tone={a.status === 'approved' ? 'ok' : 'muted'}>{a.status}</Chip> },
          { key: 'by', label: 'Maker → checker', render: a => <small>{a.requestedBy} → {a.decidedBy || '—'}{a.note ? <span className="block muted">{a.note}</span> : null}</small> }]} /></Card>
      </>}

      {tab === 'integrity' && <>
        <Banner tone="info">Automated checks: registered users' balances must equal the sum of their transactions; refunds can't exceed fees; completed deals must carry commission. Sample accounts have opening balances, so they are skipped in reconciliation.</Banner>
        <Card pad={false} className="mt"><DataTable rows={issues} empty={<Empty icon="✅" title="No integrity issues">All registered wallets reconcile with their transaction history.</Empty>} columns={[
          { key: 'sev', label: 'Severity', render: i => <Chip tone={SEV[i.severity]}>{i.severity}</Chip>, sort: i => ['warning', 'serious', 'critical'].indexOf(i.severity) },
          { key: 'k', label: 'Check', render: i => <b>{i.kind}</b> },
          { key: 'd', label: 'Detail', render: i => i.detail },
          { key: 'go', label: '', render: i => (i.userId ? <Link className="btn btn-outline btn-sm" to={`/users/${i.userId}`}>User</Link> : <Link className="btn btn-outline btn-sm" to={`/deals/${i.dealId}`}>Deal</Link>) }]} /></Card>
      </>}

      <ConfirmDialog open={!!rejecting} onClose={() => setRejecting(null)} title="Reject adjustment request" confirmLabel="Reject" danger minReason={3}
        body={rejecting && <>{inr(rejecting.amount)} {rejecting.wallet} for {userOf(db, rejecting.userId)?.name}: “{rejecting.reason}”</>}
        reasonLabel="Reason for rejecting (visible to the requester)" onConfirm={async r => { await decideAdjustment(admin, rejecting.id, false, r); toast('Request rejected'); }} />
    </>
  );
}
