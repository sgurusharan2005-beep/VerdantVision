import React from 'react';
import { useUI } from '../../context/UIContext';
import { AlertCircleIcon, CheckCircleIcon, InfoIcon } from '../common/Icons';

export default function Toast() {
  const { toasts, dismissToast } = useUI();

  if (!toasts.length) return null;

  return (
    <div className="toast-root">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`toast ${t.type || 'info'}`}
          onClick={() => dismissToast(t.id)}
          role="alert"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center' }}>
            {t.type === 'error' ? (
              <AlertCircleIcon size={16} color="#FFFFFF" />
            ) : t.type === 'success' ? (
              <CheckCircleIcon size={16} color="#FFFFFF" />
            ) : (
              <InfoIcon size={16} color="#FFFFFF" />
            )}
          </span>
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  );
}
