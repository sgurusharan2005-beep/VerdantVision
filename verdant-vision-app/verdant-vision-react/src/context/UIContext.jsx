import React, { createContext, useContext, useState, useCallback } from 'react';
import { haptic } from '../utils/haptics';

const UIContext = createContext(null);

export function UIProvider({ children }) {
  const [sheet, setSheet] = useState(null); // { type, props }
  const [toasts, setToasts] = useState([]); // [{ id, text, type, duration }]

  const openSheet = useCallback((type, props = {}) => {
    haptic('tap');
    setSheet({ type, props });
    document.body.classList.add('no-scroll');
  }, []);

  const closeSheet = useCallback(() => {
    setSheet(null);
    document.body.classList.remove('no-scroll');
  }, []);

  const showToast = useCallback((text, type = 'info', duration = 3200) => {
    if (type === 'success' || type === 'error' || type === 'warning') {
      haptic(type);
    }
    const id = Date.now() + Math.random().toString(36).slice(2, 6);
    setToasts((prev) => [...prev, { id, text, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, duration);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <UIContext.Provider value={{ sheet, openSheet, closeSheet, toasts, showToast, dismissToast }}>
      {children}
    </UIContext.Provider>
  );
}

export function useUI() {
  const ctx = useContext(UIContext);
  if (!ctx) throw new Error('useUI must be used within UIProvider');
  return ctx;
}
