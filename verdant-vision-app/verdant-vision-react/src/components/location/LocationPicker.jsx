import React, { useState } from 'react';
import { useDB, useMe } from '../../context/DBContext';
import { useUI } from '../../context/UIContext';
import { AREAS } from '../../data/constants';
import { distKm } from '../../data/store';
import { api } from '../../api/client';
import { PinIcon } from '../common/Icons';

export default function LocationPicker() {
  const { db, setSession, refreshDB } = useDB();
  const me = useMe();
  const { closeSheet, showToast } = useUI();

  const [search, setSearch] = useState('');
  const [locating, setLocating] = useState(false);

  const currentArea = me?.area || db.session.guestArea || 'Guindy';

  const filteredAreas = AREAS.filter((a) =>
    a.name.toLowerCase().includes(search.toLowerCase())
  );

  const handleSelectArea = async (area) => {
    if (me) {
      try {
        await api.updateMe({ area: area.name });
        await refreshDB();
      } catch (e) {
        showToast(e.message || 'Could not update area', 'error');
        return;
      }
    } else {
      setSession({ guestArea: area.name });
    }
    showToast(`Location set to ${area.name}`, 'success');
    closeSheet();
  };

  const handleUseGPS = () => {
    if (!navigator.geolocation) {
      showToast('Geolocation is not supported by your browser', 'error');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const { latitude, longitude } = pos.coords;
        // Find closest area in AREAS
        let closest = AREAS[0];
        let minDist = Infinity;
        AREAS.forEach((a) => {
          const d = distKm({ lat: latitude, lng: longitude }, a);
          if (d < minDist) {
            minDist = d;
            closest = a;
          }
        });
        handleSelectArea(closest);
      },
      (err) => {
        setLocating(false);
        showToast('Could not fetch GPS location. Selected default area.', 'error');
      },
      { timeout: 8000 }
    );
  };

  return (
    <div className="sheet">
      <div className="sheet-grip" />

      <div className="sheet-head">
        <h2>Choose Location</h2>
        <button type="button" className="close-btn" onClick={closeSheet} aria-label="Close">✕</button>
      </div>

      <div className="sheet-body">
        {/* Current Location */}
        <div style={{ marginBottom: '16px', padding: '12px', background: 'var(--vv-green-light)', borderRadius: 'var(--r)' }}>
          <div style={{ fontSize: '11.5px', color: 'var(--vv-green-dark)', fontWeight: '700', textTransform: 'uppercase' }}>
            Current Delivery Location
          </div>
          <div style={{ fontSize: '15px', fontWeight: '800', color: 'var(--ink)', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '5px' }}>
            <PinIcon size={16} color="#15803D" /> {currentArea}, Chennai
          </div>
        </div>

        {/* GPS Button */}
        <button
          type="button"
          className="btn btn-outline btn-block"
          onClick={handleUseGPS}
          disabled={locating}
          style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
        >
          {locating ? <span className="spin green" /> : <PinIcon size={16} color="#26A541" />}
          {locating ? 'Detecting your GPS...' : 'Use My Current GPS Location'}
        </button>

        {/* Search */}
        <div className="field" style={{ marginBottom: '14px' }}>
          <input
            type="text"
            className="input"
            placeholder="Search Chennai neighbourhoods (e.g. Adyar, T. Nagar)..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {/* Areas list */}
        <div className="menu-list" style={{ maxHeight: '340px', overflowY: 'auto' }}>
          {filteredAreas.map((area) => (
            <button
              key={area.name}
              type="button"
              className="menu-item"
              onClick={() => handleSelectArea(area)}
            >
              <div className="menu-ic"><PinIcon size={16} color="#26A541" /></div>
              <div style={{ flex: 1 }}>
                <div>{area.name}</div>
                <small className="menu-sub">Chennai, Tamil Nadu</small>
              </div>
              {area.name === currentArea && (
                <span className="badge badge-green">Active</span>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
