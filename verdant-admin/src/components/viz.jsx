/* Customer-intelligence visuals: health ring, segment share bar, cohort heatmap, Chennai area map. */
import { useMemo, useState } from 'react';
import { SERIES } from './charts';
import { fmtDay } from '../lib/format';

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

/* ---------- Chennai area map (no tiles: projected lat/lng + coastline) ---------- */
const BOX = { latMin: 12.895, latMax: 13.11, lngMin: 80.07, lngMax: 80.33 };
const W = 640, H = Math.round(W * ((BOX.latMax - BOX.latMin) / ((BOX.lngMax - BOX.lngMin) * Math.cos(13 * Math.PI / 180))));
const px = (lat, lng) => [((lng - BOX.lngMin) / (BOX.lngMax - BOX.lngMin)) * W, ((BOX.latMax - lat) / (BOX.latMax - BOX.latMin)) * H];
const COAST = [[13.12, 80.3], [13.08, 80.292], [13.05, 80.286], [13.03, 80.282], [13.0, 80.276], [12.98, 80.267], [12.95, 80.259], [12.92, 80.253], [12.88, 80.249]];
const SEA = (() => { const pts = COAST.map(([a, b]) => px(a, b)); return `M${pts.map(p => p.join(',')).join(' L')} L${W},${H} L${W},0 Z`; })();
const COASTLINE = `M${COAST.map(([a, b]) => px(a, b).join(',')).join(' L')}`;
export const REC_COLOR = { recruit: 'var(--danger)', under: 'var(--warn-ink)', balanced: 'var(--ok)', demand: 'var(--info)', empty: 'var(--muted)' };

export function AreaMap({ areas, metric, selected, onSelect }) {
  const [hover, setHover] = useState(null);
  const val = a => (metric === 'supply' ? a.live : metric === 'demand' ? a.requests : a.buyers + a.sellers);
  const max = Math.max(1, ...areas.map(val));
  const placed = useMemo(() => {
    const pts = areas.filter(a => a.lat != null).map(a => ({ a, p: px(a.lat, a.lng), r: 5 + Math.sqrt(val(a) / max) * 17 })).sort((x, y) => y.r - x.r);
    // Greedy label placement: biggest first; try below, above, right, left; skip if it would collide.
    const boxes = [];
    const hit = b => boxes.some(o => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y)
      || pts.some(q => { const cx = Math.max(b.x, Math.min(q.p[0], b.x + b.w)), cy = Math.max(b.y, Math.min(q.p[1], b.y + b.h)); return (cx - q.p[0]) ** 2 + (cy - q.p[1]) ** 2 < (q.r * 0.8) ** 2; });
    pts.forEach(q => {
      const w = q.a.name.length * 5.9 + 4, h = 13, [x, y] = q.p;
      const opts = [[x - w / 2, y + q.r + 3, 'middle', 0, q.r + 13], [x - w / 2, y - q.r - 16, 'middle', 0, -q.r - 6],
        [x + q.r + 4, y - h / 2, 'start', q.r + 5, 4], [x - q.r - 4 - w, y - h / 2, 'end', -q.r - 5, 4]];
      for (const [bx, by, anchor, dx, dy] of opts) {
        const b = { x: bx, y: by, w, h };
        if (bx < 2 || bx + w > W - 2 || by < 2 || by + h > H - 2 || hit(b)) continue;
        boxes.push(b); q.label = { anchor, dx, dy }; break;
      }
    });
    return pts;
  }, [areas, metric]); // eslint-disable-line react-hooks/exhaustive-deps
  const color = a => (metric === 'demand' ? SERIES[1] : metric === 'supply' ? SERIES[2] : REC_COLOR[a.rec.key]);
  const h = hover && placed.find(x => x.a.name === hover);
  return (
    <div className="amap">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Map of Chennai areas">
        <defs><pattern id="sea-lines" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0v10" stroke="var(--sea-line)" strokeWidth="1" /></pattern></defs>
        <rect width={W} height={H} fill="var(--land)" />
        <path d={SEA} fill="var(--sea)" /><path d={SEA} fill="url(#sea-lines)" />
        <path d={COASTLINE} fill="none" stroke="var(--coast)" strokeWidth="1.5" />
        <text x={W - 16} y={H / 2} className="amap-sea" textAnchor="end">Bay of Bengal</text>
        {placed.map(({ a, p, r }) => (
          <g key={a.name} className={`amap-pt ${selected === a.name ? 'on' : ''}`} transform={`translate(${p[0]},${p[1]})`}
            onMouseEnter={() => setHover(a.name)} onMouseLeave={() => setHover(null)} onClick={() => onSelect?.(a.name)}
            tabIndex={0} role="button" aria-label={`${a.name}: ${a.requests} requests, ${a.live} live listings, ${a.rec.label}`}
            onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect?.(a.name))}>
            <circle r={r + 8} fill="transparent" />
            <circle r={r} fill={color(a)} fillOpacity={val(a) ? 0.82 : 0.25} stroke="var(--land)" strokeWidth="2" />
            {selected === a.name && <circle r={r + 5} fill="none" stroke="var(--ink)" strokeWidth="1.5" strokeDasharray="3 3" />}
            {(() => { const L = placed.find(x => x.a === a).label || (selected === a.name || hover === a.name ? { anchor: 'middle', dx: 0, dy: r + 13 } : null);
              return L && <text x={L.dx} y={L.dy} textAnchor={L.anchor} className="amap-lbl">{a.name}</text>; })()}
          </g>
        ))}
      </svg>
      {h && (
        <div className="amap-tip" style={{ left: `${(h.p[0] / W) * 100}%`, top: `${(h.p[1] / H) * 100}%` }}>
          <b>{h.a.name}</b>
          <span>{h.a.requests} requests · {h.a.live} live listings</span>
          <span>{h.a.buyers} buyers · {h.a.verified} verified growers</span>
          <span className="row-tight"><i style={{ background: REC_COLOR[h.a.rec.key] }} />{h.a.rec.label}</span>
        </div>
      )}
    </div>
  );
}
