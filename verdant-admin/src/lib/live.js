/* Live staff feed (Server-Sent Events): any write anywhere in the marketplace — a new
   listing, a deal, a ticket, a top-up — signals the portal to refetch its snapshot within
   a second. Polling in store.js stays as the fallback when the stream is down.

   EventSource can't send the Bearer header, so each (re)connect first exchanges it for a
   60-second stream ticket. Errors → close and reconnect ourselves with backoff (the
   browser's auto-retry would reuse an expired ticket). */
import { api, readAdminToken } from './api';

const BASE = (import.meta.env?.VITE_API_URL || '').replace(/\/$/, '');

export function connectAdminLive({ onChange, onStatus }) {
  let es = null, stopped = false, retryMs = 1000, timer = null;
  const schedule = () => {
    if (stopped) return;
    onStatus?.(false);
    clearTimeout(timer);
    timer = setTimeout(open, retryMs);
    retryMs = Math.min(retryMs * 2, 30000);
  };
  async function open() {
    if (stopped || !readAdminToken()) return;
    let ticket;
    try { ticket = (await api.post('/v1/admin/events/ticket'))?.ticket; } catch { schedule(); return; }
    if (stopped || !ticket) return;
    es = new EventSource(`${BASE}/v1/admin/events?ticket=${encodeURIComponent(ticket)}`);
    es.addEventListener('ready', () => { retryMs = 1000; onStatus?.(true); onChange?.({ topics: ['resync'] }); });
    es.addEventListener('change', e => { try { onChange?.(JSON.parse(e.data)); } catch { /* ignore */ } });
    es.onerror = () => { es?.close(); es = null; schedule(); };
  }
  open();
  return () => { stopped = true; clearTimeout(timer); es?.close(); onStatus?.(false); };
}
