import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useDB } from '../data/store';
import { useAuth } from '../context/AuthContext';
import { reviewList } from '../data/insights';
import { userOf } from '../data/selectors';
import { hideReview, restoreReview, markReviewed } from '../services/reviewService';
import { ago, fmtDateTime, matches, DAY } from '../lib/format';
import { PageHead, Card, Kpi, FilterChips, SearchBox, Chip, Button, Empty, ConfirmDialog, ProductThumb, useAction } from '../components/ui';
import { RankBars, SERIES } from '../components/charts';
import { useToast } from '../context/ToastContext';

const Stars = ({ n }) => <span className="stars" aria-label={`${n} out of 5 stars`}>{'★'.repeat(n)}<i>{'★'.repeat(5 - n)}</i></span>;
const HIDE_REASONS = ['Abusive or offensive language', 'Shares phone number, link or contact details', 'Not about this order', 'Spam or fake review', 'Other'];

export default function Reviews() {
  const db = useDB();
  const { admin, can } = useAuth();
  const toast = useToast();
  const [exec, pending] = useAction();
  const [sp, setSp] = useSearchParams();
  const f = sp.get('f') || 'attention', q = sp.get('q') || '';
  const set = (k, v) => { const n = new URLSearchParams(sp); v ? n.set(k, v) : n.delete(k); setSp(n, { replace: true }); };
  const [hide, setHide] = useState(null);
  const all = useMemo(() => reviewList(db), [db]);
  const name = id => userOf(db, id)?.name || '—';

  const FILTERS = {
    attention: r => r.flags.length && !r.reviewHidden && !r.reviewChecked,
    all: () => true,
    low: r => r.rated <= 3,
    hidden: r => !!r.reviewHidden,
    five: r => r.rated === 5
  };
  const rows = all.filter(r => (FILTERS[f] || FILTERS.all)(r) && matches(q, r.review, r.name, name(r.buyerId), name(r.sellerId)));
  const t30 = Date.now() - 30 * DAY, recent = all.filter(r => r.at >= t30);
  const avg = list => (list.length ? list.reduce((a, r) => a + r.rated, 0) / list.length : 0);
  const prevList = all.filter(r => r.at < t30 && r.at >= t30 - 30 * DAY);
  const dist = [5, 4, 3, 2, 1].map(n => ({ label: `${n} ★`, value: all.filter(r => r.rated === n).length }));
  // Growers with the most low ratings — coach them before buyers leave.
  const lowBySeller = Object.entries(all.filter(r => r.rated <= 2).reduce((m, r) => { m[r.sellerId] = (m[r.sellerId] || 0) + 1; return m; }, {}))
    .map(([id, n]) => ({ u: userOf(db, id), n })).filter(x => x.u).sort((a, b) => b.n - a.n).slice(0, 5);
  const attentionIds = all.filter(FILTERS.attention).map(r => r.id);
  const count = k => all.filter(FILTERS[k]).length;

  return (
    <>
      <PageHead kicker="Customers" title="Ratings & reviews" sub="What buyers say about growers. Moderate reviews that break the guidelines and coach growers with low ratings.">
        {can('reviews.moderate') && attentionIds.length > 0 && f === 'attention' && <Button loading={pending === 'all'} icon="check" onClick={() => exec('all', () => markReviewed(admin, attentionIds), n => `${n} review(s) marked as checked`)}>Mark all checked</Button>}
      </PageHead>
      <div className="kpis">
        <Kpi icon="⭐" label="Average rating · 30 days" value={recent.length ? avg(recent).toFixed(2) : '—'} sub={prevList.length ? `${avg(recent) >= avg(prevList) ? '▲' : '▼'} ${Math.abs(avg(recent) - avg(prevList)).toFixed(2)} vs previous 30 days` : `${recent.length} reviews`} tone="sun" />
        <Kpi icon="💬" label="Reviews" value={all.length} sub={`${all.filter(r => r.review).length} with written feedback`} />
        <Kpi icon="😍" label="5-star share" value={`${all.length ? Math.round((dist[0].value / all.length) * 100) : 0}%`} sub="of all ratings" />
        <Kpi icon="🚩" label="Needs attention" value={count('attention')} sub="Low ratings or guideline issues, unchecked" tone={count('attention') ? 'danger' : ''} />
      </div>

      <div className="grid-3 mt">
        <div className="span-2">
          <div className="toolbar">
            <SearchBox value={q} onChange={v => set('q', v)} placeholder="Search review text, product, people…" />
            <FilterChips value={f} onChange={v => set('f', v)} options={[
              { v: 'attention', l: 'Needs attention', n: count('attention') }, { v: 'low', l: '3★ and below', n: count('low') },
              { v: 'five', l: '5★', n: count('five') }, { v: 'hidden', l: 'Hidden', n: count('hidden') }, { v: 'all', l: 'All', n: all.length }]} />
          </div>
          {!rows.length ? <Card><Empty icon={f === 'attention' ? '✅' : '🔎'} title={f === 'attention' ? 'All caught up' : 'No reviews match'}>{f === 'attention' ? 'No low ratings or guideline issues waiting for a check.' : 'Try another filter.'}</Empty></Card> : (
            <ul className="review-list">
              {rows.slice(0, 60).map(r => (
                <li key={r.id} className={`card review-card ${r.reviewHidden ? 'is-hidden' : ''}`}>
                  <div className="row-between">
                    <span className="row-tight"><Stars n={r.rated} />{r.flags.map(x => <Chip key={x.key} tone={x.tone}>{x.label}</Chip>)}{r.reviewHidden && <Chip tone="muted">Hidden</Chip>}{r.reviewChecked && !r.reviewHidden && <Chip tone="ok">Checked</Chip>}</span>
                    <small className="muted" title={fmtDateTime(r.at)}>{ago(r.at)}</small>
                  </div>
                  <p className="review-text">{r.review ? `“${r.review}”` : <span className="muted">Rating only, no written review.</span>}</p>
                  {r.reviewHidden && <p className="hint">Hidden by {r.reviewHidden.by.split('@')[0]} · {r.reviewHidden.reason}</p>}
                  <div className="row-between review-meta">
                    <span className="row-tight"><ProductThumb p={{ emoji: r.emoji, name: r.name }} size={26} /><span><b>{r.name}</b> · <Link to={`/users/${r.buyerId}`}>{name(r.buyerId)}</Link> → <Link to={`/users/${r.sellerId}`}>{name(r.sellerId)}</Link></span></span>
                    <span className="row-tight">
                      <Link className="btn btn-ghost btn-sm" to={`/deals/${r.id}`}>Deal</Link>
                      {can('reviews.moderate') && !r.reviewHidden && !r.reviewChecked && <Button size="sm" loading={pending === r.id} onClick={() => exec(r.id, () => markReviewed(admin, [r.id]), 'Marked as checked')}>Looks fine</Button>}
                      {can('reviews.moderate') && (r.reviewHidden
                        ? <Button size="sm" icon="eye" loading={pending === 'r' + r.id} onClick={() => exec('r' + r.id, () => restoreReview(admin, r.id), 'Review restored')}>Restore</Button>
                        : r.review && <Button size="sm" variant="danger" icon="eyeoff" onClick={() => setHide(r)}>Hide</Button>)}
                    </span>
                  </div>
                </li>
              ))}
              {rows.length > 60 && <li className="hint">Showing 60 of {rows.length}. Narrow with search or filters.</li>}
            </ul>
          )}
        </div>
        <div className="stack">
          <Card title="Rating distribution"><RankBars rows={dist} color={SERIES[4]} /></Card>
          <Card title="Growers to coach" action={<span className="hint">Most 1–2★</span>}>
            {lowBySeller.length ? <ul className="mini-list">{lowBySeller.map(x => <li key={x.u.id}><Link to={`/users/${x.u.id}`}><span className="grow"><b>{x.u.name}</b><small>★ {x.u.rating?.toFixed?.(1) || '—'} overall · {x.u.area}</small></span><Chip tone="warn">{x.n} low</Chip></Link></li>)}</ul>
              : <p className="hint">No growers with 1–2★ ratings. 🎉</p>}
          </Card>
          <Card title="Review guidelines"><ul className="plain small-list"><li>✅ Honest opinions about the produce and pickup, even negative.</li><li>🚫 Abuse, personal attacks or threats.</li><li>🚫 Phone numbers, links or off-platform deals.</li><li>ℹ️ Hiding removes the text only. The star rating stays because the deal happened.</li></ul></Card>
        </div>
      </div>

      <ConfirmDialog open={!!hide} onClose={() => setHide(null)} danger title="Hide this review?" confirmLabel="Hide review"
        body={hide && <><p className="quote">“{hide.review}”</p><p className="mt-s">The buyer is told why. The {hide.rated}★ rating still counts toward the grower's average.</p></>}
        reasonLabel="Reason" reasonOptions={HIDE_REASONS}
        onConfirm={async ({ reason, note }) => { await hideReview(admin, hide.id, reason === 'Other' ? note : reason); toast('Review hidden'); }} />
    </>
  );
}
