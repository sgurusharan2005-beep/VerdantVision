import { useMemo, useState } from 'react';
import { useDB } from '../data/store';
import { dailySeries, dealFunnel, groupSum, sellerLeaderboard, userOf, productOf } from '../data/selectors';
import { inr, inrK, duration, pct, sum, fmtDay, DAY } from '../lib/format';
import { exportCSV } from '../lib/files';
import { PageHead, Card, Kpi, Segmented, Button, UserCell } from '../components/ui';
import { DailyBars, RankBars, Funnel, SERIES } from '../components/charts';

export default function Analytics() {
  const db = useDB();
  const [range, setRange] = useState(30);
  const series = useMemo(() => dailySeries(db, range), [db, range]);
  const fn = useMemo(() => dealFunnel(db, range), [db, range]);
  const from = Date.now() - range * DAY;
  const done = useMemo(() => db.deals.filter(d => d.status === 'received' && (d.receivedAt || d.createdAt) >= from), [db, from]);
  const byCat = useMemo(() => groupSum(db, done, d => productOf(db, d.productId)?.category || 'Other'), [db, done]);
  const byArea = useMemo(() => groupSum(db, done, d => userOf(db, d.sellerId)?.area).slice(0, 8), [db, done]);
  const byProduct = useMemo(() => groupSum(db, done, d => d.name).slice(0, 8), [db, done]);
  const leaders = useMemo(() => sellerLeaderboard(db, range).slice(0, 10), [db, range]);
  const cancelReasons = useMemo(() => groupSum(db, db.deals.filter(d => d.createdAt >= from && ['cancelled', 'rejected'].includes(d.status)),
    d => (d.status === 'rejected' ? 'Declined by seller' : d.cancelledBy === 'admin' ? 'Cancelled by admin' : d.cancelledBy === 'seller' ? 'Cancelled by seller' : 'Cancelled by buyer'), () => 1), [db, from]);
  const signups = sum(series, d => d.signups);
  const repeat = useMemo(() => { const m = {}; done.forEach(d => { m[d.buyerId] = (m[d.buyerId] || 0) + 1; }); const b = Object.values(m); return { buyers: b.length, repeat: b.filter(x => x > 1).length }; }, [done]);

  const doExport = () => exportCSV(`daily-report-${range}d`, ['Date', 'Deal requests', 'Completed', 'GMV', 'Platform revenue', 'New users'],
    series.map(d => [new Date(d.ts).toISOString().slice(0, 10), d.requests, d.completed, d.gmv, d.revenue, d.signups]));

  return (
    <>
      <PageHead kicker="Insights" title="Reports & analytics" sub="Conversion, growth and where sales come from.">
        <Segmented label="Range" value={range} onChange={setRange} options={[[7, '7d'], [30, '30d'], [90, '90d']]} />
        <Button icon="download" onClick={doExport}>Daily CSV</Button>
      </PageHead>
      <div className="kpis">
        <Kpi label="Deal requests" value={fn.requested} sub={`${fmtDay(from)} – today`} />
        <Kpi label="Acceptance rate" value={`${pct(fn.accepted, fn.requested)}%`} sub={`Median ${duration(fn.timeToAccept)} to accept`} />
        <Kpi label="Completion rate" value={`${pct(fn.completed, fn.requested)}%`} sub={`Median ${duration(fn.timeToComplete)} request → received`} />
        <Kpi label="Cancel + decline rate" value={`${pct(fn.cancelled + fn.declined, fn.requested)}%`} sub={`${fn.cancelled} cancelled · ${fn.declined} declined`} tone={pct(fn.cancelled + fn.declined, fn.requested) > 30 ? 'danger' : ''} />
        <Kpi label="Average deal value" value={inr(fn.avgValue)} sub={`${done.length} completed sales`} />
        <Kpi label="Repeat buyers" value={`${pct(repeat.repeat, repeat.buyers)}%`} sub={`${repeat.repeat} of ${repeat.buyers} buyers bought again`} />
        <Kpi label="New users" value={signups} sub={`in the last ${range} days`} />
        <Kpi label="GMV" value={inr(sum(series, d => d.gmv))} sub={`${inr(sum(series, d => d.revenue))} platform revenue`} tone="sun" />
      </div>

      <div className="grid-2 mt">
        <Card title="Deal funnel"><Funnel stages={[{ label: 'Requested', value: fn.requested }, { label: 'Accepted', value: fn.accepted }, { label: 'Completed', value: fn.completed }]} /></Card>
        <Card title="Why deals didn't complete"><RankBars rows={cancelReasons} color={SERIES[1]} empty="No cancelled or declined deals in this range." /></Card>
      </div>
      <div className="grid-2 mt">
        <Card title="Deal requests per day"><DailyBars data={series} dataKey="requests" name="Requests" format={v => v} /></Card>
        <Card title="New users per day"><DailyBars data={series} dataKey="signups" name="New users" color={SERIES[2]} format={v => v} /></Card>
      </div>
      <div className="grid-3 mt">
        <Card title="GMV by category"><RankBars rows={byCat} format={inrK} /></Card>
        <Card title="GMV by seller area"><RankBars rows={byArea} format={inrK} /></Card>
        <Card title="Top products by GMV"><RankBars rows={byProduct} format={inrK} /></Card>
      </div>
      <Card title={`Seller leaderboard · ${range} days`} className="mt" pad={false}>
        <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th>#</th><th>Grower</th><th>Area</th><th className="r">Deals</th><th className="r">GMV</th><th className="r">Commission paid</th><th className="r">Rating</th></tr></thead>
          <tbody>{leaders.map((x, i) => <tr key={x.seller.id}><td>{i + 1}</td><td><UserCell u={x.seller} /></td><td>{x.seller.area}</td><td className="r">{x.deals}</td><td className="r"><b>{inr(x.gmv)}</b></td><td className="r">{inr(x.commission)}</td><td className="r">{x.seller.ratingCount ? `★ ${x.seller.rating.toFixed(1)}` : '—'}</td></tr>)}
            {!leaders.length && <tr><td colSpan={7} className="hint">No completed sales in this range.</td></tr>}</tbody>
        </table></div>
      </Card>
    </>
  );
}
