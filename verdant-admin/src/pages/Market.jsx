import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ResponsiveContainer, ComposedChart, Bar, Line, Area, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine, Cell } from 'recharts';
import { useDB } from '../data/store';
import { priceBenchmarks, forecast, categoryOutlook } from '../data/market';
import { inr, fmtDay } from '../lib/format';
import { exportCSV } from '../lib/files';
import { PageHead, Card, Kpi, Chip, Button, FilterChips, SearchBox, Empty, ProductThumb } from '../components/ui';
import { SERIES, useChartInk } from '../components/charts';

function ForecastChart({ points }) {
  const { GRID, AXIS, CURSOR } = useChartInk();
  const today = points.find(p => p.partial)?.ts;
  return (
    <div className="chart" role="img" aria-label="Deal requests per day: last 28 days and 14-day forecast">
      <ResponsiveContainer width="100%" height={260}>
        <ComposedChart data={points} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="ts" tickFormatter={fmtDay} interval={6} tick={{ fill: AXIS, fontSize: 11 }} axisLine={{ stroke: GRID }} tickLine={false} />
          <YAxis allowDecimals={false} tick={{ fill: AXIS, fontSize: 11 }} axisLine={false} tickLine={false} width={34} />
          <Tooltip cursor={{ fill: CURSOR }} content={({ active, payload, label }) => {
            if (!active || !payload?.length) return null;
            const p = payload[0].payload;
            return <div className="chart-tip"><b>{fmtDay(label)}{p.partial ? ' (today, so far)' : ''}</b>
              {p.actual != null && <div><i style={{ background: SERIES[0] }} />Requests<strong>{p.actual}</strong></div>}
              {p.forecast != null && p.actual == null && <><div><i style={{ background: SERIES[0], opacity: .5 }} />Forecast<strong>{p.forecast.toFixed(1)}</strong></div><div><i style={{ background: SERIES[0], opacity: .15 }} />80% range<strong>{p.band[0].toFixed(1)}–{p.band[1].toFixed(1)}</strong></div></>}
            </div>;
          }} />
          <Area dataKey="band" stroke="none" fill={SERIES[0]} fillOpacity={0.14} isAnimationActive={false} />
          <Bar dataKey="actual" fill={SERIES[0]} radius={[4, 4, 0, 0]} maxBarSize={14} isAnimationActive={false}>{points.map(p => <Cell key={p.ts} fillOpacity={p.partial ? 0.4 : 1} />)}</Bar>
          <Line dataKey="forecast" stroke={SERIES[0]} strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
          {today && <ReferenceLine x={today} stroke={AXIS} strokeDasharray="2 3" label={{ value: 'Today', position: 'insideTopRight', fill: AXIS, fontSize: 11 }} />}
        </ComposedChart>
      </ResponsiveContainer>
      <div className="map-legend"><span><i style={{ background: SERIES[0], borderRadius: 3 }} />Actual requests</span><span><i className="dash" style={{ borderColor: SERIES[0] }} />Forecast</span><span><i style={{ background: SERIES[0], opacity: .2, borderRadius: 3 }} />80% likely range</span></div>
    </div>
  );
}

/* Price range strip: min–max track, median tick, each listing as a dot (outliers ringed). */
function PriceStrip({ r, lo, hi }) {
  const x = v => `${((v - lo) / (hi - lo || 1)) * 100}%`;
  if (r.min == null) return <span className="muted">no live listing</span>;
  return (
    <span className="pstrip" title={`Min ${inr(r.min)} · median ${inr(r.median)} · max ${inr(r.max)}`}>
      <span className="pstrip-t" style={{ left: x(r.min), width: `calc(${x(r.max)} - ${x(r.min)})` }} />
      <span className="pstrip-m" style={{ left: x(r.median) }} />
      {r.listings.map(l => <span key={l.p.id} className={`pstrip-d ${l.flag || ''}`} style={{ left: x(l.p.price) }} title={`${l.seller?.name}: ${inr(l.p.price)}`} />)}
    </span>
  );
}

export default function Market() {
  const db = useDB();
  const [f, setF] = useState('all');
  const [q, setQ] = useState('');
  const fc = useMemo(() => forecast(db), [db]);
  const cats = useMemo(() => categoryOutlook(db), [db]);
  const prices = useMemo(() => priceBenchmarks(db), [db]);
  const rows = prices.filter(r => (f === 'outliers' ? r.outliers : f === 'pressure' ? r.pressure >= 1 : true) && (!q || r.name.toLowerCase().includes(q.toLowerCase())));
  const outlierRows = prices.flatMap(r => r.listings.filter(l => l.flag).map(l => ({ ...l, r })));
  // Normalise strips per unit so ₹/kg and ₹/bunch aren't on one scale.
  const scale = useMemo(() => { const m = {}; prices.forEach(r => { const s = (m[r.unit] ||= { lo: Infinity, hi: 0 }); r.listings.forEach(l => { s.lo = Math.min(s.lo, l.p.price); s.hi = Math.max(s.hi, l.p.price); }); }); return m; }, [prices]);
  const pct = v => (v == null ? '—' : `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`);

  return (
    <>
      <PageHead kicker="Insights" title="Market intelligence" sub="What buyers will want next, and whether listings are priced and stocked to meet it.">
        <Button icon="download" onClick={() => exportCSV('price-benchmarks', ['Product', 'Unit', 'Listings', 'Min', 'Median', 'Max', 'Avg sold (30d)', 'Requests (30d)', 'Live qty', 'Outliers'],
          prices.map(r => [r.name, r.unit, r.listings.length, r.min ?? '', r.median, r.max ?? '', r.avgSold ?? '', r.requests, r.liveQty, r.outliers]))}>CSV</Button>
      </PageHead>
      <div className="kpis">
        <Kpi icon="🔮" label="Expected requests · next 7 days" value={Math.round(fc.next7)} sub={`${pct(fc.change)} vs last 7 days (${fc.last7})`} tone="sun" />
        {(() => { const peak = fc.points.filter(p => p.actual == null).slice(0, 7).reduce((a, p) => (!a || p.forecast > a.forecast ? p : a), null);
          return <Kpi icon="📅" label="Busiest day ahead" value={peak ? new Date(peak.ts).toLocaleDateString('en-IN', { weekday: 'long' }) : '—'} sub={peak ? `~${peak.forecast.toFixed(0)} requests on ${fmtDay(peak.ts)}. Nudge growers to list the day before.` : ''} />; })()}
        <Kpi icon="🏷️" label="Price outliers" value={outlierRows.length} sub="Listings far from the typical price" tone={outlierRows.length ? 'danger' : ''} />
        <Kpi icon="📦" label="Short on stock" value={cats.filter(c => c.rec.tone === 'warn' || c.rec.tone === 'danger').length} sub="Categories under 4 days of cover" />
      </div>

      <div className="grid-3 mt">
        <Card title="Deal requests · last 4 weeks and next 2 weeks" className="span-2" action={<span className="hint">±{fc.sd} typical daily error</span>}>
          <ForecastChart points={fc.points} />
          <p className="hint mt-s">Method: recent level × trend × weekday pattern; the shaded band is where 8 of 10 days should land. Treat it as a planning guide.</p>
        </Card>
        <Card title="Category outlook · next 7 days">
          <ul className="mini-list">
            {cats.map(c => <li key={c.category}><span className="grow"><b>{c.category}</b><small>{c.next7.toFixed(0)} expected ({pct(c.change)}) · {c.listings} listing{c.listings === 1 ? '' : 's'}{Number.isFinite(c.cover) ? ` · ${c.cover.toFixed(0)}d cover` : ''}</small></span><Chip tone={c.rec.tone}>{c.rec.label}</Chip></li>)}
          </ul>
          <Link className="link mt-s" to="/customers?tab=growers">Message growers</Link>
        </Card>
      </div>

      {outlierRows.length > 0 && (
        <Card className="mt" title="Listings to check" action={<span className="hint">Possible typos or price gouging</span>}>
          <ul className="out-list">
            {outlierRows.map(({ p, seller, ratio, flag, r }) => (
              <li key={p.id}><ProductThumb p={p} size={34} /><span className="grow"><b>{p.name}</b> by <Link to={`/users/${p.sellerId}`}>{seller?.name}</Link><small className="block muted">{inr(p.price)} / {p.unit} vs typical {inr(r.median)}</small></span>
                <Chip tone={flag === 'high' ? 'danger' : 'warn'}>{flag === 'high' ? `${ratio.toFixed(1)}× typical` : `${Math.round((1 - ratio) * 100)}% below`}</Chip>
                <Link className="btn btn-outline btn-sm" to={`/products?open=${p.id}`}>Review listing</Link></li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="mt" pad={false} title="Price benchmarks" action={<div className="row-tight"><SearchBox value={q} onChange={setQ} placeholder="Product…" /><FilterChips value={f} onChange={setF} options={[{ v: 'all', l: 'All', n: prices.length }, { v: 'outliers', l: 'Outliers', n: prices.filter(r => r.outliers).length }, { v: 'pressure', l: 'Demand > stock', n: prices.filter(r => r.pressure >= 1).length }]} /></div>}>
        {!rows.length ? <Empty title="No products match" /> : (
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Product</th><th>Price range (per unit type)</th><th className="r">Median</th><th className="r">Avg sold · 30d</th><th className="r">Requests · 30d</th><th className="r">Live qty</th><th>Signal</th></tr></thead>
            <tbody>{rows.map(r => (
              <tr key={r.name}>
                <td data-label="Product"><span className="ucell"><ProductThumb p={r} size={32} /><span><b>{r.name}</b><small>{r.listings.length} listing{r.listings.length === 1 ? '' : 's'} · per {r.unit}</small></span></span></td>
                <td data-label="Range"><PriceStrip r={r} lo={scale[r.unit]?.lo} hi={scale[r.unit]?.hi} /></td>
                <td data-label="Median" className="r">{r.median ? inr(r.median) : '—'}</td>
                <td data-label="Avg sold" className="r">{r.avgSold != null ? inr(r.avgSold) : '—'}</td>
                <td data-label="Requests" className="r">{r.requests}</td>
                <td data-label="Live qty" className="r">{r.liveQty}</td>
                <td data-label="Signal">{r.outliers ? <Chip tone="danger">{r.outliers} outlier{r.outliers > 1 ? 's' : ''}</Chip> : r.pressure >= 1 ? <Chip tone="warn">Demand &gt; stock</Chip> : r.requests === 0 ? <Chip tone="muted">No demand</Chip> : <Chip tone="ok">OK</Chip>}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>
    </>
  );
}
