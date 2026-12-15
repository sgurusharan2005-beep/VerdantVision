import React, { useState, useEffect, useMemo } from 'react';
import { useDB, useMe, useSettings } from '../../context/DBContext';
import { useUI } from '../../context/UIContext';
import {
  inr,
  fmtDate,
  fmtTime,
  fmtLeft,
} from '../../data/store';
import { api } from '../../api/client';
import { getProducePhoto } from '../../data/produceImages';
import { coverById } from '../../data/productPhotos';
import SketchDraw from '../common/SketchDraw';
import { ProduceGraphic, ClockIcon, PhoneIcon, MessageCircleIcon, CheckCircleIcon, StarIcon } from '../common/Icons';
import OrderCartVisual from './OrderCartVisual';

export default function DealDetail({ deal, groupDeals = null }) {
  const { db, syncCart, refreshDB } = useDB();
  const me = useMe();
  const rules = useSettings();
  const { closeSheet, openSheet, showToast } = useUI();

  const [liveDeal, setLiveDeal] = useState(null);

  // The deal itself always comes from the live store (refreshed on every realtime change).
  // /v1/deals/:id is used only for the counterparty contact details it adds after acceptance —
  // taking its other fields would freeze rating, review and messages at the moment it was fetched.
  const storeDeal = db.deals.find((d) => d.id === deal.id) || deal;
  // Memoised: effects below depend on it, and a new object every render would loop them.
  const currentDeal = useMemo(() => (liveDeal && liveDeal.id === storeDeal.id
    ? { ...storeDeal, ...(liveDeal.buyer ? { buyer: liveDeal.buyer } : {}), ...(liveDeal.seller ? { seller: liveDeal.seller } : {}) }
    : storeDeal), [storeDeal, liveDeal]);
  const isBuyer = me?.id === currentDeal.buyerId;
  const isSeller = me?.id === currentDeal.sellerId;

  const orderItems = useMemo(() => {
    if (currentDeal.orderGroupId && Array.isArray(db?.deals)) {
      const matched = db.deals.filter(
        (d) =>
          d.orderGroupId === currentDeal.orderGroupId &&
          d.sellerId === currentDeal.sellerId &&
          d.buyerId === currentDeal.buyerId
      );
      if (matched.length > 0) return matched;
    }
    if (Array.isArray(groupDeals) && groupDeals.length > 0) return groupDeals;
    return [currentDeal];
  }, [db?.deals, currentDeal, groupDeals]);

  const isMultiOrder = orderItems.length > 1;
  const orderTotal = (pick) => Math.round(orderItems.reduce((sum, it) => sum + (Number(pick(it)) || 0), 0) * 100) / 100;
  const totalOrderAmount = orderTotal((it) => it.amount);
  // Each item carries its own fee, commission and refund: the ledger shows the order's totals.
  const totalFee = orderTotal((it) => it.fee || rules.DEAL_FEE);
  const totalCommission = orderTotal((it) => it.commission);
  const totalRefund = orderTotal((it) => it.refund);

  const dbBuyer = db.users.find((u) => u.id === currentDeal.buyerId);
  const dbSeller = db.users.find((u) => u.id === currentDeal.sellerId);
  const buyer = currentDeal.buyer ? { ...dbBuyer, ...currentDeal.buyer } : dbBuyer;
  const seller = currentDeal.seller ? { ...dbSeller, ...currentDeal.seller } : dbSeller;
  const product = db.products.find((p) => p.id === currentDeal.productId);

  const [chatMsg, setChatMsg] = useState('');
  // The server accepts messages only while an order is open.
  const chatOpen = ['pending', 'accepted'].includes(currentDeal.status);
  const existingTicket = (db.tickets || []).find((t) => t.dealId === currentDeal.id && !['resolved', 'closed'].includes(t.status));
  const [stars, setStars] = useState(5);
  const [review, setReview] = useState('');

  useEffect(() => {
    if (!me?.id || !storeDeal?.id) return;
    let cancelled = false;
    api.getDeal(storeDeal.id)
      .then((d) => { if (!cancelled && d) setLiveDeal(d); })
      .catch(() => { /* ignore when offline */ });
    return () => { cancelled = true; };
  }, [me?.id, storeDeal?.id, storeDeal?.status]);

  // Cancellation countdown
  const [timeLeft, setTimeLeft] = useState(
    Math.max(0, rules.CANCEL_WINDOW - (Date.now() - currentDeal.createdAt))
  );

  useEffect(() => {
    setTimeLeft(Math.max(0, rules.CANCEL_WINDOW - (Date.now() - currentDeal.createdAt)));
    if (currentDeal.status !== 'pending' && currentDeal.status !== 'accepted') return;
    const interval = setInterval(() => {
      const left = Math.max(0, rules.CANCEL_WINDOW - (Date.now() - currentDeal.createdAt));
      setTimeLeft(left);
      if (left <= 0) clearInterval(interval);
    }, 1000);
    return () => clearInterval(interval);
  }, [currentDeal.createdAt, currentDeal.status, rules.CANCEL_WINDOW]);

  const canCancel = timeLeft > 0 && (currentDeal.status === 'pending' || currentDeal.status === 'accepted');

  // Handle Seller Accept
  const handleAccept = async () => {
    const pendingItems = orderItems.filter((it) => it.status === 'pending');
    const itemsToAccept = pendingItems.length ? pendingItems : [currentDeal];
    const expectedCommission =
      Math.round(
        itemsToAccept.reduce(
          (sum, it) => sum + Math.round(Number(it.amount || 0) * rules.COMMISSION * 100) / 100,
          0
        ) * 100
      ) / 100;
    const committed =
      Math.round(
        (db?.deals || [])
          .filter((d) => d.sellerId === me?.id && d.status === 'accepted')
          .reduce((sum, d) => sum + Math.round(Number(d.amount || 0) * rules.COMMISSION * 100) / 100, 0) * 100
      ) / 100;
    const minNeeded = Math.max(rules.SELLER_MIN, Math.round((committed + expectedCommission) * 100) / 100);
    const mySellerBal = Number(me?.sellerWallet ?? 0);
    if (!me || mySellerBal < minNeeded) {
      showToast(
        mySellerBal < rules.SELLER_MIN
          ? `Seller wallet balance must be at least ${inr(rules.SELLER_MIN)} to accept deals. Please top up.`
          : `Seller wallet needs at least ${inr(minNeeded)} to cover ${Math.round(rules.COMMISSION * 100)}% commission on active deals. Please top up.`,
        'error'
      );
      openSheet('TOP_UP', { wallet: 'seller', minNeeded });
      return;
    }
    try {
      if (isMultiOrder && currentDeal.orderGroupId) {
        await api.acceptDealGroup(currentDeal.orderGroupId);
      } else if (isMultiOrder) {
        for (const it of orderItems) {
          if (it.status === 'pending') await api.acceptDeal(it.id);
        }
      } else {
        await api.acceptDeal(currentDeal.id);
      }
      await refreshDB();
      showToast(
        isMultiOrder
          ? `Accepted all ${orderItems.length} items! Buyer has been notified.`
          : 'Deal accepted! Buyer has been notified.',
        'success'
      );
    } catch (e) {
      showToast(e.message || 'Could not accept deal', 'error');
    }
  };

  // Handle Seller Reject
  const handleReject = async () => {
    const confirmMsg = isMultiOrder
      ? `Decline all ${orderItems.length} items in this request? The buyer will receive refunds for each item.`
      : `Are you sure you want to decline this deal? The buyer will receive a full ${inr(rules.REJECT_REFUND)} refund.`;
    if (!window.confirm(confirmMsg)) return;
    try {
      if (isMultiOrder && currentDeal.orderGroupId) {
        await api.rejectDealGroup(currentDeal.orderGroupId);
      } else if (isMultiOrder) {
        for (const it of orderItems) {
          if (it.status === 'pending') await api.rejectDeal(it.id);
        }
      } else {
        await api.rejectDeal(currentDeal.id);
      }
      await refreshDB();
      showToast(
        isMultiOrder
          ? `Order declined (${orderItems.length} items). Refunds issued to buyer.`
          : `Deal declined. Full ${inr(rules.REJECT_REFUND)} refund issued to buyer.`,
        'info'
      );
    } catch (e) {
      showToast(e.message || 'Could not decline deal', 'error');
    }
  };

  // Handle Cancel (Buyer or Seller): calls off every open item of the order.
  const cancellable = orderItems.filter((it) => it.status === 'pending' || it.status === 'accepted');
  const cancelFees = cancellable.reduce((sum, it) => sum + (Number(it.fee) || rules.DEAL_FEE), 0);
  const cancelRefund = cancellable.length * rules.CANCEL_REFUND;
  const sellerCancelRefund = cancellable.length * rules.SELLER_CANCEL_REFUND;
  const handleCancel = async () => {
    const what = cancellable.length > 1 ? `all ${cancellable.length} items in this order` : 'this deal';
    const msg = isBuyer
      ? `Cancel ${what}? You will receive a ${inr(cancelRefund)} refund (${inr(Math.max(0, cancelFees - cancelRefund))} retained).`
      : `Cancel ${what}? The buyer will receive a ${inr(sellerCancelRefund)} refund.`;
    if (!window.confirm(msg)) return;
    try {
      if (currentDeal.orderGroupId) await api.cancelDealGroup(currentDeal.orderGroupId);
      else await api.cancelDeal(currentDeal.id);
      showToast(`${cancellable.length > 1 ? 'Order' : 'Deal'} cancelled. Refund credited to ${isBuyer ? 'your' : "buyer's"} wallet.`, 'info');
    } catch (e) {
      showToast(e.message || 'Could not cancel deal', 'error');
    } finally {
      await refreshDB();
    }
  };

  // Handle Mark Received (Buyer only)
  const openItems = orderItems.filter((it) => it.status === 'accepted');
  const [code, setCode] = useState('');

  // Grower: the buyer's code completes every item of the order.
  const handleHandover = async (e) => {
    e.preventDefault();
    try {
      if (currentDeal.orderGroupId) await api.handoverGroup(currentDeal.orderGroupId, code);
      else await api.handover(currentDeal.id, code);
      setCode('');
      showToast('Handover confirmed. Sale completed!', 'success');
    } catch (err) {
      showToast(err.message || 'Could not confirm the handover', 'error', 5000);
    } finally {
      await refreshDB();
    }
  };

  const handleMarkReceived = async () => {
    const pct = Math.round(rules.COMMISSION * 100);
    const amount = openItems.reduce((sum, it) => sum + (it.amount || 0), 0);
    if (!window.confirm(`Confirm you received and paid for this order (${inr(amount)})? ${pct}% platform commission (${inr(amount * rules.COMMISSION)}) will be deducted from the grower's wallet.`)) return;
    try {
      if (currentDeal.orderGroupId) await api.markGroupReceived(currentDeal.orderGroupId);
      else await api.markReceived(currentDeal.id);
      await refreshDB();
      showToast('Deal marked as Received! Please share your feedback.', 'success');
    } catch (e) {
      showToast(e.message || 'Could not mark received', 'error');
    }
  };

  // Handle Submit Rating
  const handleRate = async () => {
    try {
      await api.rateDeal(currentDeal.id, stars, review);
      await refreshDB();
      showToast('Thank you for rating!', 'success');
    } catch (e) {
      showToast(e.message || 'Could not submit rating', 'error');
    }
  };

  // Handle Send Chat
  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!chatMsg.trim()) return;
    try {
      await api.sendDealMessage(currentDeal.id, chatMsg.trim());
      setChatMsg('');
      await refreshDB();
    } catch (err) {
      showToast(err.message || 'Could not send message', 'error');
    }
  };

  const isClosed = currentDeal.status === 'cancelled' || currentDeal.status === 'rejected';
  const showPrimaryAccept = isSeller && currentDeal.status === 'pending';
  const showPrimaryReceive = isBuyer && currentDeal.status === 'accepted';
  const hasSecondaryButtons = showPrimaryAccept || canCancel;

  return (
    <div className="sheet wide qc-2d-sheet">
      <div className="sheet-grip" />

      <div className="sheet-head qc-2d-sheet-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
          <div className="qc-2d-head-sketch">
            <SketchDraw
              variant={currentDeal.status === 'received' || currentDeal.status === 'accepted' ? 'check' : 'deal'}
              size={30}
            />
          </div>
          <div style={{ minWidth: 0 }}>
            <span className="qc-2d-eyebrow">DEAL ORDER // {currentDeal.status.toUpperCase()}</span>
            <h2>Deal #{currentDeal.id.slice(-6).toUpperCase()}</h2>
          </div>
        </div>
        <button type="button" className="close-btn qc-2d-close" onClick={closeSheet} aria-label="Close">✕</button>
      </div>

      <div className="sheet-body">
        {/* Clean 2D Outlined 3-Step Timeline */}
        <div className="qc-2d-timeline">
          <div className={`qc-2d-tl-step ${!isClosed ? 'done' : 'bad'}`}>
            <div className="qc-2d-tl-dot">1</div>
            <span>Requested</span>
            <small>{fmtTime(currentDeal.createdAt)}</small>
          </div>
          <div
            className={`qc-2d-tl-step ${
              currentDeal.status === 'accepted' || currentDeal.status === 'received'
                ? 'done'
                : isClosed
                ? 'bad'
                : ''
            }`}
          >
            <div className="qc-2d-tl-dot">2</div>
            <span>Accepted</span>
            <small>
              {currentDeal.acceptedAt
                ? fmtTime(currentDeal.acceptedAt)
                : currentDeal.status === 'rejected'
                ? 'Declined'
                : currentDeal.status === 'cancelled'
                ? 'Cancelled'
                : 'Waiting'}
            </small>
          </div>
          <div className={`qc-2d-tl-step ${currentDeal.status === 'received' ? 'done' : ''}`}>
            <div className="qc-2d-tl-dot">3</div>
            <span>Received</span>
            <small>{currentDeal.receivedAt ? fmtTime(currentDeal.receivedAt) : 'Pending'}</small>
          </div>
        </div>

        {/* Cancellation countdown notice */}
        {canCancel && (
          <div className="qc-2d-notice" style={{ marginBottom: '12px' }}>
            <ClockIcon size={15} color="#15803D" />
            <div>
              <strong>{rules.CANCEL_HOURS}-Hour Protection:</strong> {fmtLeft(timeLeft)} remaining.{' '}
              {isBuyer
                ? `Cancel now for a ${inr(cancelRefund)} refund.`
                : `Buyer gets a ${inr(sellerCancelRefund)} refund if cancelled.`}
            </div>
          </div>
        )}

        {/* Item Summary Card */}
        <div className="qc-2d-deal-card" style={{ marginBottom: '12px', cursor: 'default' }}>
          <div className="qc-2d-deal-top">
            {isMultiOrder || isSeller ? (
              <OrderCartVisual items={orderItems} size="lg" />
            ) : (
              <div className="qc-2d-deal-thumb">
                <ProduceGraphic name={currentDeal.name} src={coverById(db, currentDeal.productId)} size={42} />
              </div>
            )}
            <div className="qc-2d-deal-main">
              <div className="qc-2d-deal-title-row">
                <h3 className="qc-2d-deal-name">
                  {isMultiOrder ? `${orderItems.length} Items in Order` : currentDeal.name}
                </h3>
                <span className="qc-2d-deal-amt">{inr(totalOrderAmount)}</span>
              </div>
              <div className="qc-2d-deal-meta">
                {isMultiOrder
                  ? `From ${buyer?.name || 'Neighbour'} • ${orderItems.map((it) => it.name).join(', ')}`
                  : `${currentDeal.qty} ${currentDeal.unit} × ${inr(currentDeal.unitPrice)}`}
              </div>
              <div className="qc-2d-deal-meta" style={{ fontSize: '11px', marginTop: '2px' }}>
                {fmtDate(currentDeal.createdAt)} • {fmtTime(currentDeal.createdAt)}
              </div>
            </div>
          </div>

          {isMultiOrder && (
            <div className="vv-bundle-items">
              {orderItems.map((it) => (
                <div key={it.id} className="vv-bundle-item-row">
                  <img src={coverById(db, it.productId) || getProducePhoto(it.name)} alt={it.name} className="vv-bundle-item-img" />
                  <div className="vv-bundle-item-info">
                    <strong>{it.name}</strong>
                    <small>{it.qty} {it.unit} × {inr(it.unitPrice)}</small>
                  </div>
                  <span className="vv-bundle-item-amt">{inr(it.amount)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Financial Breakdown */}
        <div className="qc-2d-ledger-box" style={{ marginBottom: '12px' }}>
          <div className="qc-2d-ledger-row">
            <span>Produce Value (Pay at pickup)</span>
            <strong>{inr(totalOrderAmount)}</strong>
          </div>
          <div className="qc-2d-ledger-row">
            <span>Deal Fee (Paid by buyer)</span>
            <strong>{inr(totalFee)}</strong>
          </div>
          {totalCommission > 0 && (
            <div className="qc-2d-ledger-row">
              <span>Platform Fee {Math.round(rules.COMMISSION * 100)}% (Grower wallet)</span>
              <strong style={{ color: '#64748B' }}>−{inr(totalCommission)}</strong>
            </div>
          )}
          {totalRefund > 0 && (
            <div className="qc-2d-ledger-row">
              <span>Refund to Buyer</span>
              <strong style={{ color: '#15803D' }}>+{inr(totalRefund)}</strong>
            </div>
          )}
        </div>

        {/* Contact & Pickup Box */}
        {(currentDeal.status === 'accepted' || currentDeal.status === 'received') && (
          <div className="qc-2d-contact-box" style={{ marginBottom: '12px' }}>
            <div className="qc-2d-contact-head">
              <PhoneIcon size={14} color="#15803D" />
              <span>Pickup Coordination</span>
            </div>
            {isBuyer && seller && (
              <div className="qc-2d-contact-grid">
                <div><span>Grower</span><strong>{seller.name}</strong></div>
                {seller.mobile && <div><span>Phone</span><strong>+91 {seller.mobile}</strong></div>}
                <div><span>Area</span><strong>{seller.area}, Chennai</strong></div>
                {product?.slots?.length > 0 && (
                  <div><span>Slots</span><strong>{product.slots.join(', ')}</strong></div>
                )}
              </div>
            )}
            {isSeller && buyer && (
              <div className="qc-2d-contact-grid">
                <div><span>Buyer</span><strong>{buyer.name}</strong></div>
                {buyer.mobile && <div><span>Phone</span><strong>+91 {buyer.mobile}</strong></div>}
                <div><span>Area</span><strong>{buyer.area}, Chennai</strong></div>
              </div>
            )}
          </div>
        )}

        {/* Direct Messages */}
        <div style={{ marginBottom: '12px' }}>
          <div className="qc-2d-lbl" style={{ marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '5px' }}>
            <MessageCircleIcon size={13} color="#15803D" /> Direct Messages
          </div>
          <div className="qc-2d-chat">
            {(!currentDeal.messages || currentDeal.messages.length === 0) ? (
              <div className="qc-2d-chat-empty">
                No messages yet. Coordinate pickup time below.
              </div>
            ) : (
              currentDeal.messages.map((m, idx) => {
                const isMe = (m.senderId || m.from) === me?.id;
                const senderLabel = m.senderName || (isBuyer ? seller?.name : buyer?.name) || 'Neighbour';
                return (
                  <div key={idx} className={`qc-2d-msg ${isMe ? 'me' : ''}`}>
                    <strong>{isMe ? 'You' : senderLabel}</strong>
                    <span>{m.text}</span>
                    <small>{fmtTime(m.at)}</small>
                  </div>
                );
              })
            )}
          </div>

          {!chatOpen ? (
            <div style={{ fontSize: '12px', color: '#4B6354', marginTop: '6px' }}>
              Chat is closed for this order. Need help? Use “Report a problem” below.
            </div>
          ) : (
          <form onSubmit={handleSendMessage} className="qc-2d-chat-form">
            <input
              type="text"
              className="input qc-2d-input"
              placeholder="Message (e.g. 'Arriving by 5 PM')..."
              value={chatMsg}
              onChange={(e) => setChatMsg(e.target.value)}
            />
            <button type="submit" className="qc-2d-sm-btn primary" style={{ height: '42px', padding: '0 14px' }}>
              Send →
            </button>
          </form>
          )}
        </div>

        {/* Buyer Feedback Block */}
        {currentDeal.status === 'received' && (
          <div className="qc-2d-rating-box" style={{ marginBottom: '12px' }}>
            <div className="qc-2d-contact-head" style={{ marginBottom: '6px' }}>
              <StarIcon size={14} color="#15803D" />
              <span>Harvest Feedback</span>
            </div>
            {currentDeal.rated ? (
              <div>
                <div style={{ display: 'inline-flex', gap: '3px', alignItems: 'center' }}>
                  {[1, 2, 3, 4, 5].map((s) => (
                    <StarIcon key={s} size={15} color={s <= currentDeal.rated ? '#16A34A' : '#CBD5E1'} />
                  ))}
                </div>
                {currentDeal.review && (
                  <div style={{ fontSize: '12.5px', color: '#0F291A', marginTop: '4px' }}>
                    "{currentDeal.review}"
                  </div>
                )}
              </div>
            ) : isBuyer ? (
              <div>
                <div style={{ display: 'flex', gap: '6px', margin: '6px 0 10px' }}>
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      key={s}
                      type="button"
                      className={`qc-2d-star-btn ${s <= stars ? 'on' : ''}`}
                      onClick={() => setStars(s)}
                      aria-label={`Rate ${s} stars`}
                    >
                      <StarIcon size={18} color={s <= stars ? '#FFFFFF' : '#64748B'} />
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="text"
                    className="input qc-2d-input"
                    placeholder="Freshness & pickup note..."
                    value={review}
                    onChange={(e) => setReview(e.target.value)}
                    style={{ height: '38px' }}
                  />
                  <button type="button" className="qc-2d-sm-btn primary" style={{ height: '38px', flex: 'none' }} onClick={handleRate}>
                    Submit
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ fontSize: '12px', color: '#4B6354' }}>Awaiting buyer feedback</div>
            )}
          </div>
        )}

        {/* Complaints about this order go to support with the order attached */}
        {(isBuyer || isSeller) && currentDeal.status !== 'pending' && (
          <div style={{ textAlign: 'center', marginBottom: '12px' }}>
            {existingTicket ? (
              <button type="button" className="link-btn" onClick={() => openSheet('SUPPORT', { ticketId: existingTicket.id })}>
                View your support request about this order →
              </button>
            ) : (
              <button type="button" className="link-btn" onClick={() => openSheet('SUPPORT', { dealId: currentDeal.id })}>
                ⚠️ Report a problem with this order
              </button>
            )}
          </div>
        )}

        {isBuyer && currentDeal.status === 'accepted' && currentDeal.pickupCode && (
          <div className="vv-pickup-code">
            <span>Your pickup code</span>
            <strong>{currentDeal.pickupCode}</strong>
            <small>Pay the grower first, then tell them this code. Don't share it before.</small>
          </div>
        )}

        {isSeller && currentDeal.status === 'accepted' && (
          <form className="vv-pickup-code" onSubmit={handleHandover}>
            <label htmlFor="pickup-code">Been paid? Enter the buyer's pickup code</label>
            <div className="row" style={{ gap: '8px', justifyContent: 'center' }}>
              <input
                id="pickup-code"
                className="input otp-input"
                inputMode="numeric"
                maxLength={4}
                placeholder="••••"
                style={{ maxWidth: '150px' }}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              />
              <button type="submit" className="qc-2d-sm-btn primary" style={{ height: '46px', padding: '0 16px', flex: 'none' }} disabled={code.length !== 4}>
                Confirm
              </button>
            </div>
          </form>
        )}

        {/* Properly Aligned Sticky Action Controls (Zero Crammed Multi-Button Overflow) */}
        <div className="sheet-actions qc-2d-deal-actions">
          {showPrimaryAccept && (
            <button type="button" className="qc-2d-btn-primary full" onClick={handleAccept}>
              Accept Request →
            </button>
          )}

          {showPrimaryReceive && (
            <button type="button" className="qc-2d-btn-primary full" onClick={handleMarkReceived}>
              <CheckCircleIcon size={16} color="#FFFFFF" />
              <span>I Received & Paid</span>
            </button>
          )}

          {hasSecondaryButtons && (
            <div className="qc-2d-deal-sec-row">
              {showPrimaryAccept && (
                <button type="button" className="qc-2d-btn-danger" onClick={handleReject}>
                  Decline (Refund {inr(orderItems.filter((it) => it.status === 'pending').length * rules.REJECT_REFUND)})
                </button>
              )}
              {canCancel && (
                <button type="button" className="qc-2d-btn-outline" onClick={handleCancel}>
                  {cancellable.length > 1 ? 'Cancel Order' : 'Cancel Deal'} {isBuyer ? `(${inr(cancelRefund)})` : ''}
                </button>
              )}
            </div>
          )}

          {isBuyer && ['received', 'cancelled', 'rejected'].includes(currentDeal.status) && (
            <button
              type="button"
              className="qc-2d-btn-primary full"
              onClick={() => {
                const key = me?.id || 'guest';
                const current = db?.carts?.[key] || [];
                const next = [...current];
                let added = 0;
                let skipped = 0;
                for (const item of orderItems) {
                  const p = db.products?.find((x) => x.id === item.productId);
                  if (!p || p.status !== 'live' || p.hidden || Number(p.qty) <= 0) {
                    skipped++;
                    continue;
                  }
                  const idx = next.findIndex((c) => c.productId === p.id);
                  const addQty = Math.min(Number(p.qty), Number(item.qty) || 1);
                  if (idx >= 0) {
                    next[idx] = { ...next[idx], qty: Math.min(Number(p.qty), next[idx].qty + addQty) };
                  } else {
                    next.push({ productId: p.id, qty: addQty });
                  }
                  added++;
                }
                if (!added) {
                  showToast('These produce items are currently out of stock.', 'error');
                  return;
                }
                syncCart(next);
                closeSheet();
                window.dispatchEvent(new CustomEvent('vv:cart-tab', { detail: 'cart' }));
                window.location.hash = '#/cart';
                showToast(
                  skipped ? `Added ${added} item(s) to basket (${skipped} out of stock).` : `Added ${added} item(s) to your basket!`,
                  'success'
                );
              }}
            >
              Buy Again →
            </button>
          )}

          {((!isSeller && !isBuyer) ||
            currentDeal.status === 'received' ||
            currentDeal.status === 'cancelled' ||
            currentDeal.status === 'rejected') && (
            <button type="button" className="qc-2d-btn-outline full" onClick={closeSheet}>
              Close
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
