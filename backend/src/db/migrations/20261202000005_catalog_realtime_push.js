/* Catalogue photos, real-time change feed, Web Push.

   1. products.catalog_slug — which common catalogue photo a listing shows first.
   2. push_subscriptions    — browser Web Push endpoints per customer (one per device/browser).
   3. notifications.push_status — the notifications table doubles as the push outbox:
        pending → sending → sent | none (no devices) | failed.  Rows that existed before
        this migration are 'skipped' so nobody gets a burst of old pushes.
   4. vv_emit_change() trigger → pg_notify('vv_events', …) after every write to the tables
      the apps display. Each API instance LISTENs and fans changes out over Server-Sent
      Events. Because it is a database trigger, every writer (customer API, admin API,
      jobs, SQL console) is covered, and NOTIFY is delivered only on COMMIT.
      Standard PostgreSQL: works on Supabase, AWS RDS/Aurora and GCP Cloud SQL alike. */
import { resolveCatalogSlug } from '../../domain/catalog.js';

// Tables whose changes are pushed. Broadcast tables are visible to every customer;
// the rest go to the users named in the row (and always to staff streams).
const TABLES = ['users', 'products', 'deals', 'deal_messages', 'notifications', 'txns', 'posts', 'post_likes', 'crops', 'carts',
  'tickets', 'adjustments', 'payments', 'settings', 'broadcasts', 'admin_messages', 'risk_cases', 'admins', 'saved_views', 'automations'];

export async function up(knex) {
  await knex.schema.alterTable('products', t => { t.text('catalog_slug'); });
  const rows = await knex('products').select('id', 'name');
  for (const r of rows) {
    const slug = resolveCatalogSlug(r.name);
    if (slug) await knex('products').where({ id: r.id }).update({ catalog_slug: slug });
  }

  await knex.schema.createTable('push_subscriptions', t => {
    t.text('id').primary();
    t.text('user_id').notNullable().references('users.id').onDelete('CASCADE');
    t.text('endpoint').notNullable().unique();
    t.text('p256dh').notNullable();
    t.text('auth').notNullable();
    t.text('user_agent');
    t.integer('failures').notNullable().defaultTo(0);
    t.timestamp('last_success_at', { useTz: true });
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.index(['user_id']);
  });
  await knex.raw('alter table push_subscriptions enable row level security');

  await knex.schema.alterTable('notifications', t => {
    t.text('push_status').notNullable().defaultTo('skipped');
    t.timestamp('pushed_at', { useTz: true });
  });
  await knex.raw("alter table notifications alter column push_status set default 'pending'");
  await knex.raw("alter table notifications add constraint notifications_push_status_check check (push_status in ('pending','sending','sent','none','failed','skipped'))");
  await knex.raw("create index notifications_push_pending_idx on notifications (created_at) where push_status in ('pending','sending')");

  await knex.raw(`
    create or replace function vv_emit_change() returns trigger language plpgsql as $$
    declare
      j jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
      who text[] := array_remove(array[
        j->>'user_id', j->>'buyer_id', j->>'seller_id',
        case when tg_table_name = 'users' then j->>'id' end
      ], null);
      d record;
    begin
      if tg_table_name = 'deal_messages' then
        select buyer_id, seller_id into d from deals where id = j->>'deal_id';
        if found then who := array[d.buyer_id, d.seller_id]; end if;
      end if;
      perform pg_notify('vv_events', json_build_object(
        't', tg_table_name,
        'op', left(tg_op, 1),
        'u', who,
        'b', tg_table_name in ('products', 'posts', 'post_likes', 'settings'),
        'n', case when tg_table_name = 'notifications' and tg_op = 'INSERT' then j->>'id' end
      )::text);
      return null;
    end $$`);
  for (const t of TABLES) {
    await knex.raw(`create trigger vv_emit_change after insert or update or delete on ?? for each row execute function vv_emit_change()`, [t]);
  }
}

export async function down(knex) {
  for (const t of TABLES) await knex.raw('drop trigger if exists vv_emit_change on ??', [t]);
  await knex.raw('drop function if exists vv_emit_change()');
  await knex.raw('drop index if exists notifications_push_pending_idx');
  await knex.raw('alter table notifications drop constraint if exists notifications_push_status_check');
  await knex.schema.alterTable('notifications', t => { t.dropColumn('push_status'); t.dropColumn('pushed_at'); });
  await knex.schema.dropTableIfExists('push_subscriptions');
  await knex.schema.alterTable('products', t => { t.dropColumn('catalog_slug'); });
}
