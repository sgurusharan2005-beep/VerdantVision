import React, { useState, useEffect } from 'react';
import { useDB, useMe, useRole } from './context/DBContext';
import { useUI } from './context/UIContext';

import TopBar from './components/layout/TopBar';
import BottomNav from './components/layout/BottomNav';
import Sheet from './components/layout/Sheet';
import Toast from './components/layout/Toast';
import LaunchLoader from './components/layout/LaunchLoader';
import SwitchWorkspaceOverlay from './components/layout/SwitchWorkspaceOverlay';
import { SwitchIcon } from './components/common/Icons';

import BuyerHome from './views/BuyerHome';
import SellerHome from './views/SellerHome';
import Cart from './views/Cart';
import Revenue from './views/Revenue';
import Profile from './views/Profile';
import GrowHub from './views/GrowHub';
import Admin from './views/Admin';

export default function App() {
  const { db, setSession } = useDB();
  const me = useMe();
  const role = useRole();
  const { openSheet, showToast } = useUI();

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
      case 'admin':
        return <Admin />;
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
        onSearchSubmit={() => {
          if (currentRoute !== 'home') window.location.hash = '#/home';
        }}
      />

      {/* Main Content Area */}
      <main>
        {renderView()}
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
