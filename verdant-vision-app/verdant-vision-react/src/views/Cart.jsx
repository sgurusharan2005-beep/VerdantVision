import React, { useState, useRef, useLayoutEffect, useEffect } from 'react';
import gsap from 'gsap';
import { useDB, useMe, useCart, useSettings } from '../context/DBContext';
import { useUI } from '../context/UIContext';
import { inr } from '../data/store';
import { api } from '../api/client';
import DealCard from '../components/deal/DealCard';
import { CartIcon, PackageIcon, EmptyBasketSvg, EmptyOrdersSvg, ProduceGraphic } from '../components/common/Icons';
import { productCover } from '../data/productPhotos';

export default function Cart() {
  const { db, syncCart, refreshDB } = useDB();
  const me = useMe();
  const cart = useCart();
  const rules = useSettings();
  const { openSheet, showToast } = useUI();

  const [tab, setTab] = useState('cart'); // 'cart' | 'deals'
  const [dealFilter, setDealFilter] = useState('active'); // 'active' | 'completed' | 'all'
  const crateRef = useRef(null);

  useEffect(() => {
    const onSwitchTab = (e) => {
      if (e.detail === 'cart' || e.detail === 'deals') setTab(e.detail);
    };
    window.addEventListener('vv:cart-tab', onSwitchTab);
    return () => window.removeEventListener('vv:cart-tab', onSwitchTab);
  }, []);

  const cartKey = db.session.userId || 'guest';

  // Populate cart items with full product data and live availability flags
  const cartItems = cart
    .map((item) => {
      const product = db.products.find((p) => p.id === item.productId);
      if (!product) return null;
      const unavailable = product.status !== 'live' || !!product.hidden || Number(product.qty) <= 0;
      const exceedsStock = !unavailable && item.qty > Number(product.qty);
      const effectiveQty = unavailable ? 0 : Math.min(item.qty, Number(product.qty));
      return { ...item, product, unavailable, exceedsStock, effectiveQty };
    })
    .filter(Boolean);

  const sendableItems = cartItems.filter((i) => !i.unavailable);
  const staleItems = cartItems.filter((i) => i.unavailable || i.exceedsStock);

  const totalUnits = sendableItems.reduce((sum, item) => sum + item.effectiveQty, 0);
  const totalProduceAmount = sendableItems.reduce(
    (sum, item) => sum + item.product.price * item.effectiveQty,
    0
  );
  const totalDealFees = sendableItems.length * rules.DEAL_FEE;
  const totalMinRequired = totalDealFees + rules.BUYER_MIN;
  const buyerWallet = me?.buyerWallet || 0;

  // Filter deals for this buyer
  const buyerDeals = db.deals.filter((d) => d.buyerId === me?.id);
  const activeDeals = buyerDeals.filter((d) => d.status === 'pending' || d.status === 'accepted');
  const completedDeals = buyerDeals.filter((d) => d.status === 'received');

  const displayedDeals =
    dealFilter === 'active'
      ? activeDeals
      : dealFilter === 'completed'
      ? completedDeals
      : buyerDeals;

  // Staggered GSAP crate drop + gentle float for stored produce items
  const cartSignature = cartItems.map((i) => `${i.productId}:${i.qty}`).join(',');
  useLayoutEffect(() => {
    if (tab !== 'cart' || !crateRef.current || cartItems.length === 0) return;

    const ctx = gsap.context(() => {
      const tokens = crateRef.current.querySelectorAll('.qc-crate-token');
      if (!tokens.length) return;

      gsap.fromTo(
        tokens,
        { y: -24, scale: 0.72, opacity: 0, rotation: -8 },
        {
          y: 0,
          scale: 1,
          opacity: 1,
          rotation: 0,
          duration: 0.44,
          stagger: 0.055,
          ease: 'back.out(1.75)',
          onComplete: () => {
            gsap.to(tokens, {
              y: -3,
              duration: 1.7,
              stagger: { each: 0.14, from: 'random' },
              repeat: -1,
              yoyo: true,
              ease: 'sine.inOut',
            });
          },
        }
      );
    }, crateRef);

    return () => ctx.revert();
  }, [tab, cartSignature, cartItems.length]);

  const minQtyFor = (product) => {
    const avail = Number(product?.qty);
    return avail > 0 && avail < 1 ? Math.round(avail * 100) / 100 : 1;
  };
  const stepFor = (item) => (Number(item.product.qty) < 1 || item.qty % 1 !== 0 ? 0.5 : 1);

  const handleUpdateQty = (productId, newQty, minAllowed = 1) => {
    const nextQty = Math.round(Math.max(minAllowed, newQty) * 100) / 100;
    const updated = cart.map((item) =>
      item.productId === productId ? { ...item, qty: nextQty } : item
    );
    syncCart(updated);
  };

  const handleRemoveItem = (productId) => {
    const updated = cart.filter((item) => item.productId !== productId);
    syncCart(updated);
    showToast('Item removed from cart', 'info');
  };

  const handleInitiateSingle = (item) => {
    if (item.unavailable || item.exceedsStock) {
      showToast('Update item quantity or remove unavailable item first.', 'error');
      return;
    }
    if (!me) {
      openSheet('REGISTER', { initialRole: 'buyer' });
      return;
    }
    const minRequired = rules.DEAL_FEE + rules.BUYER_MIN;
    if (buyerWallet < minRequired) {
      showToast(`Keep at least ₹${rules.BUYER_MIN} after the ₹${rules.DEAL_FEE} deal fee (need ₹${minRequired}).`, 'error');
      openSheet('TOP_UP', { wallet: 'buyer', minNeeded: minRequired });
      return;
    }
    openSheet('DEAL_CONFIRM', { product: item.product, qty: item.qty });
  };

  const handleSyncStock = () => {
    const cleaned = cartItems
      .filter((i) => !i.unavailable)
      .map((i) => ({ productId: i.productId, qty: Math.min(i.qty, Number(i.product.qty)) }));
    syncCart(cleaned);
    showToast('Basket synced with live grower stock', 'success');
  };

  const handleSendAll = async () => {
    if (!me) {
      openSheet('REGISTER', { initialRole: 'buyer' });
      return;
    }
    if (!sendableItems.length) {
      showToast('Remove unavailable items before sending deal requests.', 'error');
      return;
    }
    if (buyerWallet < totalMinRequired) {
      showToast(`Need ₹${totalMinRequired} in Buyer Wallet (₹${totalDealFees} deal fees + ₹${rules.BUYER_MIN} reserve).`, 'error');
      openSheet('TOP_UP', { wallet: 'buyer', minNeeded: totalMinRequired });
      return;
    }

    try {
      const created = await api.createDeals(
        sendableItems.map((i) => ({ productId: i.product.id, qty: i.effectiveQty }))
      );
      await refreshDB();
      showToast(`${created.length} deal requests sent to local growers!`, 'success');
      setTab('deals');
      setDealFilter('active');
    } catch (e) {
      showToast(e.message || 'Could not send deal requests', 'error');
    }
  };

  return (
    <div className="view-enter qc-cart-canvas">
      {/* Top Segment Tabs */}
      <div className="qc-cart-tabs-bar">
        <div className="qc-cart-seg" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'cart'}
            className={`qc-cart-seg-btn ${tab === 'cart' ? 'active' : ''}`}
            onClick={() => setTab('cart')}
          >
            <CartIcon size={16} color={tab === 'cart' ? '#FFFFFF' : '#0F172A'} />
            <span>Basket ({cartItems.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'deals'}
            className={`qc-cart-seg-btn ${tab === 'deals' ? 'active' : ''}`}
            onClick={() => setTab('deals')}
          >
            <PackageIcon size={16} color={tab === 'deals' ? '#FFFFFF' : '#0F172A'} />
            <span>My Deals ({buyerDeals.length})</span>
          </button>
        </div>
      </div>

      {tab === 'cart' ? (
        <div className="qc-cart-body">
          {cartItems.length === 0 ? (
            <div className="qc-cart-empty-card">
              <div className="qc-cart-empty-art">
                <EmptyBasketSvg size={96} />
              </div>
              <h2 className="qc-cart-empty-title">Your Harvest Basket is Empty</h2>
              <p className="qc-cart-empty-sub">
                Add fresh pesticide-free vegetables, keerai, and herbs from nearby rooftop terraces.
              </p>
              <a href="#/home" className="qc-hero-btn primary">
                <span>Browse Fresh Harvest</span>
                <span className="qc-hero-btn-arrow">→</span>
              </a>
            </div>
          ) : (
            <div className="qc-cart-stack">
              {/* Visual Harvest Crate Stage showing all stored produce */}
              <section className="qc-crate-stage" ref={crateRef} aria-label="Harvest Basket Preview">
                <div className="qc-crate-head">
                  <span className="qc-crate-pill">HARVEST CRATE</span>
                  <span className="qc-crate-count">
                    {cartItems.length} {cartItems.length === 1 ? 'Item' : 'Items'} • {totalUnits} Units
                  </span>
                </div>

                <div className="qc-crate-floor">
                  {cartItems.map((item) => (
                    <div
                      key={item.productId}
                      className="qc-crate-token"
                      title={`${item.product.name} × ${item.qty}`}
                    >
                      <div className="qc-crate-token-img">
                        <ProduceGraphic
                          name={item.product.name}
                          src={productCover(item.product)}
                          size={44}
                        />
                      </div>
                      <span className="qc-crate-token-qty">×{item.qty}</span>
                      <span className="qc-crate-token-name">{item.product.name}</span>
                    </div>
                  ))}
                </div>
              </section>

              {staleItems.length > 0 && (
                <div className="banner banner-warn" role="alert" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '12px' }}>
                    {staleItems.length} item{staleItems.length === 1 ? ' changed' : 's changed'} stock or availability while in your basket.
                  </span>
                  <button type="button" className="btn btn-outline" style={{ padding: '6px 10px', fontSize: '12px' }} onClick={handleSyncStock}>
                    Sync basket
                  </button>
                </div>
              )}

              {/* Clean Mobile-First Item Cards */}
              <div className="qc-cart-list">
                {cartItems.map((item) => (
                  <article key={item.productId} className="qc-cart-item" style={item.unavailable ? { opacity: 0.72 } : undefined}>
                    <div className="qc-cart-item-top">
                      <div className="qc-cart-item-thumb">
                        <ProduceGraphic
                          name={item.product.name}
                          src={productCover(item.product)}
                          size={44}
                        />
                      </div>
                      <div className="qc-cart-item-info">
                        <div className="qc-cart-item-row">
                          <h3 className="qc-cart-item-name">{item.product.name}</h3>
                          <span className="qc-cart-item-price">
                            {inr(item.product.price * item.qty)}
                          </span>
                        </div>
                        <div className="qc-cart-item-meta">
                          {inr(item.product.price)} / {item.product.unit} • Stock: {item.product.qty} {item.product.unit}
                          {item.unavailable && <span className="badge" style={{ marginLeft: '6px', background: '#FEE2E2', color: '#B91C1C' }}>Unavailable</span>}
                          {item.exceedsStock && <span className="badge" style={{ marginLeft: '6px', background: '#FEF3C7', color: '#B45309' }}>Only {item.product.qty} left</span>}
                        </div>
                      </div>
                    </div>

                    <div className="qc-cart-item-foot">
                      <div className="qc-cart-qty-group">
                        <div className="qc-stepper">
                          <button
                            type="button"
                            className="qc-step-btn"
                            onClick={() => handleUpdateQty(item.productId, item.qty - stepFor(item), minQtyFor(item.product))}
                            disabled={item.qty <= minQtyFor(item.product) || item.unavailable}
                            aria-label="Decrease quantity"
                          >
                            −
                          </button>
                          <span className="qc-step-num" style={{ minWidth: '46px' }}>
                            {item.qty} {item.product.unit}
                          </span>
                          <button
                            type="button"
                            className="qc-step-btn"
                            onClick={() => handleUpdateQty(item.productId, Math.min(Number(item.product.qty), item.qty + stepFor(item)), minQtyFor(item.product))}
                            disabled={item.unavailable || item.qty >= item.product.qty}
                            aria-label="Increase quantity"
                          >
                            +
                          </button>
                        </div>
                        <button
                          type="button"
                          className="qc-cart-remove"
                          onClick={() => handleRemoveItem(item.productId)}
                        >
                          Remove
                        </button>
                      </div>

                      <button
                        type="button"
                        className="qc-cart-deal-btn"
                        disabled={item.unavailable || item.exceedsStock}
                        onClick={() => handleInitiateSingle(item)}
                      >
                        Deal ({inr(rules.DEAL_FEE)})
                      </button>
                    </div>
                  </article>
                ))}
              </div>

              {/* Cart Summary Card */}
              <section className="qc-cart-summary">
                <div className="qc-cart-sum-row">
                  <span>Produce Value (Pay at pickup)</span>
                  <strong>{inr(totalProduceAmount)}</strong>
                </div>
                <div className="qc-cart-sum-row">
                  <span>Deal Reservation ({inr(rules.DEAL_FEE)} × {sendableItems.length})</span>
                  <strong style={{ color: '#15803D' }}>{inr(totalDealFees)}</strong>
                </div>
                <div className="qc-cart-sum-total">
                  <span>Payable from Wallet Now</span>
                  <span>{inr(totalDealFees)}</span>
                </div>
              </section>

              {/* Wallet Info Strip */}
              <div className={`qc-cart-wallet-bar ${buyerWallet >= totalMinRequired ? 'ok' : 'low'}`}>
                <div>
                  <span className="qc-cart-wallet-lbl">BUYER WALLET BALANCE</span>
                  <div className="qc-cart-wallet-val">{inr(buyerWallet)}</div>
                </div>
                {buyerWallet < totalMinRequired ? (
                  <button
                    type="button"
                    className="qc-cart-topup-btn"
                    onClick={() => openSheet('TOP_UP', { wallet: 'buyer', minNeeded: totalMinRequired })}
                  >
                    Top Up {inr(totalMinRequired - buyerWallet)}
                  </button>
                ) : (
                  <span className="qc-pbadge solid">Ready to Reserve</span>
                )}
              </div>

              {/* Send All Deal Requests Button */}
              <button
                type="button"
                className="qc-cart-checkout-btn"
                onClick={handleSendAll}
                disabled={!sendableItems.length || buyerWallet < totalMinRequired}
              >
                Send All {sendableItems.length} Deal Requests ({inr(totalDealFees)} fee) →
              </button>
            </div>
          )}
        </div>
      ) : (
        /* Deals View */
        <div className="qc-cart-deals-wrap">
          <div className="qc-cart-deals-filters">
            <div className="chips">
              <button
                type="button"
                className={`chip ${dealFilter === 'active' ? 'active' : ''}`}
                onClick={() => setDealFilter('active')}
              >
                Active Deals ({activeDeals.length})
              </button>
              <button
                type="button"
                className={`chip ${dealFilter === 'completed' ? 'active' : ''}`}
                onClick={() => setDealFilter('completed')}
              >
                Completed ({completedDeals.length})
              </button>
              <button
                type="button"
                className={`chip ${dealFilter === 'all' ? 'active' : ''}`}
                onClick={() => setDealFilter('all')}
              >
                All ({buyerDeals.length})
              </button>
            </div>
          </div>

          {displayedDeals.length === 0 ? (
            <div className="qc-cart-body">
              <div className="qc-cart-empty-card">
                <div className="qc-cart-empty-art">
                  <EmptyOrdersSvg size={96} />
                </div>
                <h2 className="qc-cart-empty-title">No {dealFilter} Deals Found</h2>
                <p className="qc-cart-empty-sub">
                  {dealFilter === 'active'
                    ? 'Reserve produce from your basket or any fresh terrace listing to connect with growers.'
                    : 'Your completed and closed harvest deals will appear here.'}
                </p>
                <a href="#/home" className="qc-hero-btn primary">
                  <span>Explore Fresh Harvest</span>
                  <span className="qc-hero-btn-arrow">→</span>
                </a>
              </div>
            </div>
          ) : (
            <div className="qc-cart-deals-list">
              {displayedDeals.map((d) => (
                <DealCard key={d.id} deal={d} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
