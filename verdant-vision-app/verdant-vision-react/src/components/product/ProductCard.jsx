import React, { useRef } from 'react';
import gsap from 'gsap';
import { useDB, useMe, useCart } from '../../context/DBContext';
import { useUI } from '../../context/UIContext';
import { inr, fmtKm, distKm, ago } from '../../data/store';
import { flyToCart } from '../../utils/flyToCart';
import { flyToWishlist } from '../../utils/flyToWishlist';
import { haptic } from '../../utils/haptics';
import {
  ProduceGraphic,
  HeartIcon,
  StarIcon,
  ShieldCheckIcon,
  ClockIcon,
  PinIcon,
} from '../common/Icons';

export default function ProductCard({ product, options = null, userLocation, isFav, onToggleFav }) {
  const { db, syncCart } = useDB();
  const me = useMe();
  const cart = useCart();
  const { openSheet, showToast } = useUI();
  const imgBoxRef = useRef(null);

  const growerOptions = Array.isArray(options) && options.length > 1 ? options : null;
  const minPrice = growerOptions ? Math.min(...growerOptions.map((o) => o.price)) : product.price;
  const maxPrice = growerOptions ? Math.max(...growerOptions.map((o) => o.price)) : product.price;
  const totalQty = growerOptions ? growerOptions.reduce((sum, o) => sum + (o.qty || 0), 0) : product.qty;

  const seller = Array.isArray(db?.users) ? db.users.find((u) => u.id === product.sellerId) : null;
  const cartKey = db?.session?.userId || 'guest';
  const cartItem = cart.find((item) => item.productId === product.id);
  const inCart = Boolean(cartItem);
  const cartQty = cartItem?.qty || 0;

  let distanceText = '';
  if (userLocation && seller) {
    const d = distKm(userLocation, seller);
    distanceText = fmtKm(d);
  } else if (seller?.area) {
    distanceText = seller.area;
  }

  const handleAdd = (e) => {
    e.stopPropagation();
    haptic('pop');
    if (e.currentTarget) {
      gsap.fromTo(
        e.currentTarget,
        { scale: 0.9 },
        { scale: 1, duration: 0.28, ease: 'back.out(2)', clearProps: 'transform' }
      );
    }
    if (imgBoxRef.current) {
      flyToCart(imgBoxRef.current);
    }
    const currentCart = db?.carts?.[cartKey] || [];
    const newCart = [...currentCart, { productId: product.id, qty: 1 }];
    syncCart(newCart); // saves locally and to the server cart; the fly-to-cart animation is the feedback
  };

  const handleUpdateQty = (e, newQty) => {
    e.stopPropagation();
    if (newQty > cartQty && imgBoxRef.current) {
      flyToCart(imgBoxRef.current);
    }
    const currentCart = db?.carts?.[cartKey] || [];
    let updated;
    if (newQty <= 0) {
      updated = currentCart.filter((item) => item.productId !== product.id);
    } else {
      updated = currentCart.map((item) =>
        item.productId === product.id ? { ...item, qty: Math.min(product.qty, newQty) } : item
      );
    }
    syncCart(updated);
  };

  return (
    <article
      className="qc-card"
      onClick={() => openSheet('PRODUCT_DETAIL', { product, options: growerOptions || [product] })}
      role="button"
      tabIndex={0}
      aria-label={`${product.name}, ${inr(minPrice)} per ${product.unit}`}
    >
      {/* Visual Product Box — Front view always uses our studio produce PNG */}
      <div className="qc-img-box" ref={imgBoxRef}>
        <div className="qc-vector-wrap">
          <ProduceGraphic name={product.name} category={product.category} />
        </div>
        {growerOptions ? (
          <span className="qc-grower-count-pill" title="Compare nearby terrace growers">
            {growerOptions.length} growers ▾
          </span>
        ) : (
          ((product.images && product.images.length > 0) || (product.gallery && product.gallery.length > 1)) && (
            <span className="qc-photo-count-pill" title="Seller photos inside">
              +{product.images?.length || (product.gallery.length - 1)} photo{(product.images?.length || (product.gallery.length - 1)) > 1 ? 's' : ''}
            </span>
          )
        )}

        {/* Top Badges */}
        <div className="qc-badges-top">
          {product.pesticideFree && (
            <span className="qc-pill green">
              <ShieldCheckIcon size={11} color="#15803D" /> Pure
            </span>
          )}
        </div>

        {/* Wishlist Button */}
        <button
          type="button"
          className="qc-fav-btn"
          onClick={(e) => {
            e.stopPropagation();
            haptic('pop');
            if (!isFav) {
              flyToWishlist(e.currentTarget);
            }
            gsap.fromTo(
              e.currentTarget,
              { scale: 0.78 },
              { scale: 1, duration: 0.34, ease: 'back.out(2.2)', clearProps: 'transform' }
            );
            onToggleFav(product.id);
          }}
          title={isFav ? 'Remove from wishlist' : 'Save to wishlist'}
          aria-label="Wishlist"
        >
          <HeartIcon size={16} filled={isFav} />
        </button>

        {/* ETA & Distance tag */}
        <div className="qc-eta-bar">
          <PinIcon size={11} color="#26A541" />
          <span>{distanceText}</span>
          <span className="dot-sep">•</span>
          <span>{product.slots?.[0] ? `${product.slots[0].toUpperCase()}` : 'TODAY'}</span>
        </div>
      </div>

      {/* Body Details */}
      <div className="qc-body">
        <div className="qc-unit-row">
          <span className="qc-unit-pill">1 {product.unit}</span>
          {seller && seller.rating > 0 && (
            <span className="qc-rating-pill">
              <span>{seller.rating.toFixed(1)}</span>
              <StarIcon size={10} color="#FFFFFF" />
            </span>
          )}
        </div>

        <h3 className="qc-name">{product.name}</h3>

        <div className="qc-meta-farmer">
          {growerOptions ? (
            <>
              <span>Nearest: {seller ? seller.name.split(' ')[0] : 'Local'}</span>
              <span>•</span>
              <span className="qc-stock">{totalQty} left</span>
            </>
          ) : (
            <>
              <span>By {seller ? seller.name.split(' ')[0] : 'Local Grower'}</span>
              <span>•</span>
              <span className="qc-stock">{product.qty} left</span>
            </>
          )}
        </div>

        {/* Price & Action Row */}
        <div className="qc-foot">
          <div className="qc-pricing">
            <div className="qc-price">
              {growerOptions && minPrice < maxPrice && (
                <span className="qc-price-from">From </span>
              )}
              {inr(minPrice)}
            </div>
          </div>

          {/* Flipkart Minutes "+ ADD" or Stepper */}
          {inCart ? (
            <div className="qc-stepper" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="qc-step-btn"
                onClick={(e) => handleUpdateQty(e, cartQty - 1)}
                aria-label="Decrease quantity"
              >
                −
              </button>
              <span className="qc-step-num">{cartQty}</span>
              <button
                type="button"
                className="qc-step-btn"
                onClick={(e) => handleUpdateQty(e, cartQty + 1)}
                disabled={cartQty >= product.qty}
                aria-label="Increase quantity"
              >
                +
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="qc-add-btn"
              onClick={handleAdd}
              disabled={product.qty <= 0}
              aria-label={`Add ${product.name} to cart`}
            >
              <span>ADD</span>
              <span className="qc-add-plus">+</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
