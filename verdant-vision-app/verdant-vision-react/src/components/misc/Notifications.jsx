import React from 'react';
import { useDB, useMe } from '../../context/DBContext';
import { useUI } from '../../context/UIContext';
import { ago } from '../../data/store';
import { api } from '../../api/client';
import { BellIcon, SproutIcon } from '../common/Icons';

export default function Notifications() {
  const { db, setDB, refreshDB } = useDB();
  const me = useMe();
  const { closeSheet } = useUI();

  const notifications = db.notifications || [
    { id: 'n1', title: 'Welcome to Verdant Vision!', body: 'Discover freshly harvested organic vegetables from rooftop gardens across Chennai.', read: true, at: Date.now() - 3600e3 },
    { id: 'n2', title: 'Terrace Weather Alert', body: 'Afternoon coastal sun expected in Adyar. Keep shade nets ready.', read: false, at: Date.now() - 7200e3 },
  ];

  const handleMarkAllRead = async () => {
    const updated = notifications.map((n) => ({ ...n, read: true }));
    setDB({ ...db, notifications: updated });
    if (me) {
      try {
        await api.markNotificationsRead();
        await refreshDB();
      } catch { /* ignore */ }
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
        {notifications.length > 0 && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '8px' }}>
            <button type="button" className="link-btn" onClick={handleMarkAllRead}>
              Mark all as read
            </button>
          </div>
        )}

        {notifications.length === 0 ? (
          <div className="empty">
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '12px' }}>
              <BellIcon size={40} color="#94A3B8" />
            </div>
            <div className="empty-title">All Caught Up</div>
            <div className="empty-sub">No new notifications or alerts at this time.</div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {notifications.map((n) => (
              <div key={n.id} className={`notif ${!n.read ? 'unread' : ''}`}>
                <div className="n-ic">
                  <SproutIcon size={20} color="#26A541" />
                </div>
                <div style={{ flex: 1 }}>
                  <div className="notif-title">{n.title}</div>
                  <div className="notif-body">{n.body}</div>
                  <div className="notif-when">{ago(n.at)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
