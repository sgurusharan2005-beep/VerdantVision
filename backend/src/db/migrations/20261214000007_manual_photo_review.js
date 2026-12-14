/* Photo verification now means a person looks at the photos. Databases seeded earlier have the
   old automatic mode stored, so switch them. Admins can still change it under Verifications. */
export async function up(knex) {
  await knex('settings').where({ key: 'verifyMode' }).update({ value: JSON.stringify('manual') });
}
export async function down(knex) {
  await knex('settings').where({ key: 'verifyMode' }).update({ value: JSON.stringify('auto') });
}
