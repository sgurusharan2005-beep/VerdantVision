/* Saved views → /v1/admin/views */
import { call, fail, enc } from './core';

const PAGES = new Set(['users', 'products', 'deals', 'support', 'audit']);

export function saveView(actor, { page, name, params = {}, shared = false }) {
  if (!PAGES.has(page)) fail('Invalid page for saved view.');
  const cleanName = (name || '').trim();
  if (cleanName.length < 2) fail('Enter a view name (at least 2 characters).');
  if (cleanName.length > 40) fail('Keep view names under 40 characters.');
  return call(actor, null, api => api.post('/v1/admin/views', { page, name: cleanName, params, shared: !!shared }));
}

export function deleteView(actor, id) {
  return call(actor, null, api => api.del(`/v1/admin/views/${enc(id)}`));
}
