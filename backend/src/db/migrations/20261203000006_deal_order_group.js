export async function up(knex) {
  await knex.schema.alterTable('deals', (t) => {
    t.string('order_group_id', 40).nullable().index();
  });
}

export async function down(knex) {
  await knex.schema.alterTable('deals', (t) => {
    t.dropColumn('order_group_id');
  });
}
