/* A customer's location is either one of the listed areas, or a searched place sent with its
   coordinates (which must be inside Chennai). */
import { z } from '../lib/validate.js';
import { validation } from '../lib/errors.js';
import { AREAS, CHENNAI_BOUNDS as B } from './constants.js';

export const locationFields = {
  area: z.string().trim().min(2).max(60),
  lat: z.coerce.number().min(B.south, 'That place is outside Chennai').max(B.north, 'That place is outside Chennai').optional(),
  lng: z.coerce.number().min(B.west, 'That place is outside Chennai').max(B.east, 'That place is outside Chennai').optional()
};

export function locate({ area, lat, lng }) {
  if (lat != null && lng != null) return { area, lat, lng };
  if (AREAS[area]) return { area, lat: AREAS[area][0], lng: AREAS[area][1] };
  throw validation('Unknown area', { fields: { area: 'Select your area so we can show nearby produce' } });
}
