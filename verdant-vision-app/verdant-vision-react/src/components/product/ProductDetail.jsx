import React, { useState } from 'react';
import { useDB, useMe, useCart } from '../../context/DBContext';
import { useUI } from '../../context/UIContext';
import { inr, fmtKm, distKm, ago, fmtDate, initials } from '../../data/store';
import { SLOTS, CFG } from '../../data/constants';
import { ProduceGraphic, ShieldCheckIcon, StarIcon, ClockIcon, PinIcon, SproutIcon, CartIcon } from '../common/Icons';

export default function ProductDetail({ product }) {
  const { db, setDB } = useDB();
  const me = useMe();
  const cart = useCart();
  const { openSheet, closeSheet, showToast } = useUI();

  const [qty, setQty] = useState(1);
  const seller = db.users.find((u) => u.id === product.sellerId);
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
      newCart[existingIndex].qty = Math.min(product.qty, newCart[existingIndex].qty + qty);
    } else {
      newCart = [...currentCart, { productId: product.id, qty }];
    }
    setDB({
      ...db,
      carts: {
        ...db.carts,
        [cartKey]: newCart,
      },
    });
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
    // Check wallet balance: buyer min is ₹10 (CFG.BUYER_MIN) and fee is ₹2
    if (me.buyerWallet < CFG.DEAL_FEE) {
      showToast(`Low balance! ₹${CFG.DEAL_FEE} deal fee required. Please top up.`, 'error');
      openSheet('TOP_UP', { wallet: 'buyer', minNeeded: CFG.BUYER_MIN });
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
        {/* Photo or SVG Illustration Hero */}
        <div
          style={{
            aspectRatio: '16/10',
            background: 'linear-gradient(135deg, #F4FBF6 0%, #E8F5EC 100%)',
            borderRadius: 'var(--r-lg)',
            display: 'grid',
            placeItems: 'center',
            position: 'relative',
            overflow: 'hidden',
            marginBottom: '16px',
            padding: '20px',
          }}
        >
          {product.images && product.images[0] ? (
            <img
              src={product.images[0]}
              alt={product.name}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <div style={{ width: '130px', height: '130px' }}>
              <ProduceGraphic name={product.name} category={product.category} />
            </div>
          )}

          <div style={{ position: 'absolute', bottom: '12px', left: '12px', display: 'flex', gap: '6px' }}>
            {product.pesticideFree && (
              <span className="badge badge-green" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <ShieldCheckIcon size={12} color="#FFFFFF" /> 100% Pesticide-Free
              </span>
            )}
            <span className="badge badge-blue">✓ Verified {product.verifyId}</span>
          </div>
        </div>

        {/* Pricing & Stock */}
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
          <div>
            <div style={{ fontSize: '24px', fontWeight: '800', color: 'var(--ink)' }}>
              {inr(product.price)} <small style={{ fontSize: '13px', color: 'var(--muted)', fontWeight: '500' }}>/ {product.unit}</small>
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
            Initiate Deal ({inr(CFG.DEAL_FEE)} fee)
          </button>
        </div>
      </div>
    </div>
  );
}
