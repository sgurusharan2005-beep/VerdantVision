import React, { useState } from 'react';
import { AREAS } from '../../data/constants';
import { api } from '../../api/client';
import { PinIcon } from '../common/Icons';

/* Pick a neighbourhood: filter the built-in list, or search any place in Chennai on the map.
   The map search runs only on the Search button / Enter (the map service forbids type-ahead).
   onSelect receives { name, lat, lng }. */
export default function LocationField({ selected, onSelect }) {
  const [q, setQ] = useState('');
  const [places, setPlaces] = useState(null); // null = not searched yet
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const listed = AREAS.filter((a) => a.name.toLowerCase().includes(q.trim().toLowerCase()));

  const search = async () => {
    if (q.trim().length < 3) { setError('Type at least 3 letters'); return; }
    setBusy(true);
    setError('');
    try {
      setPlaces(await api.searchPlaces(q.trim()));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const option = (p, key) => (
    <button key={key} type="button" className="menu-item" onClick={() => onSelect({ name: p.name, lat: p.lat, lng: p.lng })}>
      <div className="menu-ic"><PinIcon size={16} color="#26A541" /></div>
      <div style={{ flex: 1, textAlign: 'left' }}>
        <div>{p.name}</div>
        <small className="menu-sub">{p.detail || 'Chennai, Tamil Nadu'}</small>
      </div>
      {p.name === selected && <span className="badge badge-green">Selected</span>}
    </button>
  );

  return (
    <div>
      <div className="row" style={{ gap: '8px', marginBottom: '8px' }}>
        <input
          type="search"
          className="input"
          style={{ flex: 1 }}
          aria-label="Search any place in Chennai"
          placeholder="Street, locality or landmark"
          value={q}
          onChange={(e) => { setQ(e.target.value); setPlaces(null); setError(''); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); search(); } }}
        />
        <button type="button" className="btn btn-outline" onClick={search} disabled={busy}>
          {busy ? 'Searching…' : 'Search map'}
        </button>
      </div>
      {error && <div role="alert" style={{ color: 'var(--danger)', fontSize: '12.5px', marginBottom: '8px' }}>{error}</div>}
      <div className="menu-list" style={{ maxHeight: '260px', overflowY: 'auto' }}>
        {places?.map((p, i) => option(p, `map-${i}`))}
        {places && !places.length && <div style={{ padding: '10px', fontSize: '13px', color: 'var(--muted)' }}>No place found in Chennai for “{q}”.</div>}
        {listed.map((a) => option(a, a.name))}
      </div>
      <small style={{ color: 'var(--muted)', fontSize: '11px' }}>Map search © OpenStreetMap contributors</small>
    </div>
  );
}
