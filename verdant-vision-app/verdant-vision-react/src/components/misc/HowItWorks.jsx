import React from 'react';
import { useUI } from '../../context/UIContext';
import { CFG } from '../../data/constants';
import { inr } from '../../data/store';

export default function HowItWorks() {
  const { closeSheet } = useUI();

  return (
    <div className="sheet wide">
      <div className="sheet-grip" />

      <div className="sheet-head">
        <h2>How Verdant Vision Works</h2>
        <button type="button" className="close-btn" onClick={closeSheet} aria-label="Close">✕</button>
      </div>

      <div className="sheet-body">
        <p style={{ fontSize: '13.5px', color: 'var(--ink-2)', lineHeight: '1.5', marginBottom: '16px' }}>
          Verdant Vision is Chennai’s first hyper-local community marketplace connecting rooftop gardeners with nearby neighbours for fresh, pesticide-free harvest without middleman markups.
        </p>

        {/* 5 Steps */}
        <ol className="steps-list" style={{ marginBottom: '20px' }}>
          <li>
            <div>
              <strong>1. Discover Hyperlocal Produce:</strong>
              <div style={{ color: 'var(--muted)', fontSize: '12.5px', marginTop: '2px' }}>
                Browse verified terrace vegetables, fruits, and microgreens harvested within your neighbourhood.
              </div>
            </div>
          </li>
          <li>
            <div>
              <strong>2. Initiate a Deal ({inr(CFG.DEAL_FEE)} Fee):</strong>
              <div style={{ color: 'var(--muted)', fontSize: '12.5px', marginTop: '2px' }}>
                Buyers pay a small {inr(CFG.DEAL_FEE)} deal initiation fee from their wallet to request harvest reservation. (Requires min {inr(CFG.BUYER_MIN)} wallet balance).
              </div>
            </div>
          </li>
          <li>
            <div>
              <strong>3. Grower Reviews & Accepts:</strong>
              <div style={{ color: 'var(--muted)', fontSize: '12.5px', marginTop: '2px' }}>
                The grower accepts the deal (requires min {inr(CFG.SELLER_MIN)} seller balance). If declined, the buyer gets an instant <strong>full {inr(CFG.REJECT_REFUND)} refund</strong>.
              </div>
            </div>
          </li>
          <li>
            <div>
              <strong>4. 4-Hour Cancellation Window:</strong>
              <div style={{ color: 'var(--muted)', fontSize: '12.5px', marginTop: '2px' }}>
                Either party can cancel within 4 hours. If buyer cancels, {inr(CFG.CANCEL_REFUND)} is refunded ({inr(CFG.DEAL_FEE - CFG.CANCEL_REFUND)} platform retained fee). If seller cancels, buyer gets full {inr(CFG.SELLER_CANCEL_REFUND)} refund.
              </div>
            </div>
          </li>
          <li>
            <div>
              <strong>5. In-Person Inspection & Direct Payment:</strong>
              <div style={{ color: 'var(--muted)', fontSize: '12.5px', marginTop: '2px' }}>
                Meet the grower, inspect freshness, and pay them directly via cash or UPI. When the buyer marks "Received", 15% platform commission is deducted from the grower’s wallet.
              </div>
            </div>
          </li>
        </ol>

        {/* Rules Table */}
        <h3 style={{ fontSize: '15px', fontWeight: '700', marginBottom: '8px' }}>
          Transaction Rules Summary
        </h3>
        <table className="rules-tbl" style={{ marginBottom: '20px' }}>
          <thead>
            <tr>
              <th>Rule</th>
              <th>Value</th>
              <th>Applies To</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Buyer Min Balance</td>
              <td><strong>{inr(CFG.BUYER_MIN)}</strong></td>
              <td>Buyer Wallet</td>
            </tr>
            <tr>
              <td>Seller Min Balance</td>
              <td><strong>{inr(CFG.SELLER_MIN)}</strong></td>
              <td>Seller Wallet</td>
            </tr>
            <tr>
              <td>Deal Initiation Fee</td>
              <td><strong>{inr(CFG.DEAL_FEE)}</strong></td>
              <td>Buyer per deal</td>
            </tr>
            <tr>
              <td>Cancellation Window</td>
              <td><strong>{CFG.CANCEL_HOURS} hours</strong></td>
              <td>Both parties</td>
            </tr>
            <tr>
              <td>Buyer Cancel Refund</td>
              <td><strong>{inr(CFG.CANCEL_REFUND)}</strong></td>
              <td>Buyer Wallet ({inr(CFG.DEAL_FEE - CFG.CANCEL_REFUND)} retained)</td>
            </tr>
            <tr>
              <td>Seller Decline Refund</td>
              <td><strong>{inr(CFG.REJECT_REFUND)} (Full)</strong></td>
              <td>Buyer Wallet</td>
            </tr>
            <tr>
              <td>Platform Commission</td>
              <td><strong>15%</strong></td>
              <td>Seller (upon buyer receipt only)</td>
            </tr>
          </tbody>
        </table>

        <button type="button" className="btn btn-primary btn-block" onClick={closeSheet}>
          Got It, Thanks!
        </button>
      </div>
    </div>
  );
}
