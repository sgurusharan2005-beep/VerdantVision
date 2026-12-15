import React, { useState } from 'react';
import { useDB, useMe, useSettings } from '../context/DBContext';
import { useUI } from '../context/UIContext';
import { inr, sellerStats, ago } from '../data/store';
import { api } from '../api/client';
import { getCategoryPhoto } from '../data/produceImages';
import { productCover } from '../data/productPhotos';
import DealCard from '../components/deal/DealCard';
import {
  PackageIcon,
  SproutIcon,
  AlertCircleIcon,
  MessageCircleIcon,
  PinIcon,
  CrossIcon,
  EmptyGardenerSvg,
  EmptyOrdersSvg,
  EmptyBasketSvg,
  ProduceGraphic,
} from '../components/common/Icons';

export default function SellerHome({ searchQuery = '' }) {
  const { db, refreshDB } = useDB();
  const me = useMe();
  const rules = useSettings();
  const { openSheet, showToast } = useUI();

  const [tab, setTab] = useState('requests'); // 'requests' | 'active' | 'listings'
  const [restockTargetId, setRestockTargetId] = useState(null);
  const [restockQty, setRestockQty] = useState('1');
  const [restockBusy, setRestockBusy] = useState(false);

  if (!me) {
    return (
      <div className="view-enter qc-seller-canvas">
        <div className="qc-cart-body">
          <div className="qc-cart-empty-card">
            <div className="qc-cart-empty-art">
              <EmptyGardenerSvg size={96} />
            </div>
            <h2 className="qc-cart-empty-title">Grower Seller Hub</h2>
            <p className="qc-cart-empty-sub">
              Sign in with your Chennai terrace account to publish fresh harvest listings and manage buyer deals.
            </p>
            <button
              type="button"
              className="qc-hero-btn primary"
              onClick={() => openSheet('LOGIN')}
            >
              <span>Sign In as Seller</span>
              <span className="qc-hero-btn-arrow">→</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const stats = sellerStats(db, me.id);
  const allListings = db.products.filter((p) => p.sellerId === me.id);
  const q = searchQuery.trim().toLowerCase();
  const myListings = q
    ? allListings.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q)
      )
    : allListings;

  const groupDeals = (list) => {
    const groups = [];
    const byKey = new Map();
    for (const d of list) {
      let group = d.orderGroupId ? byKey.get(d.orderGroupId) : null;
      // Fallback for existing/ungrouped deals: bundle same buyer + seller + status within 15s
      if (!group && !d.orderGroupId) {
        group = groups.find(
          (g) =>
            !g.deal.orderGroupId &&
            g.deal.buyerId === d.buyerId &&
            g.deal.sellerId === d.sellerId &&
            g.deal.status === d.status &&
            Math.abs((g.deal.createdAt || 0) - (d.createdAt || 0)) <= 15000
        );
      }
      if (!group) {
        const key = d.orderGroupId || d.id;
        group = { key, deal: d, items: [] };
        if (d.orderGroupId) byKey.set(d.orderGroupId, group);
        groups.push(group);
      }
      group.items.push(d);
    }
    return groups;
  };

  const pendingDeals = stats.pending;
  const activeDeals = stats.active;
  const groupedPending = groupDeals(pendingDeals);
  const groupedActive = groupDeals(activeDeals);
  const liveCount = allListings.filter((p) => p.status === 'live').length;
  const isLowWallet = me.sellerWallet < rules.SELLER_MIN;

  const handleToggleListingStatus = async (productId, currentStatus) => {
    try {
      const next = currentStatus === 'live' ? 'paused' : 'live';
      if (next === 'paused') await api.pauseProduct(productId);
      else await api.resumeProduct(productId);
      await refreshDB();
      showToast(`Listing ${next === 'live' ? 'resumed' : 'paused'}`, 'info');
    } catch (e) {
      showToast(e.message || 'Could not update listing', 'error');
    }
  };

  const openRestock = (productId) => {
    setRestockTargetId((prev) => (prev === productId ? null : productId));
    setRestockQty('1');
  };

  const submitRestock = async (e, productId) => {
    e.preventDefault();
    const addAmt = Number(restockQty);
    if (!Number.isFinite(addAmt) || addAmt <= 0) {
      showToast('Enter a positive quantity to add', 'error');
      return;
    }
    setRestockBusy(true);
    try {
      await api.restockProduct(productId, addAmt);
      await refreshDB();
      setRestockTargetId(null);
      showToast(`Added ${addAmt} to stock!`, 'success');
    } catch (err) {
      showToast(err.message || 'Could not restock listing', 'error');
    } finally {
      setRestockBusy(false);
    }
  };

  const handleDeleteListing = async (productId) => {
    if (!window.confirm('Delete this listing?')) return;
    try {
      await api.deleteProduct(productId);
      await refreshDB();
      showToast('Listing removed', 'info');
    } catch (e) {
      showToast(e.message || 'Could not delete listing', 'error');
    }
  };

  return (
    <div className="view-enter qc-seller-canvas">
      {/* Buyer-Matched Slight-Minimal + 2.5D Comic Seller Hero */}
      <section className="qc-hero-container">
        <div className="qc-hero-frame">
          <div className="qc-hero-main">
            <div className="qc-hero-badge-row">
              <span className="qc-hero-loc-tag">
                <PinIcon size={12} color="#15803D" />
                <span>{me.area} • Grower Hub</span>
              </span>
              <span className="qc-hero-pure-tag">
                {liveCount} LIVE HARVESTS
              </span>
            </div>

            <div className="qc-hero-split">
              <div className="qc-hero-copy">
                <h1 className="qc-hero-title">
                  Grower Desk,{' '}
                  <span className="qc-hero-highlight">{me.name.split(' ')[0]}!</span>
                </h1>

                <p className="qc-hero-desc">
                  Manage terrace stock, approve local buyer requests, and track net earnings from {me.area}.
                </p>
              </div>

              {/* Clean Floating Harvest Artwork on Mobile */}
              <div className="qc-hero-mobile-visual" aria-hidden="true">
                <img
                  src={getCategoryPhoto('Vegetables')}
                  alt="Terrace Produce"
                  className="qc-hero-mobile-img"
                />
                <span className="qc-hero-mobile-price">{liveCount} Live</span>
              </div>
            </div>

            <div className="qc-hero-actions">
              <button
                type="button"
                className="qc-hero-btn primary"
                onClick={() => openSheet('ADD_PRODUCE')}
              >
                <span>+ Add Produce</span>
                <span className="qc-hero-btn-arrow">→</span>
              </button>
              <a
                href="#/revenue"
                className="qc-hero-btn outline"
              >
                <span>Revenue</span>
              </a>
            </div>
          </div>

          {/* Framed 2x2 Grower Metrics Board */}
          <div className="qc-seller-kpi-grid">
            <div className="qc-seller-kpi">
              <span className="qc-seller-kpi-lbl">WALLET</span>
              <strong className="qc-seller-kpi-val">{inr(me.sellerWallet)}</strong>
            </div>
            <div className={`qc-seller-kpi ${groupedPending.length > 0 ? 'highlight' : ''}`}>
              <span className="qc-seller-kpi-lbl">REQUESTS</span>
              <strong className="qc-seller-kpi-val">{groupedPending.length}</strong>
            </div>
            <div className="qc-seller-kpi">
              <span className="qc-seller-kpi-lbl">ACTIVE</span>
              <strong className="qc-seller-kpi-val">{groupedActive.length}</strong>
            </div>
            <div className="qc-seller-kpi">
              <span className="qc-seller-kpi-lbl">NET EARNED</span>
              <strong className="qc-seller-kpi-val">{inr(stats.net)}</strong>
            </div>
          </div>
        </div>
      </section>

      {/* Low Wallet Alert Banner (SRS Requirement) */}
      {isLowWallet && (
        <div className="qc-seller-alert-wrap">
          <div className="qc-seller-alert">
            <div className="qc-seller-alert-info">
              <strong>
                <AlertCircleIcon size={15} color="#DC2626" />
                <span>Seller Wallet Low ({inr(me.sellerWallet)})</span>
              </strong>
              <p>Maintain at least {inr(rules.SELLER_MIN)} balance to accept buyer deals.</p>
            </div>
            <button
              type="button"
              className="qc-cart-topup-btn"
              onClick={() => openSheet('TOP_UP', { wallet: 'seller', minNeeded: rules.SELLER_MIN })}
            >
              Top Up
            </button>
          </div>
        </div>
      )}

      {/* Seller Segmented Tabs */}
      <div className="qc-cart-tabs-bar">
        <div className="qc-seller-seg" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'requests'}
            className={`qc-cart-seg-btn ${tab === 'requests' ? 'active' : ''}`}
            onClick={() => setTab('requests')}
          >
            <MessageCircleIcon size={14} color={tab === 'requests' ? '#FFFFFF' : '#0F172A'} />
            <span>Requests ({groupedPending.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'active'}
            className={`qc-cart-seg-btn ${tab === 'active' ? 'active' : ''}`}
            onClick={() => setTab('active')}
          >
            <PackageIcon size={14} color={tab === 'active' ? '#FFFFFF' : '#0F172A'} />
            <span>Active ({groupedActive.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'listings'}
            className={`qc-cart-seg-btn ${tab === 'listings' ? 'active' : ''}`}
            onClick={() => setTab('listings')}
          >
            <SproutIcon size={14} color={tab === 'listings' ? '#FFFFFF' : '#0F172A'} />
            <span>Listings ({myListings.length})</span>
          </button>
        </div>
      </div>

      {/* Tab 1: Pending Requests */}
      {tab === 'requests' && (
        <div>
          {groupedPending.length === 0 ? (
            <div className="qc-cart-body">
              <div className="qc-cart-empty-card">
                <div className="qc-cart-empty-art">
                  <EmptyOrdersSvg size={92} />
                </div>
                <h2 className="qc-cart-empty-title">No Pending Requests</h2>
                <p className="qc-cart-empty-sub">
                  When nearby neighbours reserve your terrace produce, their deal requests appear here.
                </p>
                <button
                  type="button"
                  className="qc-hero-btn primary"
                  onClick={() => openSheet('ADD_PRODUCE')}
                >
                  <span>+ List More Harvest</span>
                  <span className="qc-hero-btn-arrow">→</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="qc-seller-deals-list">
              {groupedPending.map((g) => (
                <DealCard key={g.key} deal={g.deal} groupDeals={g.items} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Active Handovers */}
      {tab === 'active' && (
        <div>
          {groupedActive.length === 0 ? (
            <div className="qc-cart-body">
              <div className="qc-cart-empty-card">
                <div className="qc-cart-empty-art">
                  <EmptyBasketSvg size={92} />
                </div>
                <h2 className="qc-cart-empty-title">No Active Handovers</h2>
                <p className="qc-cart-empty-sub">
                  Accepted deals awaiting neighbour pickup and in-person payment will appear here.
                </p>
              </div>
            </div>
          ) : (
            <div className="qc-seller-deals-list">
              {groupedActive.map((g) => (
                <DealCard key={g.key} deal={g.deal} groupDeals={g.items} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: My Listings */}
      {tab === 'listings' && (
        <div className="qc-cart-body">
          <div className="qc-seller-list-head">
            <h3 className="qc-seller-list-title">
              Your Terrace Stock ({myListings.length})
            </h3>
            <button
              type="button"
              className="qc-cart-deal-btn"
              onClick={() => openSheet('ADD_PRODUCE')}
            >
              + Add Produce
            </button>
          </div>

          {myListings.length === 0 ? (
            <div className="qc-cart-empty-card">
              <div className="qc-cart-empty-art">
                <EmptyGardenerSvg size={92} />
              </div>
              <h2 className="qc-cart-empty-title">
                {q ? `No matches for "${searchQuery}"` : 'No Harvest Listed Yet'}
              </h2>
              <p className="qc-cart-empty-sub">
                List your terrace fruits, vegetables, and native keerai to connect with nearby buyers.
              </p>
              <button
                type="button"
                className="qc-hero-btn primary"
                onClick={() => openSheet('ADD_PRODUCE')}
              >
                <span>List Your First Crop</span>
                <span className="qc-hero-btn-arrow">→</span>
              </button>
            </div>
          ) : (
            <div className="qc-cart-list">
              {myListings.map((p) => (
                <article key={p.id} className="qc-cart-item">
                  <div className="qc-cart-item-top">
                    <div className="qc-cart-item-thumb">
                      <ProduceGraphic name={p.name} src={productCover(p)} size={44} />
                    </div>
                    <div className="qc-cart-item-info">
                      <div className="qc-cart-item-row">
                        <div className="qc-seller-item-title-wrap">
                          <h3 className="qc-cart-item-name">{p.name}</h3>
                          <span
                            className={`qc-seller-status ${
                              p.status === 'live'
                                ? 'live'
                                : p.status === 'soldout'
                                ? 'soldout'
                                : 'paused'
                            }`}
                          >
                            {p.status}
                          </span>
                        </div>
                        <span className="qc-cart-item-price">
                          {inr(p.price)}/{p.unit}
                        </span>
                      </div>
                      <div className="qc-cart-item-meta">
                        Stock: <strong>{p.qty} {p.unit}</strong> • Harvested {ago(p.harvestDate)}
                      </div>
                    </div>
                  </div>

                  <div className="qc-cart-item-foot">
                    <span className="qc-seller-verify-id">ID: {p.verifyId}</span>
                    <div className="qc-seller-card-actions">
                      <button
                        type="button"
                        className="qc-seller-action-btn"
                        onClick={() => openRestock(p.id)}
                      >
                        + Stock
                      </button>
                      <button
                        type="button"
                        className="qc-seller-action-btn"
                        onClick={() => handleToggleListingStatus(p.id, p.status)}
                      >
                        {p.status === 'live' ? 'Pause' : 'Resume'}
                      </button>
                      <button
                        type="button"
                        className="qc-seller-del-btn"
                        onClick={() => handleDeleteListing(p.id)}
                        aria-label={`Delete ${p.name}`}
                      >
                        <CrossIcon size={13} color="#DC2626" />
                      </button>
                    </div>
                  </div>
                  {restockTargetId === p.id && (
                    <form
                      onSubmit={(e) => submitRestock(e, p.id)}
                      style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--border)' }}
                    >
                      <input
                        type="number"
                        min="0.1"
                        step="0.1"
                        value={restockQty}
                        onChange={(e) => setRestockQty(e.target.value)}
                        aria-label={`Add stock quantity for ${p.name}`}
                        style={{ flex: 1, minWidth: 0, padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '13px' }}
                        autoFocus
                      />
                      <span style={{ fontSize: '12px', color: 'var(--muted)' }}>{p.unit}</span>
                      <button type="submit" className="qc-seller-action-btn" disabled={restockBusy}>
                        {restockBusy ? '…' : 'Add'}
                      </button>
                      <button type="button" className="qc-seller-action-btn" onClick={() => setRestockTargetId(null)} disabled={restockBusy}>
                        Cancel
                      </button>
                    </form>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Buyer-Matched Grow Hub Teaser Card */}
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
            <strong className="qc-teaser-title">Verdant Grow Hub</strong>
            <p className="qc-teaser-text">
              Chennai terrace weather alerts, pest guides & sowing reminders.
            </p>
          </div>
          <span className="qc-teaser-arrow">→</span>
        </a>
      </div>
    </div>
  );
}
