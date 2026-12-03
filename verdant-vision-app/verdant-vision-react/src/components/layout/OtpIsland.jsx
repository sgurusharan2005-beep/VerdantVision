import React, { useRef, useLayoutEffect, useEffect } from 'react';
import gsap from 'gsap';
import { useUI } from '../../context/UIContext';
import { haptic } from '../../utils/haptics';
import { AppLogoIcon, CrossIcon } from '../common/Icons';

export default function OtpIsland() {
  const { otpIsland, hideOtpIsland } = useUI();
  const pillRef = useRef(null);
  const sheenRef = useRef(null);
  const contentRef = useRef(null);

  useLayoutEffect(() => {
    if (!otpIsland || !pillRef.current) return;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline();
      tl.fromTo(
        pillRef.current,
        {
          y: -44,
          scaleX: 0.34,
          scaleY: 0.46,
          opacity: 0,
          borderRadius: '999px',
        },
        {
          y: 0,
          scaleX: 1,
          scaleY: 1,
          opacity: 1,
          borderRadius: '26px',
          duration: 0.72,
          ease: 'elastic.out(1.08, 0.56)',
          clearProps: 'transform',
        }
      );

      if (contentRef.current) {
        tl.fromTo(
          contentRef.current.children,
          { y: -6, opacity: 0 },
          { y: 0, opacity: 1, stagger: 0.04, duration: 0.28, ease: 'power2.out', clearProps: 'transform,opacity' },
          '-=0.45'
        );
      }

      if (sheenRef.current) {
        gsap.fromTo(
          sheenRef.current,
          { xPercent: -150, opacity: 0.35 },
          {
            xPercent: 380,
            opacity: 0.85,
            duration: 2.2,
            repeat: -1,
            repeatDelay: 1.2,
            ease: 'sine.inOut',
          }
        );
      }
    }, pillRef);

    return () => ctx.revert();
  }, [otpIsland?.key]);

  useEffect(() => {
    if (!otpIsland) return;
    const timer = setTimeout(() => {
      dismissWithAnimation();
    }, 15000);
    return () => clearTimeout(timer);
  }, [otpIsland?.key]);

  const dismissWithAnimation = (after) => {
    if (!pillRef.current) {
      hideOtpIsland();
      if (after) after();
      return;
    }
    gsap.to(pillRef.current, {
      y: -36,
      scaleX: 0.38,
      scaleY: 0.5,
      opacity: 0,
      duration: 0.28,
      ease: 'power2.in',
      onComplete: () => {
        hideOtpIsland();
        if (after) after();
      },
    });
  };

  if (!otpIsland) return null;

  const handleTapFill = () => {
    haptic('pop');
    const fillFn = otpIsland.onFill;
    dismissWithAnimation(() => {
      if (typeof fillFn === 'function') fillFn(otpIsland.code);
    });
  };

  return (
    <div className="vv-otp-island-wrap" role="status" aria-live="polite">
      <div className="vv-otp-island" ref={pillRef}>
        <span className="vv-otp-island-sheen" ref={sheenRef} aria-hidden="true" />
        <div className="vv-otp-island-inner" ref={contentRef}>
          <span className="vv-otp-badge">
            <AppLogoIcon size={18} />
          </span>

          <div className="vv-otp-meta">
            <span className="vv-otp-label">DEMO OTP • +91 {otpIsland.mobile}</span>
            <strong className="vv-otp-code">{otpIsland.code}</strong>
          </div>

          <button
            type="button"
            className="vv-otp-fill-btn"
            onClick={handleTapFill}
          >
            Tap to Fill
          </button>

          <button
            type="button"
            className="vv-otp-close-btn"
            onClick={() => {
              haptic('tap');
              dismissWithAnimation();
            }}
            aria-label="Dismiss OTP"
          >
            <CrossIcon size={12} color="#CBD5E1" />
          </button>
        </div>
      </div>
    </div>
  );
}
