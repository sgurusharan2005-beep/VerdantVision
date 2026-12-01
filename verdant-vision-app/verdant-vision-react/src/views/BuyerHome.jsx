import React, { useState, useMemo, useRef, useLayoutEffect } from 'react';
import gsap from 'gsap';
import { useDB, useMe } from '../context/DBContext';
import { useUI } from '../context/UIContext';
import { CATS } from '../data/constants';
import { distKm, areaByName, inr } from '../data/store';
import { getCategoryPhoto, getProducePhoto } from '../data/produceImages';
import ProductCard from '../components/product/ProductCard';
import {
  AllCategorySvg,
  VegetableCategorySvg,
  KeeraiCategorySvg,
  FruitCategorySvg,
  HerbCategorySvg,
  MicrogreensCategorySvg,
  FilterIcon,
  PinIcon,
  ClockIcon,
  StarIcon,
  ShieldCheckIcon,
  LightningIcon,
  SproutIcon,
} from '../components/common/Icons';

export default function BuyerHome({ searchQuery = '' }) {
  const { db } = useDB();
  const me = useMe();
  const { openSheet } = useUI();

  // Active user location for distance calculations
  const activeAreaName = me?.area || db?.session?.guestArea || 'Guindy';
  const activeArea = areaByName(activeAreaName) || { lat: 13.0067, lng: 80.2025, name: activeAreaName };
  const locStampRef = useRef(null);

  useLayoutEffect(() => {
    if (!locStampRef.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        locStampRef.current,
        { scale: 0.72, y: -6, rotation: -6, opacity: 0 },
        {
          scale: 1,
          y: 0,
          rotation: -1.5,
          opacity: 1,
          duration: 0.55,
          ease: 'elastic.out(1.2, 0.55)',
          clearProps: 'opacity',
        }
      );
    }, locStampRef);
    return () => ctx.revert();
  }, [activeAreaName]);

  // Category filter
  const [selectedCat, setSelectedCat] = useState('all');

  // Filters state
  const [filters, setFilters] = useState({
    cat: 'all',
    maxPrice: 200,
    radius: 0, // 0 = all, 5, 10
    slot: 'all',
    minRating: 0,
    sort: 'dist', // 'dist' | 'price_asc' | 'price_desc' | 'newest'
  });

  // Sync category & filter sheet
  const handleSelectCategory = (catKey) => {
    setSelectedCat(catKey);
    setFilters((prev) => ({ ...prev, cat: catKey }));
  };

  const handleApplyFilters = (nextFilters) => {
    setFilters(nextFilters);
    if (nextFilters.cat) {
      setSelectedCat(nextFilters.cat);
    }
  };

  // Favorites in localStorage
  const [favs, setFavs] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('vv_favs') || '[]');
    } catch {
      return [];
    }
  });

  const toggleFav = (productId) => {
    setFavs((prev) => {
      const next = prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId];
      try {
        localStorage.setItem('vv_favs', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  // Filter and sort products
  const filteredProducts = useMemo(() => {
    let list = Array.isArray(db?.products) ? db.products.filter((p) => p.status === 'live') : [];

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          (p.desc && p.desc.toLowerCase().includes(q))
      );
    }

    // Category
    const currentCat = selectedCat !== 'all' ? selectedCat : filters.cat;
    if (currentCat !== 'all') {
      list = list.filter((p) => p.category === currentCat);
    }

    // Max Price
    if (filters.maxPrice < 250) {
      list = list.filter((p) => p.price <= filters.maxPrice);
    }

    // Slots
    if (filters.slot !== 'all') {
      list = list.filter((p) => p.slots && p.slots.includes(filters.slot));
    }

    // Min Rating & Distance
    list = list.filter((p) => {
      const seller = Array.isArray(db?.users) ? db.users.find((u) => u.id === p.sellerId) : null;
      if (filters.minRating > 0 && (!seller || seller.rating < filters.minRating)) {
        return false;
      }
      if (filters.radius > 0 && seller) {
        const d = distKm(activeArea, seller);
        if (d > filters.radius) return false;
      }
      return true;
    });

    // Sorting
    list.sort((a, b) => {
      if (filters.sort === 'price_asc') return a.price - b.price;
      if (filters.sort === 'price_desc') return b.price - a.price;
      if (filters.sort === 'newest') return b.harvestDate - a.harvestDate;
      // Default: dist
      const sellerA = Array.isArray(db?.users) ? db.users.find((u) => u.id === a.sellerId) : null;
      const sellerB = Array.isArray(db?.users) ? db.users.find((u) => u.id === b.sellerId) : null;
      const distA = sellerA ? distKm(activeArea, sellerA) : 999;
      const distB = sellerB ? distKm(activeArea, sellerB) : 999;
      return distA - distB;
    });

    return list;
  }, [db?.products, db?.users, searchQuery, selectedCat, filters, activeArea]);

  // Helper to render real category PNG
  const renderCategoryIcon = (key) => {
    const photo = getCategoryPhoto(key);
    return (
      <img
        src={photo}
        alt={key}
        className="qc-cat-real-img"
        loading="lazy"
      />
    );
  };

  return (
    <div className="view-enter">
      {/* Quick-Commerce Hero Banner */}
      <section className="qc-hero-container">
        <div className="qc-hero-frame">
          <div className="qc-hero-main">
            <div className="qc-hero-badge-row">
              <span className="qc-hero-loc-tag">
                <PinIcon size={12} color="#15803D" />
                <span>{activeAreaName} • Pesticide-Free</span>
              </span>
              <span className="qc-hero-pure-tag">
                100% ORGANIC TERRACES
              </span>
            </div>

            <div className="qc-hero-split">
              <div className="qc-hero-copy">
                <h1 className="qc-hero-title">
                  Fresh Terrace Harvest,{' '}
                  <span className="qc-hero-highlight">Minutes Away!</span>
                </h1>

                <p className="qc-hero-desc">
                  Organic vegetables & native keerai harvested across {activeAreaName}. Handed over directly with zero middlemen.
                </p>
              </div>

              {/* Clean Floating Produce Artwork on Mobile (No Nested Card) */}
              <div className="qc-hero-mobile-visual" aria-hidden="true">
                <img
                  src={getProducePhoto('keerai')}
                  alt="Siru Keerai"
                  className="qc-hero-mobile-img"
                />
                <span className="qc-hero-mobile-price">From {inr(25)}</span>
              </div>
            </div>

            <div className="qc-hero-actions">
              {!me ? (
                <>
                  <button
                    type="button"
                    className="qc-hero-btn primary"
                    onClick={() => openSheet('REGISTER', { initialRole: 'buyer' })}
                  >
                    <span>Start Buying</span>
                    <span className="qc-hero-btn-arrow">→</span>
                  </button>
                  <button
                    type="button"
                    className="qc-hero-btn outline"
                    onClick={() => openSheet('REGISTER', { initialRole: 'seller' })}
                  >
                    <span>Sell Harvest</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="qc-hero-btn primary"
                    onClick={() => {
                      const el = document.getElementById('produce-grid');
                      if (el) el.scrollIntoView({ behavior: 'smooth' });
                    }}
                  >
                    <span>Browse Harvest</span>
                    <span className="qc-hero-btn-arrow">↓</span>
                  </button>
                  <button
                    type="button"
                    className="qc-hero-btn outline"
                    onClick={() => openSheet('FILTER', { filters, onApply: handleApplyFilters })}
                  >
                    <FilterIcon size={14} color="currentColor" />
                    <span>Filters</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Desktop Spotlight Card */}
          <div className="qc-hero-aside">
            <div className="qc-hero-featured-card">
              <div className="qc-featured-visual">
                <img
                  src={getProducePhoto('keerai')}
                  alt="Siru Keerai"
                  className="qc-hero-real-img"
                />
              </div>
              <div className="qc-featured-body">
                <div className="qc-featured-badge-bar">
                  <span className="qc-featured-live-pill">
                    <span className="qc-live-dot" /> LIVE HARVEST
                  </span>
                  <span className="qc-featured-time-tag">
                    <ClockIcon size={12} color="#0F172A" /> Today
                  </span>
                </div>
                <div className="qc-featured-info">
                  <strong className="qc-featured-title">Siru Keerai & Naatu Veg</strong>
                  <div className="qc-featured-meta">
                    <span>{activeAreaName} Rooftop • 0.8 km</span>
                  </div>
                  <div className="qc-featured-price-row">
                    <div className="qc-featured-price">
                      <span className="qc-featured-curr">{inr(25)}</span>
                      <span className="qc-featured-unit">/ bunch</span>
                    </div>
                    <span className="qc-featured-purity">100% PURE</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Category Squircle Strip */}
      <section className="qc-section">
        <div className="qc-section-head">
          <h2 className="qc-section-title">Shop by Category</h2>
          <button
            type="button"
            className="qc-section-loc-wrap"
            onClick={() => openSheet('LOCATION')}
            title="Change Neighbourhood"
          >
            <span className="qc-section-loc-pre">FRESHLY CUT IN</span>
            <span className="qc-section-loc-stamp" ref={locStampRef}>
              {activeAreaName}
            </span>
          </button>
        </div>

        <div className="qc-cat-grid" role="tablist">
          {CATS.map((cat) => {
            const isActive = (selectedCat === 'all' && cat.key === 'all') || selectedCat === cat.key;
            return (
              <div
                key={cat.id}
                className={`qc-cat-card ${isActive ? 'active' : ''}`}
                onClick={() => handleSelectCategory(cat.key)}
                role="tab"
                aria-selected={isActive}
              >
                <div className="qc-cat-icon-wrap">
                  {renderCategoryIcon(cat.key)}
                </div>
                <span className="qc-cat-title">{cat.name}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Modern Filter Bar */}
      <div className="qc-filter-bar">
        <button
          type="button"
          className="qc-filter-btn main"
          onClick={() => openSheet('FILTER', { filters, onApply: handleApplyFilters })}
        >
          <FilterIcon size={14} color="#212121" />
          <span>Filters & Sort</span>
        </button>

        <button
          type="button"
          className={`qc-filter-btn ${filters.radius === 5 ? 'active' : ''}`}
          onClick={() => setFilters((f) => ({ ...f, radius: f.radius === 5 ? 0 : 5 }))}
        >
          <PinIcon size={13} color="currentColor" />
          <span>Within 5 km</span>
        </button>

        <button
          type="button"
          className={`qc-filter-btn ${filters.slot === 'morning' ? 'active' : ''}`}
          onClick={() => setFilters((f) => ({ ...f, slot: f.slot === 'morning' ? 'all' : 'morning' }))}
        >
          <ClockIcon size={13} color="currentColor" />
          <span>Morning Pickup</span>
        </button>

        <button
          type="button"
          className={`qc-filter-btn ${filters.minRating === 4.5 ? 'active' : ''}`}
          onClick={() => setFilters((f) => ({ ...f, minRating: f.minRating === 4.5 ? 0 : 4.5 }))}
        >
          <StarIcon size={12} color="currentColor" />
          <span>4.5+ Rating</span>
        </button>

        <button
          type="button"
          className={`qc-filter-btn ${filters.sort === 'price_asc' ? 'active' : ''}`}
          onClick={() => setFilters((f) => ({ ...f, sort: f.sort === 'price_asc' ? 'dist' : 'price_asc' }))}
        >
          <span>Price: Low to High</span>
        </button>
      </div>

      {/* Produce Section Header */}
      <div className="qc-products-header">
        <div className="qc-title-group">
          <h2 className="qc-main-title">Verified Terrace Harvest</h2>
          <span className="qc-count-tag">{filteredProducts.length} Items</span>
        </div>
        <button
          type="button"
          className="qc-text-link"
          onClick={() => openSheet('HOW_IT_WORKS')}
        >
          Zero Escrow Rules ›
        </button>
      </div>

      {/* Flipkart Minutes 2-Col Product Grid */}
      {filteredProducts.length === 0 ? (
        <div className="qc-empty-box">
          <div className="qc-empty-svg">
            <AllCategorySvg size={54} />
          </div>
          <h3 className="qc-empty-title">No Harvest Matches Your Filters</h3>
          <p className="qc-empty-sub">
            Try expanding your distance radius or selecting "All Items" to discover more neighbourhood growers.
          </p>
          <button
            type="button"
            className="qc-reset-btn"
            onClick={() => {
              setSelectedCat('all');
              setFilters({ cat: 'all', maxPrice: 200, radius: 0, slot: 'all', minRating: 0, sort: 'dist' });
            }}
          >
            Reset All Filters
          </button>
        </div>
      ) : (
        <div className="qc-product-grid" id="produce-grid">
          {filteredProducts.map((product) => (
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

      {/* Grow Hub Teaser Card */}
      <div className="qc-teaser-wrap">
        <a href="#/grow" className="qc-teaser-card">
          <div className="qc-teaser-icon">
            <img
              src={getCategoryPhoto('Leafy Greens')}
              alt="Grow Hub"
              style={{ width: '92%', height: '92%', objectFit: 'contain' }}
            />
          </div>
          <div className="qc-teaser-content">
            <strong className="qc-teaser-title">Grow Your Own Terrace Harvest</strong>
            <p className="qc-teaser-text">
              Real-time Chennai rooftop weather, batch sowing reminders & local terrace community.
            </p>
          </div>
          <span className="qc-teaser-arrow">→</span>
        </a>
      </div>

      {/* Trust Pillars */}
      <footer className="qc-trust-footer">
        <div className="qc-trust-head">
          <span className="qc-trust-kicker">VERIFIED NEIGHBOURHOOD HARVEST</span>
          <h4 className="qc-trust-title">
            Why Locals Trust <span className="qc-trust-accent">Verdant</span>
          </h4>
        </div>
        <div className="qc-trust-grid">
          <div className="qc-trust-card">
            <div className="qc-trust-icon-box">
              <ShieldCheckIcon size={20} color="#15803D" />
            </div>
            <div className="qc-trust-copy">
              <strong>100% Pesticide-Free</strong>
              <p>Organic terrace grow bags nourished with vermicompost and neem.</p>
            </div>
          </div>

          <div className="qc-trust-card">
            <div className="qc-trust-icon-box">
              <ClockIcon size={20} color="#15803D" />
            </div>
            <div className="qc-trust-copy">
              <strong>In-Person Handover</strong>
              <p>Collect directly from neighbours. {inr(2)} deal fee reserves your basket.</p>
            </div>
          </div>

          <div className="qc-trust-card">
            <div className="qc-trust-icon-box">
              <LightningIcon size={20} color="#15803D" />
            </div>
            <div className="qc-trust-copy">
              <strong>4-Hour Protection</strong>
              <p>Cancel within 4 hours anytime. Instant {inr(2)} refund if grower declines.</p>
            </div>
          </div>
        </div>
        <div className="qc-trust-brand-bar">
          <span>VERDANT VISION</span>
          <span className="qc-trust-dot" />
          <span>HYPERLOCAL CHENNAI TERRACES</span>
        </div>
      </footer>
    </div>
  );
}
