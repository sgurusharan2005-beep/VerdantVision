/* Place search inside Chennai, via OpenStreetMap's Nominatim. Its usage policy asks for an
   identifying User-Agent, at most one request a second, caching, and no search-as-you-type,
   so the apps call this only when the person presses Search. GEOCODE_URL points elsewhere
   (a paid or self-hosted Nominatim) without a code change. */
import { CHENNAI_BOUNDS as B } from '../domain/constants.js';
import { AppError } from '../lib/errors.js';

const BASE = process.env.GEOCODE_URL || 'https://nominatim.openstreetmap.org/search';
const cache = new Map();
let nextSlot = 0;

export async function searchPlaces(q) {
  const key = q.toLowerCase();
  if (cache.has(key)) return cache.get(key);
  const wait = Math.max(0, nextSlot - Date.now());
  nextSlot = Date.now() + wait + 1100;
  if (wait > 5000) throw new AppError(429, 'RATE_LIMITED', 'Location search is busy. Try again in a moment.');
  await new Promise(done => setTimeout(done, wait));
  const url = `${BASE}?${new URLSearchParams({ q, format: 'jsonv2', addressdetails: '1', limit: '8', countrycodes: 'in', viewbox: `${B.west},${B.north},${B.east},${B.south}`, bounded: '1' })}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'verdant-vision-marketplace', 'Accept-Language': 'en' }, signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!res?.ok) throw new AppError(502, 'GEOCODE_UNAVAILABLE', 'Location search is unavailable right now. Pick an area from the list.');
  const seen = new Set();
  const places = (await res.json()).map(r => {
    const a = r.address || {};
    const name = String(r.name || a.suburb || a.neighbourhood || a.road || r.display_name.split(',')[0]).slice(0, 60);
    const detail = [a.suburb, a.city || a.town, a.postcode].filter(x => x && x !== name).join(', ');
    return { name, detail, lat: Number(r.lat), lng: Number(r.lon) };
  }).filter(p => !seen.has(p.name + p.detail) && seen.add(p.name + p.detail));
  if (cache.size > 500) cache.clear();
  cache.set(key, places);
  return places;
}
