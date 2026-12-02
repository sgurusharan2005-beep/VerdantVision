/* Initial schema. Mirrors the data contract of the customer app and admin portal
   (verdant-admin/src/data/constants.js) so their JSON maps 1:1 onto these tables.
   Rules the database itself enforces: valid statuses, non-negative stock and buyer
   wallet, one live account per mobile number, unique payment ids (idempotent top-ups). */

const ts = (t, knex) => {
  t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
};
const money = (t, name) => t.decimal(name, 12, 2).notNullable().defaultTo(0);
const inList = (col, values) => `${col} in (${values.map(v => `'${v}'`).join(',')})`;

export async function up(knex) {
  await knex.schema.createTable('users', t => {
    t.text('id').primary();
    t.text('name').notNullable();
    t.string('mobile', 15).notNullable();
    t.text('email');
    t.text('area');
    t.double('lat');
    t.double('lng');
    t.boolean('is_buyer').notNullable().defaultTo(false);
    t.boolean('is_seller').notNullable().defaultTo(false);
    money(t, 'buyer_wallet');
    money(t, 'seller_wallet');
    t.text('verification').notNullable().defaultTo('none');
    t.jsonb('supply').notNullable().defaultTo('[]');
    t.decimal('rating', 3, 2).notNullable().defaultTo(0);
    t.integer('rating_count').notNullable().defaultTo(0);
    t.text('status').notNullable().defaultTo('active');
    t.text('block_reason');
    t.timestamp('blocked_at', { useTz: true });
    t.text('blocked_by');
    t.boolean('demo').notNullable().defaultTo(false);
    t.timestamp('last_login_at', { useTz: true });
    ts(t, knex);
    t.check(inList('verification', ['none', 'pending', 'verified']));
    t.check(inList('status', ['active', 'blocked']));
    t.check('buyer_wallet >= 0', [], 'users_buyer_wallet_non_negative');
  });
  // One real account per mobile number. Sample (demo) rows are exempt so seeded fraud patterns can exist.
  await knex.raw('create unique index users_mobile_unique on users (mobile) where demo = false');
  await knex.raw('create index users_created_idx on users (created_at desc)');

  await knex.schema.createTable('user_notes', t => {
    t.text('id').primary();
    t.text('user_id').notNullable().references('users.id').onDelete('CASCADE');
    t.text('by').notNullable();
    t.text('text').notNullable();
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.index(['user_id', 'created_at']);
  });

  await knex.schema.createTable('admins', t => {
    t.text('id').primary();
    t.text('email').notNullable();
    t.text('name').notNullable();
    t.text('role').notNullable();
    t.text('password_hash').notNullable();
    t.boolean('active').notNullable().defaultTo(true);
    t.boolean('must_change_password').notNullable().defaultTo(false);
    t.integer('failed_logins').notNullable().defaultTo(0);
    t.timestamp('locked_until', { useTz: true });
    t.timestamp('last_login_at', { useTz: true });
    t.text('created_by');
    ts(t, knex);
    t.check(inList('role', ['super_admin', 'operations', 'finance', 'support']));
  });
  await knex.raw('create unique index admins_email_unique on admins (lower(email))');

  await knex.schema.createTable('products', t => {
    t.text('id').primary();
    t.text('seller_id').notNullable().references('users.id').onDelete('CASCADE');
    t.text('name').notNullable();
    t.text('category').notNullable();
    t.text('emoji');
    t.text('unit').notNullable().defaultTo('kg');
    t.jsonb('images').notNullable().defaultTo('[]');
    money(t, 'price');
    t.decimal('qty', 12, 2).notNullable().defaultTo(0);
    t.jsonb('slots').notNullable().defaultTo('[]');
    t.timestamp('harvest_date', { useTz: true });
    t.text('description').notNullable().defaultTo('');
    t.boolean('pesticide_free').notNullable().defaultTo(false);
    t.jsonb('methods').notNullable().defaultTo('[]');
    t.text('status').notNullable().defaultTo('draft');
    t.text('verify_id');
    t.text('verify_mode');
    t.timestamp('submitted_at', { useTz: true });
    t.timestamp('verify_at', { useTz: true });      // automatic verification is due at this time
    t.timestamp('verified_at', { useTz: true });
    t.text('review_outcome');
    t.text('decline_reason');
    t.jsonb('reviews').notNullable().defaultTo('[]');
    t.boolean('featured').notNullable().defaultTo(false);
    t.boolean('hidden').notNullable().defaultTo(false);
    t.text('hidden_reason');
    t.timestamp('hidden_at', { useTz: true });
    t.text('hidden_by');
    t.boolean('paused_by_admin').notNullable().defaultTo(false);
    ts(t, knex);
    t.check(inList('status', ['draft', 'pending', 'verified', 'declined', 'live', 'paused', 'soldout']));
    t.check('qty >= 0', [], 'products_qty_non_negative');
    t.check('price >= 0', [], 'products_price_non_negative');
    t.index(['seller_id']);
    t.index(['status', 'hidden']);
    t.index(['category']);
  });

  await knex.schema.createTable('deals', t => {
    t.text('id').primary();
    t.text('buyer_id').notNullable().references('users.id').onDelete('RESTRICT');
    t.text('seller_id').notNullable().references('users.id').onDelete('RESTRICT');
    t.text('product_id').references('products.id').onDelete('SET NULL');
    t.text('name').notNullable();
    t.text('emoji');
    t.text('unit');
    t.decimal('qty', 12, 2).notNullable();
    money(t, 'unit_price');
    money(t, 'amount');
    money(t, 'fee');
    t.text('status').notNullable().defaultTo('pending');
    money(t, 'refund');
    money(t, 'commission');
    t.smallint('rated').notNullable().defaultTo(0);
    t.text('review');
    t.jsonb('review_hidden');
    t.jsonb('review_checked');
    t.text('cancelled_by');
    t.text('cancel_reason');
    t.jsonb('dispute');
    t.jsonb('admin_notes').notNullable().defaultTo('[]');
    t.timestamp('accepted_at', { useTz: true });
    t.timestamp('received_at', { useTz: true });
    t.timestamp('closed_at', { useTz: true });
    ts(t, knex);
    t.check(inList('status', ['pending', 'accepted', 'received', 'rejected', 'cancelled']));
    t.check('rated between 0 and 5', [], 'deals_rated_range');
    t.check('buyer_id <> seller_id', [], 'deals_not_self');
    t.index(['buyer_id', 'created_at']);
    t.index(['seller_id', 'created_at']);
    t.index(['status']);
  });

  await knex.schema.createTable('deal_messages', t => {
    t.text('id').primary();
    t.text('deal_id').notNullable().references('deals.id').onDelete('CASCADE');
    t.text('from_id').notNullable();
    t.text('text').notNullable();
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.index(['deal_id', 'created_at']);
  });

  // Append-only wallet ledger. users.*_wallet is the running balance; every change writes one row here in the same transaction.
  await knex.schema.createTable('txns', t => {
    t.text('id').primary();
    t.text('user_id').notNullable().references('users.id').onDelete('CASCADE');
    t.text('wallet').notNullable();
    t.decimal('amount', 12, 2).notNullable();
    t.decimal('balance_after', 12, 2);
    t.text('title').notNullable();
    t.text('ref_type');
    t.text('ref_id');
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.check(inList('wallet', ['buyer', 'seller']));
    t.index(['user_id', 'created_at']);
    t.index(['created_at']);
  });

  await knex.schema.createTable('notifications', t => {
    t.text('id').primary();
    t.text('user_id').notNullable().references('users.id').onDelete('CASCADE');
    t.text('role');
    t.text('icon');
    t.text('title').notNullable();
    t.text('body');
    t.jsonb('link');
    t.boolean('read').notNullable().defaultTo(false);
    t.boolean('from_admin').notNullable().defaultTo(false);
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.index(['user_id', 'created_at']);
  });

  await knex.schema.createTable('tickets', t => {
    t.text('id').primary();
    t.text('type');
    t.text('user_id').notNullable().references('users.id').onDelete('CASCADE');
    t.text('role');
    t.text('reason').notNullable();
    t.text('details').notNullable().defaultTo('');
    t.text('deal_id');
    t.text('product_id');
    t.text('status').notNullable().defaultTo('open');
    t.text('assignee');
    t.text('resolution');
    money(t, 'refund');
    t.timestamp('resolved_at', { useTz: true });
    t.text('resolved_by');
    t.timestamp('first_response_at', { useTz: true });
    t.timestamp('reopened_at', { useTz: true });
    t.jsonb('notes').notNullable().defaultTo('[]');
    ts(t, knex);
    t.check(inList('status', ['open', 'in_progress', 'waiting', 'resolved', 'closed']));
    t.index(['status', 'created_at']);
    t.index(['user_id']);
  });

  await knex.schema.createTable('adjustments', t => {
    t.text('id').primary();
    t.text('user_id').notNullable().references('users.id').onDelete('CASCADE');
    t.text('wallet').notNullable();
    t.decimal('amount', 12, 2).notNullable();
    t.text('reason').notNullable();
    t.text('requested_by').notNullable();
    t.text('status').notNullable().defaultTo('pending');
    t.text('decided_by');
    t.timestamp('decided_at', { useTz: true });
    t.text('note');
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.check(inList('wallet', ['buyer', 'seller']));
    t.check(inList('status', ['pending', 'approved', 'rejected', 'withdrawn']));
    t.index(['status', 'created_at']);
  });

  await knex.schema.createTable('audit_log', t => {
    t.bigIncrements('id');
    t.timestamp('at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.text('by').notNullable();
    t.text('role');
    t.text('action').notNullable();
    t.text('detail').notNullable().defaultTo('');
    t.jsonb('ref');
    t.text('ip');
    t.text('request_id');
    t.index(['at']);
  });
  await knex.raw("create index audit_ref_idx on audit_log ((ref->>'id'))");

  await knex.schema.createTable('settings', t => {
    t.text('key').primary();
    t.jsonb('value').notNullable();
    t.text('updated_by');
    t.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  await knex.schema.createTable('broadcasts', t => {
    t.text('id').primary();
    t.text('title').notNullable();
    t.text('msg').notNullable();
    t.text('audience').notNullable();
    t.text('type').notNullable();
    t.boolean('active').notNullable().defaultTo(true);
    t.integer('reach').notNullable().defaultTo(0);
    t.text('by').notNullable();
    t.timestamp('ended_at', { useTz: true });
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  await knex.schema.createTable('admin_messages', t => {
    t.text('id').primary();
    t.text('by').notNullable();
    t.text('title').notNullable();
    t.text('body').notNullable();
    t.text('icon');
    t.text('audience');
    t.text('template');
    t.jsonb('user_ids').notNullable().defaultTo('[]');
    t.integer('delivered').notNullable().defaultTo(0);
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  await knex.schema.createTable('automations', t => {
    t.text('id').primary();
    t.jsonb('rule').notNullable();          // the rule document used by the admin portal (trigger, copy, cooldown, runs…)
    t.boolean('enabled').notNullable().defaultTo(false);
    t.text('updated_by');
    ts(t, knex);
  });

  await knex.schema.createTable('risk_cases', t => {
    t.text('user_id').primary().references('users.id').onDelete('CASCADE');
    t.text('status').notNullable();
    t.text('signature').notNullable().defaultTo('');
    t.text('note');
    t.text('by').notNullable();
    t.timestamp('at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.check(inList('status', ['watch', 'cleared']));
  });

  await knex.schema.createTable('otp_codes', t => {
    t.bigIncrements('id');
    t.string('mobile', 15).notNullable();
    t.text('purpose').notNullable();
    t.text('code_hash').notNullable();
    t.integer('attempts').notNullable().defaultTo(0);
    t.timestamp('expires_at', { useTz: true }).notNullable();
    t.timestamp('consumed_at', { useTz: true });
    t.text('ip');
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.index(['mobile', 'created_at']);
  });

  await knex.schema.createTable('refresh_tokens', t => {
    t.text('id').primary();
    t.text('subject_type').notNullable();
    t.text('subject_id').notNullable();
    t.text('token_hash').notNullable().unique();
    t.text('family_id').notNullable();      // all rotations of one sign-in; reuse of an old token revokes the family
    t.timestamp('expires_at', { useTz: true }).notNullable();
    t.timestamp('revoked_at', { useTz: true });
    t.text('replaced_by');
    t.text('user_agent');
    t.text('ip');
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.check(inList('subject_type', ['user', 'admin']));
    t.index(['subject_type', 'subject_id']);
    t.index(['family_id']);
  });

  await knex.schema.createTable('payments', t => {
    t.text('id').primary();
    t.text('user_id').notNullable().references('users.id').onDelete('CASCADE');
    t.text('wallet').notNullable();
    t.decimal('amount', 12, 2).notNullable();
    t.text('provider').notNullable();
    t.text('provider_order_id').unique();
    t.text('provider_payment_id').unique();   // a payment can credit a wallet only once
    t.text('status').notNullable().defaultTo('created');
    t.jsonb('raw');
    t.timestamp('paid_at', { useTz: true });
    ts(t, knex);
    t.check(inList('wallet', ['buyer', 'seller']));
    t.check(inList('status', ['created', 'paid', 'failed']));
    t.check('amount > 0', [], 'payments_amount_positive');
    t.index(['user_id', 'created_at']);
  });
}

export async function down(knex) {
  for (const tbl of ['payments', 'refresh_tokens', 'otp_codes', 'risk_cases', 'automations', 'admin_messages', 'broadcasts', 'settings',
    'audit_log', 'adjustments', 'tickets', 'notifications', 'txns', 'deal_messages', 'deals', 'products', 'admins', 'user_notes', 'users']) {
    await knex.schema.dropTableIfExists(tbl);
  }
}
