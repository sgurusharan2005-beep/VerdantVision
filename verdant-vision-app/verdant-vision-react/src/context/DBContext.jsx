import React, { createContext, useContext, useReducer, useEffect, useCallback, useState, useMemo } from 'react';
import { loadDB, saveDB } from '../data/store';
import { CFG } from '../data/constants';
import { api, getToken, setToken } from '../api/client';
import { connectLive } from '../realtime/live';
import { syncPush, forgetPushDevice } from '../realtime/push';

const DBContext = createContext(null);

function reducer(state, action) {
  switch (action.type) {
    case 'SET_DB':
      return { ...state, db: action.db };
    case 'SET_SESSION':
      return {
        ...state,
        db: {
          ...state.db,
          session: {
            ...(state.db?.session || {}),
            ...action.session,
          },
        },
      };
    case 'HYDRATE': {
      if (!action.data || typeof action.data !== 'object') return state;
      const prevSession = state.db?.session || {};
      const me = action.data.me;
      const role = me
        ? (prevSession.role && me.roles?.[prevSession.role]
          ? prevSession.role
          : (me.roles?.buyer ? 'buyer' : 'seller'))
        : 'buyer';
      return {
        ...state,
        db: {
          ...state.db,
          ...action.data,
          suspended: action.data.suspended || null, // present only while the signed-in account is suspended
          version: state.db?.version,               // the browser cache's format, not the API's
          session: {
            ...prevSession,
            userId: me?.id || null,
            role,
          },
        },
      };
    }
    default:
      return state;
  }
}

export function DBProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, null, () => ({
    db: loadDB(),
  }));
  const [backendStatus, setBackendStatus] = useState('connecting');

  useEffect(() => {
    if (state.db) {
      saveDB(state.db);
    }
  }, [state.db]);

  const refreshDB = useCallback(async () => {
    try {
      const data = await api.bootstrap();
      if (!data || typeof data !== 'object') throw new Error('Invalid bootstrap payload');
      dispatch({ type: 'HYDRATE', data });
      setBackendStatus('connected');
      return data;
    } catch {
      setBackendStatus('offline');
      return null;
    }
  }, []);

  useEffect(() => {
    refreshDB();
  }, [refreshDB]);

  /* ---- Live updates: server change signals → one debounced refetch ----
     Reconnects whenever the signed-in account changes (the stream is per person). */
  const [liveStatus, setLiveStatus] = useState('connecting');
  const signedInId = state.db?.session?.userId || null;
  useEffect(() => {
    if (backendStatus !== 'connected') return undefined;
    let timer = null;
    const pendingNotes = new Set();
    const refetch = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const ids = [...pendingNotes];
        pendingNotes.clear();
        const data = await refreshDB();
        // Tell the UI about brand-new notifications so it can show them in-app.
        const fresh = ids.length ? (data?.notifications || []).filter((n) => ids.includes(n.id)) : [];
        if (fresh.length) window.dispatchEvent(new CustomEvent('vv:notifications', { detail: fresh }));
      }, 200);
    };
    const stop = connectLive({
      onChange: (evt) => { (evt.notifications || []).forEach((id) => pendingNotes.add(id)); refetch(); },
      onReady: refetch,
      onStatus: setLiveStatus,
    });
    // A push arrived while the app is open (service worker relays it): refresh too.
    const onSwMessage = (e) => { if (e.data?.type === 'vv:push') refetch(); };
    navigator.serviceWorker?.addEventListener('message', onSwMessage);
    // Register this device for push if the person already allowed notifications.
    if (signedInId) syncPush();
    return () => {
      stop();
      clearTimeout(timer);
      navigator.serviceWorker?.removeEventListener('message', onSwMessage);
    };
  }, [signedInId, backendStatus, refreshDB]);

  const setDB = (db) => dispatch({ type: 'SET_DB', db });
  const setSession = (session) => dispatch({ type: 'SET_SESSION', session });

  const syncCart = useCallback(async (items) => {
    const key = state.db?.session?.userId || 'guest';
    dispatch({
      type: 'SET_DB',
      db: {
        ...state.db,
        carts: {
          ...(state.db?.carts || {}),
          [key]: items,
        },
      },
    });
    if (getToken() && state.db?.session?.userId) {
      try {
        await api.saveCart(items);
      } catch { /* ignore if offline */ }
    }
  }, [state.db]);

  const signOut = useCallback(async () => {
    await forgetPushDevice(); // while still signed in: stop this account's pushes on this device
    setToken('');
    dispatch({ type: 'SET_SESSION', session: { userId: null, role: 'buyer' } });
    await refreshDB();
  }, [refreshDB]);

  return (
    <DBContext.Provider value={{ db: state.db, setDB, setSession, refreshDB, syncCart, signOut, backendStatus, liveStatus }}>
      {children}
    </DBContext.Provider>
  );
}

export function useDB() {
  const ctx = useContext(DBContext);
  if (!ctx) throw new Error('useDB must be used within DBProvider');
  return ctx;
}

export function useMe() {
  const { db } = useDB();
  const uid = db?.session?.userId;
  return uid && Array.isArray(db?.users)
    ? db.users.find((u) => u.id === uid) || null
    : null;
}

export function useRole() {
  const { db } = useDB();
  return db?.session?.role || 'buyer';
}

export function useSettings() {
  const { db } = useDB();
  return useMemo(() => {
    const merged = { ...CFG, ...(db?.settings || {}) };
    const cancelHours = Number(merged.CANCEL_HOURS) || CFG.CANCEL_HOURS;
    return { ...merged, CANCEL_HOURS: cancelHours, CANCEL_WINDOW: cancelHours * 3600e3 };
  }, [db?.settings]);
}

export function useCart() {
  const { db } = useDB();
  const key = db?.session?.userId || 'guest';
  return (db?.carts && db.carts[key]) || [];
}
