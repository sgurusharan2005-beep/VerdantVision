import gsap from 'gsap';

/**
 * Animates a minimal 2.5D comic heart sticker along a smooth arc
 * from the clicked product card heart button into the TopBar wishlist icon.
 */
export function flyToWishlist(sourceEl) {
  if (!sourceEl || typeof document === 'undefined') return;

  const targetEl = document.querySelector('[data-wishlist-target="true"]');
  if (!targetEl) return;

  const startRect = sourceEl.getBoundingClientRect();
  const targetRect = targetEl.getBoundingClientRect();
  if (startRect.width === 0 || targetRect.width === 0) return;

  const startX = startRect.left + startRect.width / 2;
  const startY = startRect.top + startRect.height / 2;
  const targetX = targetRect.left + targetRect.width / 2;
  const targetY = targetRect.top + targetRect.height / 2;

  const dx = targetX - startX;
  const dy = targetY - startY;

  const size = 34;
  const flyer = document.createElement('div');
  flyer.style.position = 'fixed';
  flyer.style.left = `${startX - size / 2}px`;
  flyer.style.top = `${startY - size / 2}px`;
  flyer.style.width = `${size}px`;
  flyer.style.height = `${size}px`;
  flyer.style.borderRadius = '10px';
  flyer.style.background = 'linear-gradient(135deg, #DCFCE7 0%, #BBF7D0 100%)';
  flyer.style.border = '2px solid #0F172A';
  flyer.style.boxShadow = '2.5px 2.5px 0px #0F172A, 0 4px 10px rgba(22, 163, 74, 0.28)';
  flyer.style.display = 'flex';
  flyer.style.alignItems = 'center';
  flyer.style.justifyContent = 'center';
  flyer.style.zIndex = '9999';
  flyer.style.pointerEvents = 'none';
  flyer.style.willChange = 'transform, opacity';

  flyer.innerHTML =
    '<svg width="19" height="19" viewBox="0 0 24 24" fill="none"><defs><linearGradient id="vvHeartGrad" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#16A34A"/><stop offset="48%" stop-color="#EF4444"/><stop offset="100%" stop-color="#DC2626"/></linearGradient></defs><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" fill="url(#vvHeartGrad)" stroke="#0F172A" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  document.body.appendChild(flyer);

  const tl = gsap.timeline({
    onComplete: () => {
      flyer.remove();

      gsap.fromTo(
        targetEl,
        { scale: 0.76, y: -3 },
        { scale: 1, y: 0, duration: 0.48, ease: 'elastic.out(1.3, 0.42)', clearProps: 'transform' }
      );

      const badge = targetEl.querySelector('.qc-wish-badge');
      if (badge) {
        gsap.fromTo(
          badge,
          { scale: 1.6 },
          { scale: 1, duration: 0.36, ease: 'back.out(2.2)', clearProps: 'transform' }
        );
      }

      const visionSticker = document.querySelector('.qc-brand-accent');
      if (visionSticker) {
        gsap.fromTo(
          visionSticker,
          { scale: 1.08 },
          { scale: 1, duration: 0.34, ease: 'elastic.out(1.1, 0.5)', clearProps: 'transform' }
        );
      }
    },
  });

  // 1. Snappy comic pop-up from card
  tl.fromTo(
    flyer,
    { scale: 0.65, rotation: 0, opacity: 1 },
    { scale: 1.24, y: -22, rotation: -12, duration: 0.16, ease: 'back.out(2.1)' }
  );

  // 2. Smooth arc flight into top header wishlist icon
  tl.to(
    flyer,
    {
      x: dx,
      duration: 0.5,
      ease: 'power2.inOut',
    },
    0.12
  );

  tl.to(
    flyer,
    {
      y: dy,
      scale: 0.36,
      rotation: 14,
      opacity: 0.3,
      duration: 0.5,
      ease: 'power2.in',
    },
    0.12
  );
}
