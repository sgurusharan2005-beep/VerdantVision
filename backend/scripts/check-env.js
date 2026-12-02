/* Validate configuration and every external connection without starting the server.
   Run it in CI/CD or right after setting env vars on a new cloud: npm run check:env */
const ok = m => console.log(`  ✓ ${m}`), bad = m => { console.log(`  ✗ ${m}`); process.exitCode = 1; };
let config;
try { ({ default: config } = await import('../src/config/index.js')); ok(`config valid (${config.NODE_ENV})`); }
catch (e) { console.error(e.message); process.exit(1); }

const { default: db } = await import('../src/db/index.js');
try {
  const [{ version }] = (await db.raw('select version()')).rows;
  ok(`database reachable — ${version.split(',')[0]}`);
  const [done, pending] = await db.migrate.list();
  pending.length ? bad(`${pending.length} pending migration(s): run npm run db:migrate`) : ok(`schema up to date (${done.length} migrations)`);
  const [{ n }] = await db('admins').where({ active: true, role: 'super_admin' }).count({ n: '*' }).catch(() => [{ n: 0 }]);
  n ? ok(`${n} active super admin(s)`) : bad('no super admin yet: run npm run db:seed (SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD)');
} catch (e) { bad(`database: ${e.message}`); }

try { const { storage } = await import('../src/adapters/storage.js'); const s = await storage(); await s.health(); ok(`storage "${s.name}" reachable → ${s.baseUrl}`); }
catch (e) { bad(`storage: ${e.message}`); }

ok(`SMS driver: ${config.SMS_DRIVER}${config.SMS_DRIVER === 'console' ? ' (codes only in logs)' : ''}`);
ok(`payment driver: ${config.PAYMENT_DRIVER}${config.PAYMENT_DRIVER === 'demo' ? ' (no real money)' : ''}`);
ok(`CORS origins: ${config.CORS_ORIGINS.length ? config.CORS_ORIGINS.join(', ') : 'any (development)'}`);
await db.destroy();
