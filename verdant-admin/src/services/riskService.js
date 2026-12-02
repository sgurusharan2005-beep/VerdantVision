/* Risk case decisions → PUT /v1/admin/risk-cases/:userId. Signals are computed here (src/data/risk.js);
   the signature pins the decision to the exact signals reviewed, so a new signal reopens the case. */
import { call, fail, enc } from './core';
import { getSnapshot } from '../data/store';
import { riskSignals, signature } from '../data/risk';

export function decideCase(actor, userId, status, note) {
  if (!['watch', 'cleared'].includes(status)) fail('Unknown decision.');
  if (status === 'cleared' && String(note || '').trim().length < 5) fail('Explain why this is a false positive (at least 5 characters).');
  const sigs = riskSignals(getSnapshot()).get(userId) || [];
  return call(actor, 'risk.manage', api => api.put(`/v1/admin/risk-cases/${enc(userId)}`, { status, signature: signature(sigs), note: String(note || '').trim() }));
}
