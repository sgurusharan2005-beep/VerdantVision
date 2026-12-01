import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDB } from '../data/store';
import { useAuth } from '../context/AuthContext';
import { stats, dailySeries, sellerLeaderboard, integrity, userOf } from '../data/selectors';
import { inr, inrK, ago, sum } from '../lib/format';
import { Card, Kpi, PageHead, Segmented, DealStatus, ProductThumb, Icon, UserCell } from '../components/ui';
import { DailyBars, RankBars, SERIES } from '../components/charts';
import { segmentAll, areaStats, customerKpis, BUYER_SEGMENTS } from '../data/insights';
import { SegmentBar } from '../components/viz';

const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

export default function Dashboard() {
  const db = useDB();
  const { admin, can } = useAuth();
  const [range, setRange] = useState(14);
  const st = useMemo(() => stats(db), [db]);
  const series = useMemo(() => dailySeries(db, range), [db, range]);
  const top = useMemo(() => sellerLeaderboard(db, 30).slice(0, 5), [db]);
  const issues = useMemo(() => (can('finance.view') ? integrity(db) : []), [db, can]);
  const S = db.settings, C = db.adminConfig;
  const rGmv = sum(series, d => d.gmv), rRev = sum(series, d => d.revenue);

  const actions = [
    can('verify.manage') && { n: st.pendingV, icon: '🛡️', text: `product${st.pendingV === 1 ? '' : 's'} awaiting verification`, extra: st.overdueV ? `${st.overdueV} past ${C.verifySlaHours}h SLA` : null, to: '/verifications' },
    can('support.manage') && { n: st.openTickets, icon: '💬', text: 'open support tickets', to: '/support' },
    can('finance.view') && { n: st.pendingAdj, icon: '👛', text: 'wallet adjustments awaiting approval', to: '/finance?tab=adjustments' },
    can('deals.view') && { n: st.disputed, icon: '🚩', text: 'disputed deals', to: '/deals?f=disputed' },
    can('deals.view') && { n: st.stale, icon: '⏳', text: `deal requests pending over ${C.staleDealHours}h`, to: '/deals?f=stale' },
    can('users.view') && { n: st.lowSellers, icon: '💸', text: `sellers below ₹${S.SELLER_MIN} minimum (can't accept deals)`, to: '/users?f=lowwallet' },
    can('finance.view') && { n: issues.filter(i => i.severity !== 'warning').length, icon: '🧾', text: 'ledger integrity issues', to: '/finance?tab=integrity' }
  ].filter(Boolean);

  const nav = useNavigate();
  const seg = useMemo(() => (can('users.view') ? segmentAll(db) : null), [db, can]);
  const ck = useMemo(() => (seg ? customerKpis(db, seg) : null), [db, seg]);
  const gaps = useMemo(() => (can('analytics.view') ? areaStats(db, 30).filter(a => a.rec.key === 'recruit' || a.rec.key === 'under').slice(0, 4) : []), [db, can]);
  const latest = db.deals.slice().sort((a, b) => b.createdAt - a.createdAt).slice(0, 6);

  return (
    <>
      <PageHead kicker="Platform overview" title={`${greet()}, ${admin.name || 'Admin'}`} sub="Live snapshot of the Verdant Vision marketplace.">
        <Segmented label="Date range" value={range} onChange={setRange} options={[[7, '7 days'], [14, '14 days'], [30, '30 days']]} />
      </PageHead>

      <div className="kpis">
        <Kpi icon="💰" label="GMV (completed sales)" value={inr(st.gmv)} sub={`${inr(rGmv)} in the last ${range} days`} />
        <Kpi icon="🏦" label="Platform revenue" value={inr(st.revenue)} sub={`${inr(st.comm)} commission · ${inr(st.fees)} fees`} tone="sun" />
        <Kpi icon="👥" label="Users" value={st.users} sub={`${st.buyers} buyers · ${st.sellers} sellers · +${st.newUsers7} this week`} to={can('users.view') ? '/users' : undefined} />
        <Kpi icon="🛡️" label="Verified growers" value={st.verified} sub={`${st.pendingV} awaiting review`} to={can('verify.manage') ? '/verifications' : undefined} />
        <Kpi icon="🥬" label="Live listings" value={st.live} sub={`${st.products} listings in total`} to={can('products.view') ? '/products' : undefined} />
        <Kpi icon="🤝" label="Active deals" value={st.active} sub={`${st.pending} pending · ${st.accepted} accepted`} to="/deals" />
        <Kpi icon="↩️" label="Refunds issued" value={inr(st.refunds)} sub={`${st.cancelled} cancelled · ${st.rejected} declined`} />
        <Kpi icon="👛" label="Wallet float" value={inr(st.float)} sub="Total held in user wallets" />
      </div>

      <div className="grid-3 mt">
        <Card title="Action needed" className="span-1">
          <div className="todo-list">
            {actions.map(a => (
              <Link key={a.to + a.text} to={a.to} className={`todo ${a.n ? '' : 'done'}`}>
                <span className="todo-ic" aria-hidden="true">{a.n ? a.icon : '✅'}</span>
                <span><b>{a.n}</b> {a.text}{a.extra && a.n ? <small className="block danger-text">{a.extra}</small> : null}</span>
                <Icon name="chev" />
              </Link>
            ))}
          </div>
        </Card>
        <Card title={`GMV per day · last ${range} days`} className="span-2" action={<span className="hint">{inr(rGmv)} total</span>}>
          <DailyBars data={series} dataKey="gmv" name="GMV" color={SERIES[0]} format={inrK} />
        </Card>
      </div>

      {seg && (
        <div className="grid-3 mt">
          <Card title="Customer pulse" className="span-2" action={<Link className="link" to="/customers">Customer insights <Icon name="chev" /></Link>}>
            <div className="pulse-stats">
              <div><b>{Math.round(ck.activeShare * 100)}%</b><small>buyers active · 30 days</small></div>
              <div><b>{Math.round(ck.repeatRate * 100)}%</b><small>repeat purchase rate</small></div>
              <div><b className={seg.buyers.atrisk.length ? 'danger-text' : ''}>{seg.buyers.atrisk.length}</b><small>buyers at risk of churning</small></div>
              <div><b>{seg.buyers.new.length}</b><small>new sign-ups yet to order</small></div>
            </div>
            <SegmentBar segments={BUYER_SEGMENTS.map(d => ({ key: d.key, label: d.label, value: seg.buyers[d.key].length }))} onPick={k => nav(`/users?seg=${k}`)} />
          </Card>
          <Card title="Where to grow supply" action={can('analytics.view') && <Link className="link" to="/areas">Map <Icon name="chev" /></Link>}>
            {gaps.length ? <ul className="mini-list">{gaps.map(a => <li key={a.name}><Link to={`/areas?a=${encodeURIComponent(a.name)}`}><span className="todo-ic" aria-hidden="true">📍</span><span><b>{a.name}</b><small>{a.requests} requests · {a.live} local listings</small></span><DealStatusChip tone={a.rec.tone} label={a.rec.label} /></Link></li>)}</ul>
              : <p className="hint">Supply keeps up with demand in every area. 🎉</p>}
          </Card>
        </div>
      )}

      <div className="grid-3 mt">
        <Card title={`Platform revenue per day`} className="span-2" action={<span className="hint">{inr(rRev)} · fees + commission</span>}>
          <DailyBars data={series} dataKey="revenue" name="Revenue" color={SERIES[1]} format={inrK} height={200} />
        </Card>
        <Card title="Deal pipeline">
          <RankBars rows={[
            { label: 'Pending', value: st.pending }, { label: 'Accepted', value: st.accepted }, { label: 'Completed', value: st.done },
            { label: 'Cancelled', value: st.cancelled }, { label: 'Declined', value: st.rejected }]} />
          <p className="hint mt-s">All-time counts. See Reports & analytics for conversion.</p>
        </Card>
      </div>

      <div className="grid-3 mt">
        <Card title="Top growers · 30 days" className="span-2" action={can('analytics.view') && <Link className="link" to="/analytics">Full report <Icon name="chev" /></Link>}>
          {top.length ? (
            <div className="tbl-wrap"><table className="tbl dense"><thead><tr><th>Grower</th><th>Area</th><th className="r">Deals</th><th className="r">GMV</th><th className="r">Rating</th></tr></thead>
              <tbody>{top.map(x => <tr key={x.seller.id}><td><UserCell u={x.seller} /></td><td>{x.seller.area}</td><td className="r">{x.deals}</td><td className="r"><b>{inr(x.gmv)}</b></td><td className="r">{x.seller.ratingCount ? `★ ${x.seller.rating.toFixed(1)}` : '—'}</td></tr>)}</tbody></table></div>
          ) : <p className="hint">No completed sales in the last 30 days.</p>}
        </Card>
        <Card title="Latest deals" action={<Link className="link" to="/deals">All <Icon name="chev" /></Link>}>
          <ul className="mini-list">
            {latest.map(d => (
              <li key={d.id}><Link to={`/deals/${d.id}`}>
                <ProductThumb p={{ emoji: d.emoji, name: d.name }} size={36} />
                <span><b>{d.name} · {inr(d.amount)}</b><small>{userOf(db, d.buyerId)?.name || '—'} → {userOf(db, d.sellerId)?.name || '—'} · {ago(d.createdAt)}</small></span>
                <DealStatus d={d} />
              </Link></li>
            ))}
            {!latest.length && <li className="hint">No deals yet.</li>}
          </ul>
        </Card>
      </div>
    </>
  );
}

const DealStatusChip = ({ tone, label }) => <span className={`chip chip-${tone}`}>{label}</span>;
