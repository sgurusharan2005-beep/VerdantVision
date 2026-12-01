import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useDB } from '../data/store';
import { useAuth } from '../context/AuthContext';
import { areaStats } from '../data/insights';
import { inr } from '../lib/format';
import { exportCSV } from '../lib/files';
import { PageHead, Card, Segmented, Chip, Button, DataTable, KV, Empty } from '../components/ui';
import { RankBars, SERIES } from '../components/charts';
import { AreaMap, REC_COLOR } from '../components/viz';
import MessageComposer from '../components/MessageComposer';

const METRICS = [['gap', 'Opportunity'], ['demand', 'Demand'], ['supply', 'Supply']];
const LEGEND = [['recruit', 'Recruit growers'], ['under', 'Under-supplied'], ['balanced', 'Balanced'], ['demand', 'Grow demand']];

export default function Areas() {
  const db = useDB();
  const { can } = useAuth();
  const [sp, setSp] = useSearchParams();
  const [range, setRange] = useState(30);
  const [metric, setMetric] = useState('gap');
  const areas = useMemo(() => areaStats(db, range), [db, range]);
  const sel = sp.get('a') || areas.find(a => a.rec.key === 'recruit')?.name || areas[0]?.name;
  const setSel = n => setSp(n ? { a: n } : {}, { replace: true });
  const a = areas.find(x => x.name === sel);
  const [compose, setCompose] = useState(null);
  const counts = LEGEND.map(([k]) => areas.filter(x => x.rec.key === k).length);
  const recruit = areas.filter(x => x.rec.key === 'recruit');

  return (
    <>
      <PageHead kicker="Customers" title="Areas & demand" sub="Where buyers are asking for produce, where growers are, and where the gaps are.">
        <Segmented label="Period" value={range} onChange={setRange} options={[[7, '7 days'], [30, '30 days'], [90, '90 days']]} />
        <Button icon="download" onClick={() => exportCSV(`areas-${range}d`, ['Area', 'Buyers', 'Verified growers', 'Live listings', 'Requests', 'Completed', 'Fill rate', 'GMV', 'Avg pickup km', 'Recommendation'],
          areas.map(x => [x.name, x.buyers, x.verified, x.live, x.requests, x.completed, x.fill != null ? Math.round(x.fill * 100) + '%' : '', x.gmv, x.avgKm != null ? x.avgKm.toFixed(1) : '', x.rec.label]))}>CSV</Button>
      </PageHead>

      {recruit.length > 0 && (
        <div className="callout">
          <span className="callout-ic" aria-hidden="true">📍</span>
          <div className="grow"><b>{recruit.length} area{recruit.length === 1 ? ' has' : 's have'} buyers but no local growers:</b> {recruit.map(x => x.name).join(', ')}.
            <small className="block">These buyers travel the furthest for pickups. Recruiting one grower in each would cut travel and lift repeat orders.</small></div>
          {can('customers.message') && <Button variant="primary" icon="send" onClick={() => {
            const names = new Set(recruit.map(x => x.name));
            const list = db.users.filter(u => u.roles.buyer && names.has(u.area));
            setCompose({ recipients: list, audience: `buyers in ${recruit.map(x => x.name).join(', ')}`, template: 'newHarvest' });
          }}>Tell these buyers</Button>}
        </div>
      )}

      <div className="area-layout">
        <Card title="Chennai" className="area-map-card" action={<Segmented label="Map shows" value={metric} onChange={setMetric} options={METRICS} />}>
          <AreaMap areas={areas} metric={metric} selected={sel} onSelect={setSel} />
          <div className="map-legend">
            {metric === 'gap' ? LEGEND.map(([k, l], i) => <span key={k}><i style={{ background: REC_COLOR[k] }} />{l} <b>{counts[i]}</b></span>)
              : <span><i style={{ background: metric === 'demand' ? SERIES[1] : SERIES[2] }} />{metric === 'demand' ? `Deal requests by buyers living there (${range} days)` : 'Live listings by growers based there'} · bubble size = amount</span>}
            {metric === 'gap' && <span className="muted">Bubble size = users in the area</span>}
          </div>
        </Card>

        <Card className="area-side" title={a ? a.name : 'Select an area'} action={a && <Chip tone={a.rec.tone}>{a.rec.label}</Chip>}>
          {!a ? <p className="hint">Click a bubble on the map.</p> : (
            <div className="stack">
              <p className="area-why">{a.rec.why}</p>
              <div className="mini-kpis">
                <div><small>Requests</small><b>{a.requests}</b></div>
                <div><small>Live listings</small><b>{a.live}</b></div>
                <div><small>Fill rate</small><b>{a.fill != null ? `${Math.round(a.fill * 100)}%` : '—'}</b></div>
                <div><small>Avg pickup</small><b>{a.avgKm != null ? `${a.avgKm.toFixed(1)} km` : '—'}</b></div>
              </div>
              <KV rows={[['Buyers living here', a.buyers], ['Grower accounts', `${a.sellers} (${a.verified} verified)`], [`GMV · ${range} days`, inr(a.gmv)], ['Declined / seller-cancelled', a.unmet]]} />
              <div><span className="lbl">What buyers here request</span><RankBars rows={a.wantedTop.slice(0, 5)} color={SERIES[1]} empty="No requests in this period." /></div>
              <div><span className="lbl">What growers here offer</span><RankBars rows={a.suppliedTop.slice(0, 5)} color={SERIES[2]} empty="No live listings from this area." /></div>
              <div className="row">
                <Link className="btn btn-outline btn-sm" to={`/users?q=${encodeURIComponent(a.name)}`}>People in {a.name}</Link>
                {can('customers.message') && a.buyers > 0 && <Button size="sm" icon="send" onClick={() => setCompose({ recipients: db.users.filter(u => u.roles.buyer && u.area === a.name), audience: `buyers in ${a.name}`, template: 'newHarvest' })}>Message buyers</Button>}
                {can('customers.message') && a.sellers > 0 && <Button size="sm" icon="send" onClick={() => setCompose({ recipients: db.users.filter(u => u.roles.seller && u.area === a.name), audience: `growers in ${a.name}`, template: 'sellerDemand' })}>Message growers</Button>}
              </div>
            </div>
          )}
        </Card>
      </div>

      <Card className="mt" pad={false} title="All areas">
        <DataTable rows={areas} rowKey={x => x.name} pageSize={20} onRowClick={x => { setSel(x.name); window.scrollTo({ top: 0, behavior: 'smooth' }); }} initialSort={{ key: 'req', dir: 'desc' }}
          empty={<Empty title="No area data" />} columns={[
            { key: 'n', label: 'Area', render: x => <b>{x.name}</b>, sort: x => x.name },
            { key: 'b', label: 'Buyers', align: 'right', render: x => x.buyers, sort: x => x.buyers },
            { key: 'g', label: 'Growers', align: 'right', render: x => x.verified, sort: x => x.verified },
            { key: 'l', label: 'Live listings', align: 'right', render: x => x.live, sort: x => x.live },
            { key: 'req', label: 'Requests', align: 'right', render: x => x.requests, sort: x => x.requests },
            { key: 'f', label: 'Fill rate', align: 'right', render: x => (x.fill != null ? `${Math.round(x.fill * 100)}%` : '—'), sort: x => x.fill ?? -1 },
            { key: 'km', label: 'Avg pickup', align: 'right', render: x => (x.avgKm != null ? `${x.avgKm.toFixed(1)} km` : '—'), sort: x => x.avgKm ?? -1 },
            { key: 'gmv', label: 'GMV', align: 'right', render: x => inr(x.gmv), sort: x => x.gmv },
            { key: 'r', label: 'Recommendation', render: x => <Chip tone={x.rec.tone}>{x.rec.label}</Chip>, sort: x => x.rec.key }
          ]} />
      </Card>
      {compose && <MessageComposer open onClose={() => setCompose(null)} {...compose} />}
    </>
  );
}
