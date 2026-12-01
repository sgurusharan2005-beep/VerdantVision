import { lazy, Suspense, Component } from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { useDB, resetToSample } from './data/store';
import Layout from './components/Layout';
import Login, { ForcePasswordChange } from './pages/Login';
import { Empty, Button, Logo } from './components/ui';

// Route-level code splitting keeps first load small.
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Verifications = lazy(() => import('./pages/Verifications'));
const Users = lazy(() => import('./pages/Users'));
const UserDetail = lazy(() => import('./pages/UserDetail'));
const Products = lazy(() => import('./pages/Products'));
const Deals = lazy(() => import('./pages/Deals'));
const DealDetail = lazy(() => import('./pages/DealDetail'));
const Finance = lazy(() => import('./pages/Finance'));
const Support = lazy(() => import('./pages/Support'));
const Broadcasts = lazy(() => import('./pages/Broadcasts'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Audit = lazy(() => import('./pages/Audit'));
const Settings = lazy(() => import('./pages/Settings'));
const Customers = lazy(() => import('./pages/Customers'));
const Areas = lazy(() => import('./pages/Areas'));
const Reviews = lazy(() => import('./pages/Reviews'));

function Guard({ perm, children }) {
  const { can } = useAuth();
  if (perm && !can(perm)) return <Empty icon="🔒" title="You don't have access to this page">Your admin role doesn't include it. Ask a super admin if you need access.</Empty>;
  return children;
}

class ErrorBoundary extends Component {
  state = { err: null };
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err, info) { console.error('Admin page crashed', err, info); }
  render() {
    if (this.state.err) return <Empty icon="💥" title="This page hit an error" action={<Button variant="primary" onClick={() => location.reload()}>Reload</Button>}>{String(this.state.err.message || this.state.err)}</Empty>;
    return this.props.children;
  }
}

/** Only shown if browser storage is blocked or holds data in an unknown format. */
function NoData() {
  return (
    <div className="center-screen">
      <div className="card pad narrow">
        <Logo size={44} />
        <h1 className="mt">Admin data unavailable</h1>
        <p className="muted mt-s">This browser is blocking storage (private mode?) or the saved data is damaged. Allow site storage, or start again from the sample data.</p>
        <div className="row mt"><Button variant="primary" onClick={() => { try { resetToSample(); } catch (e) { alert(e.message); } }}>Start with sample data</Button><Button onClick={() => location.reload()}>Reload</Button></div>
      </div>
    </div>
  );
}

function Gate() {
  const db = useDB();
  const { admin } = useAuth();
  if (!db) return <NoData />;
  if (!admin) return <Login />;
  if (admin.mustChangePassword) return <ForcePasswordChange />;
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Navigate to="/dashboard" replace />} />
        {[
          ['dashboard', 'dashboard.view', Dashboard], ['verifications', 'verify.manage', Verifications],
          ['users', 'users.view', Users], ['users/:id', 'users.view', UserDetail], ['products', 'products.view', Products],
          ['deals', 'deals.view', Deals], ['deals/:id', 'deals.view', DealDetail], ['finance', 'finance.view', Finance],
          ['support', 'support.manage', Support], ['customers', 'users.view', Customers], ['areas', 'analytics.view', Areas], ['reviews', 'products.view', Reviews], ['broadcasts', 'broadcasts.manage', Broadcasts],
          ['analytics', 'analytics.view', Analytics], ['audit', 'audit.view', Audit], ['settings', null, Settings]
        ].map(([path, perm, Page]) => (
          <Route key={path} path={path} element={<Guard perm={perm}><ErrorBoundary key={path}><Suspense fallback={<div className="skeleton-page" aria-busy="true"><div /><div /><div /></div>}><Page /></Suspense></ErrorBoundary></Guard>} />
        ))}
        <Route path="*" element={<Empty icon="🧭" title="Page not found" action={<a className="btn btn-primary" href="#/dashboard">Go to dashboard</a>} />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <HashRouter><Gate /></HashRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
