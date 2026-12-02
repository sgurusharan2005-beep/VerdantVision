import { useMemo, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useDB } from '../data/store';
import { useAuth } from '../context/AuthContext';
import { SUSPEND_REASONS } from '../data/constants';
import { suspendUser, reinstateUser, addUserNote } from '../services/userService';
import { inr, fmtDate, fmtDateTime, ago, shortId, sum } from '../lib/format';
import { PageHead, Card, Kpi, Tabs, DataTable, Button, Chip, Banner, KV, Avatar, Sample, UserStatus, DealStatus, ProductStatus, TicketStatus, ProductThumb, DateCell, Empty, ConfirmDialog, useAction } from '../components/ui';
import AdjustmentModal from '../components/AdjustmentModal';
import { useToast } from '../context/ToastContext';
import { segmentAll, segMeta, healthScore, HEALTH_BAND, distKm } from '../data/insights';
import MapView, { esc } from '../components/map/MapView';
import { HealthRing, Factors } from '../components/viz';
import MessageComposer from '../components/MessageComposer';
import { Timeline } from '../components/ui';

export default function UserDetail() {
  const { id } = useParams();
  const db = useDB();
  const { admin, can } = useAuth();
  const [exec, pending] = useAction();
  const toast = useToast();
  const [tab, setTab] = useState('overview');
  const [dlg, setDlg] = useState(null);
  const [note, setNote] = useState('');
  const u = db.users.find(x => x.id === id);

  const data = useMemo(() => {
    if (!u) return null;
    const deals = db.deals.filter(d => d.buyerId === u.id || d.sellerId === u.id).sort((a, b) => b.createdAt - a.createdAt);
    const sold = deals.filter(d => d.sellerId === u.id && d.status === 'received');
    const bought = deals.filter(d => d.buyerId === u.id && d.status === 'received');
    return {
      deals, sold, bought,
      listings: db.products.filter(p => p.sellerId === u.id),
      txns: db.txns.filter(t => t.userId === u.id),
      tickets: db.reports.filter(r => r.userId === u.id || (r.productId && db.products.find(p => p.id === r.productId)?.sellerId === u.id)),
      adjustments: db.adjustments.filter(a => a.userId === u.id),
      activity: db.audit.filter(a => a.ref?.id === u.id || a.ref?.userId === u.id),
      messages: (db.messages || []).filter(m => m.userIds?.includes(u.id))
    };
  }, [db, u]);

  const seg = useMemo(() => segmentAll(db), [db]);
  const insight = useMemo(() => {
    if (!u) return null;
    const p = seg.profiles.get(u.id), h = healthScore(db, u, seg.profiles), e = seg.byUser[u.id] || {};
    const fav = Object.entries(p.cats).sort((a, b) => b[1] - a[1])[0]?.[0];
    const partners = Object.entries(p.partners).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([pid, n]) => ({ u: db.users.find(x => x.id === pid), n })).filter(x => x.u);
    return { p, h, segs: [e.buyer, e.seller].filter(Boolean).map(segMeta), fav, partners };
  }, [db, u, seg]);
  const recent = useMemo(() => {
    if (!u) return [];
    const ev = [];
    data.deals.slice(0, 30).forEach(d => {
      const side = d.buyerId === u.id ? 'Requested' : 'Received a request for';
      ev.push({ at: d.createdAt, label: `${side} ${d.name} · ${inr(d.amount)}`, done: d.status === 'received', tone: ['cancelled', 'rejected'].includes(d.status) ? 'bad' : ['pending', 'accepted'].includes(d.status) ? 'now' : '', note: d.status === 'received' && d.rated && d.review ? `${d.rated}★ “${d.review}”` : undefined });
    });
    data.tickets.forEach(t => ev.push({ at: t.at, label: `Opened ticket: ${t.reason}`, tone: 'now' }));
    data.messages.forEach(m => ev.push({ at: m.at, label: `Admin message: ${m.title}`, done: true, note: m.audience }));
    (u.adminNotes || []).forEach(n => ev.push({ at: n.at, label: `Note by ${n.by.split('@')[0]}`, note: n.text }));
    ev.push({ at: u.createdAt, label: `Joined as ${u.roles.seller ? 'grower' : 'buyer'} · ${u.area}`, done: true });
    return ev.sort((a, b) => b.at - a.at).slice(0, 10);
  }, [u, data]);

  if (!u) return <Empty icon="🔎" title="User not found" action={<Link className="btn btn-primary" to="/users">Back to users</Link>} />;
  const S = db.settings;
  const cancelRate = data.deals.filter(d => d.buyerId === u.id).length ? Math.round(data.deals.filter(d => d.buyerId === u.id && d.status === 'cancelled' && d.cancelledBy === 'buyer').length / data.deals.filter(d => d.buyerId === u.id).length * 100) : 0;
  const pendingAdj = data.adjustments.filter(a => a.status === 'pending');

  return (
    <>
      <p className="crumb"><Link to="/users">Users</Link> / {u.name}</p>
      <div className="profile card pad">
        <Avatar name={u.name} size={64} tone={u.roles.seller ? 'sun' : ''} />
        <div className="grow">
          <h1>{u.name} <Sample u={u} /></h1>
          <p className="muted">+91 {u.mobile} · {u.email} · {u.area} · joined {fmtDate(u.createdAt)}</p>
          <div className="row-tight mt-s">
            {u.roles.buyer && <Chip tone="info">Buyer</Chip>}
            {u.roles.seller && <Chip tone={u.verification === 'verified' ? 'ok' : 'warn'}>Seller · {u.verification === 'verified' ? 'Verified grower' : u.verification === 'pending' ? 'In review' : 'Not verified'}</Chip>}
            <UserStatus u={u} />
            {insight.segs.map(sg => <Chip key={sg.key} tone="sun" title={sg.desc}>{sg.icon} {sg.label}</Chip>)}
          </div>
        </div>
        <div className="health-head" title={`Health ${insight.h.score}/100`}><HealthRing score={insight.h.score} band={insight.h.band} size={64} /><span><small>Health</small><Chip tone={HEALTH_BAND[insight.h.band].tone}>{HEALTH_BAND[insight.h.band].label}</Chip></span></div>
        <div className="page-actions">
          {can('customers.message') && u.status !== 'blocked' && <Button variant="primary" icon="send" onClick={() => setDlg('message')}>Message</Button>}
          {can('wallet.request') && <Button icon="wallet" onClick={() => setDlg('adjust')}>Adjust wallet</Button>}
          {can('users.suspend') && (u.status === 'blocked'
            ? <Button variant="primary" icon="check" onClick={() => setDlg('reinstate')}>Reinstate</Button>
            : <Button variant="danger" onClick={() => setDlg('suspend')}>Suspend</Button>)}
        </div>
      </div>
      {u.status === 'blocked' && <Banner tone="danger" icon="alert"><b>Suspended</b> {u.blockedAt ? ago(u.blockedAt) : ''}{u.blockedBy ? ` by ${u.blockedBy}` : ''}: {u.blockReason}</Banner>}
      {pendingAdj.length > 0 && <Banner tone="warn" icon="clock">{pendingAdj.length} wallet adjustment(s) awaiting approval. <Link to="/finance?tab=adjustments">Review</Link></Banner>}

      <div className="kpis mt">
        {u.roles.buyer && <Kpi label="Buyer wallet" value={inr(u.buyerWallet)} sub={u.buyerWallet < S.BUYER_MIN + S.DEAL_FEE ? `Below ₹${S.BUYER_MIN + S.DEAL_FEE} needed to start a deal` : 'Can start deals'} tone={u.buyerWallet < S.BUYER_MIN + S.DEAL_FEE ? 'danger' : ''} />}
        {u.roles.seller && <Kpi label="Seller wallet" value={inr(u.sellerWallet)} sub={u.sellerWallet < S.SELLER_MIN ? `Below ₹${S.SELLER_MIN} minimum. Can't accept deals` : 'Can accept deals'} tone={u.sellerWallet < S.SELLER_MIN ? 'danger' : ''} />}
        {u.roles.seller && <Kpi label="Sales (completed)" value={inr(sum(data.sold, d => d.amount))} sub={`${data.sold.length} deals · ${inr(sum(data.sold, d => d.commission))} commission`} />}
        {u.roles.buyer && <Kpi label="Purchases (completed)" value={inr(sum(data.bought, d => d.amount))} sub={`${data.bought.length} deals · ${cancelRate}% self-cancelled`} />}
        {u.roles.seller && <Kpi label="Rating" value={u.ratingCount ? `★ ${u.rating.toFixed(1)}` : '—'} sub={`${u.ratingCount} rating(s)`} />}
      </div>

      <Tabs value={tab} onChange={setTab} tabs={[
        { v: 'overview', l: 'Overview' }, { v: 'deals', l: 'Deals', n: data.deals.length }, ...(u.roles.seller ? [{ v: 'listings', l: 'Listings', n: data.listings.length }] : []),
        { v: 'wallet', l: 'Wallet', n: data.txns.length }, { v: 'tickets', l: 'Tickets', n: data.tickets.length }, { v: 'notes', l: 'Notes', n: (u.adminNotes || []).length }, { v: 'messages', l: 'Messages', n: data.messages.length }, { v: 'activity', l: 'Admin activity' }]} />

      {tab === 'overview' && (<>
        <div className="grid-3 mt">
          <Card title="Health score" action={<span className="hint">Why {insight.h.score}/100</span>}>
            <Factors factors={insight.h.factors} />
          </Card>
          <Card title={u.roles.seller && !u.roles.buyer ? 'Grower snapshot' : 'Customer snapshot'}>
            {u.roles.seller && !u.roles.buyer ? (
              <KV rows={[['Lifetime GMV', inr(insight.p.gmv)], ['GMV · 30 days', inr(insight.p.gmv30)], ['Requests received', insight.p.sReq],
                ['Acceptance rate', insight.p.sReq ? `${Math.round((insight.p.sAccepted / insight.p.sReq) * 100)}%` : '—'], ['Last sale', insight.p.lastSale ? ago(insight.p.lastSale) : 'never'],
                ['Repeat buyers', Object.values(insight.p.partners).filter(n => n >= 2).length]]} />
            ) : (
              <KV rows={[['Lifetime value', inr(insight.p.spend)], ['Orders completed', insight.p.orders], ['Average order', insight.p.orders ? inr(insight.p.spend / insight.p.orders) : '—'],
                ['First order', insight.p.first ? fmtDate(insight.p.first) : '—'], ['Last order', insight.p.last ? ago(insight.p.last) : 'never'], ['Favourite category', insight.fav || '—']]} />
            )}
            {insight.partners.length > 0 && <div className="mt-s"><span className="lbl">{u.roles.seller && !u.roles.buyer ? 'Top buyers' : 'Favourite growers'}</span>
              <div className="row-tight">{insight.partners.map(x => <Link key={x.u.id} className="pchip" to={`/users/${x.u.id}`}><Avatar name={x.u.name} size={20} />{x.u.name.split(' ')[0]} <b>×{x.n}</b></Link>)}</div></div>}
          </Card>
          <Card title="Recent activity"><Timeline events={recent} /></Card>
        </div>
        {u.lat != null && <TradeMap db={db} u={u} deals={data.deals} />}
        <div className="grid-2 mt">
          <Card title="Profile"><KV rows={[['User ID', <code key="c">{u.id}</code>], ['Mobile', `+91 ${u.mobile}`], ['Email', u.email], ['Area', u.area], ['Coordinates', u.lat != null ? `${(+u.lat).toFixed(4)}, ${(+u.lng).toFixed(4)}` : '—'], ['Joined', fmtDateTime(u.createdAt)], ['Account type', u.demo ? 'Sample (seeded)' : 'Registered']]} /></Card>
          {u.roles.seller ? <Card title="Declared supply capacity">{u.supply?.length ? <ul className="plain">{u.supply.map(x => <li key={x.name}>{x.name}: <b>{x.qty} {x.unit}</b> / week</li>)}</ul> : <p className="hint">Not provided at registration.</p>}</Card>
            : <Card title="Buyer activity"><KV rows={[['Deals started', data.deals.filter(d => d.buyerId === u.id).length], ['Completed', data.bought.length], ['Self-cancel rate', `${cancelRate}%`]]} /></Card>}
        </div>
      </>)}

      {tab === 'deals' && <Card pad={false} className="mt"><DataTable rows={data.deals} pageSize={15} empty={<Empty title="No deals yet" />} columns={[
        { key: 'd', label: 'Deal', render: d => <Link className="cell-link" to={`/deals/${d.id}`}><b>{d.name}</b> · {d.qty} {d.unit}<small className="block muted">{shortId(d.id)}</small></Link> },
        { key: 'role', label: 'Side', render: d => (d.buyerId === u.id ? <Chip tone="info">Bought</Chip> : <Chip tone="ok">Sold</Chip>) },
        { key: 'other', label: 'Counterparty', render: d => db.users.find(x => x.id === (d.buyerId === u.id ? d.sellerId : d.buyerId))?.name || '—' },
        { key: 'amt', label: 'Amount', align: 'right', render: d => inr(d.amount), sort: d => d.amount },
        { key: 'st', label: 'Status', render: d => <DealStatus d={d} /> },
        { key: 'at', label: 'Created', render: d => <DateCell ts={d.createdAt} />, sort: d => d.createdAt }]} /></Card>}

      {tab === 'listings' && <Card pad={false} className="mt"><DataTable rows={data.listings} pageSize={15} empty={<Empty title="No listings" />} columns={[
        { key: 'p', label: 'Product', render: p => <span className="ucell"><ProductThumb p={p} /><span><b>{p.name}</b><small>{p.category}</small></span></span> },
        { key: 'price', label: 'Price', align: 'right', render: p => (p.price ? `${inr(p.price)} / ${p.unit}` : '—') },
        { key: 'qty', label: 'Stock', align: 'right', render: p => p.qty },
        { key: 'st', label: 'Status', render: p => <ProductStatus p={p} /> },
        { key: 'link', label: '', render: p => <Link className="btn btn-outline btn-sm" to={`/products?open=${p.id}`}>Open</Link> }]} /></Card>}

      {tab === 'wallet' && (
        <>
          {data.adjustments.length > 0 && <Card title="Adjustment requests" className="mt"><ul className="mini-list">{data.adjustments.map(a => <li key={a.id}><span className="grow"><b>{a.amount > 0 ? '+' : ''}{inr(a.amount)}</b> {a.wallet} · {a.reason}<small>by {a.requestedBy} · {ago(a.at)}{a.decidedBy ? ` · ${a.status} by ${a.decidedBy}` : ''}</small></span><Chip tone={a.status === 'approved' ? 'ok' : a.status === 'pending' ? 'warn' : 'muted'}>{a.status}</Chip></li>)}</ul></Card>}
          <Card pad={false} className="mt"><DataTable rows={data.txns} pageSize={20} empty={<Empty title="No wallet transactions">Sample accounts start with an opening balance and no history.</Empty>} columns={[
            { key: 'at', label: 'When', render: t => <DateCell ts={t.at} />, sort: t => t.at },
            { key: 'w', label: 'Wallet', render: t => <Chip tone={t.wallet === 'seller' ? 'ok' : 'info'}>{t.wallet}</Chip> },
            { key: 'title', label: 'Description', render: t => t.title },
            { key: 'amt', label: 'Amount', align: 'right', render: t => <b className={t.amount < 0 ? 'danger-text' : 'ok-text'}>{t.amount > 0 ? '+' : ''}{inr(t.amount)}</b>, sort: t => t.amount }]} /></Card>
        </>
      )}

      {tab === 'tickets' && <Card pad={false} className="mt"><DataTable rows={data.tickets} pageSize={15} empty={<Empty title="No tickets" />} columns={[
        { key: 'r', label: 'Ticket', render: r => <Link className="cell-link" to={`/support?open=${r.id}`}><b>{r.reason}</b><small className="block muted">{shortId(r.id)} · {r.userId === u.id ? 'raised by user' : 'about their listing'}</small></Link> },
        { key: 'st', label: 'Status', render: r => <TicketStatus r={r} /> },
        { key: 'at', label: 'Opened', render: r => <DateCell ts={r.at} />, sort: r => r.at }]} /></Card>}

      {tab === 'notes' && (
        <Card className="mt" title="Internal notes" action={<span className="hint">Only visible to admins</span>}>
          <div className="note-form"><textarea className="input" rows={2} value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. Called the seller about late pickups on 12 Nov…" maxLength={500} />
            <Button variant="primary" loading={pending === 'note'} onClick={() => exec('note', () => addUserNote(admin, u.id, note), 'Note added').then(r => r && setNote(''))}>Add note</Button></div>
          <ul className="notes">{(u.adminNotes || []).map(n => <li key={n.id}><p>{n.text}</p><small>{n.by} · {fmtDateTime(n.at)}</small></li>)}</ul>
        </Card>
      )}

      {tab === 'messages' && <Card pad={false} className="mt"><DataTable rows={data.messages} pageSize={15} empty={<Empty icon="📭" title="No admin messages yet" action={can('customers.message') && <Button variant="primary" icon="send" onClick={() => setDlg('message')}>Send the first one</Button>} />} columns={[
        { key: 'm', label: 'Message', render: m => <span className="ucell"><span className="type-ic">{m.icon}</span><span><b>{m.title}</b><small className="clamp">{m.body}</small></span></span> },
        { key: 'a', label: 'Sent as part of', render: m => m.audience }, { key: 'by', label: 'By', render: m => m.by.split('@')[0] }, { key: 'at', label: 'When', render: m => <DateCell ts={m.at} />, sort: m => m.at }]} /></Card>}

      {tab === 'activity' && <Card pad={false} className="mt"><DataTable rows={data.activity} pageSize={20} empty={<Empty title="No admin actions on this user yet" />} columns={[
        { key: 'at', label: 'When', render: a => <DateCell ts={a.at} /> }, { key: 'a', label: 'Action', render: a => <b>{a.action}</b> }, { key: 'd', label: 'Detail', render: a => a.detail }, { key: 'by', label: 'By', render: a => a.by }]} /></Card>}

      {dlg === 'message' && <MessageComposer open onClose={() => setDlg(null)} recipients={[u]} audience={u.name.split(' ')[0]} template={insight.segs[0]?.template || 'custom'} />}
      {can('wallet.request') && <AdjustmentModal user={u} open={dlg === 'adjust'} onClose={() => setDlg(null)} />}
      <ConfirmDialog open={dlg === 'suspend'} onClose={() => setDlg(null)} danger title={`Suspend ${u.name}?`} confirmLabel="Suspend user"
        body={<>They won't be able to send or accept deals or publish listings. {data.listings.filter(p => p.status === 'live').length} live listing(s) will be paused and restored on reinstatement. Open deals are <b>not</b> cancelled automatically.</>}
        reasonLabel="Reason" reasonOptions={SUSPEND_REASONS}
        onConfirm={async ({ reason, note: n }) => { const r = await suspendUser(admin, u.id, { reason, note: n }); toast(`User suspended${r.paused ? ` · ${r.paused} listing(s) paused` : ''}`); }} />
      <ConfirmDialog open={dlg === 'reinstate'} onClose={() => setDlg(null)} title={`Reinstate ${u.name}?`} confirmLabel="Reinstate"
        body="Listings paused by the suspension go live again and the user is notified."
        onConfirm={async () => { await reinstateUser(admin, u.id); toast('User reinstated'); }} />
    </>
  );
}

/* Where this person trades: their location plus every counterparty from completed or active deals. */
function TradeMap({ db, u, deals }) {
  const nav = useNavigate();
  const { markers, lines, avg, far } = useMemo(() => {
    const by = new Map();
    deals.filter(d => !['cancelled', 'rejected'].includes(d.status)).forEach(d => {
      const pid = d.buyerId === u.id ? d.sellerId : d.buyerId;
      const p = db.users.find(x => x.id === pid);
      if (!p || p.lat == null) return;
      const e = by.get(pid) || { p, n: 0, asSeller: d.sellerId === pid };
      e.n++; by.set(pid, e);
    });
    const list = [...by.values()];
    const km = list.map(e => distKm(u, e.p));
    const markers = [
      { id: u.id, lat: +u.lat, lng: +u.lng, radius: 10, kind: 'pin', color: 'var(--ink)', fillOpacity: 1, label: u.name,
        tip: `<b>${esc(u.name)}</b><span>${esc(u.area || '')}</span>` },
      ...list.map((e, i) => ({ id: e.p.id, lat: +e.p.lat, lng: +e.p.lng, radius: 5 + Math.min(9, e.n * 1.5), color: e.asSeller ? '#1baf7a' : '#eb6834', label: e.p.name,
        ariaLabel: `${e.p.name}, ${e.n} deals, ${km[i].toFixed(1)} km away. Open profile`,
        tip: `<b>${esc(e.p.name)}</b><span>${e.asSeller ? 'Grower' : 'Buyer'} · ${esc(e.p.area || '')}</span><span>${e.n} deal${e.n === 1 ? '' : 's'} · ${km[i].toFixed(1)} km away</span>` }))
    ];
    const lines = list.map(e => ({ id: e.p.id, from: [+u.lat, +u.lng], to: [+e.p.lat, +e.p.lng] }));
    return { markers, lines, avg: km.length ? km.reduce((a, b) => a + b, 0) / km.length : null, far: km.length ? Math.max(...km) : null };
  }, [db, u, deals]);
  const n = markers.length - 1;
  return (
    <Card className="mt" title="Where they trade" action={<span className="hint">{n ? `${n} trading partner${n === 1 ? '' : 's'} · avg ${avg.toFixed(1)} km · furthest ${far.toFixed(1)} km` : 'No trading partners yet'}</span>}>
      <MapView markers={markers} lines={lines} height={300} labels="never" selected={u.id} onSelect={id => id !== u.id && nav(`/users/${id}`)} ariaLabel={`Map of ${u.name} and trading partners`} />
      <div className="loc-map-legend">
        <span><i style={{ background: 'var(--ink)' }} />{u.name}</span>
        <span><i style={{ background: '#1baf7a' }} />Growers they buy from</span>
        <span><i style={{ background: '#eb6834' }} />Buyers they sell to</span>
        <span>Bubble size = number of deals · click a partner to open their profile</span>
      </div>
    </Card>
  );
}
