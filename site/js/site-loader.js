// Site Loader - Applies database-backed admin customizations to frontend pages
(function() {
  function escHtml(str) {
    const d = document.createElement('div');
    d.textContent = str == null ? '' : String(str);
    return d.innerHTML;
  }

  function resolveHref(href) {
    const val = String(href || '#').trim() || '#';
    const path = window.location.pathname || '/';
    const isHome = path === '/' || path.endsWith('/index.html');
    if (!isHome && val.startsWith('#') && val.length > 1) {
      return 'index.html' + val;
    }
    return val;
  }

  const FEATURE_ICONS = {
    green: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
    blue: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
    purple: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" x2="8" y1="13" y2="13"/><line x1="16" x2="8" y1="17" y2="17"/></svg>',
    orange: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z"/></svg>',
    pink: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/></svg>',
    teal: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/></svg>',
  };

  const MODULE_THEMES = [
    { bg: '#dcfce7', stroke: '#16a34a', svg: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>' },
    { bg: '#dbeafe', stroke: '#2563eb', svg: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>' },
    { bg: '#ede9fe', stroke: '#7c3aed', svg: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>' },
    { bg: '#ffedd5', stroke: '#ea580c', svg: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>' },
    { bg: '#fce7f3', stroke: '#db2777', svg: '<path d="M2 20a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8l-7 4V8L7 12V8L2 12Z"/>' },
    { bg: '#ccfbf1', stroke: '#0d9488', svg: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>' },
  ];

  const STAR_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';

  async function loadSiteSettings() {
    try {
      const res = await fetch('/api/settings', { cache: 'no-store' });
      if (!res.ok) return;
      const s = await res.json();

      // Logos & Favicon
      if (s.headerLogo) {
        document.querySelectorAll('.light-logo').forEach(img => { img.src = s.headerLogo; });
      }
      if (s.headerDarkLogo) {
        document.querySelectorAll('.dark-logo').forEach(img => { img.src = s.headerDarkLogo; });
      }
      if (s.heroLogo) {
        const h = document.querySelector('.hero-logo');
        if (h) h.src = s.heroLogo;
      }
      if (s.favicon) {
        const f = document.querySelector('link[rel="icon"]');
        if (f) f.href = s.favicon;
      }

      // Navigation
      if (Array.isArray(s.navItems)) {
        const nav = document.querySelector('.nav-links');
        if (nav) {
          const adminBtn = nav.querySelector('.admin-nav-btn');
          const usesNavLinkClass = !!nav.querySelector('a.nav-link') || document.body.classList.contains('landing-home');
          nav.querySelectorAll('a').forEach(a => a.remove());
          const frag = document.createDocumentFragment();
          const currentPath = window.location.pathname.split('/').pop() || 'index.html';
          s.navItems.forEach(item => {
            const a = document.createElement('a');
            const resolved = resolveHref(item.href);
            a.href = resolved;
            a.textContent = item.label || '';
            if (usesNavLinkClass) a.className = 'nav-link';
            if (resolved === currentPath) {
              a.classList.add('active');
              if (!usesNavLinkClass) a.style.fontWeight = '700';
            }
            frag.appendChild(a);
          });
          if (adminBtn) {
            nav.insertBefore(frag, adminBtn);
          } else {
            nav.appendChild(frag);
          }
        }

        const mobileNav = document.querySelector('.mobile-nav');
        if (mobileNav) {
          const existingLinks = Array.from(mobileNav.querySelectorAll('a:not(.btn):not(.logo)'));
          if (existingLinks.length) {
            const insertAnchor = existingLinks[0];
            const parent = insertAnchor.parentNode;
            existingLinks.forEach(el => {
              if (el !== insertAnchor) el.remove();
            });
            s.navItems.forEach(item => {
              const a = document.createElement('a');
              a.href = resolveHref(item.href);
              a.textContent = item.label || '';
              parent.insertBefore(a, insertAnchor);
            });
            insertAnchor.remove();
          }
        }
      }

      // Hero
      if (s.heroContent) {
        const h = s.heroContent;
        const badge = document.querySelector('.hero-glass-badge span:last-child');
        if (badge && h.badge !== undefined) badge.textContent = h.badge;
        const thin = document.querySelector('.hero-line-thin');
        if (thin && h.titleThin !== undefined) thin.textContent = h.titleThin;
        const bold = document.querySelector('.hero-line-bold');
        if (bold && h.titleBold !== undefined) bold.textContent = h.titleBold;
        const desc = document.querySelector('.hero-desc-text');
        if (desc && h.subtitle !== undefined) desc.textContent = h.subtitle;
        const cta = document.querySelector('.hero-btn-primary');
        if (cta) {
          if (h.ctaText) cta.innerHTML = escHtml(h.ctaText) + ' <span aria-hidden="true">→</span>';
          if (h.ctaLink) cta.href = h.ctaLink;
        }
        const ghost = document.querySelector('.hero-btn-ghost');
        if (ghost) {
          if (h.ghostText) ghost.innerHTML = escHtml(h.ghostText) + ' <span aria-hidden="true">↗</span>';
          if (h.ghostLink) ghost.href = h.ghostLink;
        }
        const hdrCta = document.querySelector('.header-cta-btn');
        if (hdrCta) {
          const hdrText = hdrCta.querySelector('.header-cta-text');
          if (hdrText && h.ctaText) hdrText.textContent = h.ctaText;
          if (h.ctaLink) hdrCta.href = h.ctaLink;
        }
      }

      // Features section
      if (s.features) {
        const label = document.querySelector('#features .section-label');
        if (label && s.features.label !== undefined) label.textContent = s.features.label;
        const title = document.querySelector('#features .section-title');
        if (title && s.features.title !== undefined) title.textContent = s.features.title;
        const grid = document.querySelector('#features .features-grid');
        if (grid && Array.isArray(s.features.items)) {
          grid.innerHTML = s.features.items.map(item => {
            const color = FEATURE_ICONS[item.color] ? item.color : 'green';
            return `
              <div class="feature-card card-float animate-on-scroll reveal visible">
                <div class="feature-icon ${escHtml(color)}">
                  ${FEATURE_ICONS[color]}
                </div>
                <h3>${escHtml(item.title)}</h3>
                <p>${escHtml(item.desc)}</p>
              </div>
            `;
          }).join('');
        }
      }

      // E-Invoicing
      if (s.eInvoicing) {
        const label = document.querySelector('#e-invoicing .section-label');
        if (label && s.eInvoicing.label !== undefined) label.textContent = s.eInvoicing.label;
        const title = document.querySelector('#e-invoicing .section-title');
        if (title && s.eInvoicing.title !== undefined) title.textContent = s.eInvoicing.title;
        const desc = document.querySelector('#e-invoicing .section-desc');
        if (desc && s.eInvoicing.desc !== undefined) desc.textContent = s.eInvoicing.desc;
      }

      // Modules
      if (s.modules) {
        const label = document.querySelector('#modules .section-label');
        if (label && s.modules.label !== undefined) label.textContent = s.modules.label;
        const title = document.querySelector('#modules .section-title');
        if (title && s.modules.title !== undefined) title.textContent = s.modules.title;
        const desc = document.querySelector('#modules .section-desc');
        if (desc && s.modules.desc !== undefined) desc.textContent = s.modules.desc;
        const grid = document.querySelector('#modules .modules-grid');
        if (grid && Array.isArray(s.modules.items)) {
          grid.innerHTML = s.modules.items.map((item, idx) => {
            const theme = MODULE_THEMES[idx % MODULE_THEMES.length];
            return `
              <div class="module-card card-float animate-on-scroll reveal visible">
                <div class="module-icon" style="background:${theme.bg};">
                  <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="${theme.stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${theme.svg}</svg>
                </div>
                <div>
                  <h3>${escHtml(item.title)}</h3>
                  <p>${escHtml(item.desc)}</p>
                </div>
              </div>
            `;
          }).join('');
        }
      }

      // App section
      if (s.appSection) {
        const label = document.querySelector('#app .section-label');
        if (label && s.appSection.label !== undefined) label.textContent = s.appSection.label;
        const title = document.querySelector('#app h2');
        if (title && s.appSection.title !== undefined) title.textContent = s.appSection.title;
        const desc = document.querySelector('#app .section-desc');
        if (desc && s.appSection.desc !== undefined) desc.textContent = s.appSection.desc;
        const featList = document.querySelector('#app .app-features');
        if (featList && Array.isArray(s.appSection.features)) {
          featList.innerHTML = s.appSection.features.map(f => `<li>${escHtml(f)}</li>`).join('');
        }
        const statsEl = document.querySelector('#app .app-stats');
        if (statsEl && Array.isArray(s.appSection.stats)) {
          statsEl.innerHTML = s.appSection.stats.map(st => `
            <div class="app-stat">
              <div class="number">${escHtml(st.value)}</div>
              <div class="label">${escHtml(st.label)}</div>
            </div>
          `).join('');
        }
      }

      // About section
      if (s.aboutSection) {
        const label = document.querySelector('#about .section-label');
        if (label && s.aboutSection.label !== undefined) label.textContent = s.aboutSection.label;
        const title = document.querySelector('#about .section-title');
        if (title && s.aboutSection.title !== undefined) title.textContent = s.aboutSection.title;
        const desc = document.querySelector('#about .section-desc');
        if (desc && s.aboutSection.desc !== undefined) desc.textContent = s.aboutSection.desc;
        const statsEl = document.querySelector('#about .about-stats');
        if (statsEl && Array.isArray(s.aboutSection.stats)) {
          statsEl.innerHTML = s.aboutSection.stats.map(st => `
            <div class="about-stat">
              <div class="number">${escHtml(st.value)}</div>
              <div class="label">${escHtml(st.label)}</div>
            </div>
          `).join('');
        }
      }

      // Pricing
      if (s.pricing) {
        const label = document.querySelector('#pricing .section-label');
        if (label && s.pricing.label !== undefined) label.textContent = s.pricing.label;
        const title = document.querySelector('#pricing .section-title');
        if (title && s.pricing.title !== undefined) title.textContent = s.pricing.title;
        const desc = document.querySelector('#pricing .section-desc');
        if (desc && s.pricing.desc !== undefined) desc.textContent = s.pricing.desc;
        const grid = document.querySelector('#pricing .pricing-grid');
        if (grid && Array.isArray(s.pricing.plans)) {
          grid.innerHTML = s.pricing.plans.map(plan => `
            <div class="pricing-card ${plan.featured ? 'featured ' : ''}card-float animate-on-scroll reveal visible">
              ${plan.badge ? `<div class="pricing-badge">${escHtml(plan.badge)}</div>` : ''}
              <h3>${escHtml(plan.title)}</h3>
              <p class="desc">${escHtml(plan.desc)}</p>
              <div class="price">${escHtml(plan.price)}</div>
              <p class="price-period">${escHtml(plan.period)}</p>
              <a href="${escHtml(plan.btnLink || '#contact')}" class="btn btn-primary">${escHtml(plan.btnText || 'Get Started')}</a>
              <ul class="pricing-features">
                ${(plan.features || []).map(f => `<li><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg> ${escHtml(f)}</li>`).join('')}
              </ul>
            </div>
          `).join('');
        }
      }

      // Testimonials
      if (s.testimonials) {
        const label = document.querySelector('#testimonials .section-label');
        if (label && s.testimonials.label !== undefined) label.textContent = s.testimonials.label;
        const title = document.querySelector('#testimonials .section-title');
        if (title && s.testimonials.title !== undefined) title.textContent = s.testimonials.title;
        const desc = document.querySelector('#testimonials .section-desc');
        if (desc && s.testimonials.desc !== undefined) desc.textContent = s.testimonials.desc;
        const track = document.querySelector('#testimonials .testimonials-track');
        if (track && Array.isArray(s.testimonials.items)) {
          const buildSet = () => s.testimonials.items.map((item, idx) => {
            const avatar = item.avatar || `images/avatars/${(idx % 9) + 1}.webp`;
            return `
              <div class="testimonial-card card-float reveal visible">
                <div class="testimonial-stars">${STAR_SVG.repeat(5)}</div>
                <p>${escHtml(item.text)}</p>
                <div class="testimonial-author">
                  <img src="${escHtml(avatar)}" alt="${escHtml(item.name)}">
                  <div>
                    <div class="name">${escHtml(item.name)}</div>
                    <div class="role">${escHtml(item.role)}</div>
                  </div>
                </div>
              </div>
            `;
          }).join('');
          track.innerHTML = s.testimonials.items.length ? buildSet() + buildSet() : '';
        }
      }

      // CTA
      if (s.ctaSection) {
        const title = document.querySelector('.cta-section h2');
        if (title && s.ctaSection.title !== undefined) title.textContent = s.ctaSection.title;
        const desc = document.querySelector('.cta-section p');
        if (desc && s.ctaSection.desc !== undefined) desc.textContent = s.ctaSection.desc;
      }

      // Footer
      if (s.footerText !== undefined) {
        document.querySelectorAll('.footer-bottom span').forEach(sp => {
          sp.textContent = s.footerText;
        });
      }

      // Site title & meta description
      if (s.siteTitle) {
        const t = document.title;
        document.title = s.siteTitle + (t.includes(' - ') ? t.substring(t.indexOf(' - ')) : '');
      }
      if (s.siteDescription) {
        const metaDesc = document.querySelector('meta[name="description"]');
        if (metaDesc) metaDesc.setAttribute('content', s.siteDescription);
      }
    } catch {}
  }

  loadSiteSettings();
})();
