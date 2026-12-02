/* Create the database named in DATABASE_URL if it doesn't exist yet (local setup convenience).
   On AWS RDS / Cloud SQL the database is usually created with the instance; this is then a no-op. */
import pg from 'pg';
import config from '../src/config/index.js';

const url = new URL(config.DATABASE_URL);
const name = decodeURIComponent(url.pathname.replace(/^\//, ''));
if (!/^[\w-]+$/.test(name)) { console.error(`Refusing unusual database name "${name}".`); process.exit(1); }
url.pathname = '/postgres';

const client = new pg.Client({ connectionString: url.toString(), ssl: config.DB_SSL === 'disable' ? false : { rejectUnauthorized: config.DB_SSL === 'verify-full' } });
try {
  await client.connect();
  const { rowCount } = await client.query('select 1 from pg_database where datname = $1', [name]);
  if (rowCount) console.log(`✓ Database "${name}" already exists`);
  else { await client.query(`create database "${name}"`); console.log(`✓ Created database "${name}"`); }
} catch (e) {
  console.error(`✗ Could not create "${name}": ${e.message}\n  Check DATABASE_URL in backend/.env (user, password, host, port).`);
  process.exitCode = 1;
} finally { await client.end().catch(() => {}); }
