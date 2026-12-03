// Theme toggle
const themeToggle = () => {
  if (document.body.classList.contains('landing-home')) return;
  const html = document.documentElement;
  const current = html.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';
  html.setAttribute('data-theme', next);
  localStorage.setItem('theme', next);
};

// Initialize theme
const initTheme = () => {
  const saved = localStorage.getItem('theme');
  const isDarkOnlyLanding = document.body.classList.contains('landing-home');
  document.documentElement.setAttribute('data-theme', !isDarkOnlyLanding && saved === 'light' ? 'light' : 'dark');
};

// Mobile nav
const toggleMobileNav = () => {
  const mobileNav = document.getElementById('mobileNav');
  if (mobileNav) mobileNav.classList.toggle('open');
};

// Mobile submenu toggle
const toggleMobileSub = (btn) => {
  const submenu = btn.nextElementSibling;
  const isOpen = submenu.classList.contains('open');

  // Close all other submenus
  document.querySelectorAll('.mobile-submenu.open').forEach(s => {
    if (s !== submenu) {
      s.classList.remove('open');
      s.previousElementSibling.classList.remove('active');
    }
  });

  submenu.classList.toggle('open');
  btn.classList.toggle('active');
};

// Scroll Reveal Observer
const initScrollReveal = () => {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
      }
    });
  }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });

  document.querySelectorAll('.reveal, .reveal-left, .reveal-right, .reveal-scale').forEach(el => {
    observer.observe(el);
  });
};

// Keep old animate-on-scroll for backwards compat
const initScrollAnimations = () => {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
      }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -50px 0px' });

  document.querySelectorAll('.animate-on-scroll').forEach(el => observer.observe(el));
};

// Pricing tabs
const initPricingTabs = () => {
  document.querySelectorAll('.pricing-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.pricing-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
    });
  });
};

// Smooth scroll for anchor links
const initSmoothScroll = () => {
  document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function(e) {
      e.preventDefault();
      const target = document.querySelector(this.getAttribute('href'));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        toggleMobileNav();
      }
    });
  });
};

// Header scroll effect
const initHeaderScroll = () => {
  const header = document.querySelector('.header');
  if (!header) return;
  window.addEventListener('scroll', () => {
    if (window.scrollY > 10) {
      header.style.boxShadow = '0 1px 3px rgba(0,0,0,0.1)';
    } else {
      header.style.boxShadow = 'none';
    }
  });
};

// Counter animation
const animateCounters = () => {
  const counters = document.querySelectorAll('.counter');
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const target = parseInt(entry.target.getAttribute('data-target'));
        const suffix = entry.target.getAttribute('data-suffix') || '';
        let current = 0;
        const increment = target / 50;
        const timer = setInterval(() => {
          current += increment;
          if (current >= target) {
            current = target;
            clearInterval(timer);
          }
          entry.target.textContent = Math.floor(current) + suffix;
        }, 30);
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.5 });

  counters.forEach(counter => observer.observe(counter));
};

// Docs sidebar toggle
const initDocsSidebar = () => {
  document.querySelectorAll('.sidebar-item.has-sub > .sidebar-link').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const parent = link.parentElement;
      parent.classList.toggle('expanded');
    });
  });
};

const initLandingReveals = () => {
  const elements = document.querySelectorAll(
    '.animate-on-scroll, .reveal, .reveal-left, .reveal-right, .reveal-scale, .logos-section, .footer'
  );

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    elements.forEach(element => element.classList.add('visible'));
    return;
  }

  document.documentElement.classList.add('motion-ready');
  const observer = new IntersectionObserver((entries, currentObserver) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        currentObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -48px 0px' });

  elements.forEach(element => observer.observe(element));
};

// Global Floating Particles - removed

// Scroll Progress Indicator
const initScrollProgress = () => {
  const bar = document.createElement('div');
  bar.className = 'scroll-progress';
  document.body.prepend(bar);

  window.addEventListener('scroll', () => {
    const scrollTop = document.documentElement.scrollTop || document.body.scrollTop;
    const scrollHeight = document.documentElement.scrollHeight - document.documentElement.clientHeight;
    const progress = (scrollTop / scrollHeight) * 100;
    bar.style.width = progress + '%';
  });
};

// Ripple Effect on Buttons
const initRipple = () => {
  document.querySelectorAll('.btn, .btn-primary, .btn-outline').forEach(btn => {
    btn.classList.add('ripple');
  });
};

// Section Transition Observer
const initSectionTransitions = () => {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
      }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -50px 0px' });

  document.querySelectorAll('.section-left, .section-right, .section-scale, .section-zoom').forEach(el => {
    observer.observe(el);
  });
};

// Hero Kinetic Grid Animation - subtle Bins ERP green (#C8E614)
const initHeroKineticGrid = () => {
  const hero = document.querySelector('.hero-boxes');
  if (!hero) return;

  const canvas = document.createElement('canvas');
  canvas.className = 'hero-kinetic-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  hero.prepend(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const CELL_SIZE = 55;
  const INFLUENCE_RADIUS = 260;
  const MAX_WARP = 22;
  const DOT_SPACING = 28;
  const LERP_SPEED = 0.08;

  // Lighter, refined #C8E614 green shade (200, 230, 20) on dark hero grid
  const LINE_BASE = { r: 255, g: 255, b: 255, a: 0.065 };
  const LINE_ACTIVE = { r: 200, g: 230, b: 20, a: 0.42 };
  const NODE_BASE = { r: 255, g: 255, b: 255, a: 0.14 };
  const NODE_ACTIVE = { r: 200, g: 230, b: 20, a: 0.72 };
  const GLOW_RGB = '200,230,20';
  const NODE_BASE_RADIUS = 1.6;
  const NODE_ACTIVE_RADIUS = 2.9;

  const mouse = { x: -9999, y: -9999 };
  const targetMouse = { x: -9999, y: -9999 };
  const size = { w: 0, h: 0 };
  let rafId = 0;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const lerpN = (a, b, t) => a + (b - a) * t;
  const lerpColor = (base, active, t) => {
    const r = Math.round(lerpN(base.r, active.r, t));
    const g = Math.round(lerpN(base.g, active.g, t));
    const b = Math.round(lerpN(base.b, active.b, t));
    const a = lerpN(base.a, active.a, t);
    return `rgba(${r},${g},${b},${a.toFixed(3)})`;
  };

  const updateSize = () => {
    const rect = hero.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    size.w = Math.max(1, rect.width);
    size.h = Math.max(1, rect.height);
    canvas.width = Math.round(size.w * dpr);
    canvas.height = Math.round(size.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const getWarpedPoint = (gx, gy, col, row, cols, rows) => {
    const edgeMargin = 1.5;
    const colPin = Math.min(col / edgeMargin, (cols - 1 - col) / edgeMargin, 1);
    const rowPin = Math.min(row / edgeMargin, (rows - 1 - row) / edgeMargin, 1);
    const pinFactor = colPin * colPin * rowPin * rowPin;

    const dx = gx - mouse.x;
    const dy = gy - mouse.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const proximity = Math.max(0, 1 - dist / INFLUENCE_RADIUS) * pinFactor;

    if (dist < INFLUENCE_RADIUS && dist > 0 && pinFactor > 0) {
      const t = dist / INFLUENCE_RADIUS;
      const eased = t < 0.01 ? 0 : (1 - t) * (1 - t) * Math.min(1, dist / 60);
      const warpAmt = eased * MAX_WARP * pinFactor;
      const angle = Math.atan2(dy, dx);
      return {
        pt: {
          x: gx - Math.cos(angle) * warpAmt,
          y: gy - Math.sin(angle) * warpAmt,
        },
        proximity,
      };
    }

    return { pt: { x: gx, y: gy }, proximity };
  };

  const draw = () => {
    const W = size.w;
    const H = size.h;
    if (!W || !H) return;

    mouse.x += (targetMouse.x - mouse.x) * LERP_SPEED;
    mouse.y += (targetMouse.y - mouse.y) * LERP_SPEED;

    ctx.clearRect(0, 0, W, H);

    // Subtle background dot texture
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let x = DOT_SPACING / 2; x < W; x += DOT_SPACING) {
      for (let y = DOT_SPACING / 2; y < H; y += DOT_SPACING) {
        ctx.beginPath();
        ctx.arc(x, y, 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const cols = Math.max(2, Math.ceil(W / CELL_SIZE)) + 1;
    const rows = Math.max(2, Math.ceil(H / CELL_SIZE)) + 1;
    const cellW = W / (cols - 1);
    const cellH = H / (rows - 1);

    const pts = [];
    const prox = [];

    for (let row = 0; row < rows; row++) {
      pts[row] = [];
      prox[row] = [];
      for (let col = 0; col < cols; col++) {
        const res = getWarpedPoint(col * cellW, row * cellH, col, row, cols, rows);
        pts[row][col] = res.pt;
        prox[row][col] = res.proximity;
      }
    }

    const drawSeg = (p1, p2, pr1, pr2) => {
      const avg = (pr1 + pr2) / 2;
      const t = avg * avg * (3 - 2 * avg);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.strokeStyle = lerpColor(LINE_BASE, LINE_ACTIVE, t);
      ctx.lineWidth = lerpN(0.75, 1.35, t);
      ctx.stroke();
    };

    ctx.lineCap = 'butt';
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols - 1; col++) {
        drawSeg(pts[row][col], pts[row][col + 1], prox[row][col], prox[row][col + 1]);
      }
    }
    for (let col = 0; col < cols; col++) {
      for (let row = 0; row < rows - 1; row++) {
        drawSeg(pts[row][col], pts[row + 1][col], prox[row][col], prox[row + 1][col]);
      }
    }

    // Nodes
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const p = pts[row][col];
        const pr = prox[row][col];
        const t = pr * pr * (3 - 2 * pr);
        const radius = lerpN(NODE_BASE_RADIUS, NODE_ACTIVE_RADIUS, t);
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fillStyle = lerpColor(NODE_BASE, NODE_ACTIVE, t);
        ctx.fill();
      }
    }

    // Subtle green cursor glow
    if (mouse.x > -1000 && mouse.y > -1000) {
      const grad = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, INFLUENCE_RADIUS * 0.8);
      grad.addColorStop(0, `rgba(${GLOW_RGB},0.09)`);
      grad.addColorStop(1, `rgba(${GLOW_RGB},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(mouse.x, mouse.y, INFLUENCE_RADIUS * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }

  };

  updateSize();

  if (reducedMotion) {
    draw();
    return;
  }

  hero.addEventListener('mousemove', (e) => {
    const rect = hero.getBoundingClientRect();
    targetMouse.x = e.clientX - rect.left;
    targetMouse.y = e.clientY - rect.top;
  });

  hero.addEventListener('mouseleave', () => {
    targetMouse.x = -9999;
    targetMouse.y = -9999;
  });

  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(updateSize).observe(hero);
  } else {
    window.addEventListener('resize', updateSize);
  }

  const loop = () => {
    draw();
    rafId = requestAnimationFrame(loop);
  };
  rafId = requestAnimationFrame(loop);

  window.addEventListener('beforeunload', () => cancelAnimationFrame(rafId));
};

// Magnetic Button Effect
const initMagneticButtons = () => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.querySelectorAll('.btn-primary, .hero-btn-primary').forEach(btn => {
    btn.addEventListener('mousemove', (e) => {
      const rect = btn.getBoundingClientRect();
      const x = e.clientX - rect.left - rect.width / 2;
      const y = e.clientY - rect.top - rect.height / 2;
      btn.style.transform = `translate(${x * 0.12}px, ${y * 0.12}px)`;
    });

    btn.addEventListener('mouseleave', () => {
      btn.style.transform = '';
    });
  });
};

// Optimized 3D Tilt + Inner Glare Spotlight on All Cards
const initTiltCards = () => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const MAX_TILT = 11;
  const HOVER_SCALE = 1.045;
  const TOUCH_HOLD_MS = 400;
  const CARD_SELECTOR = [
    '.card-float',
    '.feature-card',
    '.module-card',
    '.pricing-card',
    '.testimonial-card',
    '.industry-card',
    '.client-logo-card',
    '.post-card',
    '.docs-card',
    '.about-stat',
    '.app-stat',
  ].join(', ');

  document.querySelectorAll(CARD_SELECTOR).forEach(card => {
    if (card.dataset.tiltReady === 'true') return;
    card.dataset.tiltReady = 'true';
    card.classList.add('tilt-card-active');

    const sheen = document.createElement('span');
    sheen.className = 'tilt-card-sheen';
    sheen.setAttribute('aria-hidden', 'true');

    const glare = document.createElement('span');
    glare.className = 'tilt-card-glare';
    glare.setAttribute('aria-hidden', 'true');

    card.appendChild(sheen);
    card.appendChild(glare);

    let rafId = null;
    let touchHideTimeout = null;
    let curGx = 50;
    let curGy = 50;
    let targetGx = 50;
    let targetGy = 50;

    const applyVars = (px, py, rotX, rotY, scale) => {
      card.style.setProperty('--pointer-x', `${px}%`);
      card.style.setProperty('--pointer-y', `${py}%`);
      card.style.setProperty('--glare-x', `${curGx.toFixed(2)}%`);
      card.style.setProperty('--glare-y', `${curGy.toFixed(2)}%`);
      card.style.setProperty('--rotate-x', `${rotX.toFixed(2)}deg`);
      card.style.setProperty('--rotate-y', `${rotY.toFixed(2)}deg`);
      card.style.setProperty('--card-scale', `${scale}`);
    };

    const updateFromPoint = (clientX, clientY) => {
      const rect = card.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const px = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
      const py = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
      targetGx = px;
      targetGy = py;
      curGx += (targetGx - curGx) * 0.45;
      curGy += (targetGy - curGy) * 0.45;

      const rotY = ((px - 50) / 50) * MAX_TILT;
      const rotX = ((py - 50) / 50) * -MAX_TILT;

      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        card.classList.add('is-tilting');
        applyVars(px, py, rotX, rotY, HOVER_SCALE);
      });
    };

    const resetTilt = () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        card.style.setProperty('--rotate-x', '0deg');
        card.style.setProperty('--rotate-y', '0deg');
        card.style.setProperty('--card-scale', '1');
        card.classList.remove('is-tilting');
      });
    };

    card.addEventListener('mousemove', (e) => {
      updateFromPoint(e.clientX, e.clientY);
    });

    card.addEventListener('mouseleave', () => {
      resetTilt();
    });

    card.addEventListener('touchstart', (e) => {
      const touch = e.touches[0];
      if (!touch) return;
      if (touchHideTimeout !== null) {
        clearTimeout(touchHideTimeout);
        touchHideTimeout = null;
      }
      updateFromPoint(touch.clientX, touch.clientY);
      card.classList.add('is-touch-active');
    }, { passive: true });

    card.addEventListener('touchmove', (e) => {
      const touch = e.touches[0];
      if (!touch) return;
      updateFromPoint(touch.clientX, touch.clientY);
    }, { passive: true });

    const handleTouchEnd = () => {
      resetTilt();
      touchHideTimeout = setTimeout(() => {
        card.classList.remove('is-touch-active');
        touchHideTimeout = null;
      }, TOUCH_HOLD_MS);
    };

    card.addEventListener('touchend', handleTouchEnd, { passive: true });
    card.addEventListener('touchcancel', handleTouchEnd, { passive: true });
  });
};

window.refreshTiltCards = initTiltCards;

// Smooth Counter Animation with Easing
const animateCountersSmooth = () => {
  const counters = document.querySelectorAll('.counter');
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const target = parseInt(entry.target.getAttribute('data-target'));
        const suffix = entry.target.getAttribute('data-suffix') || '';
        const duration = 2000;
        const start = performance.now();

        const easeOutQuart = (t) => 1 - Math.pow(1 - t, 4);

        const animate = (currentTime) => {
          const elapsed = currentTime - start;
          const progress = Math.min(elapsed / duration, 1);
          const easedProgress = easeOutQuart(progress);
          const current = Math.floor(easedProgress * target);

          entry.target.textContent = current + suffix;

          if (progress < 1) {
            requestAnimationFrame(animate);
          } else {
            entry.target.textContent = target + suffix;
          }
        };

        requestAnimationFrame(animate);
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.5 });

  counters.forEach(counter => observer.observe(counter));
};

// Stagger children reveal
const initStaggerReveal = () => {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const children = entry.target.querySelectorAll('.reveal');
        children.forEach((child, i) => {
          setTimeout(() => {
            child.classList.add('visible');
          }, i * 80);
        });
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1 });

  document.querySelectorAll('.stagger-children').forEach(el => observer.observe(el));
};

// Init
document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initHeroKineticGrid();
  initLandingReveals();
  initPricingTabs();
  initSmoothScroll();
  initHeaderScroll();
  animateCountersSmooth();
  initDocsSidebar();
  initScrollProgress();
  initRipple();
  initMagneticButtons();
  initTiltCards();
  initParallax();
  initTypingEffect();
  initSmoothReveal();
  initProgressBars();
  initImageLazyLoad();
});

// Parallax Scrolling Effect
const initParallax = () => {
  const parallaxElements = document.querySelectorAll('.parallax-section');
  
  window.addEventListener('scroll', () => {
    const scrolled = window.pageYOffset;
    
    parallaxElements.forEach(el => {
      const rect = el.getBoundingClientRect();
      const speed = el.dataset.speed || 0.3;
      const yPos = -(scrolled * speed);
      el.style.transform = `translateY(${yPos}px)`;
    });
  });
};

// Typing Effect for Hero
const initTypingEffect = () => {
  const typingElements = document.querySelectorAll('.typing-effect');
  
  typingElements.forEach(el => {
    const text = el.textContent;
    el.textContent = '';
    el.style.opacity = '1';
    
    let i = 0;
    const type = () => {
      if (i < text.length) {
        el.textContent += text.charAt(i);
        i++;
        setTimeout(type, 80);
      }
    };
    
    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        type();
        observer.disconnect();
      }
    });
    
    observer.observe(el);
  });
};

// Smooth Reveal on Scroll
const initSmoothReveal = () => {
  const elements = document.querySelectorAll('.reveal-blur, .scale-in, .slide-up, .card-entrance, .glow-scroll, .section-fade');
  
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
      }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -50px 0px' });
  
  elements.forEach(el => observer.observe(el));
};

// Progress Bars Animation
const initProgressBars = () => {
  const bars = document.querySelectorAll('.progress-bar-fill');
  
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('animate');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.5 });
  
  bars.forEach(bar => observer.observe(bar));
};

// Image Lazy Load with Smooth Fade
const initImageLazyLoad = () => {
  const images = document.querySelectorAll('img[data-src]');
  
  const imageObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const img = entry.target;
        img.src = img.dataset.src;
        img.onload = () => img.classList.add('loaded');
        imageObserver.unobserve(img);
      }
    });
  });
  
  images.forEach(img => imageObserver.observe(img));
};

// Cursor follower removed
