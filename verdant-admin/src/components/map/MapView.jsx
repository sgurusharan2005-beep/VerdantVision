/* =====================================================================
   MapView: the app's single map component (Leaflet implementation).

   Provider-agnostic props, so the engine can be swapped without touching pages:
     markers: [{ id, lat, lng, radius (px), color (CSS colour or var(--x)),
                 fillOpacity?, label?, tip? (HTML string, escape user text!),
                 ariaLabel?, selected?, kind?: 'bubble' | 'pin' }]
     lines:   [{ id, from: [lat,lng], to: [lat,lng], color? }]
     onSelect(id), selected (id), fit ('markers' | 'service'), height,
     labels ('auto' | 'always' | 'never'): 'auto' draws each name only where it does not collide.
   ===================================================================== */
import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { provider, SERVICE_AREA } from '../../lib/map/config';
import { useTheme } from '../../lib/theme';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* Leaflet writes colours into SVG attributes, where var(--x) does not work; resolve tokens first. */
function ink(c) {
  const m = /^var\((--[\w-]+)\)$/.exec(c || '');
  return m ? getComputedStyle(document.documentElement).getPropertyValue(m[1]).trim() || '#888' : c || '#888';
}

export default function MapView({ markers = [], lines = [], selected, onSelect, fit = 'markers', height = 420, labels = 'auto', ariaLabel = 'Map' }) {
  const el = useRef(null), map = useRef(null), tiles = useRef(null), layer = useRef(null), onSel = useRef(onSelect);
  const { theme } = useTheme();
  const [zoom, setZoom] = useState(SERVICE_AREA.zoom);
  const [failed, setFailed] = useState(false);
  const [size, setSize] = useState(0); // container width; labels re-flow on resize
  onSel.current = onSelect;
  // Fit-to-data, kept in a ref so resize can re-run it until the admin moves the map themselves.
  const userMoved = useRef(false), fitView = useRef(() => {});
  fitView.current = () => {
    const m = map.current;
    if (!m || !el.current?.clientWidth) return;
    const pts = markers.map(x => [x.lat, x.lng]);
    if (fit === 'markers' && pts.length > 1) m.fitBounds(pts, { padding: [36, 36], maxZoom: 14, animate: false });
    else if (pts.length === 1) m.setView(pts[0], 13, { animate: false });
    else m.setView(SERVICE_AREA.center, SERVICE_AREA.zoom, { animate: false });
  };

  // Create the map once.
  useEffect(() => {
    const m = L.map(el.current, {
      center: SERVICE_AREA.center, zoom: SERVICE_AREA.zoom, minZoom: SERVICE_AREA.minZoom,
      maxBounds: L.latLngBounds(SERVICE_AREA.bounds).pad(0.2), maxBoundsViscosity: 0.8,
      scrollWheelZoom: false, // page scroll must not hijack the map; ctrl/⌘ + wheel or the buttons zoom
      zoomSnap: 0.5, attributionControl: true
    });
    m.attributionControl.setPrefix(false);
    const wheel = e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); userMoved.current = true; m.scrollWheelZoom.enable(); } else m.scrollWheelZoom.disable(); };
    m.on('dragstart', () => { userMoved.current = true; });
    m.zoomControl.getContainer().addEventListener('click', () => { userMoved.current = true; });
    el.current.addEventListener('wheel', wheel, { passive: false, capture: true });
    m.on('zoomend', () => setZoom(m.getZoom()));
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    const ro = new ResizeObserver(() => { m.invalidateSize({ pan: false }); if (!userMoved.current) fitView.current(); setSize(el.current?.clientWidth || 0); });
    ro.observe(el.current);
    const node = el.current;
    return () => { ro.disconnect(); node.removeEventListener('wheel', wheel, { capture: true }); m.remove(); map.current = null; };
  }, []);

  // Tiles follow the theme.
  useEffect(() => {
    const m = map.current, p = provider();
    if (!m) return;
    tiles.current?.remove();
    let errors = 0;
    tiles.current = L.tileLayer(theme === 'dark' ? p.dark : p.light, { attribution: p.attribution, subdomains: p.subdomains, maxZoom: p.maxZoom, detectRetina: false, className: p.darkFilter ? (theme === 'dark' ? 'tiles-dim' : 'tiles-soft') : '' })
      .on('tileerror', () => { if (++errors > 6) setFailed(true); })
      .on('tileload', () => { errors = 0; setFailed(false); })
      .addTo(m);
  }, [theme]);

  // Markers and lines (cheap to rebuild: tens of items).
  useEffect(() => {
    const g = layer.current, m = map.current;
    if (!g || !m) return;
    const refocus = document.activeElement?.getAttribute?.('data-mid'); // keep keyboard focus across rebuilds
    g.clearLayers();
    // Big bubbles first so small ones stay clickable; pins (the subject) always drawn on top.
    const sorted = [...markers].sort((a, b) => (a.kind === 'pin') - (b.kind === 'pin') || (b.radius || 0) - (a.radius || 0));
    // Collision-aware labels: biggest bubbles first; a name is drawn only where it overlaps no other name or bubble.
    const labelled = new Set();
    if (labels !== 'never') {
      const pts = sorted.map(mk => ({ mk, p: m.latLngToContainerPoint([mk.lat, mk.lng]), r: mk.radius || 8 }));
      const boxes = [];
      const free = b => !boxes.some(o => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y)
        && !pts.some(q => { const cx = Math.max(b.x, Math.min(q.p.x, b.x + b.w)), cy = Math.max(b.y, Math.min(q.p.y, b.y + b.h)); return (cx - q.p.x) ** 2 + (cy - q.p.y) ** 2 < (q.r * 0.8) ** 2; });
      const order = [...pts.filter(q => q.mk.id === selected), ...pts.filter(q => q.mk.id !== selected)];
      order.forEach(q => {
        if (!q.mk.label) return;
        const w = q.mk.label.length * 6.2 + 6, b = { x: q.p.x - w / 2, y: q.p.y + q.r + 2, w, h: 14 };
        if (labels === 'always' || q.mk.id === selected || free(b)) { boxes.push(b); labelled.add(q.mk.id); }
      });
    }
    const showLabel = mk => labelled.has(mk.id);
    lines.forEach(l => L.polyline([l.from, l.to], { color: ink(l.color || 'var(--muted)'), weight: 1.5, opacity: 0.6, dashArray: '4 4', interactive: false }).addTo(g));
    sorted.forEach(mk => {
      const isSel = mk.id === selected;
      if (isSel) L.circleMarker([mk.lat, mk.lng], { radius: (mk.radius || 8) + 5, color: ink('var(--ink)'), weight: 1.5, dashArray: '3 3', fill: false, interactive: false }).addTo(g);
      const c = L.circleMarker([mk.lat, mk.lng], {
        radius: mk.radius || 8, color: ink('var(--paper)'), weight: mk.kind === 'pin' ? 3 : 2,
        fillColor: ink(mk.color), fillOpacity: mk.fillOpacity ?? 0.8, className: 'map-mk', bubblingMouseEvents: false
      }).addTo(g);
      if (mk.tip) c.bindTooltip(mk.tip, { direction: 'top', offset: [0, -(mk.radius || 8)], className: 'map-tip', opacity: 1 });
      // Name labels are separate non-interactive markers (a Leaflet layer holds only one tooltip).
      if (mk.label && showLabel(mk)) L.marker([mk.lat, mk.lng], {
        interactive: false, keyboard: false,
        icon: L.divIcon({ className: `map-lbl ${isSel ? 'on' : ''}`, html: `<span style="margin-top:${(mk.radius || 8) + 3}px">${esc(mk.label)}</span>`, iconSize: [0, 0] })
      }).addTo(g);
      if (onSel.current) {
        c.on('click', () => onSel.current?.(mk.id));
        // Keyboard access: Leaflet vector markers are not focusable by default.
        const path = c.getElement();
        if (path) {
          path.setAttribute('tabindex', '0'); path.setAttribute('role', 'button'); path.setAttribute('data-mid', String(mk.id));
          path.setAttribute('aria-label', mk.ariaLabel || mk.label || String(mk.id));
          path.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSel.current?.(mk.id); } });
          path.addEventListener('focus', () => c.openTooltip());
          path.addEventListener('blur', () => c.closeTooltip());
          if (refocus === String(mk.id)) path.focus({ preventScroll: true });
        }
      }
    });
  }, [markers, lines, selected, labels, zoom, theme, size]);

  // Fit the view to the data whenever the set of places changes (not on every selection).
  const placeKey = markers.map(m => `${m.id}@${m.lat},${m.lng}`).join('|');
  useEffect(() => { userMoved.current = false; fitView.current(); }, [placeKey, fit]);

  const reset = () => { userMoved.current = false; fitView.current(); };

  return (
    <div className="lmap" style={{ height }}>
      <div ref={el} className="lmap-canvas" role="region" aria-label={ariaLabel} />
      <button type="button" className="lmap-reset" onClick={reset} title="Fit all places in view">Reset view</button>
      <span className="lmap-hint">Ctrl + scroll or +/− to zoom{labels === 'auto' ? ' · zoom in to see every name' : ''}</span>
      {failed && <div className="lmap-offline">Map tiles could not load (offline or blocked). Data points are still accurate.</div>}
    </div>
  );
}
