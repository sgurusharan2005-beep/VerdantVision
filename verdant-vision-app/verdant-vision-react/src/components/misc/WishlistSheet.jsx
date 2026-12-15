import React, { useState, useEffect } from 'react';
import { useDB } from '../../context/DBContext';
import { useUI } from '../../context/UIContext';
import { inr } from '../../data/store';
import { productCover } from '../../data/productPhotos';
import { ProduceGraphic, HeartIcon, CrossIcon } from '../common/Icons';

export default function WishlistSheet() {
  const { db, syncCart } = useDB();
  const { closeSheet, openSheet, showToast } = useUI();

  const readFavs = () => {
    try {
      return JSON.parse(localStorage.getItem('vv_favs') || '[]');
    } catch {
      return [];
    }
  };

  const [favIds, setFavIds] = useState(readFavs);

  useEffect(() => {
    const sync = () => setFavIds(readFavs());
    window.addEventListener('vv-favs-changed', sync);
    return () => window.removeEventListener('vv-favs-changed', sync);
  }, []);

  const favProducts = Array.isArray(db?.products)
    ? db.products.filter((p) => favIds.includes(p.id))
    : [];

  const cartKey = db?.session?.userId || 'guest';

  const handleRemove = (productId) => {
    const next = favIds.filter((id) => id !== productId);
    setFavIds(next);
    try {
      localStorage.setItem('vv_favs', JSON.stringify(next));
      window.dispatchEvent(new Event('vv-favs-changed'));
    } catch {}
  };

  const handleAddToCart = (product) => {
    if (product.status !== 'live' || product.hidden || Number(product.qty) <= 0) {
      showToast(`${product.name} is currently unavailable`, 'error');
      return;
    }
    const currentCart = db?.carts?.[cartKey] || [];
    const existing = currentCart.find((i) => i.productId === product.id);
    const updated = existing
      ? currentCart.map((i) =>
          i.productId === product.id ? { ...i, qty: Math.min(product.qty, i.qty + 1) } : i
        )
      : [...currentCart, { productId: product.id, qty: 1 }];

    syncCart(updated); // local + server cart, so it survives live refreshes and other devices
    showToast(`Added ${product.name} to basket`, 'success');
  };

  return (
    <div className="sheet qc-2d-sheet">
      <div className="sheet-grip" />

      <div className="sheet-head qc-2d-sheet-head">
        <div>
          <span className="qc-2d-eyebrow">VERDANT // SAVED HARVEST</span>
          <h2>Wishlist ({favProducts.length})</h2>
        </div>
        <button type="button" className="close-btn qc-2d-close" onClick={closeSheet} aria-label="Close">✕</button>
      </div>

      <div className="sheet-body">
        {favProducts.length === 0 ? (
          <div className="qc-2d-card" style={{ textAlign: 'center', padding: '26px 16px' }}>
            <div style={{ display: 'inline-flex', padding: '12px', borderRadius: '12px', background: '#E9F5EC', border: '1.5px solid #0F291A', marginBottom: '10px' }}>
              <HeartIcon size={24} filled color="#16A34A" />
            </div>
            <h3 className="qc-2d-card-title" style={{ marginBottom: '4px' }}>No Saved Produce Yet</h3>
            <p className="qc-2d-card-desc">
              Tap the heart icon on any fresh vegetable or keerai to save it here for quick pickup.
            </p>
          </div>
        ) : (
          <div className="qc-2d-stack">
            {favProducts.map((p) => (
              <div
                key={p.id}
                className="qc-2d-deal-card"
                onClick={() => openSheet('PRODUCT_DETAIL', { product: p })}
              >
                <div className="qc-2d-deal-top">
                  <div className="qc-2d-deal-thumb">
                    <ProduceGraphic name={p.name} src={productCover(p)} size={40} />
                  </div>
                  <div className="qc-2d-deal-main">
                    <div className="qc-2d-deal-title-row">
                      <h3 className="qc-2d-deal-name">{p.name}</h3>
                      <span className="qc-2d-deal-amt">{inr(p.price)}/{p.unit}</span>
                    </div>
                    <div className="qc-2d-deal-meta">
                      Stock: {p.qty} {p.unit} • {p.category}
                    </div>
                  </div>
                </div>

                <div className="qc-2d-deal-foot" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className="qc-2d-sm-btn"
                    onClick={() => handleRemove(p.id)}
                  >
                    <CrossIcon size={12} color="#0F291A" />
                    <span style={{ marginLeft: '4px' }}>Remove</span>
                  </button>
                  <button
                    type="button"
                    className="qc-2d-sm-btn primary"
                    disabled={p.status !== 'live' || p.hidden || p.qty <= 0}
                    onClick={() => handleAddToCart(p)}
                  >
                    + Add to Basket
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
