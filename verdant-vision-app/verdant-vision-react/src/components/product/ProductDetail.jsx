import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import gsap from 'gsap';
import { useDB, useMe, useCart, useSettings } from '../../context/DBContext';
import { useUI } from '../../context/UIContext';
import { inr, fmtKm, distKm, ago, fmtDate, initials, areaByName } from '../../data/store';
import { SLOTS } from '../../data/constants';
import { getProducePhoto } from '../../data/produceImages';
import { haptic } from '../../utils/haptics';
import { ShieldCheckIcon, StarIcon, ClockIcon, PinIcon, SproutIcon, CartIcon } from '../common/Icons';

export default function ProductDetail({ product: opened, options = null }) {
  const { db, syncCart } = useDB();
  const me = useMe();
  const cart = useCart();
  const rules = useSettings();
  const { openSheet, closeSheet, showToast } = useUI();

  const [selectedId, setSelectedId] = useState(opened.id);
  useEffect(() => {
    setSelectedId(opened.id);
  }, [opened.id]);

  // All matching active listings for this crop (either passed from grid or resolved from db)
  const growerOptions = useMemo(() => {
    const cropKey = (opened.name || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const source = Array.isArray(options) && options.length > 1
      ? options
      : (db.products || []).filter(
          (p) =>
            p.status === 'live' &&
            p.qty > 0 &&
            (p.name || '').trim().toLowerCase().replace(/\s+/g, ' ') === cropKey
        );
    // Keep live state from db.products and ensure opened is present
    const live = source
      .map((item) => db.products?.find((p) => p.id === item.id) || item)
      .filter(Boolean);
    if (!live.some((p) => p.id === opened.id)) {
      live.unshift(db.products?.find((p) => p.id === opened.id) || opened);
    }
    return live;
  }, [opened, options, db.products]);

  // Follow live updates (stock, price, status) for the selected grower's listing.
  const product = growerOptions.find((p) => p.id === selectedId) || db.products?.find((p) => p.id === opened.id) || opened;
  const buyerSpot = useMemo(() => {
    if (me?.lat != null) return me;
    const areaName = me?.area || db?.session?.guestArea || 'Guindy';
    return db?.session?.guestSpot?.name === areaName ? db.session.guestSpot : areaByName(areaName);
  }, [me, db?.session]);

  const [qty, setQty] = useState(1);
  const [slideIdx, setSlideIdx] = useState(0);
  const [slideDir, setSlideDir] = useState(1);
  const pauseAutoUntilRef = useRef(0);
  const dragStartXRef = useRef(null);
  const dragDeltaXRef = useRef(0);
  const slideStageRef = useRef(null);
  const rippleRef = useRef(null);
  const seller = db.users.find((u) => u.id === product.sellerId);

  const slides = useMemo(() => {
    const studioSrc = getProducePhoto(product.name, product.category);
    const list = [{ type: 'studio', src: studioSrc, label: 'Studio View' }];
    const uploaded = Array.isArray(product.images) && product.images.length > 0
      ? product.images
      : Array.isArray(product.gallery) && product.gallery.length > 1
        ? product.gallery.slice(1)
        : [];
    uploaded.forEach((imgUrl, idx) => {
      if (imgUrl) list.push({ type: 'upload', src: imgUrl, label: `Terrace Photo ${idx + 1}` });
    });
    return list;
  }, [product.name, product.category, product.images, product.gallery]);

  // Reset to front view when product changes
  useEffect(() => {
    setSlideIdx(0);
    setSlideDir(1);
  }, [product.id]);

  const goToSlide = useCallback(
    (nextIndex, manual = false) => {
      if (slides.length <= 1) return;
      if (manual) {
        pauseAutoUntilRef.current = Date.now() + 6000;
      }
      const wrapped = (nextIndex + slides.length) % slides.length;
      if (wrapped === slideIdx) return;
      const dir = nextIndex > slideIdx ? 1 : -1;
      setSlideDir(dir);
      setSlideIdx(wrapped);
    },
    [slides.length, slideIdx]
  );

  // Auto-swipe gently when multiple images exist
  useEffect(() => {
    if (slides.length <= 1) return;
    const timer = setInterval(() => {
      if (Date.now() < pauseAutoUntilRef.current) return;
      setSlideDir(1);
      setSlideIdx((prev) => (prev + 1) % slides.length);
    }, 3800);
    return () => clearInterval(timer);
  }, [slides.length]);

  // Snappy liquid watery GSAP transition on slide change
  useEffect(() => {
    const stageEl = slideStageRef.current;
    if (!stageEl) return;
    gsap.killTweensOf(stageEl);
    gsap.fromTo(
      stageEl,
      {
        xPercent: slideDir * 24,
        scaleX: 1.14,
        scaleY: 0.88,
        borderRadius: '34px',
        opacity: 0.25,
      },
      {
        xPercent: 0,
        scaleX: 1,
        scaleY: 1,
        borderRadius: '14px',
        opacity: 1,
        duration: 0.56,
        ease: 'elastic.out(0.9, 0.56)',
        clearProps: 'transform,borderRadius',
      }
    );

    if (rippleRef.current) {
      gsap.killTweensOf(rippleRef.current);
      gsap.fromTo(
        rippleRef.current,
        { scale: 0.35, opacity: 0.55 },
        { scale: 2.2, opacity: 0, duration: 0.65, ease: 'power2.out' }
      );
    }
  }, [slideIdx, slideDir]);

  const handlePointerDown = (e) => {
    if (slides.length <= 1) return;
    dragStartXRef.current = e.clientX;
    dragDeltaXRef.current = 0;
  };

  const handlePointerMove = (e) => {
    if (dragStartXRef.current === null || !slideStageRef.current) return;
    const dx = e.clientX - dragStartXRef.current;
    dragDeltaXRef.current = dx;
    const clamped = Math.max(-64, Math.min(64, dx * 0.45));
    const stretch = 1 + Math.min(0.08, Math.abs(dx) / 700);
    gsap.set(slideStageRef.current, { x: clamped, scaleX: stretch, scaleY: 1 / Math.sqrt(stretch) });
  };

  const handlePointerUp = () => {
    if (dragStartXRef.current === null) return;
    const dx = dragDeltaXRef.current;
    dragStartXRef.current = null;
    dragDeltaXRef.current = 0;
    if (Math.abs(dx) > 30) {
      goToSlide(dx < 0 ? slideIdx + 1 : slideIdx - 1, true);
    } else if (slideStageRef.current) {
      gsap.to(slideStageRef.current, {
        x: 0,
        scaleX: 1,
        scaleY: 1,
        duration: 0.4,
        ease: 'elastic.out(1, 0.5)',
      });
    }
  };

  const currentSlide = slides[slideIdx] || slides[0];
  const cartKey = db.session.userId || 'guest';
  const inCart = cart.some((item) => item.productId === product.id);

  let distanceText = '';
  if (me && seller) {
    const d = distKm(me, seller);
    distanceText = fmtKm(d);
  } else if (seller?.area) {
    distanceText = seller.area;
  }

  // Reviews from completed deals
  const reviews = db.deals
    .filter((d) => d.productId === product.id && d.rated && d.review)
    .slice(0, 5);

  const handleAddToCart = () => {
    const currentCart = db.carts[cartKey] || [];
    const existingIndex = currentCart.findIndex((x) => x.productId === product.id);
    let newCart;
    if (existingIndex >= 0) {
      newCart = [...currentCart];
      newCart[existingIndex] = { ...newCart[existingIndex], qty: Math.min(product.qty, newCart[existingIndex].qty + qty) };
    } else {
      newCart = [...currentCart, { productId: product.id, qty }];
    }
    syncCart(newCart);
    showToast(`Added ${qty} ${product.unit} to cart!`, 'success');
    closeSheet();
  };

  const handleInitiateDeal = () => {
    if (!me) {
      openSheet('REGISTER', { initialRole: 'buyer' });
      return;
    }
    if (me.id === product.sellerId) {
      showToast('You cannot buy your own produce!', 'error');
      return;
    }
    // Check wallet balance: deal fee + buyer minimum reserve
    const minRequired = rules.DEAL_FEE + rules.BUYER_MIN;
    if (me.buyerWallet < minRequired) {
      showToast(`Keep at least ₹${rules.BUYER_MIN} after the ₹${rules.DEAL_FEE} deal fee (need ₹${minRequired}).`, 'error');
      openSheet('TOP_UP', { wallet: 'buyer', minNeeded: minRequired });
      return;
    }

    openSheet('DEAL_CONFIRM', { product, qty });
  };

  return (
    <div className="sheet wide">
      <div className="sheet-grip" />

      <div className="sheet-head">
        <h2>{product.name}</h2>
        <button type="button" className="close-btn" onClick={closeSheet} aria-label="Close">
          ✕
        </button>
      </div>

      <div className="sheet-body">
        {/* Swipeable Liquid-Transition Image Gallery */}
        <div
          className={`vv-gallery ${slides.length > 1 ? 'is-swipeable' : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={handlePointerUp}
        >
          <div className="vv-gallery-ripple" ref={rippleRef} aria-hidden="true" />

          <div className="vv-gallery-stage" ref={slideStageRef}>
            <img
              src={currentSlide.src}
              alt={`${product.name} — ${currentSlide.label}`}
              className={`vv-gallery-img is-${currentSlide.type}`}
              draggable={false}
            />
          </div>

          {slides.length > 1 && (
            <>
              <button
                type="button"
                className="vv-gallery-arrow prev"
                onClick={(e) => { e.stopPropagation(); goToSlide(slideIdx - 1, true); }}
                aria-label="Previous image"
              >
                ‹
              </button>
              <button
                type="button"
                className="vv-gallery-arrow next"
                onClick={(e) => { e.stopPropagation(); goToSlide(slideIdx + 1, true); }}
                aria-label="Next image"
              >
                ›
              </button>

              <div className="vv-gallery-dots">
                {slides.map((s, idx) => (
                  <button
                    key={`${s.label}-${idx}`}
                    type="button"
                    className={`vv-gallery-dot ${idx === slideIdx ? 'active' : ''}`}
                    onClick={(e) => { e.stopPropagation(); goToSlide(idx, true); }}
                    aria-label={`View ${s.label}`}
                  />
                ))}
              </div>
            </>
          )}
        </div>

        {/* Clean Metadata & Trust Stamps Bar Below Image */}
        <div className="vv-gallery-meta-bar">
          <div className="vv-gallery-stamps">
            {product.pesticideFree && (
              <span className="vv-pure-stamp">
                <ShieldCheckIcon size={12} color="#14532D" /> 100% Pesticide-Free
              </span>
            )}
            <span className="vv-verified-stamp">✓ Verified {product.verifyId}</span>
          </div>
          <span className="vv-gallery-caption">
            {currentSlide.label}
            {slides.length > 1 ? ` · ${slideIdx + 1}/${slides.length}` : ''}
          </span>
        </div>

        {/* Quick-Commerce Grower Switcher when multiple growers sell this crop */}
        {growerOptions.length > 1 && (
          <div className="vv-grower-picker" role="region" aria-label="Choose terrace grower">
            <div className="vv-grower-picker-head">
              <span>Choose Terrace Grower ({growerOptions.length})</span>
              <small>Tap to compare price, distance &amp; harvest photos</small>
            </div>
            <div className="vv-grower-strip">
              {growerOptions.map((opt) => {
                const gSeller = db.users.find((u) => u.id === opt.sellerId);
                const isSelected = opt.id === product.id;
                const dText = buyerSpot && gSeller ? fmtKm(distKm(buyerSpot, gSeller)) : gSeller?.area || '';
                const thumb = Array.isArray(opt.images) && opt.images[0] ? opt.images[0] : null;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    className={`vv-grower-opt ${isSelected ? 'active' : ''}`}
                    onClick={() => {
                      if (opt.id !== product.id) {
                        haptic('tap');
                        setSelectedId(opt.id);
                        setQty(1);
                      }
                    }}
                    aria-pressed={isSelected}
                  >
                    {thumb ? (
                      <img src={thumb} alt={gSeller?.name || 'Grower'} className="vv-grower-thumb" />
                    ) : (
                      <span className="vv-grower-initials">{initials(gSeller?.name || 'G')}</span>
                    )}
                    <div className="vv-grower-opt-info">
                      <div className="vv-grower-opt-top">
                        <strong>{gSeller ? gSeller.name.split(' ')[0] : 'Grower'}</strong>
                        <span className="vv-grower-opt-price">{inr(opt.price)}</span>
                      </div>
                      <div className="vv-grower-opt-sub">
                        {dText && <span>{dText}</span>}
                        {gSeller?.rating > 0 && <span>★ {gSeller.rating.toFixed(1)}</span>}
                        <span>{opt.qty} left</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Pricing & Stock */}
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
          <div>
            <div className="vv-detail-price">
              {inr(product.price)} <small style={{ fontSize: '13px', color: 'var(--muted)', fontWeight: '500', fontFamily: 'var(--font)' }}>/ {product.unit}</small>
            </div>
            <div style={{ fontSize: '12.5px', color: 'var(--muted)', marginTop: '2px' }}>
              Available Stock: <strong>{product.qty} {product.unit}</strong>
            </div>
          </div>

          <div style={{ textAlign: 'right' }}>
            <span className="badge badge-outline" style={{ fontSize: '11px' }}>
              Category: {product.category}
            </span>
            <div style={{ fontSize: '11.5px', color: 'var(--muted)', marginTop: '4px' }}>
              Harvested {ago(product.harvestDate)}
            </div>
          </div>
        </div>

        {/* Description */}
        {product.desc && (
          <div style={{ fontSize: '13.5px', color: 'var(--ink-2)', lineHeight: '1.5', marginBottom: '16px' }}>
            {product.desc}
          </div>
        )}

        {/* Growing Practices */}
        {product.methods && product.methods.length > 0 && (
          <div style={{ marginBottom: '16px' }}>
            <div className="lbl" style={{ marginBottom: '6px' }}>Growing Methods:</div>
            <div className="chips wrap">
              {product.methods.map((m, i) => (
                <span key={i} className="chip" style={{ cursor: 'default', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <SproutIcon size={12} color="#26A541" /> {m}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Pickup Slots */}
        <div style={{ marginBottom: '18px' }}>
          <div className="lbl" style={{ marginBottom: '6px' }}>Available Pickup Slots:</div>
          <div className="row wrap" style={{ gap: '8px' }}>
            {(product.slots || []).map((slotId) => {
              const s = SLOTS.find((x) => x.id === slotId);
              return s ? (
                <div key={slotId} style={{ background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: 'var(--r-sm)', padding: '6px 10px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <ClockIcon size={12} color="#059669" /> <strong>{s.label}</strong> ({s.time})
                </div>
              ) : null;
            })}
          </div>
        </div>

        {/* Seller Info Card */}
        {seller && (
          <div className="card card-pad" style={{ background: '#FAFAFA', border: '1px solid var(--line-2)', marginBottom: '18px' }}>
            <div className="row" style={{ gap: '12px' }}>
              <div className="avatar blue">{initials(seller.name)}</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: '700', fontSize: '14px' }}>{seller.name}</div>
                <div style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '3px' }}>
                  <PinIcon size={12} color="var(--muted)" /> {seller.area} {distanceText ? `(${distanceText})` : ''}
                </div>
              </div>
              {seller.rating > 0 && (
                <div style={{ textAlign: 'right' }}>
                  <span className="pcard-rating" style={{ fontSize: '12.5px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                    {seller.rating.toFixed(1)} <StarIcon size={12} color="#FFFFFF" />
                  </span>
                  <div style={{ fontSize: '10.5px', color: 'var(--muted)', marginTop: '2px' }}>
                    {seller.ratingCount} deals
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Customer Reviews */}
        {reviews.length > 0 && (
          <div style={{ marginBottom: '18px' }}>
            <div className="lbl" style={{ marginBottom: '8px' }}>Recent Buyer Feedback:</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {reviews.map((r, i) => (
                <div key={i} style={{ padding: '8px 12px', background: '#FAFAFA', borderRadius: 'var(--r)', fontSize: '12.5px' }}>
                  <div className="row" style={{ justifyContent: 'space-between', marginBottom: '2px' }}>
                    <span style={{ display: 'inline-flex', gap: '2px', alignItems: 'center' }}>
                      {Array.from({ length: r.rated }).map((_, idx) => (
                        <StarIcon key={idx} size={12} color="#FFB300" />
                      ))}
                    </span>
                    <span style={{ color: 'var(--muted)', fontSize: '11px' }}>{fmtDate(r.receivedAt || r.createdAt)}</span>
                  </div>
                  <div>"{r.review}"</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Quantity selector */}
        <div className="row" style={{ justifyContent: 'space-between', padding: '12px 0', borderTop: '1px solid var(--line-2)' }}>
          <div>
            <span style={{ fontWeight: '600', fontSize: '13.5px' }}>Select Quantity:</span>
            <div style={{ fontSize: '11.5px', color: 'var(--muted)' }}>Subtotal: {inr(product.price * qty)}</div>
          </div>
          <div className="stepper">
            <button
              type="button"
              onClick={() => setQty((q) => Math.max(1, q - 1))}
              disabled={qty <= 1}
            >
              −
            </button>
            <span>{qty} {product.unit}</span>
            <button
              type="button"
              onClick={() => setQty((q) => Math.min(product.qty, q + 1))}
              disabled={qty >= product.qty}
            >
              +
            </button>
          </div>
        </div>

        {/* Actions */}
        <div className="sheet-actions">
          <button
            type="button"
            className="btn btn-outline"
            onClick={handleAddToCart}
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
          >
            <CartIcon size={16} /> {inCart ? 'Add More' : 'Add to Cart'}
          </button>

          <button
            type="button"
            className="btn btn-primary"
            onClick={handleInitiateDeal}
            disabled={product.qty <= 0}
          >
            Initiate Deal ({inr(rules.DEAL_FEE)} fee)
          </button>
        </div>
      </div>
    </div>
  );
}
