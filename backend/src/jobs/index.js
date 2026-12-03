/* =====================================================================
   Scheduled jobs. Cloud-neutral: the API never runs its own timers in production
   (instances scale to zero / to many). Trigger jobs from outside instead:
     • AWS: EventBridge Scheduler → ECS RunTask `npm run job -- <name>`, or → HTTPS
     • GCP: Cloud Scheduler → POST https://api…/internal/jobs/<name> (Bearer JOBS_TOKEN),
            or a Cloud Run Job running `npm run job -- <name>`
     • Local: `npm run job -- <name>`
   Each job is idempotent, so a retry or an overlapping run is harmless.
   ===================================================================== */
import db from '../db/index.js';
import { settleAutoVerify } from '../modules/products/service.js';
import { drainPush } from '../realtime/push-outbox.js';

export const JOBS = {
  /** Approve listings whose automatic photo check is due (also happens lazily on read). Every minute. */
  'auto-verify': async () => ({ approved: await settleAutoVerify() }),

  /** Send pending push notifications. API instances do this instantly via the realtime feed;
      schedule it every minute as the safety net on platforms that pause idle instances. */
  push: async () => drainPush(),

  /** Delete spent OTPs and dead sessions. Daily. */
  housekeeping: async () => {
    const otps = await db('otp_codes').where('createdAt', '<', new Date(Date.now() - 7 * 86400e3)).del();
    const tokens = await db('refresh_tokens').where('expiresAt', '<', new Date(Date.now() - 86400e3)).del();
    const payments = await db('payments').where({ status: 'created' }).where('createdAt', '<', new Date(Date.now() - 2 * 86400e3)).update({ status: 'failed', updatedAt: db.fn.now() });
    return { otps, tokens, abandonedPayments: payments };
  }
};

export async function runJob(name) {
  const fn = JOBS[name];
  if (!fn) throw Object.assign(new Error(`Unknown job "${name}". Available: ${Object.keys(JOBS).join(', ')}`), { status: 404, code: 'NOT_FOUND' });
  const started = Date.now();
  const result = await fn();
  return { job: name, ms: Date.now() - started, result };
}

/* In-process ticker for the time-critical job. Automatic photo verification is due ~5 s after a
   grower submits; without this, a listing would wait for the external scheduler (≤1 min) or for
   the grower to reopen the app, and buyers wouldn't see it. settleAutoVerify locks each row and
   re-checks its status, so any number of instances (plus the scheduled job) can run it safely. */
let ticker = null, busy = false;
export function startInProcessJobs(log) {
  ticker = setInterval(async () => {
    if (busy) return;
    busy = true;
    try { await settleAutoVerify(); } catch (err) { log?.warn({ err: { message: err.message } }, 'auto-verify tick failed'); } finally { busy = false; }
  }, 2000);
  ticker.unref();
}
export const stopInProcessJobs = () => clearInterval(ticker);
