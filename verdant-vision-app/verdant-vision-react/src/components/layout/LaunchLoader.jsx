import React, { useRef, useLayoutEffect } from 'react';
import gsap from 'gsap';
import { AppLogoIcon } from '../common/Icons';

/**
 * Fast, snappy website launch preloader matching the Verdant Vision retro-minimal green vibe.
 * Fills a crisp outlined progress bar with GSAP, then slides smoothly away into the live app.
 */
export default function LaunchLoader({ onDone }) {
  const overlayRef = useRef(null);
  const badgeRef = useRef(null);
  const titleRef = useRef(null);
  const barFillRef = useRef(null);
  const pctRef = useRef(null);
  const stageRef = useRef(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useLayoutEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay) return;

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (onDoneRef.current) onDoneRef.current();
    };

    const safetyTimer = setTimeout(finish, 2600);

    const ctx = gsap.context(() => {
      const counter = { p: 0 };
      const tl = gsap.timeline({
        onComplete: finish,
      });

      // 1. Snappy emblem + brand wordmark entrance
      tl.fromTo(
        badgeRef.current,
        { scale: 0.72, y: 12, opacity: 0 },
        { scale: 1, y: 0, opacity: 1, duration: 0.32, ease: 'back.out(1.9)' }
      )
        .fromTo(
          titleRef.current,
          { y: 10, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.28, ease: 'power2.out' },
          '-=0.16'
        )
        // 2. Fast crisp progress bar sweep + synced 0% -> 100% counter
        .fromTo(
          barFillRef.current,
          { scaleX: 0 },
          { scaleX: 1, duration: 0.85, ease: 'power2.inOut' },
          '-=0.12'
        )
        .to(
          counter,
          {
            p: 100,
            duration: 0.85,
            ease: 'power2.inOut',
            onUpdate: () => {
              if (pctRef.current) {
                pctRef.current.textContent = `${Math.round(counter.p)}%`;
              }
            },
          },
          '<'
        )
        // 3. Smooth launch curtain exit
        .to(stageRef.current, {
          y: -16,
          scale: 0.96,
          opacity: 0,
          duration: 0.22,
          ease: 'power2.in',
        })
        .to(
          overlay,
          {
            yPercent: -100,
            duration: 0.42,
            ease: 'power3.inOut',
          },
          '-=0.06'
        );
    }, overlayRef);

    return () => {
      clearTimeout(safetyTimer);
      ctx.revert();
    };
  }, []);

  return (
    <div className="qc-launch-overlay" ref={overlayRef} aria-label="Loading Verdant Vision">
      <div className="qc-launch-stage" ref={stageRef}>
        <div className="qc-launch-badge" ref={badgeRef}>
          <AppLogoIcon size={44} />
        </div>

        <div className="qc-launch-brand" ref={titleRef}>
          <span className="qc-launch-word">VERDANT</span>
          <span className="qc-launch-sticker">VISION</span>
        </div>

        <div className="qc-launch-bar-wrap">
          <div className="qc-launch-track">
            <div className="qc-launch-fill" ref={barFillRef} />
          </div>
          <div className="qc-launch-meta">
            <span>FRESH TERRACE HARVEST</span>
            <span className="qc-launch-pct" ref={pctRef}>0%</span>
          </div>
        </div>
      </div>
    </div>
  );
}
