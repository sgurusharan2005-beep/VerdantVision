import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useDB } from '../data/store';
import { useAuth } from '../context/AuthContext';
import { segmentAll, customerKpis, sellerFunnel, cohorts, healthScore, BUYER_SEGMENTS, SELLER_SEGMENTS, HEALTH_BAND } from '../data/insights';
import { inr, ago, fmtDateTime, duration } from '../lib/format';
import { PageHead, Card, Kpi, Tabs, DataTable, Button, Chip, UserCell, Empty, Banner } from '../components/ui';
import { Funnel } from '../components/charts';
import { SegmentBar, CohortHeatmap, HealthRing } from '../components/viz';
import MessageComposer from '../components/MessageComposer';
import { exportCSV } from '../lib/files';

const pctS = v => `${Math.round(v * 100)}%`;

function SegmentPanel({ db, defs, groups, seg, kind, onMessage }) {
  const nav = useNavigate();
  const [active, setActive] = useState(defs.find(d => groups[d.key].length)?.key || defs[0].key);
  const def = defs.find(d => d.key === active);
  const members = groups[active] || [];
  const rows = useMemo(() => members.map(u => {
    const p = seg.profiles.get(u.id), h = healthScore(db, u, seg.profiles);
    return { ...u, p, h };
  }), [members, db, seg]);

  return (
    <>
      <Card title={kind === 'buyer' ? 'Buyer segments' : 'Grower segments'} action={<span className="hint">Click a segment to explore it</span>}>
        <SegmentBar active={active} onPick={setActive} segments={defs.map(d => ({ key: d.key, label: d.label, value: groups[d.key].length }))} />
      </Card>
      <div className="seg-grid mt">
        {defs.map(d => (
          <button type="button" key={d.key} className={`seg-card ${active === d.key ? 'on' : ''}`} onClick={() => setActive(d.key)}>
            <span className="seg-ic" aria-hidden="true">{d.icon}</span>
            <span className="seg-n">{groups[d.key].length}</span>
            <b>{d.label}</b>
            <small>{d.desc}</small>
          </button>
        ))}
      </div>

      <Card className="mt" pad={false} title={<span className="row-tight">{def.icon} {def.label} <Chip>{members.length}</Chip></span>}
        action={<div className="row-tight">
          <Button size="sm" icon="download" disabled={!members.length} onClick={() => exportCSV(`segment-${active}`, ['ID', 'Name', 'Mobile', 'Area', 'Health', kind === 'buyer' ? 'Orders' : 'Sales', kind === 'buyer' ? 'Spend' : 'GMV', 'Last activity'],
            rows.map(r => [r.id, r.name, r.mobile, r.area, r.h.score, kind === 'buyer' ? r.p.orders : r.p.sales, kind === 'buyer' ? r.p.spend : r.p.gmv, new Date((kind === 'buyer' ? r.p.last : r.p.lastSale) || r.createdAt).toISOString()]))}>CSV</Button>
          <Button size="sm" onClick={() => nav(`/users?seg=${active}`)}>Open in Users</Button>
          <Button size="sm" variant="primary" icon="send" disabled={!members.length} onClick={() => onMessage(members, `${def.label} (${members.length})`, def.template)}>Message segment</Button>
        </div>}>
        <div className="play"><Icon2 /> <span><b>Recommended play:</b> {def.play}.</span></div>
        <DataTable rows={rows} pageSize={10} onRowClick={u => nav(`/users/${u.id}`)} initialSort={{ key: 'h', dir: 'desc' }}
          empty={<Empty icon={def.icon} title={`No ${def.label.toLowerCase()} right now`}>{def.desc}.</Empty>}
          columns={[
            { key: 'u', label: kind === 'buyer' ? 'Buyer' : 'Grower', render: u => <UserCell u={u} link={false} />, sort: u => u.name },
            { key: 'area', label: 'Area', render: u => u.area, sort: u => u.area },
            kind === 'buyer'
              ? { key: 'o', label: 'Orders', align: 'right', render: u => u.p.orders, sort: u => u.p.orders }
              : { key: 'o', label: 'Sales (30d)', align: 'right', render: u => u.p.sales30, sort: u => u.p.sales30 },
            kind === 'buyer'
              ? { key: 's', label: 'Lifetime spend', align: 'right', render: u => inr(u.p.spend), sort: u => u.p.spend }
              : { key: 's', label: 'GMV (30d)', align: 'right', render: u => inr(u.p.gmv30), sort: u => u.p.gmv30 },
            { key: 'l', label: kind === 'buyer' ? 'Last order' : 'Last sale', render: u => { const t = kind === 'buyer' ? u.p.last : u.p.lastSale; return t ? ago(t) : <span className="muted">never</span>; }, sort: u => (kind === 'buyer' ? u.p.last : u.p.lastSale) || 0 },
            { key: 'h', label: 'Health', render: u => <span className="row-tight"><HealthRing score={u.h.score} band={u.h.band} size={30} label={false} /><Chip tone={HEALTH_BAND[u.h.band].tone}>{HEALTH_BAND[u.h.band].label}</Chip></span>, sort: u => u.h.score }
          ]} />
      </Card>
    </>
  );
}
const Icon2 = () => <span aria-hidden="true">💡</span>;

export default function Customers() {
  const db = useDB();
  const { can } = useAuth();
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') || 'buyers';
  const setTab = v => setSp(v === 'buyers' ? {} : { tab: v }, { replace: true });
  const seg = useMemo(() => segmentAll(db), [db]);
  const k = useMemo(() => customerKpis(db, seg), [db, seg]);
  const funnel = useMemo(() => sellerFunnel(db), [db]);
  const coh = useMemo(() => cohorts(db, 8), [db]);
  const [compose, setCompose] = useState(null);
  const onMessage = (recipients, audience, template) => setCompose({ recipients, audience, template });
  const msgs = db.messages || [];

  return (
    <>
      <PageHead kicker="Customers" title="Customer insights" sub="Who your buyers and growers are, how healthy each group is, and what to do next." />
      <div className="kpis">
        <Kpi icon="🟢" label="Active buyers · 30 days" value={k.active30} sub={`${pctS(k.activeShare)} of ${k.buyers} buyers sent a request`} />
        <Kpi icon="🔁" label="Repeat purchase rate" value={pctS(k.repeatRate)} sub={`of ${k.purchasers} buyers who completed an order`} tone="sun" />
        <Kpi icon="🧺" label="Average order" value={inr(k.aov)} sub={`Lifetime value ${inr(k.ltv)} per buyer`} />
        <Kpi icon="⏱️" label="Sign-up → first order" value={k.firstOrderGap != null ? duration(k.firstOrderGap) : '—'} sub="Median time for buyers who ordered" />
        <Kpi icon="⚠️" label="Buyers at risk" value={k.atRisk} sub="Repeat buyers silent for 30–60 days"  tone={k.atRisk ? "danger" : ""} />
        <Kpi icon="🧑‍🌾" label="Selling growers · 30 days" value={`${k.selling}/${k.verified}`} sub={`${k.sellers} grower accounts in total`} />
      </div>

      <Tabs value={tab} onChange={setTab} tabs={[{ v: 'buyers', l: 'Buyers' }, { v: 'growers', l: 'Growers' }, { v: 'retention', l: 'Retention' }, { v: 'outbox', l: 'Messages sent', n: msgs.length || undefined }]} />
      <div className="mt">
        {tab === 'buyers' && <SegmentPanel key="b" db={db} defs={BUYER_SEGMENTS} groups={seg.buyers} seg={seg} kind="buyer" onMessage={onMessage} />}
        {tab === 'growers' && (
          <>
            <div className="grid-3">
              <Card title="Grower onboarding funnel" className="span-2" action={<span className="hint">All-time</span>}>
                <Funnel stages={funnel} />
                <p className="hint mt-s">Biggest drop: <b>{(() => { let w = null; funnel.forEach((s, i) => { if (i) { const d = funnel[i - 1].value - s.value; if (!w || d > w.d) w = { d, l: `${funnel[i - 1].label} → ${s.label}` }; } }); return w ? `${w.l} (${w.d} growers)` : '—'; })()}</b>. Message the Onboarding segment to help them finish.</p>
              </Card>
              <Card title="Why growers stall">
                <ul className="mini-list">
                  <li><span className="grow">Seller wallet below ₹{db.settings.SELLER_MIN}<small>Can't accept new deal requests</small></span><b>{db.users.filter(u => u.roles.seller && u.verification === 'verified' && (u.sellerWallet || 0) < db.settings.SELLER_MIN).length}</b></li>
                  <li><span className="grow">Verified, nothing in stock<small>Buyers can't find them</small></span><b>{db.users.filter(u => u.roles.seller && u.verification === 'verified' && !db.products.some(p => p.sellerId === u.id && p.status === 'live' && !p.hidden && p.qty > 0)).length}</b></li>
                  <li><span className="grow">Waiting for verification<small>In the review queue</small></span><b>{db.users.filter(u => u.roles.seller && u.verification === 'pending').length}</b></li>
                  <li><span className="grow">Photos declined<small>Asked to re-upload</small></span><b>{db.users.filter(u => u.roles.seller && u.verification === 'declined').length}</b></li>
                </ul>
                {can('verify.manage') && <Link className="link mt-s" to="/verifications">Open verification queue</Link>}
              </Card>
            </div>
            <div className="mt"><SegmentPanel key="s" db={db} defs={SELLER_SEGMENTS} groups={seg.sellers} seg={seg} kind="seller" onMessage={onMessage} /></div>
          </>
        )}
        {tab === 'retention' && (
          <div className="grid-3">
            <Card title="Weekly retention by sign-up cohort" className="span-2" action={<span className="hint">% of each cohort that sent a deal request that week</span>}>
              <CohortHeatmap rows={coh} />
              <p className="hint mt-s">Read across a row to see how one week's sign-ups keep buying. W0 is the week they joined. Faded cells are the current, incomplete week.</p>
            </Card>
            <Card title="What this tells you">
              {(() => {
                const w1 = coh.map(r => r.cells[1]).filter(c => c && !c.partial);
                const avg1 = w1.length ? w1.reduce((a, c) => a + c.pct, 0) / w1.length : null;
                const w0 = coh.map(r => r.cells[0]).filter(c => c && !c.partial && c.pct >= 0);
                const avg0 = w0.length ? w0.reduce((a, c) => a + c.pct, 0) / w0.length : null;
                return (
                  <div className="stack">
                    <div className="insight"><b>{avg0 != null ? pctS(avg0) : '—'}</b><span>of new buyers send a request in their first week.</span></div>
                    <div className="insight"><b>{avg1 != null ? pctS(avg1) : '—'}</b><span>come back the following week.</span></div>
                    <Banner tone="info" icon="info">Buyers who order twice in their first month usually stay. Message the <b>Promising</b> segment within 7 days of a first order.</Banner>
                    <Button variant="primary" icon="send" onClick={() => onMessage(seg.buyers.promising, `Promising (${seg.buyers.promising.length})`, 'secondOrder')} disabled={!seg.buyers.promising.length}>Message promising buyers</Button>
                  </div>
                );
              })()}
            </Card>
          </div>
        )}
        {tab === 'outbox' && (
          <Card pad={false}>
            <DataTable rows={msgs} pageSize={15} empty={<Empty icon="📭" title="No messages sent yet">Message a segment, an area or a single customer and it will be logged here.</Empty>}
              columns={[
                { key: 'm', label: 'Message', render: m => <span className="ucell"><span className="type-ic">{m.icon}</span><span><b>{m.title}</b><small className="clamp">{m.body}</small></span></span> },
                { key: 'aud', label: 'Audience', render: m => m.audience },
                { key: 'n', label: 'Delivered', align: 'right', render: m => m.delivered, sort: m => m.delivered },
                { key: 'by', label: 'Sent by', render: m => m.by.split('@')[0] },
                { key: 'at', label: 'When', render: m => fmtDateTime(m.at), sort: m => m.at }
              ]} />
          </Card>
        )}
      </div>
      {compose && <MessageComposer open onClose={() => setCompose(null)} recipients={compose.recipients} audience={compose.audience} template={compose.template} />}
    </>
  );
}
