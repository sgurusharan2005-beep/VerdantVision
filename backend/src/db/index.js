/* =====================================================================
   DATABASE — PostgreSQL through Knex.

   Portable by design: the only input is DATABASE_URL (+ DB_SSL). Works with a
   local Postgres, AWS RDS / Aurora PostgreSQL, GCP Cloud SQL (TCP or the
   /cloudsql unix socket: postgres://user:pass@/db?host=/cloudsql/PROJECT:REGION:INSTANCE),
   Neon, or Supabase used as plain Postgres. Only standard SQL + jsonb is used.

   Conventions:
   • Columns are snake_case in SQL, camelCase in JS (converted here, top-level keys only,
     so JSON documents inside jsonb columns are returned untouched).
   • NUMERIC → JS number (money is NUMERIC(12,2) and always rounded with round2).
   • timestamptz → epoch milliseconds, the format both frontends already use.
   ===================================================================== */
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import knexLib from 'knex';
import pg from 'pg';
import config from '../config/index.js';
import logger from '../lib/logger.js';

const { types } = pg;
const parseTs = types.getTypeParser(types.builtins.TIMESTAMPTZ);
types.setTypeParser(types.builtins.NUMERIC, v => (v === null ? null : Number(v)));
types.setTypeParser(types.builtins.INT8, v => (v === null ? null : Number(v)));   // count(*) results; ids are text
types.setTypeParser(types.builtins.TIMESTAMPTZ, v => (v === null ? null : parseTs(v).getTime()));

const toSnake = s => s.replace(/[A-Z]/g, c => `_${c.toLowerCase()}`);
const toCamel = s => s.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());
const camelRow = row => {
  if (!row || typeof row !== 'object' || Array.isArray(row) || row instanceof Date) return row;
  const out = {};
  for (const k of Object.keys(row)) out[toCamel(k)] = row[k];
  return out;
};

function sslOption() {
  if (config.DB_SSL === 'disable') return false;
  if (config.DB_SSL === 'require') return { rejectUnauthorized: false }; // encrypted; use verify-full + DB_SSL_CA to also verify identity
  const ca = config.DB_SSL_CA && existsSync(config.DB_SSL_CA) ? readFileSync(config.DB_SSL_CA, 'utf8') : config.DB_SSL_CA;
  return { rejectUnauthorized: true, ...(ca ? { ca } : {}) };
}

export function makeKnex(connectionString = config.DATABASE_URL) {
  return knexLib({
    client: 'pg',
    connection: { connectionString, ssl: sslOption(), application_name: config.APP_NAME },
    pool: {
      min: config.DB_POOL_MIN,
      max: config.DB_POOL_MAX,
      // Per-connection safety: a runaway query can't hold a connection forever.
      afterCreate: (conn, done) => conn.query(`SET statement_timeout = ${Number(config.DB_STATEMENT_TIMEOUT_MS)}; SET TIME ZONE 'UTC'`, err => done(err, conn))
    },
    acquireConnectionTimeout: 10000,
    wrapIdentifier: (value, orig) => orig(value === '*' ? value : toSnake(value)),
    postProcessResponse: result => (Array.isArray(result) ? result.map(camelRow) : camelRow(result)),
    migrations: { tableName: 'knex_migrations', directory: fileURLToPath(new URL('./migrations', import.meta.url)), loadExtensions: ['.js'] },
    log: { warn: m => logger.warn({ knex: m }, 'knex warning'), error: m => logger.error({ knex: m }, 'knex error'), deprecate: m => logger.warn(m), debug: () => {} }
  });
}

export const db = makeKnex();
export default db;

/** Readiness probe: cheap round-trip to the database. */
export async function ping() {
  await db.raw('select 1');
  return true;
}

/** Run `fn(trx)` in a transaction. Money and stock changes always go through here. */
export const tx = fn => db.transaction(fn);
