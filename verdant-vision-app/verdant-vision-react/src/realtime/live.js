/* Live updates from the API (Server-Sent Events).

   The server sends small "something changed" signals — { topics: ['products', 'deals', …],
   notifications?: [ids] } — never data. We react by refetching through the normal API,
   so what each person sees is always permission-checked on the server.

   Connection lifecycle:
   • each (re)connect asks for a fresh 60-second stream ticket (EventSource can't send headers);
   • on any error we close and reconnect ourselves with backoff (1 s → 30 s), because
     the browser's auto-retry would reuse an expired ticket;
   • after a reconnect the server sends `ready`; we refetch once to catch anything missed. */
import { api, getToken } from '../api/client';

export function connectLive({ onChange, onReady, onStatus }) {
  let es = null, stopped = false, retryMs = 1000, timer = null, everConnected = false;

  const schedule = () => {
    if (stopped) return;
    onStatus?.('reconnecting');
    clearTimeout(timer);
    timer = setTimeout(open, retryMs);
    retryMs = Math.min(retryMs * 2, 30000);
  };

  async function open() {
    if (stopped) return;
    let ticket = null;
    try {
      // Signed-in: personal stream (deals, wallet, notifications). Guests: public catalogue only.
      if (getToken()) ticket = (await api.streamTicket())?.ticket || null;
    } catch {
      schedule();
      return;
    }
    if (stopped) return;
    es = new EventSource(api.eventsUrl(ticket));
    es.addEventListener('ready', () => {
      retryMs = 1000;
      onStatus?.('live');
      if (everConnected) onReady?.(); // reconnected: refetch once
      everConnected = true;
    });
    es.addEventListener('change', (e) => {
      try { onChange?.(JSON.parse(e.data)); } catch { /* ignore malformed */ }
    });
    es.onerror = () => {
      es?.close();
      es = null;
      schedule();
    };
  }

  // Come back immediately when the device regains network.
  const onOnline = () => { retryMs = 1000; if (!es) { clearTimeout(timer); open(); } };
  window.addEventListener('online', onOnline);
  open();

  return () => {
    stopped = true;
    clearTimeout(timer);
    window.removeEventListener('online', onOnline);
    es?.close();
  };
}
