/* Customer-intelligence visuals: health ring, segment share bar, cohort heatmap, Chennai area map. */
import { useMemo } from 'react';
import { SERIES } from './charts';
import { fmtDay } from '../lib/format';
import MapView, { esc } from './map/MapView';

/* ---------- Health ring: one number, status colour + label (never colour alone) ---------- */
const BAND_VAR = { healthy: 'var(--ok)', watch: 'var(--warn-ink)', risk: 'var(--danger)', onboarding: 'var(--info)' };
export function HealthRing({ score, band, size = 76, label = true }) {
  const r = (size - 10) / 2, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, score));
  return (
    <div className={`hring ${size <= 34 ? "sm" : size >= 60 ? "lg" : ""}`} style={{ width: size, height: size }} role="img" aria-label={`Health score ${v} of 100`}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line-2)" strokeWidth="7" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={BAND_VAR[band] || 'var(--fresh)'} strokeWidth="7" strokeLinecap="round"
          strokeDasharray={`${(v / 100) * c} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: 'stroke-dasharray .6s ease' }} />
      </svg>
      <span><b>{v}</b>{label && <small>/100</small>}</span>
    </div>
  );
}

/* ---------- Factor bars: why the score is what it is ---------- */
export function Factors({ factors }) {
  return (
    <ul className="factors">
      {factors.map(f => (
        <li key={f.label}>
          <div className="row-between"><b>{f.label}</b><span className="mono">{f.pts}<small>/{f.max}</small></span></div>
          <span className="factor-t"><i style={{ width: `${(f.pts / f.max) * 100}%` }} /></span>
          <small className="muted">{f.detail}</small>
        </li>
      ))}
    </ul>
  );
}

/* ---------- Segment share bar: part-to-whole, fixed categorical order, 2px gaps, legend always ---------- */
export function SegmentBar({ segments, onPick, active }) {
  const total = segments.reduce((a, s) => a + s.value, 0) || 1;
  return (
    <div className="segbar">
      <div className="segbar-track" role="img" aria-label={segments.map(s => `${s.label} ${s.value}`).join(', ')}>
        {segments.map((s, i) => s.value > 0 && (
          <button type="button" key={s.key} className={active === s.key ? 'on' : ''} style={{ flexGrow: s.value, background: SERIES[i] }}
            title={`${s.label}: ${s.value} (${Math.round((s.value / total) * 100)}%)`} onClick={() => onPick?.(s.key)} aria-label={`${s.label}: ${s.value}`} />
        ))}
      </div>
      <ul className="segbar-legend">
        {segments.map((s, i) => (
          <li key={s.key}><button type="button" className={active === s.key ? 'on' : ''} onClick={() => onPick?.(s.key)}>
            <i style={{ background: SERIES[i] }} />{s.label}<b>{s.value}</b><small>{Math.round((s.value / total) * 100)}%</small>
          </button></li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- Cohort heatmap: sequential single hue, value printed in each cell ---------- */
export function CohortHeatmap({ rows }) {
  const maxK = Math.max(0, ...rows.map(r => r.cells.length));
  return (
    <div className="tbl-wrap">
      <table className="heat" aria-label="Weekly buyer retention by sign-up cohort">
        <thead><tr><th>Sign-up week</th><th className="r">Buyers</th>{Array.from({ length: maxK }, (_, k) => <th key={k}>W{k}</th>)}</tr></thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.from}>
              <th scope="row">{fmtDay(r.from)}</th>
              <td className="r mono">{r.size}</td>
              {Array.from({ length: maxK }, (_, k) => {
                const c = r.cells[k];
                if (!c) return <td key={k} className="heat-na" />;
                if (!r.size) return <td key={k} className="heat-na">·</td>;
                const p = Math.round(c.pct * 100);
                return <td key={k} className={`heat-c ${c.partial ? 'partial' : ''} ${p >= 55 ? 'dark' : ''}`} style={{ '--p': `${Math.max(6, p * 0.9)}%` }}
                  title={`${c.active} of ${r.size} buyers active in week ${k}${c.partial ? ' (week in progress)' : ''}`}>{p}%</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- Chennai area map: Leaflet via MapView (provider set in lib/map/config.js) ---------- */
export const REC_COLOR = { recruit: 'var(--danger)', under: 'var(--warn-ink)', balanced: 'var(--ok)', demand: 'var(--info)', empty: 'var(--muted)' };

export function AreaMap({ areas, metric, selected, onSelect, height = 440 }) {
  const markers = useMemo(() => {
    const val = a => (metric === 'supply' ? a.live : metric === 'demand' ? a.requests : a.buyers + a.sellers);
    const max = Math.max(1, ...areas.map(val));
    const color = a => (metric === 'demand' ? SERIES[1] : metric === 'supply' ? SERIES[2] : REC_COLOR[a.rec.key]);
    return areas.filter(a => a.lat != null).map(a => ({
      id: a.name, lat: a.lat, lng: a.lng, label: a.name,
      radius: 6 + Math.sqrt(val(a) / max) * 18, color: color(a), fillOpacity: val(a) ? 0.78 : 0.25,
      ariaLabel: `${a.name}: ${a.requests} requests, ${a.live} live listings, ${a.rec.label}`,
      tip: `<b>${esc(a.name)}</b><span>${a.requests} requests · ${a.live} live listings</span><span>${a.buyers} buyers · ${a.verified} verified growers</span><span class="map-tip-rec"><i style="background:${REC_COLOR[a.rec.key]}"></i>${esc(a.rec.label)}</span>`
    }));
  }, [areas, metric]);
  return <MapView markers={markers} selected={selected} onSelect={onSelect} height={height} ariaLabel="Map of Chennai areas" />;
}
