/* Structured logging. JSON in the cloud (CloudWatch / Cloud Logging parse it), pretty on a laptop.
   LOG_FORMAT=gcp maps pino levels to Cloud Logging's `severity` field so log levels show correctly. */
import pino from 'pino';
import config from '../config/index.js';

const GCP_SEVERITY = { trace: 'DEBUG', debug: 'DEBUG', info: 'INFO', warn: 'WARNING', error: 'ERROR', fatal: 'CRITICAL' };

const options = {
  name: config.APP_NAME,
  level: config.isTest ? 'silent' : config.LOG_LEVEL,
  base: { service: config.APP_NAME, env: config.NODE_ENV },
  // Never write secrets or personal tokens to logs.
  redact: { paths: ['req.headers.authorization', 'req.headers.cookie', '*.password', '*.code', '*.refreshToken', '*.accessToken', '*.otp'], censor: '[redacted]' },
  timestamp: pino.stdTimeFunctions.isoTime
};
if (config.LOG_FORMAT === 'gcp') {
  options.messageKey = 'message';
  options.formatters = { level: label => ({ severity: GCP_SEVERITY[label] || 'DEFAULT' }) };
}
if (config.LOG_FORMAT === 'pretty' && !config.isTest) {
  options.transport = { target: 'pino-pretty', options: { colorize: true, translateTime: 'SYS:HH:MM:ss', ignore: 'pid,hostname,service,env' } };
}

export const logger = pino(options);
export default logger;
