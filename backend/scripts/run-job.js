/* Run a scheduled job once: npm run job -- <name>   (auto-verify | housekeeping)
   Use this as the command of an ECS scheduled task or a Cloud Run Job. */
import db from '../src/db/index.js';
import { runJob, JOBS } from '../src/jobs/index.js';

const name = process.argv[2];
if (!name) { console.error(`Usage: npm run job -- <name>\nJobs: ${Object.keys(JOBS).join(', ')}`); process.exit(1); }
try { console.log(JSON.stringify(await runJob(name))); }
catch (e) { console.error(`✗ ${e.message}`); process.exitCode = 1; }
finally { await db.destroy(); }
