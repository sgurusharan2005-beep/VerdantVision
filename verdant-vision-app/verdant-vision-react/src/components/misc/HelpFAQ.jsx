import React from 'react';
import { useUI } from '../../context/UIContext';

export default function HelpFAQ() {
  const { closeSheet, openSheet } = useUI();

  return (
    <div className="sheet wide">
      <div className="sheet-grip" />

      <div className="sheet-head">
        <h2>Frequently Asked Questions</h2>
        <button type="button" className="close-btn" onClick={closeSheet} aria-label="Close">✕</button>
      </div>

      <div className="sheet-body">
        <div className="faq">
          <details open>
            <summary>Why do I pay a ₹2 deal initiation fee?</summary>
            <p>
              The ₹2 fee prevents spam bookings and reserves the fresh harvest directly with the grower. If the seller declines your request, your ₹2 is 100% refunded immediately.
            </p>
          </details>

          <details>
            <summary>How does the 4-hour cancellation work?</summary>
            <p>
              Either the buyer or seller can cancel within 4 hours of deal creation. If the buyer cancels, ₹1 is refunded (₹1 retained for platform costs). If the seller cancels, the buyer receives a full ₹2 refund and produce stock is restored.
            </p>
          </details>

          <details>
            <summary>When does the seller pay the 15% platform commission?</summary>
            <p>
              The 15% platform commission is deducted from the grower’s seller wallet <strong>ONLY after the buyer marks "Received"</strong> in person. If an order is never completed, no commission is charged.
            </p>
          </details>

          <details>
            <summary>How do I pay for the actual produce?</summary>
            <p>
              Produce payment is direct between the buyer and grower at pickup (via cash or direct UPI). Verdant Vision does not hold produce escrow funds, ensuring maximum transparency and zero delay for local growers.
            </p>
          </details>

          <details>
            <summary>How do I know produce is genuinely pesticide-free?</summary>
            <p>
              Every harvest undergoes our AI photo verification for natural growth indicators (leaf texture, natural blemishes, companion planting proof) and receives a unique traceability ID (e.g. VV-120492).
            </p>
          </details>
        </div>

        <div style={{ marginTop: '20px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <button type="button" className="btn btn-primary btn-block" onClick={() => openSheet('SUPPORT')}>
            Still need help? Contact support
          </button>
          <button type="button" className="btn btn-outline btn-block" onClick={closeSheet}>
            Close FAQs
          </button>
        </div>
      </div>
    </div>
  );
}
