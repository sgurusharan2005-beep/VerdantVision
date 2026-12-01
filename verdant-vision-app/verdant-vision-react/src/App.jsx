import React, { useState, useEffect } from 'react';
import { useDB, useMe, useRole } from './context/DBContext';
import { useUI } from './context/UIContext';

import TopBar from './components/layout/TopBar';
import BottomNav from './components/layout/BottomNav';
import Sheet from './components/layout/Sheet';
import Toast from './components/layout/Toast';
import LaunchLoader from './components/layout/LaunchLoader';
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
  const [switching, setSwitching] = useState(false);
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
      // User hasn't registered for this role yet
      openSheet('REGISTER', { initialRole: nextRole });
      return;
    }

    setSwitching(true);
    setTimeout(() => {
      setSession({ role: nextRole });
      setSwitching(false);
      showToast(`Switched to ${nextRole === 'seller' ? 'Seller Hub' : 'Buyer View'}`, 'success');
      window.location.hash = '#/home';
    }, 450);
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
        onSwitchRole={handleSwitchRole}
      />

      {/* Global Sheet Container */}
      <Sheet />

      {/* Global Toast Notifications Container */}
      <Toast />

      {/* Switching Role Animation Overlay */}
      {switching && (
        <div className="switch-overlay">
          <div className="switch-so">
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '14px', animation: 'spin 1s linear infinite' }}>
              <SwitchIcon size={44} color="#26A541" />
            </div>
            <h3 style={{ fontSize: '18px', fontWeight: '800', color: 'var(--ink)' }}>
              Switching Workspace...
            </h3>
            <p style={{ fontSize: '13px', color: 'var(--muted)', marginTop: '4px' }}>
              Setting up your {role === 'buyer' ? 'Seller' : 'Buyer'} view
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
