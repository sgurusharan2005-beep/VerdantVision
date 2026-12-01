import React, { createContext, useContext, useReducer, useEffect } from 'react';
import { loadDB, saveDB } from '../data/store';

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
    default:
      return state;
  }
}

export function DBProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, null, () => ({
    db: loadDB(),
  }));

  useEffect(() => {
    if (state.db) {
      saveDB(state.db);
    }
  }, [state.db]);

  const setDB = (db) => dispatch({ type: 'SET_DB', db });
  const setSession = (session) => dispatch({ type: 'SET_SESSION', session });

  return (
    <DBContext.Provider value={{ db: state.db, setDB, setSession }}>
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

export function useCart() {
  const { db } = useDB();
  const key = db?.session?.userId || 'guest';
  return (db?.carts && db.carts[key]) || [];
}
