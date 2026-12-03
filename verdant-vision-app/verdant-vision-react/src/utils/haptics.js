/**
 * Adaptive Haptic Feedback Engine for Verdant Vision
 * - Premium phones (linear actuators / flagship hardware): ultra-crisp 6-12ms micro-pulses.
 * - Normal phones (standard ERM motors): tuned 16-32ms pulses so they register cleanly.
 * - iOS 17.4+ Safari / PWA: native hidden <input type="checkbox" switch> Taptic fallback.
 * - Persists user preference in localStorage ('vv_haptics_enabled').
 */

const STORAGE_KEY = 'vv_haptics_enabled';

let cachedSwitchEl = null;

export function isHapticsEnabled() {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function setHapticsEnabled(enabled) {
  try {
    localStorage.setItem(STORAGE_KEY, enabled ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent('vv:haptics-changed', { detail: enabled }));
  } catch {
    /* ignore storage errors */
  }
  if (enabled) {
    haptic('success');
  }
}

export function getHapticTier() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'none';
  const hasTouch = (navigator.maxTouchPoints || 0) > 0 || 'ontouchstart' in window;
  if (!hasTouch) return 'none';

  const ua = navigator.userAgent || '';
  const isIOS = /iP(hone|ad|od)/i.test(ua);
  if (isIOS && typeof navigator.vibrate !== 'function') {
    return 'ios-switch';
  }

  if (typeof navigator.vibrate === 'function') {
    const cores = navigator.hardwareConcurrency || 4;
    const mem = navigator.deviceMemory || 4;
    return cores >= 6 || mem >= 6 ? 'premium' : 'standard';
  }

  return 'none';
}

const PATTERNS = {
  premium: {
    selection: 6,
    tap: 8,
    pop: [10, 22, 6],
    liquid: [8, 20, 12],
    success: [8, 28, 14],
    warning: [14, 30, 14],
    error: [16, 26, 16, 26, 22],
  },
  standard: {
    selection: 16,
    tap: 20,
    pop: [20, 28, 16],
    liquid: [18, 26, 24],
    success: [18, 36, 28],
    warning: [26, 40, 26],
    error: [28, 34, 28, 34, 36],
  },
};

function triggerIOSSwitchHaptic() {
  try {
    if (!cachedSwitchEl) {
      const label = document.createElement('label');
      label.setAttribute('aria-hidden', 'true');
      label.style.cssText =
        'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.setAttribute('switch', '');
      label.appendChild(input);
      document.body.appendChild(label);
      cachedSwitchEl = label;
    }
    cachedSwitchEl.click();
  } catch {
    /* ignore unsupported iOS versions */
  }
}

export function haptic(type = 'tap') {
  if (!isHapticsEnabled()) return;

  try {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
  } catch {
    /* ignore */
  }

  const tier = getHapticTier();
  if (tier === 'none') return;

  if (tier === 'ios-switch') {
    triggerIOSSwitchHaptic();
    return;
  }

  const pattern = (PATTERNS[tier] || PATTERNS.standard)[type] || PATTERNS[tier].tap;
  try {
    navigator.vibrate(pattern);
  } catch {
    /* ignore blocked vibrate calls */
  }
}
