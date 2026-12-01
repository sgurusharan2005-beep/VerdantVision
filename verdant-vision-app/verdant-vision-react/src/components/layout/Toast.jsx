import React, { useRef, useLayoutEffect } from 'react';
import gsap from 'gsap';
import { useUI } from '../../context/UIContext';
import { AlertCircleIcon, CheckCircleIcon, InfoIcon } from '../common/Icons';

function DynamicIslandPill({ toast, onDismiss }) {
  const pillRef = useRef(null);

  useLayoutEffect(() => {
    if (!pillRef.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        pillRef.current,
        { y: -32, scaleX: 0.76, scaleY: 0.88, opacity: 0 },
        {
          y: 0,
          scaleX: 1,
          scaleY: 1,
          opacity: 1,
          duration: 0.48,
          ease: 'elastic.out(1.1, 0.62)',
          clearProps: 'transform,opacity',
        }
      );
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
