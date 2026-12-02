import React, { useRef, useLayoutEffect } from 'react';
import gsap from 'gsap';
import { useUI } from '../../context/UIContext';
import { AlertCircleIcon, CheckCircleIcon, InfoIcon } from '../common/Icons';

function DynamicIslandPill({ toast, onDismiss }) {
  const pillRef = useRef(null);
  const contentRef = useRef(null);
  const sheenRef = useRef(null);

  useLayoutEffect(() => {
    const pill = pillRef.current;
    if (!pill) return;

    const ctx = gsap.context(() => {
      const visionEl = document.querySelector('.qc-brand-accent');
      const pillRect = pill.getBoundingClientRect();

      let startDx = 0;
      let startDy = -26;
      if (visionEl && pillRect.width > 0) {
        const vRect = visionEl.getBoundingClientRect();
        startDx = vRect.left + vRect.width / 2 - (pillRect.left + pillRect.width / 2);
        startDy = vRect.top + vRect.height / 2 - (pillRect.top + pillRect.height / 2);

        gsap.fromTo(
          visionEl,
          { scale: 0.9 },
          { scale: 1, duration: 0.42, ease: 'elastic.out(1.2, 0.5)', clearProps: 'transform' }
        );
      }

      const tl = gsap.timeline();

      // Liquid droplet detaches from VISION sticker and flows into full Dynamic Island pill
      tl.fromTo(
        pill,
        {
          x: startDx,
          y: startDy,
          scaleX: 0.24,
          scaleY: 0.55,
          opacity: 0.6,
          filter: 'blur(3px)',
        },
        {
          keyframes: [
            {
              x: startDx * 0.25,
              y: 3,
              scaleX: 1.12,
              scaleY: 0.86,
              opacity: 1,
              filter: 'blur(0px)',
              duration: 0.26,
              ease: 'power2.out',
            },
            {
              x: 0,
              y: 0,
              scaleX: 1,
              scaleY: 1,
              duration: 0.56,
              ease: 'elastic.out(1.15, 0.52)',
            },
          ],
          clearProps: 'transform,opacity,filter',
        }
      );

      if (contentRef.current) {
        tl.fromTo(
          contentRef.current,
          { opacity: 0, scale: 0.9 },
          { opacity: 1, scale: 1, duration: 0.24, ease: 'power2.out', clearProps: 'transform,opacity' },
          0.14
        );
      }

      if (sheenRef.current) {
        tl.fromTo(
          sheenRef.current,
          { xPercent: -130, opacity: 0.75 },
          { xPercent: 220, opacity: 0, duration: 0.75, ease: 'sine.inOut' },
          0.18
        );
      }
    }, pillRef);

    return () => ctx.revert();
  }, [toast.id]);

  const type = toast.type || 'info';
  const iconColor = type === 'error' ? '#DC2626' : '#15803D';

  return (
    <div
      ref={pillRef}
      className={`qc-island-pill ${type}`}
      onClick={() => onDismiss(toast.id)}
      role="alert"
    >
      <span className="qc-island-sheen" ref={sheenRef} aria-hidden="true" />
      <span className="qc-island-content" ref={contentRef}>
        <span className="qc-island-ic">
          {type === 'error' ? (
            <AlertCircleIcon size={15} color={iconColor} />
          ) : type === 'success' ? (
            <CheckCircleIcon size={15} color={iconColor} />
          ) : (
            <InfoIcon size={15} color={iconColor} />
          )}
        </span>
        <span className="qc-island-text">{toast.text}</span>
      </span>
    </div>
  );
}

export default function Toast() {
  const { toasts, dismissToast } = useUI();

  if (!toasts.length) return null;

  return (
    <div className="qc-island-root">
      {toasts.map((t) => (
        <DynamicIslandPill key={t.id} toast={t} onDismiss={dismissToast} />
      ))}
    </div>
  );
}
