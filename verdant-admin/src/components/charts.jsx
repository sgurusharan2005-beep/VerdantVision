import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { fmtDay } from '../lib/format';
import { useTheme } from '../lib/theme';

/* Validated categorical palette (dataviz reference instance). Fixed order — never cycled. */
export const SERIES = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'];
/* Recessive grid/axis ink, selected per theme (SVG attributes can't read CSS variables). */
export function useChartInk() {
  const { theme } = useTheme();
  return theme === 'dark' ? { GRID: '#263a2f', AXIS: '#93a89a', CURSOR: 'rgba(255,255,255,.05)' } : { GRID: '#ECE8DE', AXIS: '#6B7A70', CURSOR: 'rgba(30,77,58,.06)' };
}

function TipBox({ active, payload, label, format, name }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tip">
      <b>{fmtDay(label)}</b>
      {payload.map(p => <div key={p.dataKey}><i style={{ background: p.color }} />{name}<strong>{format(p.value)}</strong></div>)}
    </div>
  );
}

/** Daily bars for ONE measure (one axis — two measures get two charts). */
export function DailyBars({ data, dataKey, name, color = SERIES[0], format = v => v, height = 220 }) {
  const step = Math.ceil(data.length / 8);
  const { GRID, AXIS, CURSOR } = useChartInk();
  return (
    <div className="chart" role="img" aria-label={`${name} per day`}>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="ts" tickFormatter={fmtDay} interval={step - 1} tick={{ fill: AXIS, fontSize: 11 }} axisLine={{ stroke: GRID }} tickLine={false} />
          <YAxis tickFormatter={format} tick={{ fill: AXIS, fontSize: 11 }} axisLine={false} tickLine={false} width={52} allowDecimals={false} />
          <Tooltip cursor={{ fill: CURSOR }} content={<TipBox format={format} name={name} />} />
          <Bar dataKey={dataKey} fill={color} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Ranked horizontal bars (HTML) — readable labels, value at the end, single hue. */
export function RankBars({ rows, format = v => v, color = SERIES[0], empty = 'No data yet.' }) {
  if (!rows.length) return <p className="hint">{empty}</p>;
  const max = Math.max(...rows.map(r => r.value), 1);
  return (
    <div className="rbars">
      {rows.map(r => (
        <div className="rbar" key={r.label} title={`${r.label}: ${format(r.value)}`}>
          <span className="rbar-l">{r.label}</span>
          <span className="rbar-t"><i style={{ width: `${(r.value / max) * 100}%`, background: r.color || color }} /></span>
          <b>{format(r.value)}</b>
        </div>
      ))}
    </div>
  );
}

/** Conversion funnel: each stage as a bar relative to the first, with step conversion. */
export function Funnel({ stages }) {
  const top = stages[0]?.value || 0;
  return (
    <div className="funnel">
      {stages.map((s, i) => {
        const prev = i ? stages[i - 1].value : null;
        return (
          <div className="fn-row" key={s.label}>
            <span className="fn-l">{s.label}</span>
            <span className="fn-t"><i style={{ width: `${top ? (s.value / top) * 100 : 0}%`, background: SERIES[0] }} /></span>
            <b>{s.value}</b>
            <small className="muted">{prev ? `${prev ? Math.round((s.value / prev) * 100) : 0}% of previous` : 'all requests'}</small>
          </div>
        );
      })}
    </div>
  );
}
