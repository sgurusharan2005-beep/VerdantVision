import React, { useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';
import { useDB, useMe, useRole, useCart } from '../../context/DBContext';
import { useUI } from '../../context/UIContext';
import { haptic } from '../../utils/haptics';
import {
  HomeIcon,
  CartIcon,
  RevenueIcon,
  SwitchIcon,
  ProfileIcon,
} from '../common/Icons';

export default function BottomNav({ currentView, isSwitching = false, onSwitchRole }) {
  const { db } = useDB();
  const me = useMe();
  const role = useRole();
  const cart = useCart();
  const { sheet } = useUI();

  const dockRef = useRef(null);
  const liquidRef = useRef(null);
  const tabRefs = useRef({});
  const prevPosRef = useRef(null);
  const prevViewRef = useRef(currentView);

  const isBuyer = role === 'buyer';
  const cartCount = cart.length;

  const pendingRequests = me && !isBuyer && Array.isArray(db?.deals)
    ? db.deals.filter((d) => d.sellerId === me.id && d.status === 'pending').length
    : 0;

  const activeKey = isSwitching
    ? 'switch'
    : currentView === 'home' || currentView === 'cart' || currentView === 'revenue' || currentView === 'profile'
      ? currentView
      : null;

  useLayoutEffect(() => {
    if (sheet || !liquidRef.current || !dockRef.current) return;

    const pillEl = liquidRef.current;
    const targetEl = activeKey ? tabRefs.current[activeKey] : null;

    if (!targetEl) {
      gsap.to(pillEl, { opacity: 0, scale: 0.75, duration: 0.2, ease: 'power2.out' });
      prevPosRef.current = null;
      prevViewRef.current = currentView;
      return;
    }

    const updatePosition = (animate) => {
      if (!targetEl || !pillEl) return;
      const targetX = targetEl.offsetLeft;
      const targetW = targetEl.offsetWidth;
      const prev = prevPosRef.current;

      gsap.killTweensOf(pillEl);

      if (!animate || !prev) {
        gsap.set(pillEl, {
          x: targetX,
          width: targetW,
          opacity: 1,
          scaleX: 1,
          scaleY: 1,
          borderRadius: '9999px',
        });
      } else {
        const dx = Math.abs(targetX - prev.x);
        const stretchX = 1 + Math.min(0.42, dx / 170);
        const squishY = Math.max(0.76, 1 - Math.min(0.24, dx / 420));

        const tl = gsap.timeline();
        // Phase 1: Water droplet stretches & glides smoothly across tabs
        tl.to(pillEl, {
          x: targetX,
          width: targetW,
          opacity: 1,
          scaleX: stretchX,
          scaleY: squishY,
          duration: 0.24,
          ease: 'power2.inOut',
        })
        // Phase 2: Watery elastic settle & ripple wobble
        .to(pillEl, {
          scaleX: 1,
          scaleY: 1,
          duration: 0.56,
          ease: 'elastic.out(1.05, 0.45)',
        }, '-=0.05');

        // Active icon watery float pop
        const iconEl = targetEl.querySelector('.qc-dock-icon');
        if (iconEl) {
          gsap.fromTo(
            iconEl,
            { y: 3, scale: 0.85 },
            { y: -1, scale: 1.12, duration: 0.48, ease: 'elastic.out(1.2, 0.45)', clearProps: 'transform' }
          );
        }
      }

      prevPosRef.current = { x: targetX, w: targetW };
      prevViewRef.current = activeKey;
    };

    const viewChanged = prevViewRef.current !== activeKey;
    updatePosition(viewChanged && Boolean(prevPosRef.current));

    const onResize = () => updatePosition(false);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [activeKey, currentView, role, sheet]);

  // If a modal bottom sheet is open, hide the floating dock so it never overlays or blocks sheet actions
  if (sheet) return null;

  return (
    <nav className="qc-floating-dock" aria-label="Main Navigation">
      <div className="qc-dock-pill" ref={dockRef}>
        {/* Watery GSAP Travelling Indicator Pill */}
        <div className="qc-dock-liquid-pill" ref={liquidRef} aria-hidden="true" />

        <a
          href="#/home"
          ref={(el) => { tabRefs.current.home = el; }}
          className={`qc-dock-tab ${currentView === 'home' ? 'active' : ''}`}
          onClick={() => haptic('selection')}
        >
          <div className="qc-dock-icon">
            <HomeIcon
              size={20}
              color={currentView === 'home' ? '#0F172A' : '#475569'}
              fill={currentView === 'home' ? '#16A34A' : 'none'}
            />
          </div>
          <span className="qc-dock-label">Home</span>
        </a>

        {isBuyer ? (
          <a
            href="#/cart"
            ref={(el) => { tabRefs.current.cart = el; }}
            className={`qc-dock-tab ${currentView === 'cart' ? 'active' : ''}`}
            onClick={() => haptic('selection')}
          >
            <div className="qc-dock-icon" data-cart-target="true">
              <CartIcon
                size={20}
                color={currentView === 'cart' ? '#0F172A' : '#475569'}
                fill={currentView === 'cart' ? '#16A34A' : 'none'}
              />
              {cartCount > 0 && <span className="qc-dock-badge">{cartCount}</span>}
            </div>
            <span className="qc-dock-label">Cart</span>
          </a>
        ) : (
          <a
            href="#/revenue"
            ref={(el) => { tabRefs.current.revenue = el; }}
            className={`qc-dock-tab ${currentView === 'revenue' ? 'active' : ''}`}
            onClick={() => haptic('selection')}
          >
            <div className="qc-dock-icon">
              <RevenueIcon
                size={20}
                color={currentView === 'revenue' ? '#15803D' : '#475569'}
              />
              {pendingRequests > 0 && <span className="qc-dock-badge">{pendingRequests}</span>}
            </div>
            <span className="qc-dock-label">Sales</span>
          </a>
        )}

        <button
          type="button"
          ref={(el) => { tabRefs.current.switch = el; }}
          className={`qc-dock-tab qc-dock-switch ${isSwitching ? 'active' : ''}`}
          onClick={(e) => {
            haptic('liquid');
            const iconEl = e.currentTarget.querySelector('.qc-dock-icon');
            if (iconEl) {
              gsap.fromTo(
                iconEl,
                { rotation: 0, scale: 0.9 },
                { rotation: 180, scale: 1.1, duration: 0.4, ease: 'back.out(1.7)', clearProps: 'transform' }
              );
            }
            onSwitchRole();
          }}
          title={`Switch to ${isBuyer ? 'Seller Hub' : 'Buyer View'}`}
        >
          <div className="qc-dock-icon">
            <SwitchIcon size={20} color={isSwitching ? '#15803D' : '#475569'} />
          </div>
          <span className="qc-dock-label">{isBuyer ? 'Sell' : 'Buy'}</span>
        </button>

        <a
          href="#/profile"
          ref={(el) => { tabRefs.current.profile = el; }}
          className={`qc-dock-tab ${currentView === 'profile' ? 'active' : ''}`}
          onClick={() => haptic('selection')}
        >
          <div className="qc-dock-icon">
            <ProfileIcon
              size={20}
              color={currentView === 'profile' ? '#0F172A' : '#475569'}
              fill={currentView === 'profile' ? '#16A34A' : 'none'}
            />
          </div>
          <span className="qc-dock-label">Profile</span>
        </a>
      </div>
    </nav>
  );
}
