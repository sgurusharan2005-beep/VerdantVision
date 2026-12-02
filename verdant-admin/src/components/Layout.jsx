import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useDB, getLastSync, isBackendOnline, isLive, syncFromServer } from '../data/store';
import { stats } from '../data/selectors';
import { activityFeed } from '../data/insights';
import { riskCases } from '../data/risk';
import { runDueAutomations } from '../services/automationService';
import { useToast } from '../context/ToastContext';
import { getRoles } from '../data/constants';
import { ago } from '../lib/format';
import { useTheme } from '../lib/theme';
import { Icon, Logo, Avatar, Modal } from './ui';
import CommandPalette from './CommandPalette';
import { NAV, NAV_GROUPS } from './nav';

function SyncDot() {
  const db = useDB();
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 15e3); return () => clearInterval(t); }, []);
  const s = Math.round((Date.now() - getLastSync()) / 1000);
  const online = !!db && isBackendOnline();
  const live = online && isLive();
  return (
    <button type="button" className="sync" onClick={() => syncFromServer().catch(() => {})}
      title={live ? 'Real-time feed connected: changes appear within a second' : 'Real-time feed reconnecting: refreshing every 15 s — click to sync now'}>
      <i style={!online ? { background: '#E8624A' } : live ? undefined : { background: '#E0A030' }} />
      {!online ? 'Offline' : live ? 'Live' : `Syncing · ${s < 60 ? 'just now' : Math.round(s / 60) + ' min ago'}`}
    </button>
  );
}

/* Activity bell: what happened on the marketplace since this admin last looked. */
function ActivityBell({ email }) {
  const db = useDB();
  const key = `vv_admin_seen_${email}`;
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(() => { const v = +localStorage.getItem(key); return v || Date.now() - 24 * 3600e3; });
  const feed = useMemo(() => activityFeed(db, 40), [db]);
  const unread = feed.filter(e => e.at > seen).length;
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const close = e => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = e => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  const markRead = () => { const t = Date.now(); setSeen(t); try { localStorage.setItem(key, String(t)); } catch { /* ignore */ } };
  return (
    <div className="bell" ref={ref}>
      <button type="button" className="icon-btn" aria-label={`Activity${unread ? `, ${unread} new` : ''}`} aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <Icon name="bell" />{unread > 0 && <span className="bell-dot">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className="pop" role="dialog" aria-label="Marketplace activity">
          <div className="pop-head"><b>Activity</b>{unread > 0 ? <button type="button" className="link" onClick={markRead}>Mark all read</button> : <span className="hint">You're all caught up</span>}</div>
          <ul className="feed">
            {feed.map(e => (
              <li key={e.id} className={`${e.at > seen ? 'new' : ''} ${e.tone || ''}`}>
                <Link to={e.to} onClick={() => setOpen(false)}>
                  <span className="feed-ic" aria-hidden="true">{e.icon}</span>
                  <span className="grow"><b>{e.text}</b><small>{e.sub} · {ago(e.at)}</small></span>
                </Link>
              </li>
            ))}
            {!feed.length && <li className="hint pad-s">Nothing yet.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

function ThemeToggle() {
  const { theme, toggle } = useTheme();
  return <button type="button" className="icon-btn" onClick={toggle} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} title={`${theme === 'dark' ? 'Light' : 'Dark'} mode (T)`}><Icon name={theme === 'dark' ? 'sun' : 'moon'} /></button>;
}

function Shortcuts({ open, onClose, items }) {
  return (
    <Modal open={open} onClose={onClose} title="Keyboard shortcuts">
      <div className="keys">
        <div><kbd>Ctrl</kbd> <kbd>K</kbd><span>Search anything</span></div>
        <div><kbd>?</kbd><span>This help</span></div>
        <div><kbd>T</kbd><span>Toggle dark mode</span></div>
        <div><kbd>J</kbd> / <kbd>K</kbd><span>Next / previous triage item</span></div>
        <div><kbd>1</kbd>–<kbd>4</kbd>, <kbd>C</kbd><span>Verification checks / check all</span></div>
        <div><kbd>A</kbd> / <kbd>R</kbd> / <kbd>X</kbd><span>Approve / Changes / Reject</span></div>
        <div><kbd>Z</kbd>, <kbd>Ctrl</kbd> <kbd>↵</kbd><span>Zoom photo / Submit decision</span></div>
        {items.map(n => <div key={n.to}><kbd>G</kbd> <kbd>{n.key.toUpperCase()}</kbd><span>{n.label}</span></div>)}
      </div>
    </Modal>
  );
}

export default function Layout() {
  const { admin, can, signOut } = useAuth();
  const db = useDB();
  const riskOpen = useMemo(() => (can('risk.view') ? riskCases(db).filter(c => (c.status === 'open' || c.status === 'reopened') && c.level === 'high').length : 0), [db, can]);
  const st = useMemo(() => ({ ...stats(db), riskOpen }), [db, riskOpen]);
  const toast = useToast();
  const canAuto = can('automations.manage');
  // Automation scheduler: checks every minute; the service only runs when due and never twice across tabs.
  useEffect(() => {
    if (!canAuto) return undefined;
    const tick = () => runDueAutomations(admin).then(n => { if (n) toast(`Automations sent ${n} message${n === 1 ? '' : 's'}`); }).catch(() => {});
    tick();
    const t = setInterval(tick, 60e3);
    return () => clearInterval(t);
  }, [admin, canAuto, toast]);
  const [menu, setMenu] = useState(false);
  const [palette, setPalette] = useState(false);
  const [help, setHelp] = useState(false);
  const { toggle } = useTheme();
  const loc = useLocation();
  const nav = useNavigate();
  const items = NAV.filter(n => !n.perm || can(n.perm));
  useEffect(() => { setMenu(false); window.scrollTo(0, 0); }, [loc.pathname]);
  useEffect(() => {
    let g = 0;
    const typing = e => /input|textarea|select/i.test(e.target.tagName) || e.target.isContentEditable;
    const k = e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette(p => !p); return; }
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e) || document.querySelector('.overlay')) return;
      const key = e.key.toLowerCase();
      if (Date.now() - g < 1200) {
        g = 0;
        const n = items.find(x => x.key === key);
        if (n) { e.preventDefault(); nav(n.to); }
        return;
      }
      if (key === 'g') g = Date.now();
      else if (e.key === '?') setHelp(true);
      else if (key === 't') toggle();
      else if (key === '/') { e.preventDefault(); setPalette(true); }
    };
    document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k);
  }, [items, nav, toggle]);
  const current = items.find(n => loc.pathname.startsWith(n.to));

  return (
    <div className={`shell ${menu ? 'menu-open' : ''}`}>
      <a className="skip" href="#main">Skip to content</a>
      <aside className="side" aria-label="Admin navigation">
        <div className="side-brand"><Logo /><span>Verdant<b>Vision</b></span></div>
        <p className="side-kicker">Admin portal</p>
        <nav>
          {NAV_GROUPS.map((g, gi) => {
            const list = g.items.filter(n => !n.perm || can(n.perm));
            if (!list.length) return null;
            return (
              <div className="side-group" key={gi}>
                {g.label && <p className="side-label">{g.label}</p>}
                {list.map(n => {
                  const b = n.badge?.(st);
                  return <NavLink key={n.to} to={n.to} className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}>
                    <Icon name={n.icon} /><span>{n.label}</span>
                    {b ? <span className={`side-badge ${n.badgeTone || ''}`}>{b}</span> : n.isNew ? <span className="side-new">New</span> : null}
                  </NavLink>;
                })}
              </div>
            );
          })}
        </nav>
        <button type="button" className="side-help" onClick={() => setHelp(true)}><Icon name="keyboard" /><span>Shortcuts</span><kbd>?</kbd></button>
      </aside>
      <div className="scrim" onClick={() => setMenu(false)} aria-hidden="true" />
      <div className="main-col">
        <header className="top">
          <button type="button" className="icon-btn only-m" onClick={() => setMenu(true)} aria-label="Open menu"><Icon name="menu" /></button>
          <span className="top-title">{current?.label || 'Admin'}</span>
          <button type="button" className="cmdk" onClick={() => setPalette(true)}><Icon name="search" /><span>Search users, deals, products…</span><kbd>Ctrl K</kbd></button>
          <SyncDot />
          <div className="top-tools">
            <ThemeToggle />
            <ActivityBell email={admin.email} />
          </div>
          <div className="top-me">
            <Avatar name={admin.name || admin.email} tone="dark" />
            <span className="hide-s"><b>{admin.name || admin.email}</b><small>{getRoles(db)[admin.role]?.label || admin.role}</small></span>
            <button type="button" className="icon-btn" onClick={() => signOut()} aria-label="Sign out" title="Sign out"><Icon name="logout" /></button>
          </div>
        </header>
        <main className="content" id="main" tabIndex={-1}><Outlet /></main>
      </div>
      <CommandPalette open={palette} onClose={() => setPalette(false)} />
      <Shortcuts open={help} onClose={() => setHelp(false)} items={items.filter(n => n.key)} />
    </div>
  );
}
