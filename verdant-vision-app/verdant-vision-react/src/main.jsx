import React from 'react';
import { createRoot } from 'react-dom/client';
import { DBProvider } from './context/DBContext';
import { UIProvider } from './context/UIContext';
import App from './App';
import './styles/global.css';
import { registerServiceWorker } from './realtime/push';
import { SproutIcon, AlertCircleIcon } from './components/common/Icons';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Verdant Vision Error:', error, errorInfo);
  }

  handleReset = () => {
    localStorage.removeItem('verdant_vision_v1');
    localStorage.removeItem('vv_favs');
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '32px 20px', textAlign: 'center', fontFamily: 'sans-serif' }}>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', marginBottom: '14px' }}>
            <SproutIcon size={44} color="#26A541" />
            <AlertCircleIcon size={44} color="#E03131" />
          </div>
          <h2 style={{ fontSize: '20px', fontWeight: '800', marginBottom: '8px' }}>
            Something went wrong loading Verdant Vision
          </h2>
          <pre style={{ background: '#FFF0F0', color: '#D32F2F', padding: '12px', borderRadius: '8px', fontSize: '12px', maxWidth: '600px', margin: '0 auto 16px', overflowX: 'auto', textAlign: 'left' }}>
            {this.state.error?.toString()}
          </pre>
          <button
            onClick={this.handleReset}
            style={{ padding: '10px 20px', background: '#26A541', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: '700', cursor: 'pointer', fontSize: '14px' }}
          >
            Reset Marketplace Data & Reload
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

// Service worker: shows push notifications even when the app is closed.
registerServiceWorker();

const container = document.getElementById('root');
const root = createRoot(container);

root.render(
  <React.StrictMode>
    <ErrorBoundary>
      <DBProvider>
        <UIProvider>
          <App />
        </UIProvider>
      </DBProvider>
    </ErrorBoundary>
  </React.StrictMode>
);
