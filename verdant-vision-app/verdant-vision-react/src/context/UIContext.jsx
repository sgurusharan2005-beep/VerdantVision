import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { haptic } from '../utils/haptics';

const UIContext = createContext(null);

export function UIProvider({ children }) {
  const [sheet, setSheet] = useState(null); // { type, props }
  const [toasts, setToasts] = useState([]); // [{ id, text, type, duration }]
  const [otpIsland, setOtpIsland] = useState(null); // { code, mobile, onFill, key }

  /* Back button. Every open sheet and wizard step is one entry in `backStack`, mirrored by one
     browser history entry, so Back (or the Android gesture) undoes one step instead of leaving. */
  const backStack = useRef([]);
  const sheetRef = useRef(null);

  // Deferred, so "close this, open that" in one tick costs no history moves.
  const syncHistory = useCallback(() => {
    queueMicrotask(() => {
      const have = window.history.state?.vv || 0;
      const want = backStack.current.length;
      if (want < have) window.history.go(want - have);
      else for (let d = have + 1; d <= want; d += 1) window.history.pushState({ vv: d }, '');
    });
  }, []);

  const pushBack = useCallback((undo) => {
    const entry = { undo };
    backStack.current.push(entry);
    syncHistory();
    return () => {
      const i = backStack.current.indexOf(entry);
      if (i >= 0) { backStack.current.splice(i, 1); syncHistory(); }
    };
  }, [syncHistory]);

  useEffect(() => {
    const onPop = (e) => {
      const depth = e.state?.vv || 0;
      while (backStack.current.length > depth) backStack.current.pop().undo();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const show = useCallback((next) => {
    sheetRef.current = next;
    setSheet(next);
    if (!next) setOtpIsland(null);
    document.body.classList.toggle('no-scroll', Boolean(next));
  }, []);

  const openSheet = useCallback((type, props = {}) => {
    haptic('tap');
    const previous = sheetRef.current;
    pushBack(() => show(previous));
    show({ type, props });
  }, [pushBack, show]);

  const closeSheet = useCallback(() => {
    backStack.current = [];
    show(null);
    syncHistory();
  }, [show, syncHistory]);

  const showOtpIsland = useCallback((code, mobile, onFill) => {
    if (!code) return;
    haptic('liquid');
    setOtpIsland({ code, mobile, onFill, key: Date.now() });
  }, []);

  const hideOtpIsland = useCallback(() => {
    setOtpIsland(null);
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
    <UIContext.Provider
      value={{
        sheet,
        openSheet,
        closeSheet,
        pushBack,
        toasts,
        showToast,
        dismissToast,
        otpIsland,
        showOtpIsland,
        hideOtpIsland,
      }}
    >
      {children}
    </UIContext.Provider>
  );
}

/** Make Back undo a wizard step while `active` (e.g. step 2 → step 1). */
export function useBackStep(active, goBack) {
  const { pushBack } = useUI();
  const latest = useRef(goBack);
  latest.current = goBack;
  useEffect(() => (active ? pushBack(() => latest.current()) : undefined), [active, pushBack]);
}

export function useUI() {
  const ctx = useContext(UIContext);
  if (!ctx) throw new Error('useUI must be used within UIProvider');
  return ctx;
}
