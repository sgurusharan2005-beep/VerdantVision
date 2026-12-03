/* Help & Support — complaints, feedback and questions, as a conversation with the support team.

   Views: list of my requests → new request form → one request's thread.
   Data: `db.tickets` from /v1/bootstrap, kept live by the realtime feed ('tickets' topic), so a
   staff reply appears here (and as a push) without refreshing. Staff internal notes never reach
   the app — the API only sends staff replies and the customer's own messages. */
import React, { useMemo, useState } from 'react';
import { useDB, useMe, useRole } from '../../context/DBContext';
import { useUI } from '../../context/UIContext';
import { api } from '../../api/client';
import { ago, fmtDate, inr } from '../../data/store';

const shortId = (id) => String(id || '').slice(-6).toUpperCase();

const STATUS = {
  open: { label: 'Received', cls: 'badge-outline', hint: 'Our team will pick this up shortly.' },
  in_progress: { label: 'In progress', cls: 'badge-blue', hint: 'Someone from our team is looking into it.' },
  waiting: { label: 'Needs your reply', cls: 'badge-gold', hint: 'Support asked you something — reply below.' },
  resolved: { label: 'Resolved', cls: 'badge-green', hint: 'Still not sorted? Reply to reopen it.' },
  closed: { label: 'Closed', cls: 'badge-outline', hint: 'Reply to reopen it within 30 days.' },
};

/* What people come to us about. `type` is what the API and admin portal filter on. */
const TOPICS = [
  { id: 'deal', type: 'deal', icon: '🧺', label: 'Problem with an order', needsDeal: true,
    reasons: ['Quality issue', 'Wrong quantity', 'Grower did not show up', 'Buyer did not show up', 'Price changed at pickup', 'Other'] },
  { id: 'product', type: 'product', icon: '🥬', label: 'Report a listing',
    reasons: ['Not home-grown / resold', 'Pesticide concern', 'Wrong photos', 'Misleading price', 'Other'] },
  { id: 'payment', type: 'payment', icon: '💳', label: 'Wallet or payment',
    reasons: ['Top-up not credited', 'Refund not received', 'Wrong commission', 'Other'] },
  { id: 'account', type: 'account', icon: '👤', label: 'My account',
    reasons: ['Cannot sign in', 'Change mobile number', 'Account suspended', 'Delete my account', 'Other'] },
  { id: 'feedback', type: 'other', icon: '💡', label: 'Feedback or idea',
    reasons: ['App feedback', 'Feature request', 'Something I liked'] },
  { id: 'other', type: 'other', icon: '❓', label: 'Something else', reasons: ['Question', 'Other'] },
];

function StatusBadge({ status }) {
  const s = STATUS[status] || STATUS.open;
  return <span className={`badge ${s.cls}`} style={{ fontSize: '11px' }}>{s.label}</span>;
}

/* ---------------- New request ---------------- */
function NewRequest({ dealId: presetDeal, appeal = false, onCreated, onBack }) {
  const { db, refreshDB } = useDB();
  const me = useMe();
  const role = useRole();
  const { showToast } = useUI();

  const myDeals = useMemo(
    () => (db.deals || []).filter((d) => d.buyerId === me?.id || d.sellerId === me?.id),
    [db.deals, me?.id]
  );
  const [topicId, setTopicId] = useState(presetDeal ? 'deal' : appeal ? 'account' : null);
  const topic = TOPICS.find((t) => t.id === topicId);
  const [reason, setReason] = useState(presetDeal ? 'Quality issue' : appeal ? 'Account suspended' : '');
  const [dealId, setDealId] = useState(presetDeal || myDeals[0]?.id || '');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);

  const pickTopic = (t) => { setTopicId(t.id); setReason(t.reasons[0]); };

  const submit = async (e) => {
    e.preventDefault();
    if (topic.needsDeal && !dealId) { showToast('Pick the order this is about', 'error'); return; }
    if ((reason === 'Other' || topic.id === 'feedback' || topic.id === 'other') && details.trim().length < 5) {
      showToast('Please describe it in a few words', 'error');
      return;
    }
    setBusy(true);
    try {
      const t = await api.createTicket({
        type: topic.type,
        reason,
        details: details.trim(),
        role,
        ...(topic.needsDeal ? { dealId } : {}),
      });
      await refreshDB();
      showToast(`Request #${shortId(t.id)} sent. We'll reply here and notify you.`, 'success', 4500);
      onCreated(t.id);
    } catch (err) {
      showToast(err.message || 'Could not send your request', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!topic) {
    return (
      <div>
        <p style={{ fontSize: '13px', color: 'var(--muted)', margin: '0 0 12px' }}>What do you need help with?</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '8px' }}>
          {TOPICS.map((t) => (
            <button key={t.id} type="button" className="chip" onClick={() => pickTopic(t)}
              style={{ justifyContent: 'flex-start', padding: '14px 12px', height: 'auto', borderRadius: 'var(--r)', textAlign: 'left' }}>
              <span style={{ fontSize: '18px', marginRight: '8px' }}>{t.icon}</span>{t.label}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-outline btn-block" style={{ marginTop: '16px' }} onClick={onBack}>← My requests</button>
      </div>
    );
  }

  return (
    <form onSubmit={submit}>
      <button type="button" className="link-btn" style={{ marginBottom: '10px' }} onClick={() => (presetDeal ? onBack() : setTopicId(null))}>
        ← {presetDeal ? 'Back' : 'Change topic'}
      </button>
      <h3 style={{ fontSize: '16px', fontWeight: 800, margin: '0 0 12px' }}>{topic.icon} {topic.label}</h3>

      {topic.needsDeal && (
        <div className="field" style={{ marginBottom: '12px' }}>
          <label className="lbl">Which order?</label>
          {myDeals.length ? (
            <select className="select" value={dealId} onChange={(e) => setDealId(e.target.value)}>
              {myDeals.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} · {d.qty} {d.unit} · {inr(d.amount)} · {fmtDate(d.createdAt)} ({d.status})
                </option>
              ))}
            </select>
          ) : (
            <div className="banner">You have no orders yet. Choose another topic.</div>
          )}
        </div>
      )}

      <div className="lbl" style={{ marginBottom: '6px' }}>What happened?</div>
      <div className="chips wrap" style={{ marginBottom: '12px' }}>
        {topic.reasons.map((r) => (
          <button key={r} type="button" className={`chip ${reason === r ? 'active' : ''}`} onClick={() => setReason(r)}>{r}</button>
        ))}
      </div>

      <div className="field" style={{ marginBottom: '14px' }}>
        <label className="lbl">Details {reason === 'Other' || topic.type === 'other' ? '' : '(optional)'}</label>
        <textarea className="textarea" rows={4} maxLength={2000} value={details} onChange={(e) => setDetails(e.target.value)}
          placeholder={topic.id === 'feedback' ? 'Tell us what would make Verdant Vision better…' : 'When did it happen, what did you expect, what went wrong…'} />
      </div>

      <button type="submit" className="btn btn-primary btn-block" disabled={busy || (topic.needsDeal && !myDeals.length)}>
        {busy ? 'Sending…' : topic.id === 'feedback' ? 'Send feedback' : 'Send to support'}
      </button>
      <small style={{ display: 'block', color: 'var(--muted)', fontSize: '11.5px', marginTop: '8px', textAlign: 'center' }}>
        We usually reply within 24 hours. You'll get a notification when we do.
      </small>
    </form>
  );
}

/* ---------------- One request ---------------- */
function Thread({ ticket, onBack }) {
  const { db, refreshDB } = useDB();
  const { showToast, openSheet } = useUI();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const deal = ticket.dealId ? (db.deals || []).find((d) => d.id === ticket.dealId) : null;
  // Oldest first, like a chat. The opening message is the request itself.
  const messages = [...(ticket.notes || [])].sort((a, b) => a.at - b.at);
  const closed = ticket.status === 'resolved' || ticket.status === 'closed';

  const send = async (e) => {
    e.preventDefault();
    if (text.trim().length < 2) return;
    setBusy(true);
    try {
      await api.replyTicket(ticket.id, text.trim());
      setText('');
      await refreshDB();
      showToast(closed ? 'Request reopened — support will take another look' : 'Reply sent', 'success');
    } catch (err) {
      showToast(err.message || 'Could not send', 'error');
    } finally {
      setBusy(false);
    }
  };

  const bubble = (who, body, at, mine) => (
    <div className={`qc-2d-msg ${mine ? 'me' : ''}`} style={{ maxWidth: '88%' }}>
      <strong>{who}</strong>
      <span style={{ whiteSpace: 'pre-wrap' }}>{body}</span>
      <small>{ago(at)}</small>
    </div>
  );

  return (
    <div>
      <button type="button" className="link-btn" style={{ marginBottom: '10px' }} onClick={onBack}>← My requests</button>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '6px' }}>
        <div>
          <div style={{ fontSize: '16px', fontWeight: 800 }}>{ticket.reason}</div>
          <div style={{ fontSize: '12px', color: 'var(--muted)' }}>Request #{shortId(ticket.id)} · opened {fmtDate(ticket.at)}</div>
        </div>
        <StatusBadge status={ticket.status} />
      </div>
      <div style={{ fontSize: '12.5px', color: 'var(--muted)', marginBottom: '12px' }}>{(STATUS[ticket.status] || STATUS.open).hint}</div>

      {deal && (
        <button type="button" className="banner" onClick={() => openSheet('DEAL_DETAIL', { deal })}
          style={{ width: '100%', textAlign: 'left', marginBottom: '12px', cursor: 'pointer' }}>
          🧺 About order: <strong>{deal.name}</strong> · {deal.qty} {deal.unit} · {inr(deal.amount)} →
        </button>
      )}

      <div className="qc-2d-chat" style={{ marginBottom: '12px' }}>
        {bubble('You', ticket.details || ticket.reason, ticket.at, true)}
        {messages.map((m) => (
          <React.Fragment key={m.id}>{bubble(m.kind === 'customer' ? 'You' : 'Verdant Vision Support', m.text, m.at, m.kind === 'customer')}</React.Fragment>
        ))}
        {!messages.some((m) => m.kind === 'reply') && !closed && (
          <div className="qc-2d-chat-empty">Waiting for our team. You'll be notified when they reply.</div>
        )}
      </div>

      {ticket.resolution && (
        <div className="banner banner-ok" style={{ marginBottom: '12px' }}>
          <strong>Resolution:</strong> {ticket.resolution}
          {ticket.refund > 0 && <div style={{ marginTop: '4px' }}>💰 {inr(ticket.refund)} credited to your buyer wallet.</div>}
        </div>
      )}

      <form onSubmit={send} className="qc-2d-chat-form">
        <input type="text" className="input qc-2d-input" maxLength={2000} value={text} onChange={(e) => setText(e.target.value)}
          placeholder={closed ? 'Still a problem? Reply to reopen…' : 'Write a reply…'} />
        <button type="submit" className="qc-2d-sm-btn primary" style={{ height: '42px', padding: '0 14px' }} disabled={busy || text.trim().length < 2}>
          {closed ? 'Reopen' : 'Send →'}
        </button>
      </form>
    </div>
  );
}

/* ---------------- Sheet ---------------- */
export default function Support({ dealId = null, ticketId = null, appeal = false }) {
  const { db } = useDB();
  const me = useMe();
  const { closeSheet, openSheet } = useUI();
  const [view, setView] = useState(dealId || appeal ? 'new' : ticketId ? `t:${ticketId}` : 'list');
  // Suspended accounts are signed in but have no `me` in the app data; they may still contact support.
  const canContact = !!me || !!db.suspended;

  const tickets = db.tickets || [];
  const open = view.startsWith('t:') ? tickets.find((t) => t.id === view.slice(2)) : null;

  let body;
  if (!canContact) {
    body = (
      <div className="empty">
        <div className="empty-title">Sign in to contact support</div>
        <div className="empty-sub">We need to know who you are to look into orders and payments.</div>
        <button type="button" className="btn btn-primary" style={{ marginTop: '12px' }} onClick={() => openSheet('LOGIN')}>Sign in</button>
      </div>
    );
  } else if (view === 'new') {
    body = <NewRequest dealId={dealId} appeal={appeal} onCreated={(id) => setView(`t:${id}`)} onBack={() => (dealId || appeal ? closeSheet() : setView('list'))} />;
  } else if (open) {
    body = <Thread ticket={open} onBack={() => setView('list')} />;
  } else {
    body = (
      <div>
        <button type="button" className="btn btn-primary btn-block" style={{ marginBottom: '14px' }} onClick={() => setView('new')}>
          + New request · complaint or feedback
        </button>
        {tickets.length === 0 ? (
          <div className="empty">
            <div className="empty-title">No requests yet</div>
            <div className="empty-sub">Problems with an order, a listing, your wallet — or an idea for us. We reply here.</div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {tickets.map((t) => {
              const last = [...(t.notes || [])].sort((a, b) => b.at - a.at)[0];
              return (
                <button key={t.id} type="button" className={`notif ${t.status === 'waiting' ? 'unread' : ''}`}
                  onClick={() => setView(`t:${t.id}`)} style={{ textAlign: 'left', width: '100%', cursor: 'pointer', background: 'none' }}>
                  <div style={{ flex: 1 }}>
                    <div className="notif-title" style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                      <span>{t.reason}</span><StatusBadge status={t.status} />
                    </div>
                    <div className="notif-body">
                      {last ? `${last.kind === 'customer' ? 'You' : 'Support'}: ${last.text}` : t.details || 'Waiting for our team'}
                    </div>
                    <div className="notif-when">#{shortId(t.id)} · {ago(last?.at || t.at)}</div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
        <button type="button" className="link-btn" style={{ marginTop: '14px' }} onClick={() => openSheet('HELP_FAQ')}>Read the FAQs →</button>
      </div>
    );
  }

  return (
    <div className="sheet wide">
      <div className="sheet-grip" />
      <div className="sheet-head">
        <h2>Help & Support</h2>
        <button type="button" className="close-btn" onClick={closeSheet} aria-label="Close">✕</button>
      </div>
      <div className="sheet-body">{body}</div>
    </div>
  );
}
