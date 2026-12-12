import React, { useState } from 'react';
import { useDB, useMe, useSettings } from '../../context/DBContext';
import { useUI } from '../../context/UIContext';
import { inr } from '../../data/store';
import { api } from '../../api/client';
import { AlertCircleIcon, LightningIcon, WalletIcon } from '../common/Icons';
import SketchDraw from '../common/SketchDraw';

export default function TopUp({ wallet = 'buyer', minNeeded }) {
  const { refreshDB } = useDB();
  const me = useMe();
  const rules = useSettings();
  const { closeSheet, showToast } = useUI();

  const isBuyer = wallet === 'buyer';
  const currentBal = me ? (isBuyer ? me.buyerWallet : me.sellerWallet) : 0;
  const minRequired = minNeeded || (isBuyer ? rules.BUYER_MIN : rules.SELLER_MIN);

  const [amount, setAmount] = useState(() => {
    const deficit = minRequired - currentBal;
    return deficit > 100 ? Math.ceil(deficit / 10) * 10 : 100;
  });
  const [method, setMethod] = useState('upi'); // upi, card, netbanking
  const [processing, setProcessing] = useState(false);
  const [completed, setCompleted] = useState(false);

  const presets = isBuyer ? [50, 100, 200, 500] : [100, 250, 500, 1000];

  const loadRazorpay = () => new Promise((resolve, reject) => {
    if (window.Razorpay) { resolve(window.Razorpay); return; }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => (window.Razorpay ? resolve(window.Razorpay) : reject(new Error('Payment gateway unavailable')));
    script.onerror = () => reject(new Error('Could not load Razorpay checkout'));
    document.head.appendChild(script);
  });

  const handleTopUp = async () => {
    if (!me) {
      showToast('Please log in first', 'error');
      closeSheet();
      return;
    }
    if (amount <= 0) {
      showToast('Enter a valid amount', 'error');
      return;
    }

    setProcessing(true);
    try {
      const order = await api.createTopupOrder(wallet, amount);
      if (order.provider === 'demo') {
        await api.confirmTopup(order.id, {});
      } else if (order.provider === 'razorpay') {
        const Razorpay = await loadRazorpay();
        await new Promise((resolve, reject) => {
          const rzp = new Razorpay({
            key: order.publicKey,
            amount: Math.round(order.amount * 100),
            currency: order.currency || 'INR',
            name: 'Verdant Vision',
            description: `${isBuyer ? 'Buyer' : 'Seller'} Wallet Top-up`,
            order_id: order.orderId,
            prefill: { name: me.name, email: me.email, contact: me.mobile },
            handler: async (resp) => {
              try {
                await api.confirmTopup(order.id, {
                  paymentId: resp.razorpay_payment_id,
                  signature: resp.razorpay_signature
                });
                resolve();
              } catch (err) {
                reject(err);
              }
            },
            modal: { ondismiss: () => reject(new Error('Payment cancelled')) }
          });
          rzp.open();
        });
      } else {
        throw new Error(`Unsupported payment provider: ${order.provider}`);
      }
      await refreshDB();
      setProcessing(false);
      setCompleted(true);
      showToast(`Added ${inr(amount)} to ${isBuyer ? 'Buyer' : 'Grower'} Wallet`, 'success');
      setTimeout(() => {
        closeSheet();
      }, 550);
    } catch (e) {
      showToast(e.message || 'Top-up failed', 'error');
      setProcessing(false);
    }
  };

  return (
    <div className="sheet qc-2d-sheet">
      <div className="sheet-grip" />

      <div className="sheet-head qc-2d-sheet-head">
        <div>
          <span className="qc-2d-eyebrow">VERDANT PAY // {isBuyer ? 'BUYER WALLET' : 'GROWER WALLET'}</span>
          <h2>Top Up {isBuyer ? 'Buyer' : 'Seller'} Wallet</h2>
        </div>
        <button type="button" className="close-btn qc-2d-close" onClick={closeSheet} aria-label="Close">✕</button>
      </div>

      <div className="sheet-body">
        {/* 2D Outlined Balance Header with GSAP Line Drawing Animation */}
        <div className="qc-2d-wallet-box">
          <div className="qc-2d-wallet-info">
            <small>{isBuyer ? 'Available Buyer Balance' : 'Available Grower Balance'}</small>
            <div className="qc-2d-wallet-amt">{inr(currentBal)}</div>
            <div className="qc-2d-wallet-note">
              Min required: <strong>{inr(minRequired)}</strong> • {isBuyer ? `For ${inr(rules.DEAL_FEE)} deal reservation` : `For ${Math.round(rules.COMMISSION * 100)}% fee settlement`}
            </div>
          </div>
          <div className="qc-2d-sketch-wrap">
            <SketchDraw variant={completed ? 'check' : 'wallet'} size={52} />
          </div>
        </div>

        {currentBal < minRequired && (
          <div className="qc-2d-alert" style={{ marginBottom: '14px' }}>
            <AlertCircleIcon size={17} color="#DC2626" />
            <div>
              Balance is below {inr(minRequired)}. Add funds to {isBuyer ? `initiate deals (${inr(rules.DEAL_FEE)} fee)` : 'accept incoming buyer requests'}.
            </div>
          </div>
        )}

        {/* Amount Input */}
        <div className="field" style={{ marginBottom: '12px' }}>
          <label className="qc-2d-lbl">Amount to Add (₹)</label>
          <div className="qc-2d-prefix-input">
            <span>₹</span>
            <input
              type="number"
              className="input"
              min="10"
              step="10"
              value={amount}
              onChange={(e) => setAmount(Math.max(0, Number(e.target.value)))}
            />
          </div>
        </div>

        {/* 2D Outlined Preset Chips */}
        <div className="qc-2d-chips" style={{ marginBottom: '16px' }}>
          {presets.map((p) => (
            <button
              key={p}
              type="button"
              className={`qc-2d-chip ${amount === p ? 'active' : ''}`}
              onClick={() => setAmount(p)}
            >
              +{inr(p)}
            </button>
          ))}
        </div>

        {/* 2D Outlined Payment Modes */}
        <div style={{ marginBottom: '18px' }}>
          <div className="qc-2d-lbl" style={{ marginBottom: '6px' }}>Payment Mode</div>
          <div className="qc-2d-seg">
            <button
              type="button"
              className={method === 'upi' ? 'active' : ''}
              onClick={() => setMethod('upi')}
            >
              <LightningIcon size={14} color="currentColor" />
              <span>UPI / GPay</span>
            </button>
            <button
              type="button"
              className={method === 'card' ? 'active' : ''}
              onClick={() => setMethod('card')}
            >
              <WalletIcon size={14} color="currentColor" />
              <span>Card</span>
            </button>
            <button
              type="button"
              className={method === 'netbanking' ? 'active' : ''}
              onClick={() => setMethod('netbanking')}
            >
              <span>NetBanking</span>
            </button>
          </div>
        </div>

        <div className="sheet-actions">
          <button
            type="button"
            className="qc-2d-pay-btn"
            disabled={processing || completed}
            onClick={handleTopUp}
          >
            {completed
              ? '✓ Added to Wallet'
              : processing
              ? 'Processing...'
              : `Pay ${inr(amount)} →`}
          </button>
        </div>
      </div>
    </div>
  );
}
