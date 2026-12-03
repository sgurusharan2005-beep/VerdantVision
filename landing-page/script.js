/* Links into the customer app. The live URL lives in ONE place: <meta name="vv-app-url"> in
   index.html (the hrefs also carry it, so links work even before/without JavaScript).
   Each button says what the visitor wants (data-app-link = buy | sell | support | install); the app
   reads ?intent= and opens the right screen, then removes it from the address bar. */
(() => {
  const configured = document.querySelector('meta[name="vv-app-url"]')?.content.trim();
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const base = configured || (local ? 'http://localhost:5173/' : '/app/');
  document.querySelectorAll('[data-app-link]').forEach((a) => {
    const url = new URL(base, location.href);
    url.searchParams.set('intent', a.dataset.appLink);
    a.href = url.toString();
  });
})();

(() => {
  // 1. Generate fast-line quick speed streaks inside the hero stage
  const speedLayer = document.getElementById('speed-lines');
  if (speedLayer) {
    const lineConfigs = [
      { top: '14%', width: 115, dur: '1.02s', delay: '0s', variant: 'thin' },
      { top: '22%', width: 170, dur: '0.84s', delay: '0.22s', variant: '' },
      { top: '31%', width: 95,  dur: '1.12s', delay: '0.58s', variant: 'gold' },
      { top: '40%', width: 205, dur: '0.78s', delay: '0.10s', variant: '' },
      { top: '49%', width: 140, dur: '0.94s', delay: '0.44s', variant: 'thin' },
      { top: '58%', width: 220, dur: '0.74s', delay: '0.70s', variant: '' },
      { top: '67%', width: 125, dur: '1.05s', delay: '0.30s', variant: 'gold' },
      { top: '76%', width: 160, dur: '0.88s', delay: '0.52s', variant: 'thin' },
      { top: '84%', width: 100, dur: '1.08s', delay: '0.16s', variant: '' },
    ];

    lineConfigs.forEach((cfg) => {
      const line = document.createElement('span');
      line.className = `speed-line ${cfg.variant}`.trim();
      line.style.top = cfg.top;
      line.style.width = `${cfg.width}px`;
      line.style.setProperty('--dur', cfg.dur);
      line.style.setProperty('--delay', cfg.delay);
      speedLayer.appendChild(line);
    });
  }

  // 2. Realistic Spring-Physics Shaking & Jostling for Cart Vegetables
  const heroStage = document.getElementById('hero-stage');
  const vegEls = Array.from(document.querySelectorAll('#cart-veggies .veg-png'));

  if (vegEls.length) {
    const bodies = vegEls.map((el, idx) => ({
      el,
      mass: parseFloat(el.dataset.mass || '1'),
      baseRot: parseFloat(el.dataset.rot || '0'),
      phase: idx * 1.17,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      ang: 0,
      va: 0,
    }));

    let isBoosted = false;
    let lastTime = performance.now();
    let bumpClock = 0;

    const joltVegetables = (strength = 1) => {
      bodies.forEach((b) => {
        const invMass = 1 / b.mass;
        b.vy -= (115 + Math.random() * 95) * invMass * strength;
        b.vx += (Math.random() - 0.5) * 65 * invMass * strength;
        b.va += (Math.random() - 0.5) * 180 * invMass * strength;
      });
    };

    if (heroStage) {
      let boostTimer = null;
      heroStage.addEventListener('mouseenter', () => {
        isBoosted = true;
        heroStage.classList.add('boost');
        joltVegetables(0.85);
      });
      heroStage.addEventListener('mouseleave', () => {
        isBoosted = false;
        heroStage.classList.remove('boost');
      });
      heroStage.addEventListener('click', () => {
        isBoosted = true;
        heroStage.classList.add('boost');
        joltVegetables(1.25);
        clearTimeout(boostTimer);
        boostTimer = setTimeout(() => {
          isBoosted = false;
          heroStage.classList.remove('boost');
        }, 1200);
      });
    }

    const tick = (now) => {
      const dt = Math.min(0.032, (now - lastTime) / 1000);
      lastTime = now;
      const t = now * 0.001;

      bumpClock += dt * (isBoosted ? 2.4 : 1.0);
      if (bumpClock > 1.15) {
        bumpClock = 0;
        bodies.forEach((b) => {
          const invMass = 1 / b.mass;
          b.vy -= (26 + Math.random() * 24) * invMass * (isBoosted ? 1.6 : 1);
          b.va += (Math.random() - 0.5) * 38 * invMass;
        });
      }

      const stiffnessY = 190;
      const stiffnessX = 140;
      const stiffnessA = 160;
      const damping = 10.5;

      bodies.forEach((b) => {
        const vibAmp = isBoosted ? 1.8 : 0.85;
        const roadFy = Math.sin(t * 24 + b.phase) * 28 * vibAmp;
        const roadFx = Math.cos(t * 17 + b.phase * 1.3) * 14 * vibAmp;

        const ay = (-stiffnessY * b.y - damping * b.vy + roadFy) / b.mass;
        const ax = (-stiffnessX * b.x - damping * b.vx + roadFx) / b.mass;
        const aa = (-stiffnessA * b.ang - damping * 0.9 * b.va) / b.mass;

        b.vy += ay * dt;
        b.vx += ax * dt;
        b.va += aa * dt;

        b.y += b.vy * dt;
        b.x += b.vx * dt;
        b.ang += b.va * dt;

        if (b.y > 5) {
          b.y = 5;
          b.vy = -b.vy * 0.32;
        }

        b.el.style.transform = `translate3d(${b.x.toFixed(2)}px, ${b.y.toFixed(2)}px, 0) rotate(${(b.baseRot + b.ang).toFixed(2)}deg)`;
      });

      requestAnimationFrame(tick);
    };

    requestAnimationFrame(tick);
  }

  // 3. Watery Liquid-Glass GSAP Animations across the entire landing page
  if (typeof window.gsap !== 'undefined') {
    const { gsap, ScrollTrigger } = window;
    if (ScrollTrigger) gsap.registerPlugin(ScrollTrigger);

    // Ambient watery morphing background orbs
    gsap.to('.orb-1', {
      x: -40,
      y: 32,
      scale: 1.08,
      borderRadius: '58% 42% 38% 62% / 44% 58% 42% 56%',
      duration: 7.5,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut',
    });
    gsap.to('.orb-2', {
      x: 45,
      y: -28,
      scale: 1.1,
      borderRadius: '38% 62% 54% 46% / 58% 38% 62% 42%',
      duration: 9,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut',
    });
    gsap.to('.orb-3', {
      x: -30,
      y: -36,
      scale: 1.06,
      borderRadius: '52% 48% 42% 58% / 40% 60% 48% 52%',
      duration: 8.2,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut',
    });

    // Ultra-fluid slimy liquid-glass animations on the outer Hero Box Card (.hero-stage)
    const heroSheen = document.querySelector('.hero-stage .liquid-sheen');
    if (heroSheen) {
      gsap.fromTo(
        heroSheen,
        { xPercent: -150, opacity: 0.4 },
        {
          xPercent: 420,
          opacity: 0.88,
          duration: 2.8,
          repeat: -1,
          repeatDelay: 1.2,
          ease: 'sine.inOut',
        }
      );
    }

    gsap.to('.stage-gel-blob.blob-a', {
      x: 42,
      y: 18,
      scaleX: 1.22,
      scaleY: 0.86,
      borderRadius: '60% 40% 44% 56% / 42% 58% 48% 52%',
      duration: 3.2,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut',
    });

    gsap.to('.stage-gel-blob.blob-b', {
      x: -38,
      y: -14,
      scaleX: 0.88,
      scaleY: 1.2,
      borderRadius: '38% 62% 56% 44% / 58% 42% 54% 46%',
      duration: 3.8,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut',
    });

    gsap.to('.stage-gel-wave', {
      xPercent: -8,
      scaleY: 1.28,
      duration: 2.2,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut',
    });

    // Slimy elastic squash-and-stretch wobble on the outer Hero Box Card on hover/tap
    if (heroStage) {
      const triggerSlimyCard = (intensity = 1) => {
        gsap.fromTo(
          heroStage,
          { scaleX: 1 + 0.024 * intensity, scaleY: 1 - 0.024 * intensity },
          {
            scaleX: 1,
            scaleY: 1,
            duration: 0.9,
            ease: 'elastic.out(1.3, 0.35)',
            clearProps: 'transform',
          }
        );
      };

      heroStage.addEventListener('mouseenter', () => triggerSlimyCard(0.75));
      heroStage.addEventListener('click', () => triggerSlimyCard(1.2));
    }

    // Hero entrance timeline (fluid, snappy, elastic settle)
    const heroTl = gsap.timeline({ defaults: { ease: 'power3.out' } });
    heroTl
      .from('.nav', { y: -18, opacity: 0, duration: 0.55 })
      .from('.hero-pill', { y: 14, opacity: 0, scale: 0.94, duration: 0.5 }, '-=0.35')
      .from('.hero-title', { y: 22, opacity: 0, duration: 0.65 }, '-=0.35')
      .from('.hero-sub', { y: 16, opacity: 0, duration: 0.55 }, '-=0.42')
      .from('.hero-ctas .btn', { y: 14, opacity: 0, scale: 0.95, stagger: 0.08, duration: 0.5, ease: 'back.out(1.4)' }, '-=0.38')
      .from('.hero-metrics > div', { y: 12, opacity: 0, stagger: 0.08, duration: 0.45 }, '-=0.35')
      .from('.hero-stage', { scale: 0.94, y: 18, opacity: 0, duration: 0.75, ease: 'elastic.out(1, 0.78)' }, '-=0.65');

    // ScrollTrigger liquid reveals for sections below
    if (ScrollTrigger) {
      gsap.from('.produce-chip', {
        y: 22,
        scale: 0.9,
        opacity: 0,
        duration: 0.6,
        stagger: { each: 0.055, from: 'start' },
        ease: 'back.out(1.45)',
        clearProps: 'transform',
        scrollTrigger: {
          trigger: '.produce-strip',
          start: 'top 84%',
          once: true,
        },
      });

      gsap.utils.toArray('.section-head.reveal').forEach((head) => {
        gsap.from(head, {
          y: 22,
          opacity: 0,
          duration: 0.65,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: head,
            start: 'top 85%',
            once: true,
          },
        });
      });

      gsap.from('.steps-grid .card', {
        y: 28,
        scale: 0.95,
        opacity: 0,
        duration: 0.7,
        stagger: 0.1,
        ease: 'elastic.out(1, 0.82)',
        clearProps: 'transform',
        scrollTrigger: {
          trigger: '.steps-grid',
          start: 'top 82%',
          once: true,
        },
      });

      gsap.from('.dual-grid .role-card', {
        y: 28,
        scale: 0.96,
        opacity: 0,
        duration: 0.72,
        stagger: 0.12,
        ease: 'power3.out',
        clearProps: 'transform',
        scrollTrigger: {
          trigger: '.dual-grid',
          start: 'top 82%',
          once: true,
        },
      });

      gsap.from('.cta-box', {
        y: 24,
        scale: 0.97,
        opacity: 0,
        duration: 0.7,
        ease: 'power3.out',
        clearProps: 'transform',
        scrollTrigger: {
          trigger: '.cta-box',
          start: 'top 85%',
          once: true,
        },
      });

      gsap.from('.hood-pill', {
        y: 12,
        scale: 0.9,
        opacity: 0,
        duration: 0.45,
        stagger: 0.045,
        ease: 'back.out(1.6)',
        clearProps: 'transform',
        scrollTrigger: {
          trigger: '.hoods',
          start: 'top 88%',
          once: true,
        },
      });
    }

    // Watery elastic hover micro-interactions on chips & cards
    document.querySelectorAll('.produce-chip').forEach((chip) => {
      chip.addEventListener('mouseenter', () => {
        gsap.to(chip, { y: -5, scale: 1.04, duration: 0.38, ease: 'elastic.out(1.2, 0.55)' });
      });
      chip.addEventListener('mouseleave', () => {
        gsap.to(chip, { y: 0, scale: 1, duration: 0.35, ease: 'power2.out' });
      });
    });

    document.querySelectorAll('.steps-grid .card, .dual-grid .role-card').forEach((card) => {
      card.addEventListener('mouseenter', () => {
        gsap.to(card, { y: -4, duration: 0.35, ease: 'power2.out' });
      });
      card.addEventListener('mouseleave', () => {
        gsap.to(card, { y: 0, duration: 0.35, ease: 'power2.out' });
      });
    });

    // 35mm Cinematic Terrace Vegetable Garden Drift in Footer (zero edge gap)
    gsap.to('.footer-terrace-img', {
      xPercent: -1.5,
      yPercent: -1.2,
      scale: 1.03,
      duration: 14,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut',
    });

    gsap.utils.toArray('.fveg').forEach((veg, idx) => {
      gsap.to(veg, {
        y: -7 - (idx % 3) * 3,
        rotation: idx % 2 === 0 ? 4.5 : -4.5,
        duration: 2.4 + (idx % 3) * 0.55,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
        delay: idx * 0.22,
      });
    });
  }
})();
