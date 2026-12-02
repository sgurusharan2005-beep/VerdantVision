/* Request validation with zod. Route handlers receive already-parsed, typed input. */
import { z } from 'zod';
import { validation } from './errors.js';

/** Parse `data` against `schema` or throw a 422 listing each bad field (frontends can show them inline). */
export function parse(schema, data) {
  const r = schema.safeParse(data ?? {});
  if (r.success) return r.data;
  const fields = {};
  for (const i of r.error.issues) {
    const k = i.path.join('.') || '_';
    fields[k] ||= i.message;
  }
  const first = Object.entries(fields)[0];
  throw validation(first ? (first[0] === '_' ? first[1] : `${first[0]}: ${first[1]}`) : 'Invalid input.', { fields });
}

/* Reusable field schemas (messages are user-facing). */
export const v = {
  id: z.string().trim().min(3).max(64).regex(/^[\w-]+$/, 'Invalid id'),
  mobile: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number'),
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(160),
  name: z.string().trim().min(2, 'Please enter a name').max(80),
  text: (min, max, msg) => z.string().trim().min(min, msg || `At least ${min} characters`).max(max),
  money: z.coerce.number().finite().min(0).max(10000000),
  qty: z.coerce.number().finite().positive('Enter a quantity above 0').max(100000),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
  wallet: z.enum(['buyer', 'seller']),
  role: z.enum(['buyer', 'seller']),
  bool: z.preprocess(x => (x === 'true' ? true : x === 'false' ? false : x), z.boolean())
};
export const page = z.object({ limit: v.limit, offset: v.offset });
export { z };
