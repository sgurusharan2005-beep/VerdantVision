import React, { useState, useEffect } from 'react';
import { useDB, useRole, useSettings } from '../../context/DBContext';
import { useUI } from '../../context/UIContext';
import { inr, ago, fmtLeft } from '../../data/store';
import { ProduceGraphic, ClockIcon, StarIcon } from '../common/Icons';

export default function DealCard({ deal }) {
  const { db } = useDB();
  const role = useRole();
  const rules = useSettings();
  const { openSheet } = useUI();

  const isBuyer = role === 'buyer';
  const otherUser = isBuyer
    ? db.users.find((u) => u.id === deal.sellerId)
    : db.users.find((u) => u.id === deal.buyerId);

  // Cancellation countdown
  const [timeLeft, setTimeLeft] = useState(
    Math.max(0, rules.CANCEL_WINDOW - (Date.now() - deal.createdAt))
  );

  useEffect(() => {
    setTimeLeft(Math.max(0, rules.CANCEL_WINDOW - (Date.now() - deal.createdAt)));
    if (deal.status !== 'pending' && deal.status !== 'accepted') return;
    const interval = setInterval(() => {
      const left = Math.max(0, rules.CANCEL_WINDOW - (Date.now() - deal.createdAt));
      setTimeLeft(left);
      if (left <= 0) clearInterval(interval);
    }, 1000);
    return () => clearInterval(interval);
  }, [deal, rules.CANCEL_WINDOW]);

  const canCancel = timeLeft > 0 && (deal.status === 'pending' || deal.status === 'accepted');

  const getStatusClass = (status) => {
    switch (status) {
      case 'pending': return 'pending';
      case 'accepted': return 'accepted';
      case 'received': return 'received';
      case 'rejected': return 'closed';
      case 'cancelled': return 'closed';
      default: return '';
    }
  };

  const getStatusLabel = (status) => {
    switch (status) {
      case 'pending': return 'Pending';
      case 'accepted': return 'Accepted';
      case 'received': return 'Received';
      case 'rejected': return 'Declined';
      case 'cancelled': return 'Cancelled';
      default: return status;
    }
  };

  return (
    <article
      className="qc-2d-deal-card"
      onClick={() => openSheet('DEAL_DETAIL', { deal })}
      role="button"
      tabIndex={0}
    >
      <div className="qc-2d-deal-top">
        <div className="qc-2d-deal-thumb">
          <ProduceGraphic name={deal.name} size={40} />
        </div>

        <div className="qc-2d-deal-main">
          <div className="qc-2d-deal-title-row">
            <h3 className="qc-2d-deal-name">{deal.name}</h3>
            <span className="qc-2d-deal-amt">{inr(deal.amount)}</span>
          </div>
          <div className="qc-2d-deal-meta">
            {deal.qty} {deal.unit} × {inr(deal.unitPrice)} • {otherUser ? otherUser.name : 'Neighbour'}
          </div>
        </div>
      </div>

      <div className="qc-2d-deal-foot">
        <div className="qc-2d-deal-tags">
          <span className={`qc-2d-status ${getStatusClass(deal.status)}`}>
            {getStatusLabel(deal.status)}
          </span>
          {canCancel && (
            <span className="qc-2d-countdown">
              <ClockIcon size={11} color="#15803D" />
              <span>{fmtLeft(timeLeft)}</span>
            </span>
          )}
        </div>

        <div className="qc-2d-deal-right">
          {deal.rated > 0 && (
            <span className="qc-2d-deal-stars">
              <StarIcon size={11} color="#15803D" />
              <span>{deal.rated}.0</span>
            </span>
          )}
          <span className="qc-2d-deal-ago">{ago(deal.createdAt)}</span>
          <span className="qc-2d-deal-arrow">→</span>
        </div>
      </div>
    </article>
  );
}
