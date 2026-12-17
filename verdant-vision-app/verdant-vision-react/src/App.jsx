import React, { useState, useEffect, lazy, Suspense } from 'react';
import { useDB, useMe, useRole } from './context/DBContext';
import { useUI } from './context/UIContext';

import TopBar from './components/layout/TopBar';
import BottomNav from './components/layout/BottomNav';
import Sheet from './components/layout/Sheet';
import Toast from './components/layout/Toast';
import OtpIsland from './components/layout/OtpIsland';
import LaunchLoader from './components/layout/LaunchLoader';
import SwitchWorkspaceOverlay from './components/layout/SwitchWorkspaceOverlay';
import { SwitchIcon } from './components/common/Icons';

import BuyerHome from './views/BuyerHome';

const SellerHome = lazy(() => import('./views/SellerHome'));
const Cart = lazy(() => import('./views/Cart'));
const Revenue = lazy(() => import('./views/Revenue'));
const Profile = lazy(() => import('./views/Profile'));
const GrowHub = lazy(() => import('./views/GrowHub'));
const SearchView = lazy(() => import('./views/SearchView'));

export default function App() {
  const { db, setSession, backendStatus } = useDB();
  const me = useMe();
  const role = useRole();
  const { openSheet, showToast } = useUI();

  /* Arriving from the landing page: ?intent=buy | sell | support | install.
     Handled once, after the first server load (so we know who is signed in),
     then removed from the address bar so a refresh doesn't repeat it. */
  const intentHandled = React.useRef(false);
  useEffect(() => {
    if (intentHandled.current || backendStatus === 'connecting') return;
    const params = new URLSearchParams(window.location.search);
    const intent = params.get('intent');
    intentHandled.current = true;
    if (!intent) return;
    params.delete('intent');
    const qs = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash || '#/home'}`);

    if (intent === 'buy') {
      if (me?.roles?.buyer) setSession({ role: 'buyer' });
      window.location.hash = '#/home';
    } else if (intent === 'sell') {
      if (me?.roles?.seller) {
        setSession({ role: 'seller' });
        window.location.hash = '#/home';
      } else {
        // New visitor: grower sign-up. Signed-in buyer: add the seller role.
        openSheet('REGISTER', { initialRole: 'seller' });
      }
    } else if (intent === 'support') {
      openSheet('SUPPORT');
    } else if (intent === 'install') {
      showToast(/iphone|ipad/i.test(navigator.userAgent)
        ? 'Install: tap Share → "Add to Home Screen"'
        : 'Install: open your browser menu → "Install app" / "Add to Home screen"', 'info', 7000);
    }
  }, [backendStatus, me, setSession, openSheet, showToast]);

  // Live notifications: toast new ones while the app is open; a tapped push opens the list.
  useEffect(() => {
    const onNew = (e) => {
      const list = e.detail || [];
      const n = list[0];
      if (n) showToast(list.length > 1 ? `${n.title} (+${list.length - 1} more)` : `${n.title}${n.body ? ' — ' + n.body : ''}`, 'info', 5000);
    };
    const onSw = (e) => { if (e.data?.type === 'vv:open-notifications') openSheet('NOTIFICATIONS'); };
    window.addEventListener('vv:notifications', onNew);
    navigator.serviceWorker?.addEventListener('message', onSw);
    return () => {
      window.removeEventListener('vv:notifications', onNew);
      navigator.serviceWorker?.removeEventListener('message', onSw);
    };
  }, [openSheet, showToast]);

  // Search query state for Flipkart searchbar
  const [searchQuery, setSearchQuery] = useState('');

  // Hash-based routing
  const getRoute = () => {
    const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
    return hash || 'home';
  };

  const [currentRoute, setCurrentRoute] = useState(getRoute);
  const [switchTarget, setSwitchTarget] = useState(null);
  const [dockSwitching, setDockSwitching] = useState(false);
  const [launched, setLaunched] = useState(false);

  useEffect(() => {
    const onHashChange = () => {
      setCurrentRoute(getRoute());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Role switching action
  const handleSwitchRole = () => {
    if (!me) {
      openSheet('LOGIN');
      return;
    }

    const nextRole = role === 'buyer' ? 'seller' : 'buyer';
    if (!me.roles[nextRole]) {
      openSheet('REGISTER', { initialRole: nextRole });
      return;
    }

    setDockSwitching(true);
    setTimeout(() => {
      setSwitchTarget(nextRole);
    }, 300);
  };

  const renderView = () => {
    switch (currentRoute) {
      case 'home':
        return role === 'seller' ? (
          <SellerHome searchQuery={searchQuery} />
        ) : (
          <BuyerHome searchQuery={searchQuery} />
        );
      case 'cart':
        return <Cart />;
      case 'revenue':
        return <Revenue />;
      case 'profile':
        return <Profile />;
      case 'grow':
        return <GrowHub />;
      case 'search':
        return (
          <SearchView
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onClose={() => {
              window.location.hash = '#/home';
            }}
          />
        );
      default:
        return role === 'seller' ? (
          <SellerHome searchQuery={searchQuery} />
        ) : (
          <BuyerHome searchQuery={searchQuery} />
        );
    }
  };

  return (
    <div id="app-root">
      {!launched && <LaunchLoader onDone={() => setLaunched(true)} />}

      {/* Flipkart-style Green Gradient Top Bar */}
      <TopBar
        currentView={currentRoute}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onOpenSearch={() => {
          if (currentRoute !== 'search') window.location.hash = '#/search';
        }}
        onSearchSubmit={() => {
          if (currentRoute !== 'search') window.location.hash = '#/search';
        }}
      />

      {/* Suspended account: say why, and let them appeal (the API allows support tickets) */}
      {db?.suspended && (
        <div className="banner banner-warn" role="alert" style={{ margin: '10px 12px 0', display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: '200px', fontSize: '13px' }}>
            <strong>Your account is suspended.</strong>{' '}
            {db.suspended.reason ? `Reason: ${db.suspended.reason}. ` : ''}
            You can still browse, but buying and selling are paused.
          </div>
          <button type="button" className="btn btn-primary" style={{ padding: '8px 14px', fontSize: '13px' }} onClick={() => openSheet('SUPPORT', { appeal: true })}>
            Appeal to support
          </button>
        </div>
      )}

      {/* Main Content Area */}
      <main>
        <Suspense fallback={<div className="view-enter" style={{ padding: '48px 16px', textAlign: 'center', color: 'var(--muted)' }}>Loading…</div>}>
          {renderView()}
        </Suspense>
      </main>

      {/* Bottom Nav Bar (Mobile & Tablet) */}
      <BottomNav
        currentView={currentRoute}
        isSwitching={dockSwitching}
        onSwitchRole={handleSwitchRole}
      />

      {/* Global Sheet Container */}
      <Sheet />

      {/* Global Toast Notifications Container */}
      <Toast />

      {/* Watery Dynamic Island Demo OTP Drop-Down */}
      <OtpIsland />

      {/* Switching Role GSAP Animated Overlay */}
      {switchTarget && (
        <SwitchWorkspaceOverlay
          targetRole={switchTarget}
          onCommit={() => {
            setSession({ role: switchTarget });
            window.location.hash = '#/home';
          }}
          onDone={() => {
            setSwitchTarget(null);
            setDockSwitching(false);
          }}
        />
      )}
    </div>
  );
}
