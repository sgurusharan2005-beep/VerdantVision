import React, { useRef, useLayoutEffect } from 'react';
import gsap from 'gsap';

/**
 * Clean, non-overlapping 2D botanical rooftop sequence merged into the desktop TopBar.
 * Each planter sits in its own spaced zone while harvested produce arcs smoothly overhead
 * into a dedicated harvest basket on the right.
 */
export default function TerraceHeaderArt() {
  const wrapRef = useRef(null);

  useLayoutEffect(() => {
    if (!wrapRef.current) return;

    const ctx = gsap.context(() => {
      const seeds = wrapRef.current.querySelectorAll('.qc-seq-seed');
      const stems = wrapRef.current.querySelectorAll('.qc-seq-stem');
      const leaves = wrapRef.current.querySelectorAll('.qc-seq-leaf');
      const blooms = wrapRef.current.querySelectorAll('.qc-seq-bloom');
      const fruits = wrapRef.current.querySelectorAll('.qc-seq-fruit');
      const flyTomato = wrapRef.current.querySelector('.qc-seq-fly-tomato');
      const flyLeaf = wrapRef.current.querySelector('.qc-seq-fly-leaf');
      const basket = wrapRef.current.querySelector('.qc-seq-basket');
      const sun = wrapRef.current.querySelector('.qc-seq-sun');

      if (sun) {
        gsap.to(sun, {
          rotation: 360,
          transformOrigin: 'center center',
          duration: 24,
          repeat: -1,
          ease: 'none',
        });
      }

      const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.45 });

      tl.set(stems, { scaleY: 0, opacity: 0, transformOrigin: 'bottom center' })
        .set(leaves, { scale: 0, opacity: 0, transformOrigin: 'bottom center' })
        .set(blooms, { scale: 0, opacity: 0, transformOrigin: 'center center' })
        .set(fruits, { scale: 0, opacity: 0, transformOrigin: 'top center' })
        .set([flyTomato, flyLeaf], { x: 0, y: 0, scale: 0, opacity: 0 })
        .set(basket, { scale: 1, y: 0 })

        // 1. Seeds drop into spaced planters
        .fromTo(
          seeds,
          { y: -12, scale: 0.6, opacity: 0 },
          { y: 0, scale: 1, opacity: 1, duration: 0.35, stagger: 0.07, ease: 'power2.in' }
        )
        .to(seeds, { scale: 0, opacity: 0, duration: 0.16 })

        // 2. Stems & foliage grow smoothly
        .to(
          stems,
          { scaleY: 1, opacity: 1, duration: 0.6, stagger: 0.06, ease: 'power3.out' },
          '-=0.06'
        )
        .to(
          leaves,
          { scale: 1, opacity: 1, duration: 0.48, stagger: 0.05, ease: 'elastic.out(1.05, 0.58)' },
          '-=0.3'
        )

        // 3. Blossoms bloom & ripen into shaded produce
        .to(blooms, { scale: 1, opacity: 1, duration: 0.28, stagger: 0.07, ease: 'back.out(1.8)' })
        .to(blooms, { scale: 0, opacity: 0, duration: 0.18, delay: 0.14 })
        .to(
          fruits,
          { scale: 1, opacity: 1, duration: 0.52, stagger: 0.08, ease: 'elastic.out(1.25, 0.45)' },
          '-=0.1'
        )
        .to(
          [flyTomato, flyLeaf],
          { scale: 1, opacity: 1, duration: 0.4, stagger: 0.08, ease: 'back.out(1.6)' },
          '-=0.32'
        )

        // 4. Smooth overhead harvest arcs into dedicated right-side basket (zero overlap!)
        .to(flyTomato, {
          x: 318,
          duration: 0.85,
          ease: 'power2.inOut',
        })
        .to(
          flyTomato,
          {
            keyframes: [
              { y: -22, scale: 1.12, duration: 0.38, ease: 'power2.out' },
              { y: 6, scale: 0.68, opacity: 0, duration: 0.47, ease: 'power2.in' },
            ],
          },
          '<'
        )
        .to(
          basket,
          {
            keyframes: [
              { scaleY: 0.88, scaleX: 1.08, y: 2, duration: 0.12, ease: 'power2.out' },
              { scaleY: 1, scaleX: 1, y: 0, duration: 0.38, ease: 'elastic.out(1.3, 0.45)' },
            ],
            transformOrigin: 'center bottom',
          },
          '-=0.06'
        )

        .to(
          flyLeaf,
          {
            x: 196,
            duration: 0.72,
            ease: 'power2.inOut',
          },
          '-=0.3'
        )
        .to(
          flyLeaf,
          {
            keyframes: [
              { y: -18, scale: 1.1, duration: 0.32, ease: 'power2.out' },
              { y: 7, scale: 0.68, opacity: 0, duration: 0.4, ease: 'power2.in' },
            ],
          },
          '<'
        )
        .to(
          basket,
          {
            keyframes: [
              { scaleY: 0.88, scaleX: 1.08, y: 2, duration: 0.12, ease: 'power2.out' },
              { scaleY: 1, scaleX: 1, y: 0, duration: 0.38, ease: 'elastic.out(1.3, 0.45)' },
            ],
            transformOrigin: 'center bottom',
          },
          '-=0.06'
        )

        // Clean pause then fade before next cycle
        .to([stems, leaves, fruits], { opacity: 0, duration: 0.35, delay: 0.45, ease: 'power1.out' });
    }, wrapRef);

    return () => ctx.revert();
  }, []);

  return (
    <div className="qc-header-terrace-slot" ref={wrapRef} aria-hidden="true">
      <svg
        viewBox="0 0 460 68"
        preserveAspectRatio="xMidYMid meet"
        className="qc-header-terrace-svg"
        fill="none"
      >
        <defs>
          <linearGradient id="vvSkyMist" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="10%" stopColor="#ECFDF5" stopOpacity="0.88" />
            <stop offset="90%" stopColor="#ECFDF5" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="vvPotGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#E9F5EC" />
            <stop offset="100%" stopColor="#BBF7D0" />
          </linearGradient>
          <linearGradient id="vvLeafGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#4ADE80" />
            <stop offset="60%" stopColor="#16A34A" />
            <stop offset="100%" stopColor="#14532D" />
          </linearGradient>
          <radialGradient id="vvTomatoGrad" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#FCA5A5" />
            <stop offset="45%" stopColor="#EF4444" />
            <stop offset="100%" stopColor="#991B1B" />
          </radialGradient>
          <radialGradient id="vvBrinjalGrad" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#D8B4FE" />
            <stop offset="50%" stopColor="#7E22CE" />
            <stop offset="100%" stopColor="#4C1D95" />
          </radialGradient>
          <linearGradient id="vvWickerGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FEF3C7" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
        </defs>

        {/* Seamless header floor blend */}
        <rect x="0" y="44" width="460" height="20" fill="url(#vvSkyMist)" />
        <path d="M16 62H444" stroke="#CBD5E1" strokeWidth="1.2" strokeLinecap="round" />

        {/* Rotating Morning Sun */}
        <g className="qc-seq-sun" style={{ transformOrigin: '430px 18px' }}>
          <circle cx="430" cy="18" r="4.5" fill="#FDE047" stroke="#0F291A" strokeWidth="1.2" />
          <path
            d="M430 10.5V12.2M430 23.8V25.5M422.5 18H424.2M435.8 18H437.5M424.7 12.7L425.9 13.9M434.1 22.1L435.3 23.3M435.3 12.7L434.1 13.9M425.9 22.1L424.7 23.3"
            stroke="#CA8A04"
            strokeWidth="1.1"
            strokeLinecap="round"
          />
        </g>

        {/* ZONE 1 (x=28..106): Tomato Vine Planter */}
        <g>
          <path d="M52 62V20" stroke="#65A30D" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M82 62V22" stroke="#65A30D" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M44 31H90" stroke="#84CC16" strokeWidth="1.2" strokeLinecap="round" />

          <path d="M36 51H98L94 62H40L36 51Z" fill="url(#vvPotGrad)" stroke="#0F291A" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M34 51H100" stroke="#0F291A" strokeWidth="1.6" strokeLinecap="round" />
          <ellipse className="qc-seq-seed" cx="67" cy="48" rx="1.8" ry="2.5" fill="#15803D" />

          <path className="qc-seq-stem" d="M67 51C65 42 71 35 66 25C65 22 67 20 70 19" stroke="#15803D" strokeWidth="2" strokeLinecap="round" />
          <path className="qc-seq-leaf" d="M66 39C57 37 52 33 54 29C58 29 63 34 66 39Z" fill="url(#vvLeafGrad)" stroke="#0F291A" strokeWidth="1.1" strokeLinejoin="round" />
          <path className="qc-seq-leaf" d="M67 31C76 29 81 25 79 22C75 22 70 26 67 31Z" fill="url(#vvLeafGrad)" stroke="#0F291A" strokeWidth="1.1" strokeLinejoin="round" />

          <circle className="qc-seq-bloom" cx="53" cy="43" r="2.6" fill="#FEF08A" stroke="#CA8A04" strokeWidth="1" />
          <circle className="qc-seq-bloom" cx="79" cy="40" r="2.8" fill="#FEF08A" stroke="#CA8A04" strokeWidth="1" />

          <g className="qc-seq-fruit">
            <ellipse cx="53" cy="45" rx="4.8" ry="4.4" fill="url(#vvTomatoGrad)" stroke="#0F291A" strokeWidth="1.2" />
            <path d="M50.5 41.5L53 43L55.5 41.5" stroke="#15803D" strokeWidth="1.1" strokeLinecap="round" />
          </g>
          <g className="qc-seq-fly-tomato">
            <ellipse cx="79" cy="41.5" rx="5.2" ry="4.7" fill="url(#vvTomatoGrad)" stroke="#0F291A" strokeWidth="1.2" />
            <path d="M76.5 37.8L79 39.2L81.5 37.8" stroke="#15803D" strokeWidth="1.1" strokeLinecap="round" />
          </g>
        </g>

        {/* ZONE 2 (x=136..244): Keerai & Mint Grow Bed */}
        <g>
          <rect x="136" y="52" width="108" height="10" rx="2.5" fill="url(#vvPotGrad)" stroke="#0F291A" strokeWidth="1.4" />
          <ellipse className="qc-seq-seed" cx="162" cy="49" rx="1.8" ry="2.5" fill="#15803D" />
          <ellipse className="qc-seq-seed" cx="194" cy="49" rx="1.8" ry="2.5" fill="#15803D" />
          <ellipse className="qc-seq-seed" cx="222" cy="49" rx="1.8" ry="2.5" fill="#15803D" />

          <path className="qc-seq-stem" d="M158 52V33" stroke="#15803D" strokeWidth="1.6" strokeLinecap="round" />
          <path className="qc-seq-leaf" d="M158 52C152 42 152 32 158 29C163 32 162 42 158 52Z" fill="url(#vvLeafGrad)" stroke="#0F291A" strokeWidth="1.1" />

          {/* Pickable Keerai Sprig */}
          <g className="qc-seq-fly-leaf">
            <path d="M192 52V28" stroke="#15803D" strokeWidth="1.7" strokeLinecap="round" />
            <path d="M192 43C184 40 181 35 184 32C188 32 191 37 192 43Z" fill="url(#vvLeafGrad)" stroke="#0F291A" strokeWidth="1.1" />
            <path d="M192 38C200 35 203 30 200 27C196 27 193 32 192 38Z" fill="url(#vvLeafGrad)" stroke="#0F291A" strokeWidth="1.1" />
          </g>

          <path className="qc-seq-stem" d="M222 52V32" stroke="#15803D" strokeWidth="1.6" strokeLinecap="round" />
          <path className="qc-seq-leaf" d="M222 52C217 42 219 32 226 29C231 34 227 44 222 52Z" fill="url(#vvLeafGrad)" stroke="#0F291A" strokeWidth="1.1" />
        </g>

        {/* ZONE 3 (x=276..342): Brinjal & Chilli Planter */}
        <g>
          <path d="M276 51H340L336 62H280L276 51Z" fill="url(#vvPotGrad)" stroke="#0F291A" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M274 51H342" stroke="#0F291A" strokeWidth="1.6" strokeLinecap="round" />
          <ellipse className="qc-seq-seed" cx="308" cy="48" rx="1.8" ry="2.5" fill="#15803D" />

          <path className="qc-seq-stem" d="M296 51V28" stroke="#15803D" strokeWidth="1.8" strokeLinecap="round" />
          <path className="qc-seq-leaf" d="M296 36C288 33 285 29 288 26C292 26 295 31 296 36Z" fill="url(#vvLeafGrad)" stroke="#0F291A" strokeWidth="1.1" />
          <g className="qc-seq-fruit">
            <path d="M299 39C299 37 306 37 306 39C307 44 305 49 302.5 49C300 49 298 44 299 39Z" fill="url(#vvBrinjalGrad)" stroke="#0F291A" strokeWidth="1.2" />
            <path d="M300 38.5L302.5 40.3L305 38.5" fill="#16A34A" stroke="#0F291A" strokeWidth="0.9" />
          </g>

          <path className="qc-seq-stem" d="M324 51V27" stroke="#15803D" strokeWidth="1.8" strokeLinecap="round" />
          <path className="qc-seq-leaf" d="M324 33C331 30 334 26 331 23C327 23 325 28 324 33Z" fill="url(#vvLeafGrad)" stroke="#0F291A" strokeWidth="1.1" />
          <g className="qc-seq-fruit">
            <path d="M326 35C331 36 333 43 329.5 47C327 44 326 40 326 35Z" fill="url(#vvTomatoGrad)" stroke="#0F291A" strokeWidth="1.2" strokeLinejoin="round" />
          </g>
        </g>

        {/* ZONE 4 (x=378..416): Dedicated Woven Harvest Basket (No Overlap) */}
        <g className="qc-seq-basket">
          <path d="M385 45C385 38 407 38 407 45" stroke="#0F291A" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M379 45H413L408 62H384L379 45Z" fill="url(#vvWickerGrad)" stroke="#0F291A" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M382 51H410M383 56H409M389 45L391 62M402 45L400 62" stroke="#92400E" strokeWidth="1" opacity="0.7" />
        </g>
      </svg>
    </div>
  );
}
