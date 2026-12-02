/* Schema migrations: node scripts/migrate.js latest | rollback | status | reset
   Run as a one-off step on every deploy BEFORE new API instances start
   (ECS one-off task / Cloud Run Job / CI step). Knex takes a lock, so parallel runs are safe. */
import db from '../src/db/index.js';
import config from '../src/config/index.js';

const cmd = process.argv[2] || 'latest';
try {
  if (cmd === 'latest') {
    const [batch, files] = await db.migrate.latest();
    console.log(files.length ? `✓ Batch ${batch}: ${files.join(', ')}` : '✓ Already up to date');
  } else if (cmd === 'rollback') {
    const [batch, files] = await db.migrate.rollback();
    console.log(files.length ? `✓ Rolled back batch ${batch}: ${files.join(', ')}` : 'Nothing to roll back');
  } else if (cmd === 'status') {
    const [done, pending] = await db.migrate.list();
    console.log(`Applied: ${done.length}\n${done.map(f => `  ✓ ${f.name}`).join('\n')}\nPending: ${pending.length}\n${pending.map(f => `  • ${f.file}`).join('\n')}`);
  } else if (cmd === 'reset') {
    if (config.isProd) throw new Error('reset is disabled in production');
    await db.migrate.rollback(undefined, true);
    const [, files] = await db.migrate.latest();
    console.log(`✓ Reset: ${files.join(', ')}`);
  } else throw new Error(`Unknown command "${cmd}" (latest | rollback | status | reset)`);
} catch (e) {
  console.error(`✗ Migration failed: ${e.message}`);
  process.exitCode = 1;
} finally { await db.destroy(); }
