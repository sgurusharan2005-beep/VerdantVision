import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useDB, syncFromServer } from '../data/store';
import { onSessionExpired } from '../lib/api';
import { readSession, signIn as doSignIn, signOut as doSignOut, touchSession } from '../services/authService';

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const db = useDB();
  const [session, setSession] = useState(readSession);
  const [notice, setNotice] = useState(null);

  // The signed-in admin as the server sees them. Permissions are computed by the server
  // (role + custom RBAC + personal overrides), so the UI never disagrees with the API.
  const admin = useMemo(() => {
    if (!session || !db?.me) return null;
    const rec = db.admins.find(x => x.email === db.me.email) || {};
    return { ...rec, email: db.me.email, name: db.me.name || rec.name, role: db.me.role, active: true, mustChangePassword: !!db.me.mustChangePassword, permissions: db.me.permissions };
  }, [session, db]);

  const signOut = useCallback(reason => {
    doSignOut(reason);
    setSession(null);
    if (reason === 'idle') setNotice('You were signed out after a period of inactivity.');
    else if (reason === 'revoked') setNotice('Your session ended or your admin access was changed. Please sign in again.');
  }, []);

  // Server ended the session (refresh token revoked/expired, account deactivated).
  useEffect(() => onSessionExpired(() => signOut('revoked')), [signOut]);

  // Load data for a session restored from sessionStorage (page reload).
  useEffect(() => {
    if (!session?.accessToken) return;
    syncFromServer().catch(err => { if (err?.status === 401) signOut('revoked'); });
  }, [session?.accessToken, signOut]);

  // Idle timeout (policy from the server).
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
    admin, notice, session,
    can: perm => !!admin?.permissions?.includes(perm),
    signIn: async (email, pass) => { const s = await doSignIn(email, pass); setNotice(null); setSession(s); },
    signOut
  }), [admin, notice, session, signOut]);

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
