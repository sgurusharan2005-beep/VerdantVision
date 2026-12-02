/* One-time passcodes for customer sign-in / sign-up.
   Codes are never stored in plain text (HMAC with OTP_SECRET), expire after OTP_TTL_SECONDS,
   allow OTP_MAX_ATTEMPTS guesses, can be resent only every OTP_RESEND_SECONDS, and are single-use. */
import { randomInt } from 'node:crypto';
import config from '../../config/index.js';
import db from '../../db/index.js';
import { hmac, safeEqual } from '../../lib/util.js';
import { tooMany, rule } from '../../lib/errors.js';
import { sendOtpSms } from '../../adapters/sms.js';

const hashCode = (mobile, purpose, code) => hmac(config.OTP_SECRET, `${mobile}:${purpose}:${code}`);
const HOURLY_CAP = 8; // per mobile number, stops SMS-pumping abuse

export async function requestOtp(mobile, purpose, ip) {
  const last = await db('otp_codes').where({ mobile }).orderBy('createdAt', 'desc').first('createdAt');
  if (last && Date.now() - last.createdAt < config.OTP_RESEND_SECONDS * 1000) {
    const wait = Math.ceil((config.OTP_RESEND_SECONDS * 1000 - (Date.now() - last.createdAt)) / 1000);
    throw tooMany(`Please wait ${wait} seconds before requesting another code.`, wait);
  }
  const [{ n }] = await db('otp_codes').where({ mobile }).where('createdAt', '>', new Date(Date.now() - 3600e3)).count({ n: '*' });
  if (n >= HOURLY_CAP) throw tooMany('Too many codes requested for this number. Try again in an hour.', 3600);

  const code = String(randomInt(0, 10 ** config.OTP_LENGTH)).padStart(config.OTP_LENGTH, '0');
  await db.transaction(async trx => {
    // A new code invalidates any earlier unused code for the same purpose.
    await trx('otp_codes').where({ mobile, purpose }).whereNull('consumedAt').update({ consumedAt: trx.fn.now() });
    await trx('otp_codes').insert({ mobile, purpose, codeHash: hashCode(mobile, purpose, code), expiresAt: new Date(Date.now() + config.OTP_TTL_SECONDS * 1000), ip });
  });
  await sendOtpSms(mobile, code);
  return { expiresIn: config.OTP_TTL_SECONDS, resendIn: config.OTP_RESEND_SECONDS, ...(config.OTP_DEV_ECHO && !config.isProd ? { devCode: code } : {}) };
}

/**
 * Check and consume a code. Runs in its OWN transaction so a wrong guess is counted even
 * though the request fails, and a correct code can be used exactly once (row lock + consumedAt).
 * Callers validate everything else first, then verify the OTP as the last step before writing.
 */
export async function verifyOtp(mobile, purpose, code) {
  const outcome = await db.transaction(async trx => {
    const row = await trx('otp_codes').where({ mobile, purpose }).whereNull('consumedAt').orderBy('createdAt', 'desc').forUpdate().first();
    if (!row || row.expiresAt < Date.now()) return { error: rule('This code has expired. Request a new one.', 'OTP_EXPIRED') };
    if (row.attempts >= config.OTP_MAX_ATTEMPTS) return { error: rule('Too many wrong attempts. Request a new code.', 'OTP_LOCKED') };
    if (!safeEqual(row.codeHash, hashCode(mobile, purpose, String(code)))) {
      await trx('otp_codes').where({ id: row.id }).increment('attempts', 1);
      const left = config.OTP_MAX_ATTEMPTS - row.attempts - 1;
      return { error: rule(left > 0 ? `Wrong code. ${left} attempt${left === 1 ? '' : 's'} left.` : 'Too many wrong attempts. Request a new code.', 'OTP_INVALID') };
    }
    await trx('otp_codes').where({ id: row.id }).update({ consumedAt: trx.fn.now() });
    return { ok: true };
  });
  if (outcome.error) throw outcome.error;
}
