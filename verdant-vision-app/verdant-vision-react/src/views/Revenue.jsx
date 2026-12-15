import React, { useRef, useLayoutEffect } from 'react';
import gsap from 'gsap';
import { useDB, useMe, useSettings } from '../context/DBContext';
import { useUI } from '../context/UIContext';
import { inr, sellerStats, fmtDate, fmtTime } from '../data/store';
import { api } from '../api/client';
import { haptic } from '../utils/haptics';
import { ChartBarIcon, InfoIcon, WalletIcon } from '../components/common/Icons';

export default function Revenue() {
  const { db } = useDB();
  const me = useMe();
  const rules = useSettings();
  const { openSheet, showToast } = useUI();
  const rootRef = useRef(null);
  const [selectedDayIdx, setSelectedDayIdx] = React.useState(6);
  const [exportingCsv, setExportingCsv] = React.useState(false);

  const stats = me ? sellerStats(db, me.id) : null;
  const sellerTxns = me
    ? db.txns.filter((t) => t.userId === me.id && t.wallet === 'seller')
    : [];

  useLayoutEffect(() => {
    if (!me || !rootRef.current || !stats) return;

    const ctx = gsap.context(() => {
      // 1. Tabular GSAP rolling rupee counter for financial numbers
      const counters = rootRef.current.querySelectorAll('[data-count-to]');
      counters.forEach((el) => {
        const targetVal = Number(el.getAttribute('data-count-to')) || 0;
        const prefix = el.getAttribute('data-prefix') || '';
        const state = { val: 0 };
        gsap.to(state, {
          val: targetVal,
          duration: 0.85,
          ease: 'power3.out',
          onUpdate: () => {
            el.textContent = `${prefix}${inr(Math.round(state.val))}`;
          },
          onComplete: () => {
            el.textContent = `${prefix}${inr(targetVal)}`;
          },
        });
      });

      // 2. Subtle floating lift on the minimal mint Rupee crest + reserve meter fill
      const crest = rootRef.current.querySelector('.qc-rev-crest');
      if (crest) {
        gsap.fromTo(
          crest,
          { scale: 0.75, opacity: 0, y: 8 },
          {
            scale: 1,
            opacity: 1,
            y: 0,
            duration: 0.5,
            ease: 'back.out(1.6)',
            onComplete: () => {
              gsap.to(crest, {
                y: -3,
                duration: 2.1,
                repeat: -1,
                yoyo: true,
                ease: 'sine.inOut',
              });
            },
          }
        );
      }

      const meterTicks = rootRef.current.querySelectorAll('.qc-rev-tick.filled');
      if (meterTicks.length) {
        gsap.fromTo(
          meterTicks,
          { scaleY: 0.2, opacity: 0, transformOrigin: 'bottom center' },
          {
            scaleY: 1,
            opacity: 1,
            duration: 0.4,
            stagger: 0.05,
            ease: 'back.out(1.5)',
          }
        );
      }

      // 3. Staggered 7-day SVG bar rise from baseline
      const bars = rootRef.current.querySelectorAll('.qc-rev-bar-fill');
      if (bars.length) {
        gsap.fromTo(
          bars,
          { scaleY: 0, transformOrigin: '50% 100%' },
          {
            scaleY: 1,
            duration: 0.6,
            stagger: 0.06,
            ease: 'power3.out',
            delay: 0.1,
          }
        );
      }

      const barLabels = rootRef.current.querySelectorAll('.qc-rev-bar-val');
      if (barLabels.length) {
        gsap.fromTo(
          barLabels,
          { opacity: 0, y: 6 },
          { opacity: 1, y: 0, duration: 0.4, stagger: 0.06, delay: 0.32 }
        );
      }

      // 4. Horizontal crop revenue share bar sweep
      const cropBars = rootRef.current.querySelectorAll('.qc-rev-crop-fill');
      if (cropBars.length) {
        gsap.fromTo(
          cropBars,
          { scaleX: 0, transformOrigin: 'left center' },
          { scaleX: 1, duration: 0.65, stagger: 0.08, ease: 'power2.out', delay: 0.15 }
        );
      }

      // 5. Crisp transaction row entrance
      const txnRows = rootRef.current.querySelectorAll('.qc-rev-txn-row');
      if (txnRows.length) {
        gsap.fromTo(
          txnRows,
          { y: 8, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.35, stagger: 0.04, ease: 'power2.out', delay: 0.18 }
        );
      }
    }, rootRef);

    return () => ctx.revert();
  }, [me?.id, me?.sellerWallet, stats?.gross, stats?.net, sellerTxns.length]);

  if (!me) {
    return (
      <div className="view-enter qc-rev-canvas">
        <div className="qc-cart-body">
          <div className="qc-cart-empty-card">
            <div className="qc-cart-empty-art">
              <ChartBarIcon size={48} color="#15803D" />
            </div>
            <h2 className="qc-cart-empty-title">Grower Revenue</h2>
            <p className="qc-cart-empty-sub">
              Sign in as a seller to track terrace harvest sales, commissions, and wallet settlements.
            </p>
            <button
              type="button"
              className="qc-hero-btn primary"
              onClick={() => openSheet('LOGIN')}
            >
              <span>Sign In</span>
              <span className="qc-hero-btn-arrow">→</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Compute 7 local calendar days (6 days ago -> Today, midnight to midnight)
  const dayMs = 864e5;
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayMs = todayStart.getTime();

  const days = [6, 5, 4, 3, 2, 1, 0].map((d, idx) => {
    const start = todayMs - d * dayMs;
    const end = start + dayMs;
    const dayDone = stats.done.filter((deal) => {
      const at = deal.receivedAt || deal.createdAt;
      return at >= start && at < end;
    });
    const amount = dayDone.reduce((sum, deal) => sum + deal.amount, 0);
    const comm = dayDone.reduce((sum, deal) => sum + (deal.commission || 0), 0);
    const net = Math.max(0, amount - comm);
    const dateObj = new Date(start);
    const dateLabel = d === 0 ? 'Today' : dateObj.toLocaleDateString('en-IN', { weekday: 'short' });
    const fullDate = dateObj.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    const crops = [...new Set(dayDone.map((deal) => deal.name))];
    return { idx, dateLabel, fullDate, amount, comm, net, count: dayDone.length, crops };
  });

  const weekGross = days.reduce((s, d) => s + d.amount, 0);
  const weekNet = days.reduce((s, d) => s + d.net, 0);
  const weekCount = days.reduce((s, d) => s + d.count, 0);
  const bestDay = days.reduce((best, d) => (d.amount > best.amount ? d : best), days[6]);
  const activeDay = days[selectedDayIdx] || days[6];
  const maxDayAmount = Math.max(...days.map((d) => d.amount), 100);

  // Top products
  const productSales = {};
  stats.done.forEach((deal) => {
    productSales[deal.name] = (productSales[deal.name] || 0) + deal.amount;
  });
  const topProducts = Object.entries(productSales)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  const maxCropTotal = topProducts.length ? topProducts[0][1] : 1;

  // Seller reserve meter (0..8 ticks toward healthy threshold)
  const healthyCap = Math.max(rules.SELLER_MIN * 2, 200);
  const filledTicks = Math.min(8, Math.max(1, Math.round((me.sellerWallet / healthyCap) * 8)));

  return (
    <div className="view-enter qc-rev-canvas" ref={rootRef}>
      {/* Editorial Minimal Header */}
      <header className="qc-rev-head">
        <span className="qc-profile-kicker">01 // HARVEST FINANCIALS</span>
        <h1 className="qc-rev-title">
          Grower <span className="qc-rev-accent">Revenue</span>
        </h1>
      </header>

      {/* Primary Grower Wallet Card (Minimal Slight-Tactile, No Over-3D) */}
      <section className="qc-rev-wallet-card">
        <div className="qc-rev-wallet-top">
          <div className="qc-rev-wallet-copy">
            <span className="qc-rev-wallet-kicker">SELLER SETTLEMENT WALLET</span>
            <div
              className="qc-rev-wallet-amt"
              data-count-to={me.sellerWallet}
            >
              {inr(me.sellerWallet)}
            </div>
            <p className="qc-rev-wallet-note">
              Min reserve: <strong>{inr(rules.SELLER_MIN)}</strong> • {Math.round(rules.COMMISSION * 100)}% commission settled on handover
            </p>
          </div>

          <div className="qc-rev-crest" aria-hidden="true">
            <WalletIcon size={22} color="#15803D" />
          </div>
        </div>

        <div className="qc-rev-wallet-foot">
          <div className="qc-rev-meter" aria-label="Wallet reserve meter">
            {Array.from({ length: 8 }).map((_, idx) => (
              <span
                key={idx}
                className={`qc-rev-tick ${idx < filledTicks ? 'filled' : ''}`}
              />
            ))}
          </div>
          <button
            type="button"
            className="qc-rev-topup-btn"
            onClick={() => openSheet('TOP_UP', { wallet: 'seller' })}
          >
            + Top Up Wallet
          </button>
        </div>
      </section>

      {/* 2x2 Architectural KPI Ledger */}
      <section className="qc-rev-kpi-ledger" aria-label="Sales Summary">
        <div className="qc-rev-kpi-cell">
          <span className="qc-rev-kpi-lbl">GROSS SALES</span>
          <strong className="qc-rev-kpi-val" data-count-to={stats.gross}>
            {inr(stats.gross)}
          </strong>
        </div>
        <div className="qc-rev-kpi-cell">
          <span className="qc-rev-kpi-lbl">15% COMMISSION</span>
          <strong className="qc-rev-kpi-val muted" data-count-to={stats.comm} data-prefix="−">
            −{inr(stats.comm)}
          </strong>
        </div>
        <div className="qc-rev-kpi-cell highlight">
          <span className="qc-rev-kpi-lbl">NET EARNINGS</span>
          <strong className="qc-rev-kpi-val green" data-count-to={stats.net}>
            {inr(stats.net)}
          </strong>
        </div>
        <div className="qc-rev-kpi-cell">
          <span className="qc-rev-kpi-lbl">COMPLETED DEALS</span>
          <strong className="qc-rev-kpi-val">{stats.done.length}</strong>
        </div>
      </section>

      {/* 7-Day Revenue Trend Card (Calendar-Accurate + Interactive Day Breakdown) */}
      <section className="qc-rev-panel">
        <div className="qc-rev-panel-head">
          <div>
            <h3 className="qc-rev-panel-title">7-Day Harvest Revenue</h3>
            <p className="qc-rev-panel-sub">Tap any day to inspect completed sales &amp; crops</p>
          </div>
          <span className="qc-rev-panel-tag">
            {weekCount} {weekCount === 1 ? 'ORDER' : 'ORDERS'} • {inr(weekGross)}
          </span>
        </div>

        <div className="qc-rev-week-stats">
          <div className="qc-rev-week-stat">
            <span>7-Day Gross</span>
            <strong>{inr(weekGross)}</strong>
          </div>
          <div className="qc-rev-week-stat">
            <span>Net Earned</span>
            <strong style={{ color: '#15803D' }}>{inr(weekNet)}</strong>
          </div>
          <div className="qc-rev-week-stat">
            <span>Best Day</span>
            <strong>{bestDay.amount > 0 ? `${bestDay.dateLabel} (${inr(bestDay.amount)})` : '—'}</strong>
          </div>
        </div>

        <svg viewBox="0 0 320 138" className="qc-rev-chart">
          {days.map((d, i) => {
            const h = Math.max(d.amount > 0 ? 10 : 0, (d.amount / maxDayAmount) * 84);
            const x = 18 + i * 42;
            const y = 110 - h;
            const isSelected = i === selectedDayIdx;
            return (
              <g
                key={i}
                onClick={() => {
                  haptic('selection');
                  setSelectedDayIdx(i);
                }}
                style={{ cursor: 'pointer', WebkitTapHighlightColor: 'transparent' }}
                role="button"
                tabIndex={0}
                aria-label={`${d.dateLabel} ${d.fullDate}: ${inr(d.amount)}`}
              >
                <rect
                  x={x}
                  y={24}
                  width={26}
                  height={86}
                  rx={6}
                  fill={isSelected ? '#DCFCE7' : '#EFF7F1'}
                  stroke={isSelected ? '#16A34A' : 'none'}
                  strokeWidth={isSelected ? '1.2' : '0'}
                />
                {h > 0 && (
                  <rect
                    className="qc-rev-bar-fill"
                    x={x}
                    y={y}
                    width={26}
                    height={h}
                    rx={6}
                    fill={isSelected ? '#15803D' : '#16A34A'}
                  />
                )}
                {d.amount > 0 && (
                  <text
                    className="qc-rev-bar-val"
                    x={x + 13}
                    y={y - 6}
                    textAnchor="middle"
                    fontSize="9"
                    fill="#0F291A"
                    fontWeight="800"
                  >
                    ₹{d.amount}
                  </text>
                )}
                <text
                  x={x + 13}
                  y={127}
                  textAnchor="middle"
                  fontSize="9.5"
                  fill={isSelected ? '#15803D' : '#4B6354'}
                  fontWeight={isSelected ? '900' : '700'}
                >
                  {d.dateLabel}
                </text>
              </g>
            );
          })}
        </svg>

        <div className="qc-rev-day-detail">
          <div className="qc-rev-day-head">
            <strong>{activeDay.dateLabel} ({activeDay.fullDate})</strong>
            <span>
              {activeDay.count > 0
                ? `${activeDay.count} ${activeDay.count === 1 ? 'order' : 'orders'} • ${inr(activeDay.amount)} gross (${inr(activeDay.net)} net)`
                : 'No completed sales'}
            </span>
          </div>
          {activeDay.crops.length > 0 && (
            <div className="qc-rev-day-crops">
              Sold: {activeDay.crops.join(', ')}
            </div>
          )}
        </div>
      </section>

      {/* Top Selling Terrace Crops */}
      {topProducts.length > 0 && (
        <section className="qc-rev-panel">
          <div className="qc-rev-panel-head">
            <h3 className="qc-rev-panel-title">Top Selling Terrace Crops</h3>
            <span className="qc-rev-panel-tag">BY REVENUE</span>
          </div>
          <div className="qc-rev-crops-list">
            {topProducts.map(([name, total]) => {
              const pct = Math.max(10, Math.round((total / maxCropTotal) * 100));
              return (
                <div key={name} className="qc-rev-crop-item">
                  <div className="qc-rev-crop-row">
                    <span className="qc-rev-crop-name">{name}</span>
                    <strong className="qc-rev-crop-amt">{inr(total)}</strong>
                  </div>
                  <div className="qc-rev-crop-track">
                    <div
                      className="qc-rev-crop-fill"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Commission Rule Explainer (Clean Green Minimal Callout) */}
      <section className="qc-rev-callout">
        <div className="qc-rev-callout-head">
          <InfoIcon size={16} color="#15803D" />
          <strong>Fair Terrace Commission Model</strong>
        </div>
        <ul>
          <li>Zero listing fees and zero monthly subscriptions.</li>
          <li>
            A flat {Math.round(rules.COMMISSION * 100)}% fee settles from your wallet only after buyer pickup inspection.
          </li>
          <li>Produce payment goes directly to you in cash or UPI at handover.</li>
        </ul>
      </section>

      {/* Transaction History */}
      <section className="qc-rev-panel" style={{ marginBottom: 0 }}>
        <div className="qc-rev-panel-head">
          <h3 className="qc-rev-panel-title">Wallet Ledger</h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="qc-rev-panel-tag">{sellerTxns.length} ENTRIES</span>
            {sellerTxns.length > 0 && (
              <button
                type="button"
                className="link-btn"
                style={{ fontSize: '11px' }}
                disabled={exportingCsv}
                onClick={async () => {
                  setExportingCsv(true);
                  let exportRows = sellerTxns;
                  try {
                    const all = [];
                    for (let offset = 0; offset < 2000; offset += 200) {
                      const batch = await api.getWalletTxns('seller', { limit: 200, offset });
                      if (!Array.isArray(batch) || !batch.length) break;
                      all.push(...batch);
                      if (batch.length < 200) break;
                    }
                    if (all.length) exportRows = all;
                  } catch {
                    showToast('Exported cached entries (could not fetch full history)', 'info');
                  } finally {
                    setExportingCsv(false);
                  }
                  const esc = (v) => {
                    const s = String(v ?? '');
                    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
                    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
                  };
                  const header = ['Date', 'Description', 'Amount (INR)', 'Balance After (INR)'];
                  const rows = exportRows.map((t) => [
                    new Date(t.at).toISOString(),
                    t.title,
                    t.amount,
                    t.balanceAfter ?? '',
                  ]);
                  const csv = [header, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
                  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `verdant-wallet-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(url), 1000);
                }}
              >
                {exportingCsv ? 'Exporting…' : 'Export CSV'}
              </button>
            )}
          </div>
        </div>

        {sellerTxns.length === 0 ? (
          <div className="qc-rev-empty-txn">
            No wallet transactions recorded yet.
          </div>
        ) : (
          <div className="qc-rev-txn-list">
            {sellerTxns.map((t) => (
              <div key={t.id} className="qc-rev-txn-row">
                <div className="qc-rev-txn-info">
                  <strong>{t.title}</strong>
                  <small>
                    {fmtDate(t.at)} • {fmtTime(t.at)}
                  </small>
                </div>
                <span className={`qc-rev-txn-amt ${t.amount > 0 ? 'pos' : 'neg'}`}>
                  {t.amount > 0 ? '+' : ''}
                  {inr(t.amount)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
