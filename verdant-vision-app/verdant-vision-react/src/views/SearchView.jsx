import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useDB, useMe } from '../context/DBContext';
import { areaByName, distKm } from '../data/store';
import { CATS } from '../data/constants';
import { getCategoryPhoto } from '../data/produceImages';
import { haptic } from '../utils/haptics';
import ProductCard from '../components/product/ProductCard';
import { SearchIcon, CrossIcon, AllCategorySvg } from '../components/common/Icons';

const RECENT_KEY = 'vv_recent_searches';
const TRENDING_TERMS = [
  'Tomato',
  'Siru Keerai',
  'Mint',
  'Curry Leaves',
  'Brinjal',
  'Coriander',
  'Cucumber',
  'Microgreens',
];

function loadRecent() {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(raw) ? raw.slice(0, 6) : [];
  } catch {
    return [];
  }
}

export default function SearchView({ searchQuery = '', onSearchChange, onClose }) {
  const { db } = useDB();
  const me = useMe();
  const inputRef = useRef(null);
  const [recent, setRecent] = useState(loadRecent);
  const [sortBy, setSortBy] = useState('dist');
  const [favs, setFavs] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('vv_favs') || '[]');
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 60);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const activeAreaName = me?.area || db?.session?.guestArea || 'Guindy';
  const spot =
    me?.lat != null
      ? me
      : db?.session?.guestSpot?.name === activeAreaName
        ? db.session.guestSpot
        : areaByName(activeAreaName);
  const activeArea = useMemo(
    () => ({ lat: spot?.lat ?? 13.0067, lng: spot?.lng ?? 80.2025, name: activeAreaName }),
    [spot?.lat, spot?.lng, activeAreaName]
  );

  const toggleFav = (productId) => {
    const next = favs.includes(productId)
      ? favs.filter((id) => id !== productId)
      : [...favs, productId];
    setFavs(next);
    try {
      localStorage.setItem('vv_favs', JSON.stringify(next));
    } catch { /* ignore */ }
    window.dispatchEvent(new Event('vv-favs-changed'));
  };

  const commitRecent = (term) => {
    const clean = term.trim();
    if (!clean) return;
    const next = [clean, ...recent.filter((r) => r.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
    setRecent(next);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch { /* ignore */ }
  };

  const clearRecent = () => {
    haptic('tap');
    setRecent([]);
    try {
      localStorage.removeItem(RECENT_KEY);
    } catch { /* ignore */ }
  };

  const handlePickTerm = (term) => {
    haptic('tap');
    onSearchChange(term);
    commitRecent(term);
    inputRef.current?.focus();
  };

  const q = searchQuery.trim().toLowerCase();

  const results = useMemo(() => {
    if (!q) return [];
    const live = Array.isArray(db?.products) ? db.products.filter((p) => p.status === 'live') : [];
    const matched = live.filter((p) => {
      const seller = Array.isArray(db?.users) ? db.users.find((u) => u.id === p.sellerId) : null;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.desc && p.desc.toLowerCase().includes(q)) ||
        (seller?.area && seller.area.toLowerCase().includes(q)) ||
        (seller?.name && seller.name.toLowerCase().includes(q))
      );
    });

    matched.sort((a, b) => {
      if (sortBy === 'price_asc') return a.price - b.price;
      if (sortBy === 'newest') return (b.harvestDate || 0) - (a.harvestDate || 0);
      const sellerA = db?.users?.find((u) => u.id === a.sellerId);
      const sellerB = db?.users?.find((u) => u.id === b.sellerId);
      const distA = sellerA ? distKm(activeArea, sellerA) : 999;
      const distB = sellerB ? distKm(activeArea, sellerB) : 999;
      return distA - distB;
    });

    return matched;
  }, [q, db?.products, db?.users, sortBy, activeArea]);

  return (
    <section className="vv-search-page view-enter" aria-label="Search produce">
      {/* Sticky Zepto / Blinkit Style Search Header */}
      <div className="vv-search-head">
        <button
          type="button"
          className="vv-search-back"
          onClick={() => {
            haptic('tap');
            onClose();
          }}
          aria-label="Back to home"
        >
          ←
        </button>

        <div className="qc-search-box vv-search-input-box">
          <div className="qc-search-icon-badge">
            <SearchIcon size={16} color="#15803D" />
          </div>
          <div className="qc-search-input-wrap">
            <input
              ref={inputRef}
              type="text"
              className="qc-search-input"
              placeholder="Search tomatoes, keerai, mint, area…"
              aria-label="Search fresh terrace produce"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchQuery.trim()) {
                  commitRecent(searchQuery);
                }
              }}
            />
          </div>
          {searchQuery && (
            <button
              type="button"
              className="qc-search-clear"
              onClick={() => {
                haptic('tap');
                onSearchChange('');
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
            >
              <CrossIcon size={12} color="#0F291A" />
            </button>
          )}
        </div>
      </div>

      {/* Discovery State (No Query Typed Yet) */}
      {!q ? (
        <div className="vv-search-discover">
          {recent.length > 0 && (
            <div className="vv-search-section">
              <div className="vv-search-sec-head">
                <h3>Recent Searches</h3>
                <button type="button" className="qc-text-link" onClick={clearRecent}>
                  Clear
                </button>
              </div>
              <div className="vv-search-chips">
                {recent.map((term) => (
                  <button
                    key={term}
                    type="button"
                    className="vv-search-chip"
                    onClick={() => handlePickTerm(term)}
                  >
                    <span>↺</span> {term}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="vv-search-section">
            <div className="vv-search-sec-head">
              <h3>Popular Nearby</h3>
            </div>
            <div className="vv-search-chips">
              {TRENDING_TERMS.map((term) => (
                <button
                  key={term}
                  type="button"
                  className="vv-search-chip trending"
                  onClick={() => handlePickTerm(term)}
                >
                  {term}
                </button>
              ))}
            </div>
          </div>

          <div className="vv-search-section">
            <div className="vv-search-sec-head">
              <h3>Browse Categories</h3>
            </div>
            <div className="vv-search-cats">
              {CATS.filter((c) => c.key !== 'all').map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  className="vv-search-cat-card"
                  onClick={() => handlePickTerm(cat.key)}
                >
                  <img src={getCategoryPhoto(cat.key)} alt={cat.name} loading="lazy" />
                  <span>{cat.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* Live Results State */
        <div className="vv-search-results">
          <div className="vv-search-results-bar">
            <div className="qc-section-left">
              <h2 className="qc-section-title">Results for &ldquo;{searchQuery.trim()}&rdquo;</h2>
              <span className="qc-count-tag">
                {results.length} item{results.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="vv-search-sorts">
              {[
                { id: 'dist', label: 'Nearest' },
                { id: 'price_asc', label: 'Lowest Price' },
                { id: 'newest', label: 'Freshest' },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`vv-search-sort-pill ${sortBy === s.id ? 'active' : ''}`}
                  onClick={() => {
                    haptic('tap');
                    setSortBy(s.id);
                  }}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {results.length === 0 ? (
            <div className="qc-empty-box">
              <div className="qc-empty-svg">
                <AllCategorySvg size={54} />
              </div>
              <h3 className="qc-empty-title">No Harvest Matches &ldquo;{searchQuery.trim()}&rdquo;</h3>
              <p className="qc-empty-sub">
                Try another vegetable, herb, or neighbourhood name.
              </p>
              <button
                type="button"
                className="qc-reset-btn"
                onClick={() => {
                  onSearchChange('');
                  inputRef.current?.focus();
                }}
              >
                Clear Search
              </button>
            </div>
          ) : (
            <div className="qc-product-grid" id="produce-grid">
              {results.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  userLocation={activeArea}
                  isFav={favs.includes(product.id)}
                  onToggleFav={toggleFav}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
