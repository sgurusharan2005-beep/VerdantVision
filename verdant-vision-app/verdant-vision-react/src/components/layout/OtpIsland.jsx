import React, { useRef, useLayoutEffect, useEffect } from 'react';
import gsap from 'gsap';
import { useUI } from '../../context/UIContext';
import { haptic } from '../../utils/haptics';
import { AppLogoIcon, CrossIcon } from '../common/Icons';

export default function OtpIsland() {
  const { otpIsland, hideOtpIsland } = useUI();
  const pillRef = useRef(null);
  const innerRef = useRef(null);

  useLayoutEffect(() => {
    if (!otpIsland || !pillRef.current) return;

    const pill = pillRef.current;
    const inner = innerRef.current;

    const ctx = gsap.context(() => {
      const digits = pill.querySelectorAll('.vv-otp-digit');
      const rest = pill.querySelectorAll('.vv-otp-fade');

      if (inner) gsap.set(inner, { opacity: 0 });
      gsap.set(digits, { y: 10, scale: 0.7, opacity: 0 });
      gsap.set(rest, { opacity: 0, y: 4 });

      const tl = gsap.timeline();

      // 1. Teardrop stretches & detaches from the top bar
      tl.fromTo(
        pill,
        {
          y: -34,
          width: 34,
          height: 38,
          scaleX: 0.78,
          scaleY: 1.32,
          borderRadius: '50% 50% 48% 48% / 36% 36% 64% 64%',
          opacity: 0,
        },
        {
          y: 2,
          width: 38,
          height: 40,
          scaleX: 0.86,
          scaleY: 1.24,
          opacity: 1,
          duration: 0.22,
          ease: 'power2.in',
        }
      )
        // 2. Droplet lands & squashes on impact
        .to(pill, {
          y: 6,
          scaleX: 1.24,
          scaleY: 0.76,
          borderRadius: '28px',
          duration: 0.1,
          ease: 'power2.out',
        })
        // 3. Droplet spreads horizontally to form the OTP card
        .to(pill, {
          y: 0,
          width: '100%',
          height: 'auto',
          scaleX: 1,
          scaleY: 1,
          borderRadius: '18px',
          duration: 0.56,
          ease: 'elastic.out(0.95, 0.66)',
          clearProps: 'width,height,transform',
        })
        // 4. Content & OTP digits form inside the settled droplet
        .to(
          inner,
          {
            opacity: 1,
            duration: 0.16,
            ease: 'power1.out',
          },
          '-=0.38'
        )
        .to(
          rest,
          {
            opacity: 1,
            y: 0,
            duration: 0.22,
            stagger: 0.03,
            ease: 'power2.out',
            clearProps: 'transform,opacity',
          },
          '-=0.32'
        )
        .to(
          digits,
          {
            y: 0,
            scale: 1,
            opacity: 1,
            duration: 0.34,
            stagger: 0.055,
            ease: 'back.out(2.1)',
            clearProps: 'transform,opacity',
          },
          '-=0.28'
        );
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
    const pill = pillRef.current;
    const inner = innerRef.current;
    if (!pill) {
      hideOtpIsland();
      if (after) after();
      return;
    }

    const tl = gsap.timeline({
      onComplete: () => {
        hideOtpIsland();
        if (after) after();
      },
    });

    if (inner) {
      tl.to(inner, { opacity: 0, duration: 0.12, ease: 'power1.in' });
    }
    tl.to(
      pill,
      {
        width: 40,
        height: 40,
        borderRadius: '50%',
        y: -36,
        scaleY: 1.25,
        opacity: 0,
        duration: 0.26,
        ease: 'power2.in',
      },
      '-=0.04'
    );
  };

  if (!otpIsland) return null;

  const digits = String(otpIsland.code || '').split('');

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
        <div className="vv-otp-island-inner" ref={innerRef}>
          <span className="vv-otp-badge vv-otp-fade">
            <AppLogoIcon size={18} />
          </span>

          <div className="vv-otp-meta">
            <span className="vv-otp-label vv-otp-fade">OTP • +91 {otpIsland.mobile}</span>
            <div className="vv-otp-digits" aria-label={`OTP ${otpIsland.code}`}>
              {digits.map((d, i) => (
                <span key={i} className="vv-otp-digit">
                  {d}
                </span>
              ))}
            </div>
          </div>

          <button
            type="button"
            className="vv-otp-fill-btn vv-otp-fade"
            onClick={handleTapFill}
          >
            Fill OTP
          </button>

          <button
            type="button"
            className="vv-otp-close-btn vv-otp-fade"
            onClick={() => {
              haptic('tap');
              dismissWithAnimation();
            }}
            aria-label="Dismiss OTP"
          >
            <CrossIcon size={12} color="#475569" />
          </button>
        </div>
      </div>
    </div>
  );
}
