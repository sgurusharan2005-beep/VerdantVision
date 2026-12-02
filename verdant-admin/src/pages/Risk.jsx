import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useDB } from '../data/store';
import { useAuth } from '../context/AuthContext';
import { riskCases, SIGNALS, SEV_TONE, CASE_STATUS } from '../data/risk';
import { decideCase } from '../services/riskService';
import { suspendUser } from '../services/userService';
import { SUSPEND_REASONS } from '../data/constants';
import { ago } from '../lib/format';
import { PageHead, Card, Kpi, FilterChips, Chip, Button, Empty, Avatar, ConfirmDialog, Banner } from '../components/ui';
import { HealthRing } from '../components/viz';
import MessageComposer from '../components/MessageComposer';
import { useToast } from '../context/ToastContext';

const LEVEL_BAND = { high: 'risk', medium: 'watch', low: 'healthy' };

function RefLink({ r }) {
  return r.type === 'user' ? <Link className="pchip" to={`/users/${r.id}`}><Avatar name={r.label} size={18} />{r.label}</Link>
    : <Link className="pchip" to={`/deals/${r.id}`}>🤝 {r.label}</Link>;
}

export default function Risk() {
  const db = useDB();
  const { admin, can } = useAuth();
  const toast = useToast();
  const [sp, setSp] = useSearchParams();
  const f = sp.get('f') || 'open';
  const cases = useMemo(() => riskCases(db), [db]);
  const [dlg, setDlg] = useState(null);
  const [open, setOpen] = useState(() => new Set());
  const FILTERS = {
    open: c => c.status === 'open' || c.status === 'reopened', watch: c => c.status === 'watch',
    cleared: c => c.status === 'cleared', actioned: c => c.status === 'actioned', all: () => true
  };
  const rows = cases.filter(FILTERS[f] || FILTERS.all);
  const count = k => cases.filter(FILTERS[k]).length;
  const sigCounts = Object.keys(SIGNALS).map(k => ({ k, n: cases.filter(c => c.signals.some(s => s.key === k) && FILTERS.open(c)).length }));
  const toggle = id => setOpen(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const high = cases.filter(c => FILTERS.open(c) && c.level === 'high').length;

  return (
    <>
      <PageHead kicker="Trust & safety" title="Risk center" sub="Automatic fraud and abuse signals. Every flag shows its evidence, so you decide, not the algorithm." />
      <div className="kpis">
        <Kpi icon="🚨" label="Open cases" value={count('open')} sub={`${high} high risk`} tone={high ? 'danger' : ''} />
        <Kpi icon="👀" label="On watch" value={count('watch')} sub="Reviewed, monitoring" />
        <Kpi icon="✅" label="Cleared" value={count('cleared')} sub="False positives, with reason" />
        <Kpi icon="⛔" label="Suspended" value={count('actioned')} sub="Accounts actioned" />
      </div>

      <div className="grid-3 mt">
        <div className="span-2">
          <div className="toolbar"><FilterChips value={f} onChange={v => setSp(v === 'open' ? {} : { f: v }, { replace: true })} options={[
            { v: 'open', l: 'Needs review', n: count('open') }, { v: 'watch', l: 'Watching', n: count('watch') }, { v: 'cleared', l: 'Cleared', n: count('cleared') },
            { v: 'actioned', l: 'Suspended', n: count('actioned') }, { v: 'all', l: 'All', n: cases.length }]} /></div>
          {!rows.length ? <Card><Empty icon="🛡️" title={f === 'open' ? 'No open risk cases' : 'Nothing here'}>{f === 'open' ? 'New signals appear here automatically.' : 'Try another filter.'}</Empty></Card> : (
            <ul className="case-list">
              {rows.map(c => {
                const st = CASE_STATUS[c.status], expanded = open.has(c.userId) || rows.length <= 3;
                return (
                  <li key={c.userId} className={`card case case-${c.level}`}>
                    <div className="case-head">
                      <HealthRing score={c.score} band={LEVEL_BAND[c.level]} size={52} label={false} />
                      <div className="grow">
                        <div className="row-tight"><Link to={`/users/${c.userId}`} className="case-name">{c.u.name}</Link><Chip tone={st.tone}>{st.label}</Chip>
                          <Chip tone="muted">{c.u.roles.seller ? 'Grower' : 'Buyer'} · {c.u.area}</Chip></div>
                        <div className="row-tight mt-s">{c.signals.map(s => <Chip key={s.key} tone={SEV_TONE[s.sev]} title={s.desc}>{s.label} +{s.pts}</Chip>)}</div>
                      </div>
                      <button type="button" className="icon-btn" aria-expanded={expanded} aria-label="Show evidence" onClick={() => toggle(c.userId)}><span className={`chev-rot ${expanded ? 'on' : ''}`}>▾</span></button>
                    </div>
                    {expanded && (
                      <div className="case-body">
                        <ol className="evidence">
                          {c.signals.map(s => <li key={s.key}><b>{s.label}</b><p>{s.evidence}</p>{s.refs?.length > 0 && <div className="row-tight">{s.refs.map(r => <RefLink key={r.type + r.id} r={r} />)}</div>}</li>)}
                        </ol>
                        {c.decision && c.status !== 'open' && <p className="hint">Last decision: <b>{CASE_STATUS[c.decision.status]?.label}</b> by {c.decision.by.split('@')[0]} · {ago(c.decision.at)}{c.decision.note ? ` — “${c.decision.note}”` : ''}{c.status === 'reopened' ? ' · reopened because a new signal appeared' : ''}</p>}
                        {can('risk.manage') && c.status !== 'actioned' && (
                          <div className="row case-actions">
                            {c.status !== 'cleared' && <Button size="sm" icon="check" onClick={() => setDlg({ kind: 'clear', c })}>Clear (false positive)</Button>}
                            {c.status !== 'watch' && <Button size="sm" icon="eye" onClick={() => decideCase(admin, c.userId, 'watch', '').then(() => toast('Case moved to watch list')).catch(e => toast(e.message, 'error'))}>Watch</Button>}
                            {can('customers.message') && <Button size="sm" icon="send" onClick={() => setDlg({ kind: 'msg', c })}>Contact user</Button>}
                            {can('users.suspend') && <Button size="sm" variant="danger" onClick={() => setDlg({ kind: 'suspend', c })}>Suspend</Button>}
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="stack">
          <Card title="Signal library" action={<span className="hint">open cases</span>}>
            <ul className="sig-lib">
              {sigCounts.map(({ k, n }) => <li key={k}><div className="row-between"><b>{SIGNALS[k].label}</b><span className="row-tight"><Chip tone={SEV_TONE[SIGNALS[k].sev]}>+{SIGNALS[k].pts}</Chip><b className="mono">{n}</b></span></div><small>{SIGNALS[k].desc}</small></li>)}
            </ul>
          </Card>
          <Banner tone="info" icon="info">Scores add up signal weights (max 100): <b>50+</b> high, <b>25+</b> medium. Clearing a case remembers which signals you reviewed. If a <b>new</b> signal fires later, the case reopens.</Banner>
        </div>
      </div>

      <ConfirmDialog open={dlg?.kind === 'clear'} onClose={() => setDlg(null)} title={`Clear ${dlg?.c.u.name}?`} confirmLabel="Clear case"
        body="Marks these signals as a false positive. The case reopens only if a different signal fires." reasonLabel="Why is this safe?"
        onConfirm={async note => { await decideCase(admin, dlg.c.userId, 'cleared', note); toast('Case cleared'); }} />
      <ConfirmDialog open={dlg?.kind === 'suspend'} onClose={() => setDlg(null)} danger title={`Suspend ${dlg?.c.u.name}?`} confirmLabel="Suspend user"
        body={dlg && <>Signals: {dlg.c.signals.map(s => s.label).join(', ')}. Their live listings are paused and they can't start or accept deals.</>}
        reasonLabel="Reason" reasonOptions={SUSPEND_REASONS}
        onConfirm={async ({ reason, note }) => { await suspendUser(admin, dlg.c.userId, { reason, note: note || `Risk center: ${dlg.c.signals.map(s => s.label).join(', ')}` }); toast('User suspended'); }} />
      {dlg?.kind === 'msg' && <MessageComposer open onClose={() => setDlg(null)} recipients={[dlg.c.u]} audience={dlg.c.u.name.split(' ')[0]} template="custom" />}
    </>
  );
}
