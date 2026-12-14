import React, { useEffect, useRef, useMemo } from 'react';
import { getProducePhoto } from '../../data/produceImages';
import { coverById } from '../../data/productPhotos';
import { useDB } from '../../context/DBContext';

const SLOTS = [
  { left: '14%', top: '8%',  width: '40%', rot: -12, mass: 0.72, z: 1 },
  { left: '46%', top: '6%',  width: '40%', rot: 10,  mass: 0.68, z: 1 },
  { left: '28%', top: '18%', width: '40%', rot: -4,  mass: 0.85, z: 2 },
  { left: '12%', top: '34%', width: '36%', rot: -10, mass: 1.05, z: 3 },
  { left: '50%', top: '32%', width: '36%', rot: 14,  mass: 1.1,  z: 3 },
  { left: '32%', top: '42%', width: '36%', rot: 6,   mass: 0.95, z: 4 },
  { left: '18%', top: '48%', width: '34%', rot: -16, mass: 1.2,  z: 4 },
  { left: '46%', top: '46%', width: '34%', rot: 12,  mass: 0.9,  z: 5 },
];

export default function OrderCartVisual({ items = [], size = 'sm' }) {
  const vegRefs = useRef([]);
  const { db } = useDB();

  const packed = useMemo(() => {
    const list = Array.isArray(items) && items.length ? items.slice(0, 8) : [];
    return list.map((it, idx) => {
      const slot = SLOTS[idx % SLOTS.length];
      return {
        key: it.id || `${it.name}-${idx}`,
        src: coverById(db, it.productId) || getProducePhoto(it.name),
        alt: it.name || 'Produce',
        slot,
      };
    });
  }, [items, db]);

  useEffect(() => {
    if (!packed.length) return;
    let rafId = 0;
    let last = performance.now();
    let bumpClock = 0;

    const bodies = packed.map((p, idx) => ({
      el: vegRefs.current[idx],
      mass: p.slot.mass,
      baseRot: p.slot.rot,
      phase: idx * 1.31,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      ang: 0,
      va: 0,
    })).filter((b) => b.el);

    const tick = (now) => {
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      const t = now * 0.001;

      bumpClock += dt;
      if (bumpClock > 1.25) {
        bumpClock = 0;
        bodies.forEach((b) => {
          const inv = 1 / b.mass;
          b.vy -= (22 + Math.random() * 18) * inv;
          b.va += (Math.random() - 0.5) * 32 * inv;
        });
      }

      const kY = 185;
      const kX = 140;
      const kA = 155;
      const damp = 10.2;

      bodies.forEach((b) => {
        const roadFy = Math.sin(t * 22 + b.phase) * 22;
        const roadFx = Math.cos(t * 16 + b.phase * 1.2) * 11;

        const ay = (-kY * b.y - damp * b.vy + roadFy) / b.mass;
        const ax = (-kX * b.x - damp * b.vx + roadFx) / b.mass;
        const aa = (-kA * b.ang - damp * 0.9 * b.va) / b.mass;

        b.vy += ay * dt;
        b.vx += ax * dt;
        b.va += aa * dt;

        b.y += b.vy * dt;
        b.x += b.vx * dt;
        b.ang += b.va * dt;

        if (b.y > 2) {
          b.y = 2;
          b.vy = -b.vy * 0.28;
        }

        b.el.style.transform = `translate3d(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px, 0) rotate(${(b.baseRot + b.ang).toFixed(1)}deg)`;
      });

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [packed]);

  return (
    <div className={`vv-order-cart ${size === 'lg' ? 'is-lg' : ''}`} aria-hidden="true">
      <div className="vv-order-cart-rig">
        <div className="vv-order-cart-veggies">
          {packed.map((p, idx) => (
            <img
              key={p.key}
              ref={(el) => { vegRefs.current[idx] = el; }}
              src={p.src}
              alt={p.alt}
              className="vv-order-veg-png"
              style={{
                left: p.slot.left,
                top: p.slot.top,
                width: p.slot.width,
                zIndex: p.slot.z,
              }}
            />
          ))}
        </div>

        <svg className="vv-order-cart-svg" viewBox="0 0 120 96" fill="none" xmlns="http://www.w3.org/2000/svg">
          {/* Handle & Frame */}
          <path
            d="M8 20H20L32 69H95"
            stroke="#0F291A"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="4" y="16" width="10" height="7" rx="3.5" fill="#16A34A" />

          {/* Basket */}
          <path
            d="M24 31H109L99 65C98 68 95.5 70 92.5 70H34L24 31Z"
            fill="rgba(232, 245, 236, 0.42)"
            stroke="#0F291A"
            strokeWidth="3.4"
            strokeLinejoin="round"
          />
          <path d="M22 31H111" stroke="#16A34A" strokeWidth="3.6" strokeLinecap="round" />
          <line x1="44" y1="32" x2="48" y2="69" stroke="#15803D" strokeOpacity="0.24" strokeWidth="1.5" />
          <line x1="66" y1="32" x2="67" y2="69" stroke="#15803D" strokeOpacity="0.24" strokeWidth="1.5" />
          <line x1="88" y1="32" x2="85" y2="69" stroke="#15803D" strokeOpacity="0.24" strokeWidth="1.5" />
          <line x1="28" y1="49" x2="104" y2="49" stroke="#15803D" strokeOpacity="0.22" strokeWidth="1.5" />

          {/* Wheels */}
          <g className="vv-order-wheel">
            <circle cx="41" cy="82" r="7.5" fill="#FFFFFF" stroke="#0F291A" strokeWidth="3" />
            <circle cx="41" cy="82" r="2.2" fill="#16A34A" />
            <line x1="41" y1="76" x2="41" y2="88" stroke="#0F291A" strokeWidth="1.4" />
          </g>
          <g className="vv-order-wheel">
            <circle cx="90" cy="82" r="7.5" fill="#FFFFFF" stroke="#0F291A" strokeWidth="3" />
            <circle cx="90" cy="82" r="2.2" fill="#16A34A" />
            <line x1="90" y1="76" x2="90" y2="88" stroke="#0F291A" strokeWidth="1.4" />
          </g>
        </svg>
      </div>
    </div>
  );
}
