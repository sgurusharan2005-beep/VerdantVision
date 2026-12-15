import React, { useState } from 'react';
import { useDB, useMe } from '../../context/DBContext';
import { useUI } from '../../context/UIContext';
import { ago } from '../../data/store';
import { api } from '../../api/client';
import { enablePush, pushPermission, pushSupported, needsHomeScreenInstall } from '../../realtime/push';
import { BellIcon, SproutIcon } from '../common/Icons';

/* Push opt-in. Browsers only allow the permission prompt from a tap, so it lives here
   (where people look for alerts) instead of popping up on load. */
function PushOptIn() {
  const { showToast } = useUI();
  const [perm, setPerm] = useState(pushPermission());
  const [busy, setBusy] = useState(false);

  if (perm === 'granted') return null;
  const iosInstall = !pushSupported() && needsHomeScreenInstall();
  if (perm === 'unsupported' && !iosInstall) return null;

  const onEnable = async () => {
    setBusy(true);
    try {
      await enablePush();
      setPerm('granted');
      showToast('Alerts are on for this device', 'success');
    } catch (e) {
      setPerm(pushPermission());
      showToast(e.message || 'Could not turn on alerts', 'error', 5000);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="banner" style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px', background: 'var(--vv-green-light)', borderRadius: 'var(--r)', padding: '12px' }}>
      <BellIcon size={22} color="#26A541" />
      <div style={{ flex: 1, fontSize: '13px' }}>
        <strong>Get instant alerts</strong>
        <div style={{ color: 'var(--muted)', fontSize: '12px' }}>
          {iosInstall
            ? 'On iPhone: tap Share → Add to Home Screen, open the app from there, then turn alerts on.'
            : perm === 'denied'
              ? 'Notifications are blocked for this site. Allow them in your browser settings.'
              : 'Deal requests, order updates and messages from Verdant Vision — even when the app is closed.'}
        </div>
      </div>
      {!iosInstall && perm !== 'denied' && (
        <button type="button" className="btn btn-primary" style={{ padding: '8px 14px', fontSize: '13px' }} onClick={onEnable} disabled={busy}>
          {busy ? '…' : 'Turn on'}
        </button>
      )}
    </div>
  );
}

export default function Notifications() {
  const { db, setDB } = useDB();
  const me = useMe();
  const { closeSheet, openSheet, showToast } = useUI();
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const notifications = db.notifications || [];
  const hasRead = notifications.some((n) => n.read);
  const hasUnread = notifications.some((n) => !n.read);

  /* Where a notification leads: its order, or the support inbox. */
  const targetOf = (n) => {
    const dealId = n.link?.deal;
    const deal = dealId && (db.deals || []).find((d) => d.id === dealId);
    if (deal) return { sheet: 'DEAL_DETAIL', props: { deal } };
    if (/^Support ·|report/i.test(n.title || '')) return { sheet: 'SUPPORT', props: {} };
    return null;
  };
  const openTarget = (n) => {
    const t = targetOf(n);
    if (t) openSheet(t.sheet, t.props);
  };

  const handleMarkAllRead = async () => {
    const prev = notifications;
    setDB({ ...db, notifications: notifications.map((n) => ({ ...n, read: true })) });
    if (me) {
      try {
        await api.markNotificationsRead();
      } catch (e) {
        setDB({ ...db, notifications: prev });
        showToast(e.message || 'Could not update notifications', 'error');
      }
    }
  };

  const handleDeleteOne = async (e, id) => {
    e.stopPropagation();
    const prev = notifications;
    setDB({ ...db, notifications: prev.filter((n) => n.id !== id) });
    if (me) {
      try {
        await api.deleteNotification(id);
      } catch (err) {
        setDB({ ...db, notifications: prev });
        showToast(err.message || 'Could not delete notification', 'error');
      }
    }
  };

  const handleClear = async (readOnly = false) => {
    if (!readOnly && hasUnread && !confirmClearAll) {
      setConfirmClearAll(true);
      return;
    }
    setConfirmClearAll(false);
    const prev = notifications;
    setDB({ ...db, notifications: readOnly ? prev.filter((n) => !n.read) : [] });
    if (me) {
      try {
        await api.clearNotifications(readOnly);
        showToast(readOnly ? 'Cleared read notifications' : 'Cleared all notifications', 'info');
      } catch (err) {
        setDB({ ...db, notifications: prev });
        showToast(err.message || 'Could not clear notifications', 'error');
      }
    }
  };

  return (
    <div className="sheet">
      <div className="sheet-grip" />

      <div className="sheet-head">
        <h2>Notifications & Alerts</h2>
        <button type="button" className="close-btn" onClick={closeSheet} aria-label="Close">✕</button>
      </div>

      <div className="sheet-body">
        {me && <PushOptIn />}

        {notifications.length > 0 && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginBottom: '8px', flexWrap: 'wrap' }}>
            {hasUnread && (
              <button type="button" className="link-btn" onClick={handleMarkAllRead}>
                Mark all as read
              </button>
            )}
            {hasRead && (
              <button type="button" className="link-btn" onClick={() => handleClear(true)}>
                Clear read
              </button>
            )}
            <button type="button" className="link-btn" style={{ color: '#DC2626', fontWeight: confirmClearAll ? '700' : undefined }} onClick={() => handleClear(false)}>
              {confirmClearAll ? 'Confirm clear all?' : 'Clear all'}
            </button>
            {confirmClearAll && (
              <button type="button" className="link-btn" onClick={() => setConfirmClearAll(false)}>
                Cancel
              </button>
            )}
          </div>
        )}

        {notifications.length === 0 ? (
          <div className="empty">
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '12px' }}>
              <BellIcon size={40} color="#94A3B8" />
            </div>
            <div className="empty-title">{me ? 'All Caught Up' : 'Sign in to see your alerts'}</div>
            <div className="empty-sub">
              {me ? 'No new notifications or alerts at this time.' : 'Deal updates and messages appear here once you sign in.'}
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`notif ${!n.read ? 'unread' : ''}`}
                role={targetOf(n) ? 'button' : undefined}
                tabIndex={targetOf(n) ? 0 : undefined}
                style={targetOf(n) ? { cursor: 'pointer' } : undefined}
                onClick={() => openTarget(n)}
                onKeyDown={(e) => {
                  if (targetOf(n) && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    openTarget(n);
                  }
                }}
              >
                <div className="n-ic">
                  {n.icon ? <span style={{ fontSize: '18px' }}>{n.icon}</span> : <SproutIcon size={20} color="#26A541" />}
                </div>
                <div style={{ flex: 1 }}>
                  <div className="notif-title">
                    {n.title}
                    {n.fromAdmin && <span className="badge badge-outline" style={{ marginLeft: '6px', fontSize: '10px' }}>Verdant Vision</span>}
                  </div>
                  <div className="notif-body">{n.body}</div>
                  <div className="notif-when">{ago(n.at)}</div>
                </div>
                <button
                  type="button"
                  onClick={(e) => handleDeleteOne(e, n.id)}
                  aria-label="Delete notification"
                  title="Delete notification"
                  style={{
                    alignSelf: 'center',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    minWidth: '36px',
                    minHeight: '36px',
                    border: 'none',
                    background: 'transparent',
                    color: '#94A3B8',
                    cursor: 'pointer',
                    fontSize: '14px',
                    lineHeight: 1,
                    borderRadius: '8px',
                  }}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
