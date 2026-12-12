import React from 'react';
import { useDB, useMe, useSettings } from '../../context/DBContext';
import { useUI } from '../../context/UIContext';
import { inr } from '../../data/store';
import { api } from '../../api/client';
import { productCover } from '../../data/productPhotos';
import SketchDraw from '../common/SketchDraw';
import { ProduceGraphic, InfoIcon } from '../common/Icons';

export default function DealConfirm({ product, qty }) {
  const { refreshDB } = useDB();
  const me = useMe();
  const rules = useSettings();
  const { closeSheet, openSheet, showToast } = useUI();

  const totalAmount = product.price * qty;
  const buyerWallet = me?.buyerWallet || 0;
  const minRequired = rules.DEAL_FEE + rules.BUYER_MIN;
  const canAfford = buyerWallet >= minRequired;

  const handleConfirm = async () => {
    if (!me) {
      openSheet('LOGIN');
      return;
    }
    if (!canAfford) {
      showToast(`Keep at least ₹${rules.BUYER_MIN} after the ₹${rules.DEAL_FEE} deal fee (need ₹${minRequired}).`, 'error');
      openSheet('TOP_UP', { wallet: 'buyer', minNeeded: minRequired });
      return;
    }

    try {
      await api.createDeals([{ productId: product.id, qty }]);
      await refreshDB();
      showToast(`Deal request sent! ₹${rules.DEAL_FEE} fee reserved.`, 'success');
      closeSheet();
      window.location.hash = '#/cart';
    } catch (e) {
      showToast(e.message || 'Could not send deal request', 'error');
    }
  };

  return (
    <div className="sheet qc-2d-sheet">
      <div className="sheet-grip" />

      <div className="sheet-head qc-2d-sheet-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
          <div className="qc-2d-head-sketch">
            <SketchDraw variant="deal" size={32} />
          </div>
          <div>
            <span className="qc-2d-eyebrow">VERDANT // DIRECT RESERVATION</span>
            <h2>Confirm Deal Request</h2>
          </div>
        </div>
        <button type="button" className="close-btn qc-2d-close" onClick={closeSheet} aria-label="Close">✕</button>
      </div>

      <div className="sheet-body">
        {/* Produce summary card */}
        <div className="qc-2d-deal-card" style={{ marginBottom: '12px', cursor: 'default' }}>
          <div className="qc-2d-deal-top">
            <div className="qc-2d-deal-thumb">
              <ProduceGraphic name={product.name} src={productCover(product)} size={42} />
            </div>
            <div className="qc-2d-deal-main">
              <div className="qc-2d-deal-title-row">
                <h3 className="qc-2d-deal-name">{product.name}</h3>
                <span className="qc-2d-deal-amt">{inr(totalAmount)}</span>
              </div>
              <div className="qc-2d-deal-meta">
                Qty: <strong>{qty} {product.unit}</strong> × {inr(product.price)} • Pay at pickup
              </div>
            </div>
          </div>
        </div>

        {/* Cost breakdown */}
        <div className="qc-2d-ledger-box" style={{ marginBottom: '12px' }}>
          <div className="qc-2d-ledger-row">
            <span>Produce Value (Pay grower at pickup)</span>
            <strong>{inr(totalAmount)}</strong>
          </div>
          <div className="qc-2d-ledger-row">
            <span>Deal Reservation Fee (From wallet now)</span>
            <strong style={{ color: '#15803D' }}>{inr(rules.DEAL_FEE)}</strong>
          </div>
          <div className="qc-2d-ledger-total">
            <span>Deducted from Wallet Now</span>
            <span>{inr(rules.DEAL_FEE)}</span>
          </div>
        </div>

        {/* Wallet status */}
        <div className={`qc-2d-wallet-strip ${canAfford ? 'ok' : 'low'}`} style={{ marginBottom: '12px' }}>
          <div>
            <small>{canAfford ? 'BUYER WALLET READY' : 'LOW BUYER BALANCE'}</small>
            <strong>{inr(buyerWallet)}</strong>
          </div>
          {!canAfford ? (
            <button
              type="button"
              className="qc-cart-topup-btn"
              onClick={() => openSheet('TOP_UP', { wallet: 'buyer', minNeeded: minRequired })}
            >
              Top Up Now
            </button>
          ) : (
            <span className="qc-pbadge solid">Sufficient</span>
          )}
        </div>

        {/* Important Terms per SRS */}
        <div className="qc-rev-callout" style={{ marginBottom: '14px' }}>
          <div className="qc-rev-callout-head">
            <InfoIcon size={15} color="#15803D" />
            <strong>Deal Protection Rules</strong>
          </div>
          <ul>
            <li>Grower reviews and accepts or declines right away.</li>
            <li>If declined: full <strong>{inr(rules.REJECT_REFUND)} refund</strong> returns to your wallet.</li>
            <li>Cancel within <strong>{rules.CANCEL_HOURS} hours</strong> for a {inr(rules.CANCEL_REFUND)} refund.</li>
            <li>Pay {inr(totalAmount)} directly to the grower during handover.</li>
          </ul>
        </div>

        <div className="sheet-actions qc-2d-sheet-actions">
          <button type="button" className="qc-2d-btn-outline" onClick={closeSheet}>
            Cancel
          </button>
          <button
            type="button"
            className="qc-2d-btn-primary"
            onClick={handleConfirm}
            disabled={!canAfford}
          >
            Confirm & Pay {inr(rules.DEAL_FEE)} →
          </button>
        </div>
      </div>
    </div>
  );
}
