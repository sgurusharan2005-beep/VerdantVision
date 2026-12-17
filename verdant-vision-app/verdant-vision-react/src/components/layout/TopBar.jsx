import React, { useState, useEffect, useRef, useLayoutEffect } from 'react';
import gsap from 'gsap';
import { useDB, useMe, useRole, useSettings } from '../../context/DBContext';
import { useUI } from '../../context/UIContext';
import { inr } from '../../data/store';
import {
  AppLogoIcon,
  SearchIcon,
  BellIcon,
  WalletIcon,
  PinIcon,
  LightningIcon,
  CrossIcon,
  HeartIcon,
} from '../common/Icons';
import TerraceHeaderArt from './TerraceHeaderArt';

const SEARCH_PRODUCE = [
  '"Country Tomato"',
  '"Siru Keerai"',
  '"Fresh Mint"',
  '"Organic Potato"',
  '"Curry Leaves"',
  '"Green Chilli"',
  '"Baby Spinach"',
  '"Fresh Guava"',
  '"Coriander"',
];

export default function TopBar({ currentView, searchQuery, onSearchChange, onOpenSearch, onSearchSubmit }) {
  const { db } = useDB();
  const me = useMe();
  const role = useRole();
  const rules = useSettings();
  const { openSheet } = useUI();

  const [termIdx, setTermIdx] = useState(0);
  const [favCount, setFavCount] = useState(() => {
    try {
      const arr = JSON.parse(localStorage.getItem('vv_favs') || '[]');
      return Array.isArray(arr) ? arr.length : 0;
    } catch {
      return 0;
    }
  });
  const termRef = useRef(null);
  const sheenRef = useRef(null);
  const searchBoxRef = useRef(null);

  useEffect(() => {
    const syncFavCount = () => {
      try {
        const arr = JSON.parse(localStorage.getItem('vv_favs') || '[]');
        setFavCount(Array.isArray(arr) ? arr.length : 0);
      } catch {
        setFavCount(0);
      }
    };
    window.addEventListener('vv-favs-changed', syncFavCount);
    window.addEventListener('storage', syncFavCount);
    return () => {
      window.removeEventListener('vv-favs-changed', syncFavCount);
      window.removeEventListener('storage', syncFavCount);
    };
  }, []);

  const isBuyer = role === 'buyer';
  const showSearch = currentView !== 'profile' && currentView !== 'search';
  const walletBal = me ? (isBuyer ? me.buyerWallet : me.sellerWallet) : 0;
  const minRequired = isBuyer ? rules.BUYER_MIN : rules.SELLER_MIN;
  const isLow = me && walletBal < minRequired;

  const currentArea = me?.area || db?.session?.guestArea || 'Guindy';
  const unreadCount = Array.isArray(db?.notifications)
    ? db.notifications.filter((n) => !n.read).length
    : 0;

  // Watery liquid-glass light sheen gliding continuously across search pill
  useLayoutEffect(() => {
    if (!showSearch || !sheenRef.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        sheenRef.current,
        { xPercent: -130, opacity: 0.4 },
        {
          xPercent: 230,
          opacity: 0.78,
          duration: 3.2,
          repeat: -1,
          repeatDelay: 0.9,
          ease: 'sine.inOut',
        }
      );
    }, searchBoxRef);
    return () => ctx.revert();
  }, [showSearch]);

  // Animated fly-in / pop-up rotating produce name while Search input is empty
  useLayoutEffect(() => {
    if (!showSearch || searchQuery || !termRef.current) return;
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        onComplete: () => {
          setTermIdx((prev) => (prev + 1) % SEARCH_PRODUCE.length);
        },
      });

      tl.fromTo(
        termRef.current,
        { y: 15, scale: 0.84, opacity: 0, filter: 'blur(3px)' },
        {
          y: 0,
          scale: 1,
          opacity: 1,
          filter: 'blur(0px)',
          duration: 0.48,
          ease: 'back.out(1.75)',
        }
      ).to(termRef.current, {
        y: -15,
        scale: 0.9,
        opacity: 0,
        filter: 'blur(2px)',
        duration: 0.3,
        delay: 1.75,
        ease: 'power2.in',
      });
    }, termRef);

    return () => ctx.revert();
  }, [termIdx, showSearch, Boolean(searchQuery)]);

  const handleSearchFocus = () => {
    if (!searchBoxRef.current) return;
    gsap.fromTo(
      searchBoxRef.current,
      { scale: 0.985 },
      { scale: 1, duration: 0.4, ease: 'elastic.out(1.2, 0.55)', clearProps: 'transform' }
    );
  };

  return (
    <header className={`qc-topbar ${showSearch ? '' : 'no-search'}`}>
      {/* Top Header Row: Quick-Commerce 2-Column Balanced Alignment */}
      <div className="qc-header-main">
        {/* Left Column: Brand Logo + Location Selector */}
        <div className="qc-header-left">
          <a href="#/home" className="qc-brand-badge" title="Verdant Vision">
            <AppLogoIcon size={34} />
          </a>

          <div
            className="qc-header-loc"
            onClick={() => openSheet('LOCATION')}
            role="button"
            tabIndex={0}
            title="Change Delivery Location"
          >
            <div className="qc-loc-top-row">
              <span className="qc-loc-brand-title">
                VERDANT<span className="qc-brand-accent">VISION</span>
              </span>
              <span className="qc-loc-eta-pill">
                <LightningIcon size={10} color="#0F172A" />
                <span>15 MINS</span>
              </span>
            </div>
            <div className="qc-loc-addr-row">
              <PinIcon size={12} color="#15803D" />
              <span className="qc-loc-addr-text">{currentArea}, Chennai</span>
              <span className="qc-loc-chevron">▾</span>
            </div>
          </div>
        </div>

        {/* Center Column (Desktop Only): Animated Comical Terrace Garden */}
        <TerraceHeaderArt />

        {/* Right Column: User Actions (Wallet, Role, Notifications) */}
        <div className="qc-header-actions">
          {me && (
            <button
              type="button"
              className={`qc-wallet-btn ${isLow ? 'low' : ''}`}
              onClick={() => openSheet('TOP_UP', { wallet: isBuyer ? 'buyer' : 'seller' })}
              title={`${isBuyer ? 'Buyer' : 'Seller'} Wallet: ${inr(walletBal)}`}
            >
              <WalletIcon size={14} color="#15803D" />
              <span>{inr(walletBal)}</span>
            </button>
          )}

          {me && (
            <span className="qc-role-badge">
              {(role || 'buyer').toUpperCase()}
            </span>
          )}

          <button
            type="button"
            className="qc-wish-btn"
            data-wishlist-target="true"
            onClick={() => openSheet('WISHLIST')}
            title="Saved Wishlist"
            aria-label="Wishlist"
          >
            <HeartIcon
              size={17}
              filled={favCount > 0}
              color={favCount > 0 ? '#16A34A' : '#475569'}
            />
            {favCount > 0 && (
              <span className="qc-wish-badge">
                {favCount > 9 ? '9+' : favCount}
              </span>
            )}
          </button>

          <button
            type="button"
            className="qc-notif-btn"
            onClick={() => openSheet('NOTIFICATIONS')}
            title="Notifications"
            aria-label="Notifications"
          >
            <BellIcon size={18} color="#475569" />
            {unreadCount > 0 && (
              <span className="qc-dot-badge">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Quick-Commerce Liquid-Glass Pill Search Bar (Hidden on Profile & Search subpage) */}
      {showSearch && (
        <div className="qc-search-row">
          <div
            className="qc-search-box"
            ref={searchBoxRef}
            onClick={() => {
              haptic('tap');
              if (onOpenSearch) onOpenSearch();
            }}
          >
            <span className="qc-search-water-sheen" ref={sheenRef} aria-hidden="true" />
            <div className="qc-search-icon-badge">
              <SearchIcon size={16} color="#15803D" />
            </div>
            <div className="qc-search-input-wrap">
              <input
                id="search-input-main"
                type="text"
                readOnly
                className="qc-search-input"
                aria-label="Search fresh terrace produce"
                value={searchQuery}
                onFocus={() => {
                  handleSearchFocus();
                  if (onOpenSearch) onOpenSearch();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && onSearchSubmit) onSearchSubmit();
                }}
              />
              {!searchQuery && (
                <div className="qc-search-placeholder" aria-hidden="true">
                  <span className="qc-search-static">Search for</span>
                  <span className="qc-search-term-slot">
                    <span className="qc-search-dynamic" ref={termRef}>
                      {SEARCH_PRODUCE[termIdx]}
                    </span>
                  </span>
                </div>
              )}
            </div>
            {searchQuery && (
              <button
                type="button"
                className="qc-search-clear"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
              >
                <CrossIcon size={12} color="#0F291A" />
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
