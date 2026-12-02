/* Direct & segment messaging — in-app notifications with personalisation, outbox and audit. */
import { call, fail } from './core';

export const MAX_RECIPIENTS = 1000;
export const fill = (text, u) => String(text || '')
  .replaceAll('{name}', (u?.name || 'there').split(' ')[0])
  .replaceAll('{area}', u?.area || 'your area');

/** Ready-made copy for each segment play. `{name}` and `{area}` are personalised per recipient. */
export const TEMPLATES = {
  thanks: { icon: '🏆', title: 'Thank you, {name}!', body: 'You are one of our most loved buyers in {area}. Invite a neighbour to Verdant Vision and help more terrace growers sell locally.' },
  newHarvest: { icon: '🌿', title: 'Fresh harvests near {area}', body: 'Growers near you just listed fresh greens and vegetables. Open the app to request before they sell out.' },
  secondOrder: { icon: '🌱', title: 'Ready for your next harvest, {name}?', body: 'Thanks for your first order! Growers in {area} have fresh produce this week. Your next request is just a tap away.' },
  welcome: { icon: '👋', title: 'Welcome to Verdant Vision, {name}', body: 'Browse home-grown produce near {area}, send a deal request for ₹2 and pick it up fresh from the grower. Need help? Reply from Help & FAQ.' },
  winback: { icon: '💚', title: 'We miss you, {name}', body: 'Growers near {area} have harvested fresh produce this week. Come back and pick something up straight from a neighbour’s garden.' },
  firstOrder: { icon: '🧺', title: 'Your first harvest is waiting', body: 'Hi {name}, top up ₹20 and send your first deal request to a verified grower near {area}. Pesticide-free, picked on the day.' },
  sellerThanks: { icon: '🥇', title: 'You’re a top grower, {name}!', body: 'Buyers in {area} love your produce. We’re featuring your listings this week. Keep your stock updated to make the most of it.' },
  sellerDemand: { icon: '📈', title: 'Buyers near {area} are looking', body: 'Hi {name}, demand for leafy greens and herbs is high near you. List what you have this week to get more requests.' },
  sellerFix: { icon: '🩺', title: 'Let’s get you more deals, {name}', body: 'Your account needs a quick fix to keep receiving requests: keep your seller wallet above the minimum and listings in stock. Reply to us if you need help.' },
  sellerOnboard: { icon: '🧭', title: 'Finish your verification, {name}', body: 'Upload clear photos of your first harvest to get verified. It takes a minute and then buyers near {area} can find you.' },
  topUp: { icon: '👛', title: 'Top up to keep ordering, {name}', body: 'Your wallet is below the amount needed to send a deal request. Add ₹50 and grab this week’s fresh harvest near {area}.' },
  custom: { icon: '📣', title: '', body: '' }
};

/**
 * Send one personalised in-app message to each recipient (POST /v1/admin/messages).
 * The server fills {name}/{area} per recipient, skips suspended accounts, keeps the outbox and audits.
 */
export function sendMessage(actor, { userIds, title, body, icon = '📣', audience = 'Selected users', template = 'custom' }) {
  const ids = [...new Set(userIds || [])];
  if (!ids.length) fail('Pick at least one recipient.');
  if (ids.length > MAX_RECIPIENTS) fail(`At most ${MAX_RECIPIENTS} recipients per message.`);
  if (String(title || '').trim().length < 3) fail('Add a title (at least 3 characters).');
  if (String(body || '').trim().length < 10) fail('Write a message (at least 10 characters).');
  return call(actor, 'customers.message', async api => (await api.post('/v1/admin/messages', { userIds: ids, title: title.trim(), body: body.trim(), icon, audience, template })).delivered);
}
