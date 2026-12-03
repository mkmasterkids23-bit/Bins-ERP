// Site Loader - Applies admin customizations to frontend pages
(function() {
  function safeUrl(raw, fallback = '#') {
    if (typeof raw !== 'string') return fallback;
    const trimmed = raw.trim();
    if (!trimmed) return fallback;
    if (
      trimmed.startsWith('#') ||
      trimmed.startsWith('/') ||
      /^(https?:|mailto:|tel:)/i.test(trimmed) ||
      !/^[a-z][a-z0-9+.-]*:/i.test(trimmed)
    ) {
      return trimmed;
    }
    return fallback;
  }

  function createSvgIcon(paths, attrs = {}) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    svg.setAttribute('width', String(attrs.width || 20));
    svg.setAttribute('height', String(attrs.height || 20));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', attrs.fill || 'none');
    svg.setAttribute('stroke', attrs.stroke || 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.innerHTML = paths;
    return svg;
  }

  const FEATURE_ICON_PATHS = {
    green: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    blue: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    purple: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" x2="8" y1="13" y2="13"/><line x1="16" x2="8" y1="17" y2="17"/>',
    orange: '<path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z"/>',
    pink: '<path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/>',
    teal: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/>',
  };

  function buildTestimonialCard(item, index) {
    const card = document.createElement('div');
    card.className = 'testimonial-card card-float reveal visible';

    const stars = document.createElement('div');
    stars.className = 'testimonial-stars';
    for (let s = 0; s < 5; s++) {
      stars.appendChild(
        createSvgIcon('<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>', {
          width: 16,
          height: 16,
          fill: 'currentColor',
          stroke: 'none',
        })
      );
    }

    const quote = document.createElement('p');
    quote.textContent = item.text || '';

    const author = document.createElement('div');
    author.className = 'testimonial-author';
    const avatar = document.createElement('img');
    avatar.src = `images/avatars/${(index % 9) + 1}.webp`;
    avatar.alt = item.name || 'Customer';

    const meta = document.createElement('div');
    const nameEl = document.createElement('div');
    nameEl.className = 'name';
    nameEl.textContent = item.name || '';
    const roleEl = document.createElement('div');
    roleEl.className = 'role';
    roleEl.textContent = item.role || '';
    meta.append(nameEl, roleEl);

    author.append(avatar, meta);
    card.append(stars, quote, author);
    return card;
  }

  function renderStatsContainer(container, stats, itemClass) {
    if (!container || !Array.isArray(stats) || !stats.length) return;
    container.innerHTML = '';
    stats.forEach((st) => {
      const box = document.createElement('div');
      box.className = itemClass;
      const num = document.createElement('div');
      num.className = 'number';
      num.textContent = st?.value || '';
      const lbl = document.createElement('div');
      lbl.className = 'label';
      lbl.textContent = st?.label || '';
      box.append(num, lbl);
      container.appendChild(box);
    });
  }

  async function loadSiteSettings() {
    try {
      const res = await fetch('/api/settings', { cache: 'no-store' });
      if (!res.ok) return;
      const s = await res.json();
      if (!s || typeof s !== 'object') return;

      // Logos
      if (s.headerLogo) document.querySelectorAll('.light-logo').forEach(img => { if (img.closest('.logo')) img.src = safeUrl(s.headerLogo, 'images/logo.png'); });
      if (s.headerDarkLogo) document.querySelectorAll('.dark-logo').forEach(img => { if (img.closest('.logo')) img.src = safeUrl(s.headerDarkLogo, 'images/dark-logo.png'); });
      if (s.heroLogo) { const h = document.querySelector('.hero-logo'); if (h) h.src = safeUrl(s.heroLogo, 'images/hero-logo.png'); }
      if (s.favicon) { const f = document.querySelector('link[rel="icon"]'); if (f) f.href = safeUrl(s.favicon, 'images/favicon.ico'); }

      // Nav
      if (Array.isArray(s.navItems) && s.navItems.length) {
        const navWrap = document.querySelector('.nav-links');
        if (navWrap) {
          const adminBtn = navWrap.querySelector('.admin-nav-btn');
          navWrap.querySelectorAll('a.nav-link').forEach(el => el.remove());
          s.navItems.forEach((item) => {
            const a = document.createElement('a');
            a.className = 'nav-link';
            a.textContent = item.label || '';
            a.href = safeUrl(item.href);
            if (adminBtn) navWrap.insertBefore(a, adminBtn);
            else navWrap.appendChild(a);
          });
        }
        document.querySelectorAll('.mobile-nav a:not(.btn):not(.logo)').forEach((l, i) => {
          if (s.navItems[i]) {
            l.textContent = s.navItems[i].label || '';
            l.href = safeUrl(s.navItems[i].href);
          }
        });
      }

      // Hero
      if (s.heroContent) {
        const h = s.heroContent;
        const badge = document.querySelector('.hero-glass-badge span:not(.hero-status-dot)'); if (badge && h.badge) badge.textContent = h.badge;
        const thin = document.querySelector('.hero-line-thin'); if (thin && h.titleThin) thin.textContent = h.titleThin;
        const bold = document.querySelector('.hero-line-bold'); if (bold && h.titleBold) bold.textContent = h.titleBold;
        const desc = document.querySelector('.hero-desc-text'); if (desc && h.subtitle) desc.textContent = h.subtitle;
        const cta = document.querySelector('.hero-btn-primary'); if (cta) { if (h.ctaText) cta.textContent = h.ctaText; if (h.ctaLink) cta.href = safeUrl(h.ctaLink, '#features'); }
        const ghost = document.querySelector('.hero-btn-ghost'); if (ghost) { if (h.ghostText) ghost.textContent = h.ghostText; if (h.ghostLink) ghost.href = safeUrl(h.ghostLink, '#pricing'); }
        const hdrCta = document.querySelector('.header-cta-btn'); if (hdrCta && h.ctaLink) hdrCta.href = safeUrl(h.ctaLink, '#features');
      }

      // Features section
      if (s.features) {
        const label = document.querySelector('#features .section-label'); if (label && s.features.label !== undefined) label.textContent = s.features.label;
        const title = document.querySelector('#features .section-title'); if (title && s.features.title !== undefined) title.textContent = s.features.title;
        if (Array.isArray(s.features.items) && s.features.items.length) {
          const grid = document.querySelector('#features .features-grid');
          if (grid) {
            const existingCards = Array.from(grid.querySelectorAll('.feature-card'));
            grid.innerHTML = '';
            s.features.items.forEach((item, i) => {
              const color = FEATURE_ICON_PATHS[item.color] ? item.color : 'green';
              const template = existingCards[i];
              const card = document.createElement('div');
              card.className = 'feature-card card-float animate-on-scroll reveal visible';
              const iconWrap = document.createElement('div');
              iconWrap.className = `feature-icon ${color}`;
              if (template?.querySelector('.feature-icon svg') && template.querySelector(`.feature-icon.${color}`)) {
                iconWrap.appendChild(template.querySelector('.feature-icon svg').cloneNode(true));
              } else {
                iconWrap.appendChild(createSvgIcon(FEATURE_ICON_PATHS[color]));
              }
              const h3 = document.createElement('h3');
              h3.textContent = item.title || '';
              const p = document.createElement('p');
              p.textContent = item.desc || '';
              card.append(iconWrap, h3, p);
              grid.appendChild(card);
            });
          }
        }
      }

      // Modules
      if (s.modules) {
        const label = document.querySelector('#modules .section-label'); if (label && s.modules.label !== undefined) label.textContent = s.modules.label;
        const title = document.querySelector('#modules .section-title'); if (title && s.modules.title !== undefined) title.textContent = s.modules.title;
        const desc = document.querySelector('#modules .section-desc'); if (desc && s.modules.desc !== undefined) desc.textContent = s.modules.desc;
        if (Array.isArray(s.modules.items) && s.modules.items.length) {
          const grid = document.querySelector('#modules .modules-grid');
          if (grid) {
            const existingCards = Array.from(grid.querySelectorAll('.module-card'));
            const fallbackIcons = [
              { bg: '#dcfce7', stroke: '#16a34a', path: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>' },
              { bg: '#dbeafe', stroke: '#2563eb', path: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>' },
              { bg: '#ede9fe', stroke: '#7c3aed', path: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>' },
              { bg: '#ffedd5', stroke: '#ea580c', path: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>' },
              { bg: '#fce7f3', stroke: '#db2777', path: '<path d="M2 20a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8l-7 4V8L7 12V8L2 12Z"/>' },
              { bg: '#ccfbf1', stroke: '#0d9488', path: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>' },
            ];
            grid.innerHTML = '';
            s.modules.items.forEach((item, i) => {
              const template = existingCards[i];
              const card = document.createElement('div');
              card.className = 'module-card card-float animate-on-scroll reveal visible';
              let iconWrap;
              if (template?.querySelector('.module-icon')) {
                iconWrap = template.querySelector('.module-icon').cloneNode(true);
              } else {
                const iconCfg = fallbackIcons[i % fallbackIcons.length];
                iconWrap = document.createElement('div');
                iconWrap.className = 'module-icon';
                iconWrap.style.background = iconCfg.bg;
                iconWrap.appendChild(createSvgIcon(iconCfg.path, { width: 28, height: 28, stroke: iconCfg.stroke }));
              }
              const content = document.createElement('div');
              const h3 = document.createElement('h3');
              h3.textContent = item.title || '';
              const p = document.createElement('p');
              p.textContent = item.desc || '';
              content.append(h3, p);
              card.append(iconWrap, content);
              grid.appendChild(card);
            });
          }
        }
      }

      // E-Invoicing
      if (s.eInvoicing) {
        const label = document.querySelector('#e-invoicing .section-label'); if (label && s.eInvoicing.label !== undefined) label.textContent = s.eInvoicing.label;
        const title = document.querySelector('#e-invoicing .section-title'); if (title && s.eInvoicing.title !== undefined) title.textContent = s.eInvoicing.title;
        const desc = document.querySelector('#e-invoicing .section-desc'); if (desc && s.eInvoicing.desc !== undefined) desc.textContent = s.eInvoicing.desc;
      }

      // Pricing
      if (s.pricing) {
        const label = document.querySelector('#pricing .section-label'); if (label && s.pricing.label !== undefined) label.textContent = s.pricing.label;
        const title = document.querySelector('#pricing .section-title'); if (title && s.pricing.title !== undefined) title.textContent = s.pricing.title;
        const desc = document.querySelector('#pricing .section-desc'); if (desc && s.pricing.desc !== undefined) desc.textContent = s.pricing.desc;
        if (Array.isArray(s.pricing.plans) && s.pricing.plans.length) {
          const grid = document.querySelector('#pricing .pricing-grid');
          if (grid) {
            grid.innerHTML = '';
            s.pricing.plans.forEach((plan) => {
              const card = document.createElement('div');
              card.className = `pricing-card${plan.featured ? ' featured' : ''} card-float animate-on-scroll reveal visible`;

              if (plan.badge) {
                const badge = document.createElement('div');
                badge.className = 'pricing-badge';
                badge.textContent = plan.badge;
                card.appendChild(badge);
              }

              const h3 = document.createElement('h3');
              h3.textContent = plan.title || '';
              const descP = document.createElement('p');
              descP.className = 'desc';
              descP.textContent = plan.desc || '';
              const priceDiv = document.createElement('div');
              priceDiv.className = 'price';
              priceDiv.textContent = plan.price || '';
              const periodP = document.createElement('p');
              periodP.className = 'price-period';
              periodP.textContent = plan.period || '';

              const btn = document.createElement('a');
              btn.className = 'btn btn-primary';
              btn.href = safeUrl(plan.btnLink);
              btn.textContent = plan.btnText || 'Get Started';

              const ul = document.createElement('ul');
              ul.className = 'pricing-features';
              (Array.isArray(plan.features) ? plan.features : []).forEach((feat) => {
                const li = document.createElement('li');
                li.appendChild(createSvgIcon('<polyline points="20 6 9 17 4 12"/>', { width: 16, height: 16 }));
                li.appendChild(document.createTextNode(' ' + feat));
                ul.appendChild(li);
              });

              card.append(h3, descP, priceDiv, periodP, btn, ul);
              grid.appendChild(card);
            });
          }
        }
      }

      // Testimonials
      if (s.testimonials) {
        const label = document.querySelector('#testimonials .section-label'); if (label && s.testimonials.label !== undefined) label.textContent = s.testimonials.label;
        const title = document.querySelector('#testimonials .section-title'); if (title && s.testimonials.title !== undefined) title.textContent = s.testimonials.title;
        const desc = document.querySelector('#testimonials .section-desc'); if (desc && s.testimonials.desc !== undefined) desc.textContent = s.testimonials.desc;
        if (Array.isArray(s.testimonials.items) && s.testimonials.items.length) {
          const track = document.querySelector('#testimonials .testimonials-track');
          if (track) {
            track.innerHTML = '';
            // Duplicate set to keep marquee seamless
            for (let pass = 0; pass < 2; pass++) {
              s.testimonials.items.forEach((item, i) => {
                track.appendChild(buildTestimonialCard(item, i));
              });
            }
          }
        }
      }

      // About
      if (s.aboutSection) {
        const label = document.querySelector('#about .section-label'); if (label && s.aboutSection.label !== undefined) label.textContent = s.aboutSection.label;
        const title = document.querySelector('#about .section-title'); if (title && s.aboutSection.title !== undefined) title.textContent = s.aboutSection.title;
        const desc = document.querySelector('#about .section-desc'); if (desc && s.aboutSection.desc !== undefined) desc.textContent = s.aboutSection.desc;
        renderStatsContainer(document.querySelector('#about .about-stats'), s.aboutSection.stats, 'about-stat');
      }

      // App
      if (s.appSection) {
        const label = document.querySelector('#app .section-label'); if (label && s.appSection.label !== undefined) label.textContent = s.appSection.label;
        const title = document.querySelector('#app h2'); if (title && s.appSection.title !== undefined) title.textContent = s.appSection.title;
        const desc = document.querySelector('#app .section-desc'); if (desc && s.appSection.desc !== undefined) desc.textContent = s.appSection.desc;
        if (Array.isArray(s.appSection.features) && s.appSection.features.length) {
          const list = document.querySelector('#app .app-features');
          if (list) {
            list.innerHTML = '';
            s.appSection.features.forEach((feat) => {
              const li = document.createElement('li');
              li.textContent = feat;
              list.appendChild(li);
            });
          }
        }
        renderStatsContainer(document.querySelector('#app .app-stats'), s.appSection.stats, 'app-stat');
      }

      // CTA
      if (s.ctaSection) {
        const title = document.querySelector('.cta-section h2'); if (title && s.ctaSection.title !== undefined) title.textContent = s.ctaSection.title;
        const desc = document.querySelector('.cta-section p'); if (desc && s.ctaSection.desc !== undefined) desc.textContent = s.ctaSection.desc;
      }

      // Footer
      if (s.footerText) {
        document.querySelectorAll('.footer-bottom span').forEach(sp => sp.textContent = s.footerText);
      }

      // Site title & description
      if (s.siteTitle) {
        const t = document.title;
        document.title = s.siteTitle + (t.includes(' - ') ? t.substring(t.indexOf(' - ')) : '');
      }
      if (s.siteDescription) {
        const metaDesc = document.querySelector('meta[name="description"]');
        if (metaDesc) metaDesc.setAttribute('content', s.siteDescription);
      }

      if (typeof window.refreshTiltCards === 'function') {
        window.refreshTiltCards();
      }
    } catch {}
  }
  loadSiteSettings();
})();
