/* HTTP client for the Verdant Vision backend API (/v1).
   In Vite dev mode, requests to /v1 are proxied to http://localhost:4000.
   In standalone builds, set VITE_API_URL (defaults to http://localhost:4000). */
const TOKEN_KEY = 'vv_access_token';
const REFRESH_KEY = 'vv_refresh_token';
const BASE = import.meta.env.VITE_API_URL || '';

const store = (key, value) => {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch { /* ignore */ }
};

export const getToken = () => {
  try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
};
const getRefresh = () => {
  try { return localStorage.getItem(REFRESH_KEY) || ''; } catch { return ''; }
};

/** setToken('') signs out: it also drops the refresh token. */
export const setToken = (token) => {
  store(TOKEN_KEY, token);
  if (!token) store(REFRESH_KEY, '');
};

/* Access tokens last 15 minutes. When one expires, swap the refresh token for a new pair
   (once, shared by concurrent requests) and retry, so customers stay signed in. */
let refreshing = null;
function refreshSession(failedToken = '') {
  const current = getToken();
  if (failedToken && current && current !== failedToken) return Promise.resolve(true);
  const rt = getRefresh();
  if (!rt) return Promise.resolve(false);
  refreshing ||= fetch(`${BASE}/v1/auth/refresh`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: rt })
  })
    .then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j?.data?.accessToken) { setToken(''); return false; }
      store(TOKEN_KEY, j.data.accessToken);
      store(REFRESH_KEY, j.data.refreshToken);
      return true;
    })
    .catch(() => false)
    .finally(() => { refreshing = null; });
  return refreshing;
}

async function request(path, { method = 'GET', body, headers = {} } = {}, retried = false) {
  const token = getToken();
  const isRaw = body instanceof ArrayBuffer || body instanceof Uint8Array || body instanceof Blob;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(!isRaw && body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers
    },
    body: body === undefined ? undefined : isRaw ? body : JSON.stringify(body)
  });

  if (res.status === 204) return null;
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    throw new Error(`API unavailable (${res.status})`);
  }
  const json = await res.json().catch(() => ({}));
  // Sign-in responses carry a session: keep its refresh token (components store the access token).
  if (json?.data?.session?.refreshToken) store(REFRESH_KEY, json.data.session.refreshToken);
  if (!res.ok) {
    if (res.status === 401 && token && !retried) {
      const ok = await refreshSession(token);
      if (ok) return request(path, { method, body, headers }, true);
      setToken('');
      const isRead = !method || method === 'GET' || method === 'HEAD';
      if (isRead) return request(path, { method, body, headers }, true);
      const err = new Error('Session expired. Please log in again.');
      err.status = 401;
      err.code = 'SESSION_EXPIRED';
      throw err;
    }
    if (res.status === 401 && token) setToken('');
    const err = new Error(json?.error?.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = json?.error?.code;
    throw err;
  }
  return json.data;
}

export const api = {
  health: () => request('/health'),
  bootstrap: () => request('/v1/bootstrap'),

  // Auth
  sendOtp: (mobile) => request('/v1/auth/otp', { method: 'POST', body: { mobile } }),
  verifyOtp: (mobile, code) => request('/v1/auth/verify', { method: 'POST', body: { mobile, code } }),
  registerUser: (payload) => request('/v1/auth/register', { method: 'POST', body: payload }),


  // Account, Cart, Notifications
  updateMe: (patch) => request('/v1/me', { method: 'PATCH', body: patch }),
  enableRole: (payload) => request('/v1/me/roles', { method: 'POST', body: payload }),
  saveCart: (items) => request('/v1/cart', { method: 'PUT', body: { items } }),
  markNotificationsRead: (ids) => request('/v1/notifications/read', {
    method: 'POST',
    body: ids?.length ? { ids } : { all: true }
  }),
  deleteNotification: (id) => request(`/v1/notifications/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  clearNotifications: (readOnly = false) => request(`/v1/notifications${readOnly ? '?readOnly=true' : ''}`, { method: 'DELETE' }),

  // Products & Uploads
  createProduct: (payload) => request('/v1/me/products', { method: 'POST', body: payload }),
  pauseProduct: (id) => request(`/v1/me/products/${id}/pause`, { method: 'POST' }),
  resumeProduct: (id) => request(`/v1/me/products/${id}/resume`, { method: 'POST' }),
  restockProduct: (id, addQty) => request(`/v1/me/products/${id}/restock`, { method: 'POST', body: { addQty } }),
  deleteProduct: (id) => request(`/v1/me/products/${id}`, { method: 'DELETE' }),
  async uploadPhotoDataUrl(dataUrl) {
    if (!dataUrl || !dataUrl.startsWith('data:')) return dataUrl;
    const blob = await (await fetch(dataUrl)).blob();
    const out = await request('/v1/uploads', {
      method: 'POST',
      headers: { 'Content-Type': blob.type || 'image/jpeg' },
      body: blob
    });
    return out.url;
  },

  // Deals
  getDeal: (id) => request(`/v1/deals/${id}`),
  createDeals: (items) => request('/v1/deals', { method: 'POST', body: { items } }),
  acceptDeal: (id) => request(`/v1/deals/${id}/accept`, { method: 'POST' }),
  rejectDeal: (id) => request(`/v1/deals/${id}/reject`, { method: 'POST' }),
  acceptDealGroup: (orderGroupId) => request(`/v1/deals/group/${orderGroupId}/accept`, { method: 'POST' }),
  rejectDealGroup: (orderGroupId) => request(`/v1/deals/group/${orderGroupId}/reject`, { method: 'POST' }),
  cancelDeal: (id) => request(`/v1/deals/${id}/cancel`, { method: 'POST' }),
  cancelDealGroup: (orderGroupId) => request(`/v1/deals/group/${orderGroupId}/cancel`, { method: 'POST' }),
  markReceived: (id) => request(`/v1/deals/${id}/receive`, { method: 'POST' }),
  handover: (id, code) => request(`/v1/deals/${id}/handover`, { method: 'POST', body: { code } }),
  handoverGroup: (orderGroupId, code) => request(`/v1/deals/group/${orderGroupId}/handover`, { method: 'POST', body: { code } }),
  markGroupReceived: (orderGroupId) => request(`/v1/deals/group/${orderGroupId}/receive`, { method: 'POST' }),
  searchPlaces: (q) => request(`/v1/meta/geocode?q=${encodeURIComponent(q)}`),
  rateDeal: (id, stars, review) => request(`/v1/deals/${id}/rate`, { method: 'POST', body: { stars, review } }),
  sendDealMessage: (id, text) => request(`/v1/deals/${id}/messages`, { method: 'POST', body: { text } }),

  // Wallet
  getWalletTxns: (wallet, { limit = 200, offset = 0 } = {}) => request(`/v1/wallet/txns?limit=${limit}&offset=${offset}${wallet ? `&wallet=${encodeURIComponent(wallet)}` : ''}`),
  topUpWallet: (wallet, amount) => request('/v1/wallet/topup', { method: 'POST', body: { wallet, amount } }),
  createTopupOrder: (wallet, amount) => request('/v1/wallet/topups', { method: 'POST', body: { wallet, amount } }),
  confirmTopup: (id, payload = {}) => request(`/v1/wallet/topups/${id}/confirm`, { method: 'POST', body: payload }),

  // Help & support (complaints, feedback, questions)
  getTickets: () => request('/v1/tickets'),
  createTicket: (payload) => request('/v1/tickets', { method: 'POST', body: payload }),
  replyTicket: (id, text) => request(`/v1/tickets/${id}/messages`, { method: 'POST', body: { text } }),

  // Real-time (Server-Sent Events) + Web Push
  eventsUrl: (ticket) => `${BASE}/v1/events${ticket ? `?ticket=${encodeURIComponent(ticket)}` : ''}`,
  streamTicket: () => request('/v1/events/ticket', { method: 'POST', body: {} }),
  pushConfig: () => request('/v1/push/config'),
  pushSubscribe: (sub) => request('/v1/push/subscriptions', { method: 'POST', body: sub }),
  pushUnsubscribe: (endpoint) => request('/v1/push/unsubscribe', { method: 'POST', body: { endpoint } }),

  // Community & Grow Hub
  createPost: (text) => request('/v1/community/posts', { method: 'POST', body: { text } }),
  toggleLikePost: (id) => request(`/v1/community/posts/${id}/like`, { method: 'POST' }),
  addCrop: (payload) => request('/v1/crops', { method: 'POST', body: payload })
};
