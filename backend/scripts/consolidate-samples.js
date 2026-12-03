/* Keep the sample PRODUCTS, remove every other sample record, and give all of those products
   to ONE real seller account, so every order for them reaches that account.

     node scripts/consolidate-samples.js --name "Verdant Farms" --mobile 9876543210 [--area Guindy] --dry-run
     node scripts/consolidate-samples.js --name "Verdant Farms" --mobile 9876543210 [--area Guindy]

   One transaction (all or nothing):
   1. Owner: the existing account with that mobile (gets the seller role) or a new one.
      Verified grower, so the listings stay live. Signs in with that mobile + OTP like anyone.
   2. Every product of a sample (demo=true) seller → owned by that account.
   3. Orders: ones placed by real buyers with a sample seller move to the owner (they still
      reach a real person); orders by sample buyers are deleted with their messages.
   4. Sample community posts (and their likes), sample users and the old seeded demo staff
      logins (ops@/finance@/support@ with published passwords) are deleted.
   The audit log keeps a record. Safe to re-run: with nothing sample left it changes nothing. */
import db from '../src/db/index.js';
import { AREAS } from '../src/domain/constants.js';
import { newId } from '../src/lib/util.js';
import { audit } from '../src/domain/common.js';

const arg = k => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : undefined; };
const dry = process.argv.includes('--dry-run');
const name = (arg('name') || '').trim();
const mobile = (arg('mobile') || '').replace(/\D/g, '');
const area = arg('area') || 'Guindy';
if (!name || !/^[6-9]\d{9}$/.test(mobile) || !AREAS[area]) {
  console.error('Usage: node scripts/consolidate-samples.js --name "Seller name" --mobile 98XXXXXXXX [--area Guindy] [--dry-run]');
  process.exit(1);
}
const DEMO_STAFF = ['ops@verdantvision.in', 'finance@verdantvision.in', 'support@verdantvision.in'];

class DryRun extends Error {}
try {
  await db.transaction(async trx => {
    const sample = await trx('users').where({ demo: true }).select('id', 'name');
    const sampleIds = sample.map(u => u.id);

    // 1. Owner account
    let owner = await trx('users').where({ mobile, demo: false }).first();
    const existed = !!owner;
    const [lat, lng] = AREAS[area];
    if (owner) {
      await trx('users').where({ id: owner.id }).update({ isSeller: true, verification: 'verified', updatedAt: trx.fn.now() });
    } else {
      [owner] = await trx('users').insert({ id: newId('u'), name, mobile, area, lat, lng, isSeller: true, isBuyer: true, verification: 'verified', supply: '[]' }).returning('*');
    }
    console.log(`  owner account .................. ${owner.name} (+91 ${mobile}) — ${existed ? 'existing account, seller role on' : 'new account'}`);

    // 2. Products
    const moved = sampleIds.length ? await trx('products').whereIn('sellerId', sampleIds).update({ sellerId: owner.id, updatedAt: trx.fn.now() }) : 0;

    // 3. Orders
    const realBuyerDeals = sampleIds.length ? await trx('deals').whereIn('sellerId', sampleIds).whereNotIn('buyerId', sampleIds).update({ sellerId: owner.id }) : 0;
    const sampleDeals = sampleIds.length ? await trx('deals').where(q => q.whereIn('buyerId', sampleIds).orWhereIn('sellerId', sampleIds)).pluck('id') : [];
    if (sampleDeals.length) {
      await trx('deal_messages').whereIn('dealId', sampleDeals).del();
      await trx('tickets').whereIn('dealId', sampleDeals).update({ dealId: null });
      await trx('deals').whereIn('id', sampleDeals).del();
    }

    // 4. Sample posts, users, demo staff
    const posts = sampleIds.length ? await trx('posts').whereIn('userId', sampleIds).pluck('id') : [];
    if (posts.length) { await trx('post_likes').whereIn('postId', posts).del(); await trx('posts').whereIn('id', posts).del(); }
    const users = sampleIds.length ? await trx('users').whereIn('id', sampleIds).del() : 0;   // cascades wallets, carts, notifications…
    const staff = await trx('admins').whereRaw('lower(email) = any(?)', [DEMO_STAFF]).where({ createdBy: 'seed' }).del();

    await audit(trx, { actor: { email: 'script:consolidate-samples', role: 'system' } }, 'Sample data consolidated',
      `${moved} sample products → ${owner.name}; removed ${users} sample users, ${posts.length} posts, ${sampleDeals.length} sample orders, ${staff} demo staff logins`,
      { type: 'user', id: owner.id, userId: owner.id });

    console.log(`  products moved to owner ........ ${moved}`);
    console.log(`  real-buyer orders moved ........ ${realBuyerDeals}`);
    console.log(`  sample orders deleted .......... ${sampleDeals.length}`);
    console.log(`  sample posts deleted ........... ${posts.length}`);
    console.log(`  sample users deleted ........... ${users}${sample.length ? ` (${sample.map(u => u.name).join(', ')})` : ''}`);
    console.log(`  demo staff logins deleted ...... ${staff}`);
    if (dry) throw new DryRun();
  });
  console.log('✓ Done. The owner signs in on the app with that mobile number (OTP) and sees every order in Seller Hub.');
} catch (e) {
  if (e instanceof DryRun) console.log('Dry run: nothing was changed. Run again without --dry-run to apply.');
  else { console.error(`✗ ${e.message}`); process.exitCode = 1; }
} finally { await db.destroy(); }
