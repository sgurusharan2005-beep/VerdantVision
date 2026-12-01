import gsap from 'gsap';

/**
 * Animates a cloned product image along a smooth parabolic arc
 * from the clicked product card into the floating BottomNav Cart icon.
 */
export function flyToCart(sourceEl) {
  if (!sourceEl || typeof document === 'undefined') return;

  const targetEl = document.querySelector('[data-cart-target="true"]');
  if (!targetEl) return;

  const imgEl = sourceEl.tagName === 'IMG' ? sourceEl : sourceEl.querySelector('img');
  if (!imgEl || !imgEl.src) return;

  const startRect = imgEl.getBoundingClientRect();
  const targetRect = targetEl.getBoundingClientRect();

  if (startRect.width === 0 || targetRect.width === 0) return;

  const size = Math.min(Math.max(startRect.width * 0.85, 48), 76);
  const startCenterX = startRect.left + startRect.width / 2;
  const startCenterY = startRect.top + startRect.height / 2;
  const targetCenterX = targetRect.left + targetRect.width / 2;
  const targetCenterY = targetRect.top + targetRect.height / 2;

  const dx = targetCenterX - startCenterX;
  const dy = targetCenterY - startCenterY;

  const flyer = document.createElement('div');
  flyer.style.position = 'fixed';
  flyer.style.left = `${startCenterX - size / 2}px`;
  flyer.style.top = `${startCenterY - size / 2}px`;
  flyer.style.width = `${size}px`;
  flyer.style.height = `${size}px`;
  flyer.style.zIndex = '9999';
  flyer.style.pointerEvents = 'none';
  flyer.style.willChange = 'transform, opacity';

  const cloneImg = document.createElement('img');
  cloneImg.src = imgEl.src;
  cloneImg.alt = '';
  cloneImg.style.width = '100%';
  cloneImg.style.height = '100%';
  cloneImg.style.objectFit = 'contain';
  cloneImg.style.filter = 'drop-shadow(0 8px 14px rgba(15, 23, 42, 0.25))';
  cloneImg.style.willChange = 'transform, opacity';

  flyer.appendChild(cloneImg);
  document.body.appendChild(flyer);

  // Peak slightly above start position for an authentic toss-into-cart arc
  const peakY = Math.min(-42, dy * 0.12 - 36);

  const tl = gsap.timeline({
    onComplete: () => {
      flyer.remove();
      gsap.fromTo(
        targetEl,
        { scale: 0.78, y: 4 },
        { scale: 1, y: 0, duration: 0.45, ease: 'elastic.out(1.25, 0.42)', clearProps: 'transform' }
      );
      const badge = targetEl.querySelector('.qc-dock-badge');
      if (badge) {
        gsap.fromTo(
          badge,
          { scale: 1.55 },
          { scale: 1, duration: 0.35, ease: 'back.out(2.2)', clearProps: 'transform' }
        );
      }
    },
  });

  // Smooth horizontal glide into the dock
  tl.to(
    flyer,
    {
      x: dx,
      duration: 0.56,
      ease: 'power2.inOut',
    },
    0
  );

  // Parabolic vertical lift and drop into the cart icon
  tl.to(
    flyer,
    {
      keyframes: [
        { y: peakY, duration: 0.18, ease: 'power2.out' },
        { y: dy, duration: 0.38, ease: 'power3.in' },
      ],
    },
    0
  );

  // Pop, spin gently, and shrink neatly as it enters the basket
  tl.fromTo(
    cloneImg,
    { scale: 0.9, rotation: 0, opacity: 1 },
    {
      keyframes: [
        { scale: 1.18, rotation: -10, opacity: 1, duration: 0.18, ease: 'power2.out' },
        { scale: 0.22, rotation: 16, opacity: 0.35, duration: 0.38, ease: 'power2.in' },
      ],
    },
    0
  );
}
