import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDB } from '../data/store';
import { matches, DAY } from '../lib/format';
import { exportCSV } from '../lib/files';
import { getRoles } from '../data/constants';
import { PageHead, Card, DataTable, SearchBox, FilterChips, Button, DateCell, Empty } from '../components/ui';
import SavedViews from '../components/SavedViews';

const GROUPS = {
  all: () => true,
  access: a => /signed|password|Admin (added|updated|permissions)|RBAC|Custom role/i.test(a.action),
  money: a => /wallet|refund|cancel/i.test(a.action + a.detail),
  trust: a => /verification|listing|suspend|reinstat|dispute/i.test(a.action),
  config: a => /rules|policies|mode|broadcast|backup|RBAC|role/i.test(a.action)
};
const refLink = r => r?.type === 'user' ? `/users/${r.id}` : r?.type === 'deal' ? `/deals/${r.id}` : r?.type === 'product' ? `/products?open=${r.id}` : r?.type === 'ticket' ? `/support?open=${r.id}` : null;

export default function Audit() {
  const db = useDB();
  const [q, setQ] = useState('');
  const [g, setG] = useState('all');
  const [who, setWho] = useState('');
  const [days, setDays] = useState('');
  const roles = useMemo(() => getRoles(db), [db]);
  const rows = useMemo(() => db.audit.filter(a => GROUPS[g](a) && (!who || a.by === who) && (!days || a.at >= Date.now() - +days * DAY) && matches(q, a.action, a.detail, a.by)), [db, q, g, who, days]);
  const actors = [...new Set(db.audit.map(a => a.by))];
  const applyView = params => { setG(params.g || 'all'); setQ(params.q || ''); setWho(params.who || ''); setDays(params.days || ''); };
  return (
    <>
      <PageHead kicker="Accountability" title="Audit log" sub="Append-only record of every admin action (newest 2,000 kept in the browser; a backend should keep all).">
        <Button icon="download" onClick={() => exportCSV('audit-log', ['When', 'Admin', 'Role', 'Action', 'Detail'], rows.map(a => [new Date(a.at).toISOString(), a.by, a.role || '', a.action, a.detail]))}>Export CSV</Button>
      </PageHead>
      <SavedViews page="audit" current={{ g, q, who, days }} onApply={applyView} />
      <div className="toolbar">
        <SearchBox value={q} onChange={setQ} placeholder="Action, detail, admin…" />
        <select className="input input-sm" value={who} onChange={e => setWho(e.target.value)} aria-label="Admin"><option value="">All admins</option>{actors.map(a => <option key={a}>{a}</option>)}</select>
        <select className="input input-sm" value={days} onChange={e => setDays(e.target.value)} aria-label="Period"><option value="">All time</option><option value="1">Last 24h</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select>
        <FilterChips value={g} onChange={setG} options={[{ v: 'all', l: 'All' }, { v: 'trust', l: 'Trust & safety' }, { v: 'money', l: 'Money' }, { v: 'config', l: 'Configuration' }, { v: 'access', l: 'Access' }]} />
      </div>
      <Card pad={false}>
        <DataTable rows={rows} pageSize={30} empty={<Empty title="No matching entries" />} columns={[
          { key: 'at', label: 'When', render: a => <DateCell ts={a.at} />, sort: a => a.at },
          { key: 'by', label: 'Admin', render: a => <span>{a.by}{a.role && <small className="block muted">{roles[a.role]?.label || a.role}</small>}</span> },
          { key: 'a', label: 'Action', render: a => <b>{a.action}</b> },
          { key: 'd', label: 'Detail', render: a => { const l = refLink(a.ref); return l ? <Link to={l}>{a.detail || 'Open'}</Link> : a.detail; } }
        ]} />
      </Card>
    </>
  );
}
