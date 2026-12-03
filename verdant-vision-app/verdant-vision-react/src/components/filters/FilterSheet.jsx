import React, { useState } from 'react';
import { useUI } from '../../context/UIContext';
import { CATS, SLOTS } from '../../data/constants';
import { inr } from '../../data/store';
import SketchDraw from '../common/SketchDraw';
import { PinIcon, ClockIcon, StarIcon } from '../common/Icons';

export default function FilterSheet({ filters, onApply }) {
  const { closeSheet } = useUI();

  const [cat, setCat] = useState(filters.cat || 'all');
  const [maxPrice, setMaxPrice] = useState(filters.maxPrice || 250);
  const [radius, setRadius] = useState(filters.radius || 0); // 0 = all, 5, 10
  const [slot, setSlot] = useState(filters.slot || 'all');
  const [minRating, setMinRating] = useState(filters.minRating || 0);
  const [sort, setSort] = useState(filters.sort || 'dist'); // dist, price_asc, price_desc, newest

  const handleReset = () => {
    setCat('all');
    setMaxPrice(200);
    setRadius(0);
    setSlot('all');
    setMinRating(0);
    setSort('dist');
  };

  const handleSave = () => {
    onApply({
      cat,
      maxPrice,
      radius,
      slot,
      minRating,
      sort,
    });
    closeSheet();
  };

  return (
    <div className="sheet qc-2d-sheet">
      <div className="sheet-grip" />

      <div className="sheet-head qc-2d-sheet-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
          <div className="qc-2d-head-sketch">
            <SketchDraw variant="filter" size={30} />
          </div>
          <div>
            <span className="qc-2d-eyebrow">VERDANT // REFINE LIST</span>
            <h2>Filters & Sorting</h2>
          </div>
        </div>
        <button type="button" className="close-btn qc-2d-close" onClick={closeSheet} aria-label="Close">✕</button>
      </div>

      <div className="sheet-body">
        {/* Category */}
        <div className="qc-2d-filter-sec">
          <div className="qc-2d-lbl">Category</div>
          <div className="qc-2d-chips">
            <button
              type="button"
              className={`qc-2d-chip ${cat === 'all' ? 'active' : ''}`}
              onClick={() => setCat('all')}
            >
              All Harvest
            </button>
            {CATS.filter((c) => c.key !== 'all').map((c) => (
              <button
                key={c.id}
                type="button"
                className={`qc-2d-chip ${cat === c.key ? 'active' : ''}`}
                onClick={() => setCat(c.key)}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>

        {/* Max Price */}
        <div className="qc-2d-filter-sec">
          <div className="qc-2d-filter-row">
            <span className="qc-2d-lbl">Max Price</span>
            <span className="qc-pbadge solid">{maxPrice >= 250 ? 'Any price' : `Up to ${inr(maxPrice)}`}</span>
          </div>
          <div className="qc-2d-range-wrap">
            <input
              type="range"
              className="qc-2d-range"
              min="20"
              max="250"
              step="5"
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
            />
            <div className="qc-2d-range-scale">
              <span>{inr(20)}</span>
              <span>{inr(125)}</span>
              <span>Any</span>
            </div>
          </div>
        </div>

        {/* Distance Radius */}
        <div className="qc-2d-filter-sec">
          <div className="qc-2d-lbl">Distance Radius</div>
          <div className="qc-2d-seg">
            <button
              type="button"
              className={radius === 5 ? 'active' : ''}
              onClick={() => setRadius(5)}
            >
              <span>Within 5 km</span>
            </button>
            <button
              type="button"
              className={radius === 10 ? 'active' : ''}
              onClick={() => setRadius(10)}
            >
              <span>Within 10 km</span>
            </button>
            <button
              type="button"
              className={radius === 0 ? 'active' : ''}
              onClick={() => setRadius(0)}
            >
              <span>Anywhere</span>
            </button>
          </div>
        </div>

        {/* Pickup Slot */}
        <div className="qc-2d-filter-sec">
          <div className="qc-2d-lbl">Pickup Slot</div>
          <div className="qc-2d-chips">
            <button
              type="button"
              className={`qc-2d-chip ${slot === 'all' ? 'active' : ''}`}
              onClick={() => setSlot('all')}
            >
              Any Slot
            </button>
            {SLOTS.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`qc-2d-chip ${slot === s.id ? 'active' : ''}`}
                onClick={() => setSlot(s.id)}
              >
                <ClockIcon size={12} color="currentColor" />
                <span>{s.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Min Rating */}
        <div className="qc-2d-filter-sec">
          <div className="qc-2d-lbl">Grower Rating</div>
          <div className="qc-2d-seg">
            <button type="button" className={minRating === 0 ? 'active' : ''} onClick={() => setMinRating(0)}>
              <span>Any</span>
            </button>
            <button type="button" className={minRating === 4 ? 'active' : ''} onClick={() => setMinRating(4)}>
              <StarIcon size={12} color={minRating === 4 ? '#FFFFFF' : '#15803D'} />
              <span>4.0+</span>
            </button>
            <button type="button" className={minRating === 4.5 ? 'active' : ''} onClick={() => setMinRating(4.5)}>
              <StarIcon size={12} color={minRating === 4.5 ? '#FFFFFF' : '#15803D'} />
              <span>4.5+</span>
            </button>
          </div>
        </div>

        {/* Sort By */}
        <div className="qc-2d-filter-sec" style={{ marginBottom: '12px' }}>
          <div className="qc-2d-lbl">Sort Harvest</div>
          <div className="qc-2d-chips">
            <button
              type="button"
              className={`qc-2d-chip ${sort === 'dist' ? 'active' : ''}`}
              onClick={() => setSort('dist')}
            >
              <PinIcon size={12} color="currentColor" />
              <span>Nearest</span>
            </button>
            <button
              type="button"
              className={`qc-2d-chip ${sort === 'price_asc' ? 'active' : ''}`}
              onClick={() => setSort('price_asc')}
            >
              <span>Price: Low → High</span>
            </button>
            <button
              type="button"
              className={`qc-2d-chip ${sort === 'price_desc' ? 'active' : ''}`}
              onClick={() => setSort('price_desc')}
            >
              <span>Price: High → Low</span>
            </button>
            <button
              type="button"
              className={`qc-2d-chip ${sort === 'newest' ? 'active' : ''}`}
              onClick={() => setSort('newest')}
            >
              <ClockIcon size={12} color="currentColor" />
              <span>Freshest</span>
            </button>
          </div>
        </div>

        <div className="sheet-actions qc-2d-sheet-actions">
          <button type="button" className="qc-2d-btn-outline" onClick={handleReset}>
            Reset All
          </button>
          <button type="button" className="qc-2d-btn-primary" onClick={handleSave}>
            Apply Filters →
          </button>
        </div>
      </div>
    </div>
  );
}
