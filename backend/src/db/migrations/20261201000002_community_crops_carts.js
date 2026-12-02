/* Customer app features beyond the marketplace core: community posts (+likes),
   the Grow Hub crop tracker, and server-side carts (so a cart follows the user across devices). */
export async function up(knex) {
  await knex.schema.createTable('posts', t => {
    t.text('id').primary();
    t.text('user_id').references('users.id').onDelete('SET NULL');
    t.text('author').notNullable();
    t.text('area');
    t.text('text').notNullable();
    t.integer('likes').notNullable().defaultTo(0);
    t.boolean('hidden').notNullable().defaultTo(false);
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.index(['created_at']);
    t.check('likes >= 0', [], 'posts_likes_non_negative');
  });
  await knex.schema.createTable('post_likes', t => {
    t.text('post_id').notNullable().references('posts.id').onDelete('CASCADE');
    t.text('user_id').notNullable().references('users.id').onDelete('CASCADE');
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.primary(['post_id', 'user_id']); // one like per person per post
  });
  await knex.schema.createTable('crops', t => {
    t.text('id').primary();
    t.text('user_id').notNullable().references('users.id').onDelete('CASCADE');
    t.text('name').notNullable();
    t.text('stage').notNullable().defaultTo('Seedling Germination');
    t.integer('days_to_harvest').notNullable().defaultTo(60);
    t.timestamp('sown_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.index(['user_id']);
  });
  await knex.schema.createTable('carts', t => {
    t.text('user_id').primary().references('users.id').onDelete('CASCADE');
    t.jsonb('items').notNullable().defaultTo('[]');
    t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });
}

export async function down(knex) {
  for (const t of ['carts', 'crops', 'post_likes', 'posts']) await knex.schema.dropTableIfExists(t);
}
