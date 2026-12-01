import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useDB } from '../data/store';
import { can as canDo } from '../data/constants';
import { readSession, signIn as doSignIn, signOut as doSignOut, touchSession } from '../services/authService';

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const db = useDB();
  const [session, setSession] = useState(readSession);
  const [notice, setNotice] = useState(null);

  // Resolve the live admin record every render, so role changes / deactivation apply immediately.
  const admin = useMemo(() => {
    if (!session || !db) return null;
    const a = db.admins.find(x => x.email === session.email);
    return a && a.active !== false ? a : null;
  }, [session, db]);

  const signOut = useCallback(reason => {
    doSignOut(reason);
    setSession(null);
    if (reason === 'idle') setNotice('You were signed out after a period of inactivity.');
    else if (reason === 'revoked') setNotice('Your admin access was changed. Please sign in again.');
  }, []);

  // Access revoked while signed in (deactivated or deleted by a super admin).
  useEffect(() => { if (session && db && !admin) signOut('revoked'); }, [session, db, admin, signOut]);

  // Idle timeout.
  useEffect(() => {
    if (!session || !db) return;
    const limit = db.adminConfig.idleMinutes * 60e3;
    let last = Date.now();
    const bump = () => { if (Date.now() - last > 15e3) { last = Date.now(); touchSession(); } };
    const evts = ['pointerdown', 'keydown', 'scroll', 'mousemove'];
    evts.forEach(e => window.addEventListener(e, bump, { passive: true }));
    const t = setInterval(() => {
      const s = readSession();
      if (!s) { setSession(null); return; }
      if (Date.now() - s.lastActive > limit) signOut('idle');
    }, 20e3);
    return () => { evts.forEach(e => window.removeEventListener(e, bump)); clearInterval(t); };
  }, [session, db, signOut]);

  const value = useMemo(() => ({
    admin, notice,
    can: perm => canDo(admin, perm),
    signIn: async (email, pass) => { const s = await doSignIn(email, pass); setNotice(null); setSession(s); },
    signOut
  }), [admin, notice, signOut]);

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
