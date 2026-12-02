/* Express application (no network listener here — server.js starts it; tests import it directly). */
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { pinoHttp } from 'pino-http';
import { resolve } from 'node:path';
import config from './config/index.js';
import logger from './lib/logger.js';
import { ping } from './db/index.js';
import { safeEqual } from './lib/util.js';
import { unauthorized, forbidden } from './lib/errors.js';
import { requestId, apiLimiter, notFoundHandler, errorHandler } from './middleware/index.js';
import { storage } from './adapters/storage.js';
import { runJob } from './jobs/index.js';
import authRoutes from './modules/auth/routes.js';
import accountRoutes from './modules/account/routes.js';
import metaRoutes from './modules/meta/routes.js';
import { publicRouter as productPublic, sellerRouter, uploadRouter } from './modules/products/routes.js';
import dealRoutes from './modules/deals/routes.js';
import { walletRouter, webhookRouter } from './modules/wallet/routes.js';
import adminRoutes from './modules/admin/index.js';
import clientRoutes from './modules/client/routes.js';
import { eventsRouter, pushRouter, adminEventsRouter } from './realtime/routes.js';
import { realtimeStatus } from './realtime/index.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy); // correct client IPs behind ALB / Cloud Run / API Gateway
  app.set('etag', false);

  app.use(requestId);
  app.use(pinoHttp({
    logger, genReqId: req => req.id,
    autoLogging: { ignore: req => req.url.startsWith('/health') },
    quietReqLogger: true,
    customLogLevel: (req, res, err) => (err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info'),
    // Stream tickets are short-lived, but still never written to logs.
    serializers: { req: req => ({ id: req.id, method: req.method, url: req.url.replace(/([?&]ticket=)[^&]*/, '$1[redacted]') }), res: res => ({ statusCode: res.statusCode }) }
  }));
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({
    // Development with no list = allow all; production requires an explicit list (enforced in config).
    origin: config.CORS_ORIGINS.length ? config.CORS_ORIGINS : true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Authorization', 'Content-Type', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id', 'Retry-After'],
    maxAge: 600
  }));

  /* Health: liveness = process is up; readiness = can serve traffic (DB reachable). */
  app.get('/health/live', (req, res) => res.json({ status: 'ok' }));
  app.get('/health', async (req, res) => {
    try { await ping(); res.json({ status: 'ok', db: 'ok' }); } catch { res.status(503).json({ status: 'unavailable', db: 'down' }); }
  });
  app.get('/health/ready', async (req, res) => {
    try { await ping(); res.json({ status: 'ok', db: 'ok', realtime: realtimeStatus() }); }
    catch (err) { req.log.error({ err }, 'readiness failed'); res.status(503).json({ status: 'unavailable', db: 'down' }); }
  });

  // Provider webhooks need the raw body, so they are mounted before the JSON parser.
  app.use('/v1/payments/webhooks', webhookRouter);

  app.use(express.json({ limit: '8mb' })); // listings may carry a few base64 photos
  app.use('/v1', apiLimiter);

  app.use('/v1/meta', metaRoutes);
  app.use('/v1/events', eventsRouter);             // Server-Sent Events: live updates for the customer app
  app.use('/v1/push', pushRouter);                 // Web Push subscriptions
  app.use('/v1/admin/events', adminEventsRouter);  // before /v1/admin: streams open with a ticket, not a Bearer header
  app.use('/v1', clientRoutes); // bootstrap, demo-login, cart, instant top-up, community, crops
  app.use('/v1/auth', authRoutes);
  app.use('/v1/uploads', uploadRouter);
  app.use('/v1/me/products', sellerRouter);
  app.use('/v1/deals', dealRoutes);
  app.use('/v1/wallet', walletRouter);
  app.use('/v1/admin', adminRoutes);
  app.use('/v1', productPublic);
  app.use('/v1', accountRoutes);

  /* Scheduled jobs over HTTPS (Cloud Scheduler / EventBridge). Disabled unless JOBS_TOKEN is set. */
  app.post('/internal/jobs/:name', async (req, res) => {
    if (!config.JOBS_TOKEN) throw forbidden('Jobs endpoint is disabled (set JOBS_TOKEN).');
    const token = (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
    if (!safeEqual(token, config.JOBS_TOKEN)) throw unauthorized('Bad job token.');
    res.json({ data: await runJob(req.params.name) });
  });

  /* Local file storage (development). In the cloud, photos are served by S3/GCS/CDN directly. */
  if (config.STORAGE_DRIVER === 'local') {
    app.use('/files', express.static(resolve(config.rootDir, config.STORAGE_LOCAL_DIR), { maxAge: '7d', immutable: true, fallthrough: false, dotfiles: 'deny' }));
  }

  app.get('/', (req, res) => res.json({ name: config.APP_NAME, docs: 'See backend/docs/API.md', health: '/health/ready' }));
  app.use(notFoundHandler);
  app.use(errorHandler);
  storage().catch(err => logger.error({ err }, 'Storage adapter failed to initialise'));
  return app;
}
