/* Lock the public schema against hosted "Data API" roles.

   Supabase (and similar hosts) auto-expose every table in `public` over a REST/GraphQL
   API to the `anon` and `authenticated` roles, using a key that ships inside frontends.
   This app never uses that API — all access goes through our Node backend, which
   connects as the table owner — so those roles must see nothing (users, password
   hashes, wallets, OTP codes…).

   • Revoke all privileges from anon/authenticated on existing tables, sequences and
     functions, and on anything created later (default privileges).
   • Enable row level security with no policies on every table, as defence in depth:
     even a stray GRANT then returns zero rows. The backend's role owns the tables,
     so RLS does not apply to it.

   On plain PostgreSQL (local, AWS RDS, GCP Cloud SQL) those roles don't exist and the
   role part is skipped; enabling RLS there is harmless for the owning role. */

const ROLES = ['anon', 'authenticated'];

async function existingRoles(knex) {
  const { rows } = await knex.raw('select rolname from pg_roles where rolname = any(?)', [ROLES]);
  return rows.map(r => r.rolname);
}

async function publicTables(knex) {
  const { rows } = await knex.raw("select tablename from pg_tables where schemaname = 'public'");
  return rows.map(r => r.tablename);
}

export async function up(knex) {
  for (const t of await publicTables(knex)) await knex.raw('alter table ?? enable row level security', [t]);

  const roles = await existingRoles(knex);
  if (!roles.length) return;
  const list = roles.map(r => `"${r}"`).join(', ');
  await knex.raw(`revoke all on all tables in schema public from ${list}`);
  await knex.raw(`revoke all on all sequences in schema public from ${list}`);
  await knex.raw(`revoke all on all functions in schema public from ${list}`);
  await knex.raw(`alter default privileges in schema public revoke all on tables from ${list}`);
  await knex.raw(`alter default privileges in schema public revoke all on sequences from ${list}`);
  await knex.raw(`alter default privileges in schema public revoke all on functions from ${list}`);
}

export async function down(knex) {
  for (const t of await publicTables(knex)) await knex.raw('alter table ?? disable row level security', [t]);
  // Grants are deliberately not restored: re-exposing data must be a conscious decision.
}
