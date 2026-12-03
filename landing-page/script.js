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

    // Map cart physics bodies by data-veg so returning vegetables physically plop & bounce in the basket
    const bodyByVeg = {};
    bodies.forEach((b) => {
      const k = b.el.getAttribute('data-veg');
      if (k) bodyByVeg[k] = b;
    });
    window.__vvCartBodyByVeg = bodyByVeg;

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

        // Basket floor constraint so veggies stay grounded on the basket bottom
        if (b.y > 2) {
          b.y = 2;
          b.vy = -b.vy * 0.28;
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

    // ScrollTrigger: Real PNG Vegetables Fly Out of Hero Cart & Land in Category Icons
    if (ScrollTrigger) {
      const flightLayer = document.createElement('div');
      flightLayer.className = 'flight-layer';
      flightLayer.setAttribute('aria-hidden', 'true');
      document.body.appendChild(flightLayer);

      const pairs = [];
      document.querySelectorAll('.produce-chip[data-veg]').forEach((chip, idx) => {
        const key = chip.getAttribute('data-veg');
        const srcEl = document.querySelector(`#cart-veggies .veg-png[data-veg="${key}"]`);
        const dstImg = chip.querySelector('img');
        if (!srcEl || !dstImg) return;

        const flyer = document.createElement('img');
        flyer.src = srcEl.getAttribute('src');
        flyer.alt = '';
        flyer.className = 'flight-veg';
        flightLayer.appendChild(flyer);

        dstImg.style.opacity = '0';
        pairs.push({
          key,
          idx,
          srcEl,
          dstImg,
          flyer,
          landed: false,
          baseRot: parseFloat(srcEl.dataset.rot || '0'),
        });
      });

      const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
      let scrollP = 0;
      let committedOut = false;

      ScrollTrigger.create({
        trigger: '.hero',
        start: 'top top',
        endTrigger: '#harvest',
        end: 'top 52%',
        onUpdate: (self) => {
          scrollP = self.progress;
          if (scrollP > 0.26) committedOut = true;
          else if (scrollP < 0.14) committedOut = false;
        },
      });

      // Independent spring-physics state per vegetable for fluid momentum both ways
      pairs.forEach((item) => {
        item.t = 0;
        item.vt = 0;
        item.stiffness = 44 - item.idx * 1.6;
        item.damping = 11.4;
        item.inCart = true;
      });

      gsap.ticker.add((_, deltaMs) => {
        const dt = Math.min(0.032, deltaMs / 1000);
        const targetT = committedOut ? 1 : 0;
        const bodyMap = window.__vvCartBodyByVeg || {};

        pairs.forEach((item) => {
          const accel = (targetT - item.t) * item.stiffness - item.vt * item.damping;
          item.vt += accel * dt;
          item.t += item.vt * dt;

          const clamped = Math.max(0, Math.min(1.04, item.t));

          // Arrived back inside the cart basket -> physically plop & bounce in the cart
          if (clamped <= 0.012 && targetT === 0) {
            item.srcEl.style.opacity = '1';
            item.dstImg.style.opacity = '0';
            item.flyer.style.opacity = '0';
            item.landed = false;

            if (!item.inCart) {
              item.inCart = true;
              item.t = 0;
              item.vt = 0;
              const body = bodyMap[item.key];
              if (body) {
                const invMass = 1 / body.mass;
                body.y = -12;
                body.vy = 130 * invMass;
                body.va += (item.idx % 2 === 0 ? 1 : -1) * 90 * invMass;
              }
              const rig = document.getElementById('cart-rig');
              if (rig) {
                gsap.fromTo(
                  rig,
                  { y: 3 },
                  { y: 0, duration: 0.35, ease: 'elastic.out(1.2, 0.5)', overwrite: 'auto' }
                );
              }
            }
            return;
          }

          // Arrived at the category chip -> elastic settle
          if (clamped >= 0.992 && Math.abs(item.vt) < 0.04 && targetT === 1) {
            item.srcEl.style.opacity = '0';
            item.flyer.style.opacity = '0';
            item.dstImg.style.opacity = '1';
            item.inCart = false;
            if (!item.landed) {
              item.landed = true;
              gsap.fromTo(
                item.dstImg,
                { scale: 1.22, y: -5 },
                { scale: 1, y: 0, duration: 0.5, ease: 'elastic.out(1.25, 0.48)', clearProps: 'transform' }
              );
            }
            return;
          }

          // Mid-flight (either launching out or arcing back into the cart)
          item.inCart = false;
          item.landed = false;
          item.srcEl.style.opacity = '0';
          item.dstImg.style.opacity = '0';

          const sRect = item.srcEl.getBoundingClientRect();
          const dRect = item.dstImg.getBoundingClientRect();

          const sx = sRect.left + sRect.width / 2;
          const sy = sRect.top + sRect.height / 2;
          const dx = dRect.left + dRect.width / 2;
          const dy = dRect.top + dRect.height / 2;

          const p = Math.max(0, Math.min(1, easeOutCubic(Math.min(1, clamped))));
          const arcLift = -Math.sin(p * Math.PI) * (76 + (item.idx % 3) * 20);
          const cx = sx + (dx - sx) * clamped;
          const cy = sy + (dy - sy) * clamped + arcLift;

          const w = sRect.width + (dRect.width - sRect.width) * p;
          const h = sRect.height + (dRect.height - sRect.height) * p;
          const rot = item.baseRot * (1 - p) + Math.sin(p * Math.PI) * (item.idx % 2 === 0 ? 22 : -22);

          item.flyer.style.width = `${w}px`;
          item.flyer.style.height = `${h}px`;
          item.flyer.style.opacity = '1';
          item.flyer.style.transform = `translate3d(${(cx - w / 2).toFixed(1)}px, ${(cy - h / 2).toFixed(1)}px, 0) rotate(${rot.toFixed(1)}deg)`;
        });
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

    // Ultra GSAP Heavy Liquid-Glass Footer Formation + Choreographed Stagger
    const footerEl = document.getElementById('footer');
    const footerCard = document.getElementById('footer-card');
    const footerSheen = document.querySelector('.footer-liquid-sheen');
    const footerCaustic = document.querySelector('.footer-heavy-caustic');

    if (footerEl && footerCard) {
      if (ScrollTrigger) {
        const footerTl = gsap.timeline({
          scrollTrigger: {
            trigger: footerEl,
            start: 'top 86%',
            once: true,
          },
        });

        // 1. Card coalesces like heavy liquid glass
        footerTl
          .fromTo(
            footerCard,
            {
              y: 54,
              rotateX: 14,
              scaleX: 0.88,
              scaleY: 1.12,
              borderRadius: '84px 84px 34px 34px',
              opacity: 0,
              filter: 'blur(10px)',
            },
            {
              y: 0,
              rotateX: 0,
              scaleX: 1,
              scaleY: 1,
              borderRadius: '28px',
              opacity: 1,
              filter: 'blur(0px)',
              duration: 1.15,
              ease: 'elastic.out(1, 0.68)',
              clearProps: 'filter',
            }
          )
          // 2. Brand + Store buttons pop in
          .from(
            '.footer-brand-col > *',
            {
              y: 18,
              opacity: 0,
              scale: 0.95,
              stagger: 0.08,
              duration: 0.55,
              ease: 'back.out(1.4)',
              clearProps: 'transform',
            },
            '-=0.78'
          )
          // 3. Columns & links ripple in sequentially
          .from(
            '.footer-col h4',
            {
              y: 14,
              opacity: 0,
              stagger: 0.07,
              duration: 0.45,
              ease: 'power3.out',
            },
            '-=0.62'
          )
          .from(
            '.footer-col li',
            {
              y: 12,
              x: -6,
              opacity: 0,
              stagger: 0.035,
              duration: 0.42,
              ease: 'power2.out',
            },
            '-=0.52'
          )
          // 4. Bottom copyright bar settles
          .from(
            '.footer-bottom',
            {
              y: 12,
              opacity: 0,
              duration: 0.45,
              ease: 'power2.out',
            },
            '-=0.35'
          );
      }

      // Continuous gliding liquid-glass sheen & breathing caustic inside card
      if (footerSheen) {
        gsap.fromTo(
          footerSheen,
          { xPercent: -160, opacity: 0.35 },
          {
            xPercent: 450,
            opacity: 0.85,
            duration: 3.4,
            repeat: -1,
            repeatDelay: 1.8,
            ease: 'sine.inOut',
          }
        );
      }

      if (footerCaustic) {
        gsap.to(footerCaustic, {
          scale: 1.08,
          opacity: 0.85,
          duration: 4.2,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        });
      }

      // Elastic hover pop on Google Play & App Store buttons
      document.querySelectorAll('.store-btn').forEach((btn) => {
        btn.addEventListener('mouseenter', () => {
          gsap.to(btn, { y: -3, scale: 1.03, duration: 0.35, ease: 'elastic.out(1.2, 0.55)' });
        });
        btn.addEventListener('mouseleave', () => {
          gsap.to(btn, { y: 0, scale: 1, duration: 0.3, ease: 'power2.out' });
        });
      });

      // Minimal 3D mouse-move tilt on the heavy liquid-glass footer card
      const tiltX = gsap.quickTo(footerCard, 'rotateX', { duration: 0.55, ease: 'power3.out' });
      const tiltY = gsap.quickTo(footerCard, 'rotateY', { duration: 0.55, ease: 'power3.out' });

      footerEl.addEventListener('mousemove', (e) => {
        const rect = footerEl.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        const ny = (e.clientY - rect.top) / rect.height - 0.5;
        tiltX(-ny * 4.5);
        tiltY(nx * 5.5);
      });

      footerEl.addEventListener('mouseleave', () => {
        tiltX(0);
        tiltY(0);
      });
    }
  }
})();
