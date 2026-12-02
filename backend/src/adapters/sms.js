/* =====================================================================
   SMS adapter (OTP delivery).  SMS_DRIVER=console | twilio | msg91
   • console — logs the code (development; refused in production by config).
   • twilio  — Twilio Messages REST API.
   • msg91   — MSG91 OTP API (DLT-registered template, common in India).
   Plain HTTPS calls, no vendor SDKs. Add a provider = add one function here.
   ===================================================================== */
import config from '../config/index.js';
import logger from '../lib/logger.js';

const e164 = mobile => `+91${mobile}`;

async function post(url, init, provider) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(10000) });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    logger.error({ provider, status: res.status, body: text.slice(0, 300) }, 'SMS provider rejected the message');
    throw new Error(`SMS provider ${provider} failed (${res.status})`);
  }
}

const drivers = {
  async console(mobile, code) {
    logger.warn({ driver: 'console' }, `[sms:console] OTP for ${e164(mobile)} is ${code}`);
  },
  async twilio(mobile, code) {
    const auth = Buffer.from(`${config.TWILIO_ACCOUNT_SID}:${config.TWILIO_AUTH_TOKEN}`).toString('base64');
    await post(`https://api.twilio.com/2010-04-01/Accounts/${config.TWILIO_ACCOUNT_SID}/Messages.json`, {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ To: e164(mobile), From: config.TWILIO_FROM, Body: `${code} is your Verdant Vision code. It expires in ${Math.round(config.OTP_TTL_SECONDS / 60)} minutes. Do not share it.` })
    }, 'twilio');
  },
  async msg91(mobile, code) {
    const q = new URLSearchParams({ template_id: config.MSG91_TEMPLATE_ID, mobile: `91${mobile}`, otp: code });
    await post(`https://control.msg91.com/api/v5/otp?${q}`, { method: 'POST', headers: { authkey: config.MSG91_AUTH_KEY, 'Content-Type': 'application/json' }, body: '{}' }, 'msg91');
  }
};

export const sendOtpSms = (mobile, code) => drivers[config.SMS_DRIVER](mobile, code);
