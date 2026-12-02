/* Admin portal features stored server-side:
   • custom roles (role keys are no longer limited to the 4 built-ins) + per-admin permission overrides
   • saved views (filters admins name and optionally share)
   • automation cooldown hits (who got which automated message when) */
export async function up(knex) {
  await knex.raw('alter table admins drop constraint if exists admins_role_check');
  await knex.schema.alterTable('admins', t => { t.jsonb('perm_overrides'); });

  await knex.schema.createTable('saved_views', t => {
    t.text('id').primary();
    t.text('page').notNullable();
    t.text('name').notNullable();
    t.boolean('shared').notNullable().defaultTo(false);
    t.text('owner').notNullable();
    t.jsonb('params').notNullable().defaultTo('{}');
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.index(['page']);
  });

  await knex.schema.createTable('automation_hits', t => {
    t.text('rule_id').notNullable();
    t.text('user_id').notNullable().references('users.id').onDelete('CASCADE');
    t.timestamp('at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.primary(['rule_id', 'user_id']);
  });
}

export async function down(knex) {
  await knex.schema.dropTableIfExists('automation_hits');
  await knex.schema.dropTableIfExists('saved_views');
  await knex.schema.alterTable('admins', t => { t.dropColumn('perm_overrides'); });
  // Custom roles don't exist before this migration: fall back to the most limited built-in role.
  await knex.raw("update admins set role = 'support' where role not in ('super_admin','operations','finance','support')");
  await knex.raw("alter table admins add constraint admins_role_check check (role in ('super_admin','operations','finance','support'))");
}
