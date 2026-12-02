/* Sidebar + command-palette navigation, grouped by job. `perm` hides items the admin role cannot use. `key` = "g + key" shortcut. */
export const NAV_GROUPS = [
  { label: null, items: [
    { to: '/dashboard', label: 'Dashboard', icon: 'home', perm: 'dashboard.view', key: 'd' }
  ] },
  { label: 'Operations', items: [
    { to: '/verifications', label: 'Verifications', icon: 'shield', perm: 'verify.manage', badge: s => s.pendingV, key: 'v' },
    { to: '/products', label: 'Products', icon: 'box', perm: 'products.view', key: 'p' },
    { to: '/deals', label: 'Deals', icon: 'tag', perm: 'deals.view', badge: s => s.disputed || null, badgeTone: 'danger', key: 'l' },
    { to: '/support', label: 'Support tickets', icon: 'chat', perm: 'support.manage', badge: s => s.openTickets, key: 's' }
  ] },
  { label: 'Customers', items: [
    { to: '/users', label: 'Users', icon: 'users', perm: 'users.view', key: 'u' },
    { to: '/customers', label: 'Customer insights', icon: 'pie', perm: 'users.view', key: 'c', isNew: true },
    { to: '/areas', label: 'Areas & demand', icon: 'map', perm: 'analytics.view', key: 'a', isNew: true },
    { to: '/reviews', label: 'Ratings & reviews', icon: 'star', perm: 'products.view', badge: s => s.reviewFlags || null, key: 'r', isNew: true },
    { to: '/broadcasts', label: 'Broadcasts', icon: 'bell', perm: 'broadcasts.manage', key: 'b' }
  ] },
  { label: 'Trust & automation', items: [
    { to: '/risk', label: 'Risk center', icon: 'shield', perm: 'risk.view', badge: s => s.riskOpen || null, badgeTone: 'danger', key: 'k', isNew: true },
    { to: '/automations', label: 'Automations', icon: 'zap', perm: 'automations.manage', key: 'm', isNew: true }
  ] },
  { label: 'Money & insight', items: [
    { to: '/finance', label: 'Wallets & finance', icon: 'wallet', perm: 'finance.view', badge: s => s.pendingAdj, key: 'f' },
    { to: '/analytics', label: 'Reports & analytics', icon: 'trend', perm: 'analytics.view', key: 'i' },
    { to: '/market', label: 'Market intelligence', icon: 'pulse', perm: 'analytics.view', key: 'x', isNew: true },
    { to: '/audit', label: 'Audit log', icon: 'list', perm: 'audit.view', key: 'o' }
  ] },
  { label: null, items: [
    { to: '/settings', label: 'Settings', icon: 'settings', perm: null, key: 'g' }
  ] }
];
export const NAV = NAV_GROUPS.flatMap(g => g.items);
