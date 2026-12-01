import React, { useRef, useLayoutEffect } from 'react';
import gsap from 'gsap';

/**
 * Realistic 2D vector SVG person + GSAP workspace switch transition
 * shown when toggling between Buyer View and Seller Hub from BottomNav.
 */
export default function SwitchWorkspaceOverlay({ targetRole, onCommit, onDone }) {
  const overlayRef = useRef(null);
  const cardRef = useRef(null);
  const barRef = useRef(null);

  const isSeller = targetRole === 'seller';

  useLayoutEffect(() => {
    if (!overlayRef.current) return;

    const ctx = gsap.context(() => {
      // 1. Draw 2D vector lines cleanly
      const drawPaths = Array.from(overlayRef.current.querySelectorAll('[data-draw="true"]'));
      drawPaths.forEach((p) => {
        const len = typeof p.getTotalLength === 'function' ? p.getTotalLength() : 120;
        gsap.set(p, {
          strokeDasharray: len + 2,
          strokeDashoffset: len + 2,
        });
      });

      const tl = gsap.timeline({
        onComplete: () => {
          if (onDone) onDone();
        },
      });

      tl.fromTo(
        overlayRef.current,
        { opacity: 0 },
        { opacity: 1, duration: 0.22, ease: 'power2.out' }
      )
        .fromTo(
          cardRef.current,
          { y: 20, scale: 0.95, opacity: 0 },
          { y: 0, scale: 1, opacity: 1, duration: 0.34, ease: 'power3.out' },
          0.05
        )
        .to(
          drawPaths,
          {
            strokeDashoffset: 0,
            duration: 0.55,
            stagger: 0.03,
            ease: 'power2.out',
          },
          0.1
        )
        .fromTo(
          barRef.current,
          { scaleX: 0 },
          { scaleX: 1, duration: 0.85, ease: 'power2.inOut' },
          0.15
        );

      // 2. Natural character motion loop during transition
      if (isSeller) {
        const arm = overlayRef.current.querySelector('.qc-svg-gardener-arm');
        const drops = overlayRef.current.querySelectorAll('.qc-svg-drop');
        const sprouts = overlayRef.current.querySelectorAll('.qc-svg-sprout');

        if (arm) {
          gsap.to(arm, {
            rotation: -12,
            transformOrigin: '62px 58px',
            duration: 0.45,
            repeat: 2,
            yoyo: true,
            ease: 'sine.inOut',
          });
        }
        if (drops.length) {
          gsap.fromTo(
            drops,
            { y: -4, opacity: 0 },
            {
              y: 12,
              opacity: 1,
              duration: 0.42,
              stagger: 0.1,
              repeat: 2,
              ease: 'power1.in',
            }
          );
        }
        if (sprouts.length) {
          gsap.fromTo(
            sprouts,
            { scaleY: 0.55, transformOrigin: 'bottom center' },
            { scaleY: 1.08, duration: 0.65, stagger: 0.08, ease: 'elastic.out(1.2, 0.5)' }
          );
        }
      } else {
        const body = overlayRef.current.querySelector('.qc-svg-shopper-body');
        const basket = overlayRef.current.querySelector('.qc-svg-shopper-basket');
        if (body) {
          gsap.to(body, {
            y: -3,
            duration: 0.28,
            repeat: 3,
            yoyo: true,
            ease: 'sine.inOut',
          });
        }
        if (basket) {
          gsap.to(basket, {
            rotation: 4,
            transformOrigin: '86px 66px',
            duration: 0.28,
            repeat: 3,
            yoyo: true,
            ease: 'sine.inOut',
          });
        }
      }

      // 3. Commit role switch smoothly behind curtain, then lift away
      tl.call(() => {
        if (onCommit) onCommit();
      })
        .to(cardRef.current, {
          y: -14,
          opacity: 0,
          duration: 0.2,
          ease: 'power2.in',
        })
        .to(
          overlayRef.current,
          {
            yPercent: -100,
            duration: 0.36,
            ease: 'power3.inOut',
          },
          '-=0.06'
        );
    }, overlayRef);

    return () => ctx.revert();
  }, [targetRole]);

  return (
    <div className="qc-switch-overlay" ref={overlayRef} role="status" aria-live="polite">
      <div className="qc-switch-card" ref={cardRef}>
        <span className="qc-2d-eyebrow">
          {isSeller ? 'WORKSPACE // GROWER MODE' : 'WORKSPACE // BUYER MODE'}
        </span>

        <div className="qc-switch-stage">
          {isSeller ? (
            /* Realistic 2D Editorial Gardener tending Terrace Planter */
            <svg width="160" height="118" viewBox="0 0 160 118" fill="none" aria-hidden="true">
              {/* Ground line */}
              <path data-draw="true" d="M16 106H144" stroke="#15803D" strokeWidth="2" strokeLinecap="round" />

              {/* Terrace Planter Box */}
              <rect data-draw="true" x="96" y="78" width="40" height="28" rx="4" fill="#DCFCE7" stroke="#0F291A" strokeWidth="2" />
              <path data-draw="true" d="M94 78H138" stroke="#0F291A" strokeWidth="2.2" strokeLinecap="round" />

              {/* Growing Sprouts */}
              <g className="qc-svg-sprout">
                <path data-draw="true" d="M110 78V62" stroke="#15803D" strokeWidth="2" strokeLinecap="round" />
                <path data-draw="true" d="M110 66C104 65 101 60 102 56C107 56 110 60 110 66Z" fill="#86EFAC" stroke="#0F291A" strokeWidth="1.6" />
              </g>
              <g className="qc-svg-sprout">
                <path data-draw="true" d="M124 78V58" stroke="#15803D" strokeWidth="2" strokeLinecap="round" />
                <path data-draw="true" d="M124 62C130 61 134 56 133 52C127 52 124 56 124 62Z" fill="#22C55E" stroke="#0F291A" strokeWidth="1.6" />
              </g>

              {/* Water droplets */}
              <circle className="qc-svg-drop" cx="99" cy="59" r="1.7" fill="#16A34A" />
              <circle className="qc-svg-drop" cx="104" cy="63" r="1.7" fill="#16A34A" />

              {/* Gardener Legs */}
              <path data-draw="true" d="M46 78L42 106" stroke="#0F291A" strokeWidth="2.4" strokeLinecap="round" />
              <path data-draw="true" d="M58 78L62 106" stroke="#0F291A" strokeWidth="2.4" strokeLinecap="round" />
              <path data-draw="true" d="M38 106H46M60 106H68" stroke="#0F291A" strokeWidth="2.4" strokeLinecap="round" />

              {/* Gardener Torso & Apron */}
              <path data-draw="true" d="M41 46C41 41 46 38 52 38C58 38 63 41 63 46L65 78H39L41 46Z" fill="#E9F5EC" stroke="#0F291A" strokeWidth="2" strokeLinejoin="round" />
              <path data-draw="true" d="M44 52H60V78H44V52Z" fill="#16A34A" stroke="#0F291A" strokeWidth="1.6" />

              {/* Head & Sun Cap */}
              <circle data-draw="true" cx="52" cy="26" r="9.5" fill="#FFFFFF" stroke="#0F291A" strokeWidth="2" />
              <path data-draw="true" d="M41 22C42 15 47 12 53 12C59 12 63 16 64 21L70 22H41Z" fill="#15803D" stroke="#0F291A" strokeWidth="1.8" strokeLinejoin="round" />

              {/* Gardener Arm + Watering Can */}
              <g className="qc-svg-gardener-arm">
                <path data-draw="true" d="M61 48L74 58" stroke="#0F291A" strokeWidth="2.4" strokeLinecap="round" />
                <rect data-draw="true" x="72" y="54" width="16" height="13" rx="3" fill="#FFFFFF" stroke="#0F291A" strokeWidth="1.8" />
                <path data-draw="true" d="M88 60L97 53" stroke="#0F291A" strokeWidth="2" strokeLinecap="round" />
              </g>
            </svg>
          ) : (
            /* Realistic 2D Editorial Neighbourhood Shopper with Produce Basket */
            <svg width="160" height="118" viewBox="0 0 160 118" fill="none" aria-hidden="true">
              {/* Ground line */}
              <path data-draw="true" d="M18 106H142" stroke="#15803D" strokeWidth="2" strokeLinecap="round" />

              <g className="qc-svg-shopper-body">
                {/* Walking Legs */}
                <path data-draw="true" d="M66 76L56 106" stroke="#0F291A" strokeWidth="2.5" strokeLinecap="round" />
                <path data-draw="true" d="M77 76L88 106" stroke="#0F291A" strokeWidth="2.5" strokeLinecap="round" />
                <path data-draw="true" d="M51 106H60M86 106H95" stroke="#0F291A" strokeWidth="2.4" strokeLinecap="round" />

                {/* Torso */}
                <path data-draw="true" d="M59 44C59 39 64 36 71 36C78 36 83 39 83 44L84 76H58L59 44Z" fill="#16A34A" stroke="#0F291A" strokeWidth="2" strokeLinejoin="round" />

                {/* Head & Hair */}
                <circle data-draw="true" cx="71" cy="24" r="9.5" fill="#FFFFFF" stroke="#0F291A" strokeWidth="2" />
                <path data-draw="true" d="M61 23C61 16 66 12 72 12C77 12 81 16 81 21C77 18 67 18 61 23Z" fill="#0F291A" />

                {/* Front Arm holding Basket */}
                <path data-draw="true" d="M81 46L91 61" stroke="#0F291A" strokeWidth="2.4" strokeLinecap="round" />

                {/* Woven Produce Tote Basket */}
                <g className="qc-svg-shopper-basket">
                  <path data-draw="true" d="M84 61C84 55 96 55 96 61" stroke="#0F291A" strokeWidth="1.8" strokeLinecap="round" />
                  <path data-draw="true" d="M78 62H106L102 82H82L78 62Z" fill="#DCFCE7" stroke="#0F291A" strokeWidth="2" strokeLinejoin="round" />
                  {/* Fresh Greens & Tomato peeking out */}
                  <circle data-draw="true" cx="87" cy="59" r="4" fill="#16A34A" stroke="#0F291A" strokeWidth="1.5" />
                  <circle data-draw="true" cx="95" cy="58" r="4" fill="#EF4444" stroke="#0F291A" strokeWidth="1.5" />
                </g>
              </g>
            </svg>
          )}
        </div>

        <h3 className="qc-switch-title">
          {isSeller ? 'Switching to Seller Hub' : 'Switching to Buyer View'}
        </h3>
        <p className="qc-switch-sub">
          {isSeller
            ? 'Preparing your terrace listings & grower ledger'
            : 'Loading fresh hyperlocal produce near you'}
        </p>

        <div className="qc-switch-track">
          <div className="qc-switch-fill" ref={barRef} />
        </div>
      </div>
    </div>
  );
}
