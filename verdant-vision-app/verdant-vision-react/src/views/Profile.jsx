import React, { useState } from 'react';
import { useDB, useMe, useRole } from '../context/DBContext';
import { useUI } from '../context/UIContext';
import { inr, initials } from '../data/store';
import { isHapticsEnabled, setHapticsEnabled, getHapticTier } from '../utils/haptics';
import {
  PinIcon,
  SwitchIcon,
  BellIcon,
  BookOpenIcon,
  HelpCircleIcon,
  MessageCircleIcon,
  LogoutIcon,
  SproutIcon,
  LightningIcon,
} from '../components/common/Icons';

export default function Profile() {
  const { db, setSession, signOut, backendStatus } = useDB();
  const me = useMe();
  const role = useRole();
  const tickets = db?.tickets || [];
  const needsReply = tickets.filter((t) => t.status === 'waiting').length;
  const openRequests = tickets.filter((t) => !['resolved', 'closed'].includes(t.status)).length;
  const { openSheet, showToast } = useUI();
  const [hapticsOn, setHapticsOn] = useState(isHapticsEnabled);
  const hapticTier = getHapticTier();

  const handleToggleHaptics = () => {
    const next = !hapticsOn;
    setHapticsOn(next);
    setHapticsEnabled(next);
    showToast(next ? 'Haptic feedback turned on' : 'Haptic feedback turned off', 'info');
  };

  const handleLogout = async () => {
    await signOut();
    showToast('Signed out of Verdant Vision', 'info');
  };

  const handleResetData = async () => {
    if (!window.confirm('Clear cached browser state and reload fresh data from the server?')) return;
    localStorage.removeItem('verdant_vision_v1');
    await signOut(); // also stops this account's pushes on this device
    showToast('Local session & cache cleared', 'info');
  };

  const handleToggleRole = () => {
    if (!me) return;
    const nextRole = role === 'buyer' ? 'seller' : 'buyer';
    if (!me.roles[nextRole]) {
      openSheet('REGISTER', { initialRole: nextRole });
      return;
    }
    setSession({ role: nextRole });
    showToast(`Switched active profile to ${nextRole.toUpperCase()}`, 'success');
  };

  return (
    <div className="view-enter qc-profile-page">
      {/* Retro-Modern Editorial Header */}
      <header className="qc-profile-header-bar">
        <span className="qc-profile-kicker">01 // ACCOUNT LEDGER</span>
        <h1 className="qc-profile-title">Member Profile</h1>
      </header>

      {/* Member Card or Guest Card */}
      {me ? (
        <section className="qc-profile-card">
          <div className="qc-profile-top">
            <div className="qc-profile-avatar">
              {initials(me.name)}
            </div>
            <div className="qc-profile-meta">
              <h2 className="qc-profile-name">{me.name}</h2>
              <div className="qc-profile-contact">
                +91 {me.mobile} • {me.email}
              </div>
              <div className="qc-profile-badges">
                <span className="qc-pbadge area">
                  <PinIcon size={10} color="#15803D" />
                  <span>{me.area}</span>
                </span>
                {me.roles.buyer && (
                  <span className={`qc-pbadge ${role === 'buyer' ? 'solid' : 'soft'}`}>
                    Buyer
                  </span>
                )}
                {me.roles.seller && (
                  <span className={`qc-pbadge ${role === 'seller' ? 'solid' : 'soft'}`}>
                    Grower
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="qc-profile-divider" />

          <button
            type="button"
            className="qc-profile-switch-btn"
            onClick={handleToggleRole}
          >
            <span className="qc-switch-btn-inner">
              <SwitchIcon size={14} color="currentColor" />
              <span>Switch to {role === 'buyer' ? 'Seller Hub' : 'Buyer View'}</span>
            </span>
            <span aria-hidden="true">→</span>
          </button>
        </section>
      ) : (
        <section className="qc-profile-card guest">
          <div className="qc-profile-guest-icon">
            <SproutIcon size={28} color="#15803D" />
          </div>
          <h2 className="qc-profile-name" style={{ textAlign: 'center' }}>
            Verdant Member Access
          </h2>
          <p className="qc-profile-guest-desc">
            Hyperlocal terrace gardens in Chennai. Sign in to reserve organic harvest or sell yours.
          </p>
          <div className="qc-profile-guest-actions">
            <button
              type="button"
              className="qc-profile-btn-primary"
              onClick={() => openSheet('REGISTER')}
            >
              Create Account
            </button>
            <button
              type="button"
              className="qc-profile-btn-secondary"
              onClick={() => openSheet('LOGIN')}
            >
              Log In
            </button>
          </div>
        </section>
      )}

      {/* Split Editorial Wallet Ledger */}
      {me && (
        <section className="qc-wallet-ledger" aria-label="Wallets Overview">
          <div className="qc-wallet-cell">
            <span className="qc-wallet-label">01 / BUYER WALLET</span>
            <div className="qc-wallet-amt">{inr(me.buyerWallet)}</div>
            {/* A wallet can only be topped up once that role is on (the server refuses otherwise). */}
            <button
              type="button"
              className="qc-wallet-action"
              onClick={() => (me.roles?.buyer ? openSheet('TOP_UP', { wallet: 'buyer' }) : openSheet('REGISTER', { initialRole: 'buyer' }))}
            >
              {me.roles?.buyer ? '+ Add Funds' : 'Start buying →'}
            </button>
          </div>

          <div className="qc-wallet-cell">
            <span className="qc-wallet-label">02 / GROWER WALLET</span>
            <div className="qc-wallet-amt">{inr(me.sellerWallet)}</div>
            <button
              type="button"
              className="qc-wallet-action"
              onClick={() => (me.roles?.seller ? openSheet('TOP_UP', { wallet: 'seller' }) : openSheet('REGISTER', { initialRole: 'seller' }))}
            >
              {me.roles?.seller ? '+ Top Up' : 'Start selling →'}
            </button>
          </div>
        </section>
      )}

      {/* Architectural Settings Menu */}
      <div className="qc-profile-section-lbl">02 // PREFERENCES & TOOLS</div>
      <nav className="qc-profile-menu" aria-label="Account Settings">
        <button
          type="button"
          className="qc-pmenu-item"
          onClick={() => openSheet('LOCATION')}
        >
          <div className="qc-pmenu-ic"><PinIcon size={16} color="#15803D" /></div>
          <div className="qc-pmenu-text">
            <strong>Change Neighbourhood</strong>
            <small>{me ? me.area : db.session.guestArea || 'Guindy'}, Chennai</small>
          </div>
          <span className="qc-pmenu-arrow">→</span>
        </button>

        <button
          type="button"
          className="qc-pmenu-item"
          onClick={handleToggleHaptics}
          role="switch"
          aria-checked={hapticsOn}
        >
          <div className="qc-pmenu-ic"><LightningIcon size={16} color="#15803D" /></div>
          <div className="qc-pmenu-text">
            <strong>Haptic Feedback</strong>
            <small>
              {hapticsOn
                ? hapticTier === 'premium'
                  ? 'On • Crisp linear-actuator taps'
                  : hapticTier === 'ios-switch'
                    ? 'On • iOS Taptic feedback'
                    : 'On • Tactile touch vibration'
                : 'Off • No touch vibration'}
            </small>
          </div>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              width: '40px',
              height: '22px',
              padding: '2px',
              borderRadius: '999px',
              background: hapticsOn ? '#16A34A' : '#CBD5E1',
              transition: 'background-color 0.2s ease',
              flexShrink: 0,
            }}
          >
            <span
              style={{
                width: '18px',
                height: '18px',
                borderRadius: '50%',
                background: '#FFFFFF',
                boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
                transform: hapticsOn ? 'translateX(18px)' : 'translateX(0)',
                transition: 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            />
          </span>
        </button>

        <button
          type="button"
          className="qc-pmenu-item"
          onClick={() => openSheet('NOTIFICATIONS')}
        >
          <div className="qc-pmenu-ic"><BellIcon size={16} color="#15803D" /></div>
          <div className="qc-pmenu-text">
            <strong>Notifications & Alerts</strong>
            <small>Pickup requests, approvals & balance updates</small>
          </div>
          <span className="qc-pmenu-arrow">→</span>
        </button>

        <button
          type="button"
          className="qc-pmenu-item"
          onClick={() => openSheet('HOW_IT_WORKS')}
        >
          <div className="qc-pmenu-ic"><BookOpenIcon size={16} color="#15803D" /></div>
          <div className="qc-pmenu-text">
            <strong>How Verdant Vision Works</strong>
            <small>₹2 deal reservation, pickup & 4h guarantee</small>
          </div>
          <span className="qc-pmenu-arrow">→</span>
        </button>

        <button
          type="button"
          className="qc-pmenu-item"
          onClick={() => openSheet('HELP_FAQ')}
        >
          <div className="qc-pmenu-ic"><HelpCircleIcon size={16} color="#15803D" /></div>
          <div className="qc-pmenu-text">
            <strong>Help & FAQs</strong>
            <small>Terrace growing, purity checks & payouts</small>
          </div>
          <span className="qc-pmenu-arrow">→</span>
        </button>

        <button
          type="button"
          className="qc-pmenu-item"
          onClick={() => openSheet('SUPPORT')}
        >
          <div className="qc-pmenu-ic"><MessageCircleIcon size={16} color="#15803D" /></div>
          <div className="qc-pmenu-text">
            <strong>Help & Support</strong>
            <small>
              {needsReply
                ? `${needsReply} request${needsReply > 1 ? 's' : ''} waiting for your reply`
                : openRequests
                  ? `${openRequests} open request${openRequests > 1 ? 's' : ''}`
                  : 'Complaints, order problems & feedback'}
            </small>
          </div>
          {needsReply > 0 && <span className="badge badge-gold" style={{ marginRight: '6px' }}>{needsReply}</span>}
          <span className="qc-pmenu-arrow">→</span>
        </button>

        <button
          type="button"
          className="qc-pmenu-item"
          onClick={handleResetData}
        >
          <div className="qc-pmenu-ic"><SwitchIcon size={16} color="#15803D" /></div>
          <div className="qc-pmenu-text">
            <strong>Reset Local Session</strong>
            <small>Clear cached browser data and refresh</small>
          </div>
          <span className="qc-pmenu-arrow">→</span>
        </button>

        {me && (
          <button
            type="button"
            className="qc-pmenu-item danger"
            onClick={handleLogout}
          >
            <div className="qc-pmenu-ic danger"><LogoutIcon size={16} color="#0F291A" /></div>
            <div className="qc-pmenu-text">
              <strong>Sign Out</strong>
              <small>Switch to another neighbour account</small>
            </div>
            <span className="qc-pmenu-arrow">→</span>
          </button>
        )}
      </nav>

      <div className="qc-profile-foot">
        VERDANT VISION • HYPERLOCAL CHENNAI TERRACES • {backendStatus === 'connected' ? 'API LIVE' : backendStatus === 'connecting' ? 'CONNECTING…' : 'OFFLINE CACHE'}
      </div>
    </div>
  );
}
