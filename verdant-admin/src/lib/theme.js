/* Light / dark / system theme. Applied to <html data-theme>, remembered per browser. */
import { useSyncExternalStore } from 'react';

const KEY = 'vv_admin_theme';
const mq = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-color-scheme: dark)') : null;
let mode = (() => { try { return localStorage.getItem(KEY) || 'system'; } catch { return 'system'; } })();
const listeners = new Set();
const resolved = () => (mode === 'system' ? (mq?.matches ? 'dark' : 'light') : mode);
let snap = `${mode}|${resolved()}`;

function apply() {
  const r = resolved();
  document.documentElement.dataset.theme = r;
  document.documentElement.style.colorScheme = r;
  snap = `${mode}|${r}`;
  listeners.forEach(l => l());
}
apply();
mq?.addEventListener?.('change', () => mode === 'system' && apply());

export function setTheme(m) { mode = m; try { localStorage.setItem(KEY, m); } catch { /* private mode */ } apply(); }
export function useTheme() {
  const s = useSyncExternalStore(fn => { listeners.add(fn); return () => listeners.delete(fn); }, () => snap);
  const [m, r] = s.split('|');
  return { mode: m, theme: r, setTheme, toggle: () => setTheme(r === 'dark' ? 'light' : 'dark') };
}
