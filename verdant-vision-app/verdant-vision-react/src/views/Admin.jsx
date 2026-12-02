import React, { useState } from 'react';
import { useDB } from '../context/DBContext';
import { useUI } from '../context/UIContext';
import { inr } from '../data/store';
import { CFG } from '../data/constants';
import { api } from '../api/client';
import SketchDraw from '../components/common/SketchDraw';
import {
  ChartBarIcon,
  UsersIcon,
  PackageIcon,
  SettingsIcon,
  BellIcon,
  ProduceGraphic,
} from '../components/common/Icons';

export default function Admin() {
  const { db, refreshDB } = useDB();
  const { showToast } = useUI();

  const [tab, setTab] = useState('kpis'); // 'kpis' | 'users' | 'deals' | 'settings'
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastBody, setBroadcastBody] = useState('');

  // Settings state
  const [settings, setSettings] = useState(db.settings || { ...CFG });

  // System KPIs
  const totalUsers = db.users.length;
  const liveListings = db.products.filter((p) => p.status === 'live').length;
  const totalDeals = db.deals.length;
  const totalCommission = db.deals
    .filter((d) => d.status === 'received')
    .reduce((sum, d) => sum + (d.commission || 0), 0);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      await api.updateSettings(settings);
      await refreshDB();
      showToast('Platform parameters updated successfully!', 'success');
    } catch (err) {
      showToast(err.message || 'Could not update settings', 'error');
    }
  };

  const handleBroadcast = async (e) => {
    e.preventDefault();
    if (!broadcastTitle.trim() || !broadcastBody.trim()) return;
    try {
      await api.sendBroadcast(broadcastTitle.trim(), broadcastBody.trim());
      setBroadcastTitle('');
      setBroadcastBody('');
      await refreshDB();
      showToast('Broadcast notification sent to all users!', 'success');
    } catch (err) {
      showToast(err.message || 'Could not send broadcast', 'error');
    }
  };

  return (
    <div className="view-enter qc-2d-page">
      {/* 2D Outlined Editorial Header with Drawn Shield */}
      <header className="qc-2d-hero-bar">
        <div className="qc-2d-hero-copy">
          <span className="qc-profile-kicker">01 // SYSTEM CONSOLE</span>
          <h1 className="qc-rev-title">Admin Console</h1>
          <p className="qc-2d-hero-sub">
            Platform parameters, moderation & live ledger analytics.
          </p>
        </div>
        <div className="qc-2d-hero-right">
          <div className="qc-2d-sketch-box">
            <SketchDraw variant="shield" size={40} />
          </div>
          <a href="#/profile" className="qc-2d-sm-btn">
            ← Back
          </a>
        </div>
      </header>

      {/* 2D Outlined Filter Tabs */}
      <div className="qc-2d-chips" style={{ marginBottom: '14px' }}>
        <button
          type="button"
          className={`qc-2d-chip ${tab === 'kpis' ? 'active' : ''}`}
          onClick={() => setTab('kpis')}
        >
          <ChartBarIcon size={13} color="currentColor" /> KPIs
        </button>
        <button
          type="button"
          className={`qc-2d-chip ${tab === 'users' ? 'active' : ''}`}
          onClick={() => setTab('users')}
        >
          <UsersIcon size={13} color="currentColor" /> Users ({totalUsers})
        </button>
        <button
          type="button"
          className={`qc-2d-chip ${tab === 'deals' ? 'active' : ''}`}
          onClick={() => setTab('deals')}
        >
          <PackageIcon size={13} color="currentColor" /> Deals ({totalDeals})
        </button>
        <button
          type="button"
          className={`qc-2d-chip ${tab === 'settings' ? 'active' : ''}`}
          onClick={() => setTab('settings')}
        >
          <SettingsIcon size={13} color="currentColor" /> Rules
        </button>
      </div>

      {/* Tab 1: KPIs */}
      {tab === 'kpis' && (
        <div>
          <section className="qc-rev-kpi-ledger" style={{ marginBottom: '14px' }}>
            <div className="qc-rev-kpi-cell">
              <span className="qc-rev-kpi-lbl">TOTAL USERS</span>
              <strong className="qc-rev-kpi-val">{totalUsers}</strong>
            </div>
            <div className="qc-rev-kpi-cell highlight">
              <span className="qc-rev-kpi-lbl">LIVE LISTINGS</span>
              <strong className="qc-rev-kpi-val green">{liveListings}</strong>
            </div>
            <div className="qc-rev-kpi-cell">
              <span className="qc-rev-kpi-lbl">TOTAL DEALS</span>
              <strong className="qc-rev-kpi-val">{totalDeals}</strong>
            </div>
            <div className="qc-rev-kpi-cell highlight">
              <span className="qc-rev-kpi-lbl">COMMISSION EARNED</span>
              <strong className="qc-rev-kpi-val green">{inr(totalCommission)}</strong>
            </div>
          </section>

          {/* Broadcast Announcement */}
          <section className="qc-2d-card">
            <h3 className="qc-rev-panel-title" style={{ display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '10px' }}>
              <BellIcon size={15} color="#15803D" /> Broadcast In-App Alert
            </h3>
            <form onSubmit={handleBroadcast}>
              <div className="field" style={{ marginBottom: '8px' }}>
                <input
                  type="text"
                  className="input qc-2d-input"
                  placeholder="Notification title (e.g. 'Fresh harvest alert in Adyar')..."
                  value={broadcastTitle}
                  onChange={(e) => setBroadcastTitle(e.target.value)}
                  required
                />
              </div>
              <div className="field" style={{ marginBottom: '10px' }}>
                <textarea
                  className="textarea qc-2d-input"
                  rows={2}
                  placeholder="Message body..."
                  value={broadcastBody}
                  onChange={(e) => setBroadcastBody(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className="qc-2d-sm-btn primary">
                Send Announcement →
              </button>
            </form>
          </section>
        </div>
      )}

      {/* Tab 2: Users */}
      {tab === 'users' && (
        <div className="qc-2d-tbl-wrap">
          <table className="qc-2d-tbl">
            <thead>
              <tr>
                <th>User</th>
                <th>Area</th>
                <th>Roles</th>
                <th>Buyer</th>
                <th>Grower</th>
              </tr>
            </thead>
            <tbody>
              {db.users.map((u) => (
                <tr key={u.id}>
                  <td>
                    <strong>{u.name}</strong>
                    <div style={{ fontSize: '11px', color: '#4B6354' }}>+91 {u.mobile}</div>
                  </td>
                  <td>{u.area}</td>
                  <td>
                    <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                      {u.roles.seller && <span className="qc-pbadge solid">Seller</span>}
                      {u.roles.buyer && <span className="qc-pbadge area">Buyer</span>}
                    </div>
                  </td>
                  <td><strong>{inr(u.buyerWallet)}</strong></td>
                  <td><strong>{inr(u.sellerWallet)}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 3: Deals */}
      {tab === 'deals' && (
        <div className="qc-2d-tbl-wrap">
          <table className="qc-2d-tbl">
            <thead>
              <tr>
                <th>ID</th>
                <th>Crop</th>
                <th>Qty</th>
                <th>Amount</th>
                <th>Fee</th>
                <th>Comm</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {db.deals.map((d) => (
                <tr key={d.id}>
                  <td style={{ fontFamily: 'monospace' }}>#{d.id.slice(-5).toUpperCase()}</td>
                  <td>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <ProduceGraphic name={d.name} size={22} />
                      <span>{d.name}</span>
                    </span>
                  </td>
                  <td>{d.qty} {d.unit}</td>
                  <td><strong>{inr(d.amount)}</strong></td>
                  <td>{inr(d.fee || CFG.DEAL_FEE)}</td>
                  <td>{d.commission > 0 ? inr(d.commission) : '—'}</td>
                  <td>
                    <span className="qc-pbadge soft">{d.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 4: SRS Settings */}
      {tab === 'settings' && (
        <section className="qc-2d-card">
          <h3 className="qc-rev-panel-title" style={{ marginBottom: '12px' }}>
            SRS Financial Rules
          </h3>
          <form onSubmit={handleSaveSettings}>
            <div className="field" style={{ marginBottom: '10px' }}>
              <label className="qc-2d-lbl">Buyer Minimum Wallet Balance (₹)</label>
              <input
                type="number"
                className="input qc-2d-input"
                value={settings.BUYER_MIN}
                onChange={(e) => setSettings({ ...settings, BUYER_MIN: Number(e.target.value) })}
              />
            </div>

            <div className="field" style={{ marginBottom: '10px' }}>
              <label className="qc-2d-lbl">Seller Minimum Wallet Balance (₹)</label>
              <input
                type="number"
                className="input qc-2d-input"
                value={settings.SELLER_MIN}
                onChange={(e) => setSettings({ ...settings, SELLER_MIN: Number(e.target.value) })}
              />
            </div>

            <div className="field" style={{ marginBottom: '10px' }}>
              <label className="qc-2d-lbl">Deal Initiation Fee (₹)</label>
              <input
                type="number"
                className="input qc-2d-input"
                value={settings.DEAL_FEE}
                onChange={(e) => setSettings({ ...settings, DEAL_FEE: Number(e.target.value) })}
              />
            </div>

            <div className="field" style={{ marginBottom: '10px' }}>
              <label className="qc-2d-lbl">Cancellation Refund to Buyer (₹)</label>
              <input
                type="number"
                className="input qc-2d-input"
                value={settings.CANCEL_REFUND}
                onChange={(e) => setSettings({ ...settings, CANCEL_REFUND: Number(e.target.value) })}
              />
            </div>

            <div className="field" style={{ marginBottom: '14px' }}>
              <label className="qc-2d-lbl">Platform Commission Rate (0.15 = 15%)</label>
              <input
                type="number"
                step="0.01"
                className="input qc-2d-input"
                value={settings.COMMISSION}
                onChange={(e) => setSettings({ ...settings, COMMISSION: Number(e.target.value) })}
              />
            </div>

            <button type="submit" className="qc-2d-sm-btn primary">
              Save SRS Configuration →
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
