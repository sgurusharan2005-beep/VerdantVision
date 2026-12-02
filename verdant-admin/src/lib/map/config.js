/* =====================================================================
   MAP CONFIG: the ONLY file to touch when changing the map provider.

   Pages never talk to Leaflet or a tile server directly; they render
   <MapView> (components/map/MapView.jsx) with plain data (lat/lng markers).
   To switch provider:
     1. Add an entry to PROVIDERS below (tile URL + attribution), or
     2. set VITE_MAP_PROVIDER / VITE_MAP_KEY in verdant-admin/.env:
          VITE_MAP_PROVIDER=mapbox        (osm | carto | mapbox)
          VITE_MAP_KEY=pk.xxxxx           (not needed for osm)
   To replace Leaflet itself (e.g. Google Maps JS, MapLibre GL), rewrite
   MapView.jsx against the same props; nothing else changes.
   ===================================================================== */

const KEY = import.meta.env.VITE_MAP_KEY || '';

/** Each provider: tile URL per theme, attribution (legally required), zoom limits. */
export const PROVIDERS = {
  // Default. No key needed; attribution required. OSM's tile policy asks heavy production traffic to use a
  // commercial provider (CARTO / Mapbox / MapTiler) instead; switch with VITE_MAP_PROVIDER when you go live.
  osm: {
    label: 'OpenStreetMap',
    light: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    dark: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    darkFilter: true, // no native dark style; a CSS filter dims it instead
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    subdomains: 'abc', maxZoom: 19
  },
  // Clean low-noise basemap with a native dark style. Now needs a CARTO API key (without one, tiles are watermarked).
  carto: {
    label: 'CARTO',
    light: `https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png?api_key=${KEY}`,
    dark: `https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?api_key=${KEY}`,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
    subdomains: 'abcd', maxZoom: 19, needsKey: true
  },
  // Needs VITE_MAP_KEY (a Mapbox public token).
  mapbox: {
    label: 'Mapbox',
    light: `https://api.mapbox.com/styles/v1/mapbox/light-v11/tiles/256/{z}/{x}/{y}@2x?access_token=${KEY}`,
    dark: `https://api.mapbox.com/styles/v1/mapbox/dark-v11/tiles/256/{z}/{x}/{y}@2x?access_token=${KEY}`,
    attribution: '&copy; <a href="https://www.mapbox.com/about/maps/">Mapbox</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    subdomains: 'abc', maxZoom: 20, needsKey: true
  }
};

const wanted = (import.meta.env.VITE_MAP_PROVIDER || 'osm').toLowerCase();
const usable = p => PROVIDERS[p] && (!PROVIDERS[p].needsKey || KEY);
if (!usable(wanted)) console.warn(`[map] provider "${wanted}" is unknown or missing VITE_MAP_KEY; using OpenStreetMap.`);
export const MAP_PROVIDER = usable(wanted) ? wanted : 'osm';
export const provider = () => PROVIDERS[MAP_PROVIDER];

/** Service area: Chennai. Used as the default view and to stop admins panning to another continent. */
export const SERVICE_AREA = {
  name: 'Chennai',
  center: [13.01, 80.21],
  zoom: 12,
  bounds: [[12.75, 79.95], [13.3, 80.45]],
  minZoom: 10
};
