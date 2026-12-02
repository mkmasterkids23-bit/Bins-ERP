let settings = {};

function getAdminToken() {
  return localStorage.getItem('adminToken') || '';
}

function clearAdminTokenAndRedirect() {
  localStorage.removeItem('adminToken');
  window.location.href = 'admin.html';
}

function authHeaders(extra = {}) {
  return {
    Authorization: 'Bearer ' + getAdminToken(),
    ...extra,
  };
}

function cloneSettingsSnapshot() {
  return JSON.parse(JSON.stringify(settings || {}));
}

if (!getAdminToken()) {
  window.location.href = 'admin.html';
}

async function verifySessionOnLoad() {
  const token = getAdminToken();
  if (!token) return;
  try {
    const res = await fetch('/api/session/verify', {
      cache: 'no-store',
      headers: authHeaders(),
    });
    if (!res.ok) {
      clearAdminTokenAndRedirect();
      return;
    }
    const data = await res.json();
    if (!data.valid) {
      clearAdminTokenAndRedirect();
    }
  } catch {}
}
verifySessionOnLoad();

// Sidebar nav
document.querySelectorAll('.sidebar-nav .nav-item').forEach(item => {
  item.addEventListener('click', (e) => {
    e.preventDefault();
    const section = item.dataset.section;
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    item.classList.add('active');
    document.querySelectorAll('.panel').forEach(p => p.classList.add('hidden'));
    document.getElementById('section-' + section).classList.remove('hidden');
    document.getElementById('pageTitle').textContent = item.textContent.trim();
    if (section === 'trials') loadTrialRequests();
    if (section === 'clients') loadClients();
    if (section === 'community') loadCommunityPosts();
    if (section === 'database') loadDbStatus();
  });
});

document.getElementById('menuToggle').addEventListener('click', () => {
  document.querySelector('.admin-sidebar').classList.toggle('open');
});

document.getElementById('logoutBtn').addEventListener('click', async (e) => {
  e.preventDefault();
  try {
    await fetch('/api/logout', { method: 'POST', headers: authHeaders() });
  } catch {}
  clearAdminTokenAndRedirect();
});

// Load
async function loadSettings() {
  try {
    const res = await fetch('/api/settings', { cache: 'no-store' });
    if (!res.ok) throw new Error('Failed to load');
    settings = await res.json();
    applySettings();
  } catch {
    showToast('Failed to load settings', true);
  }
}

function applySettings() {
  document.getElementById('siteTitle').value = settings.siteTitle || '';
  document.getElementById('siteDescription').value = settings.siteDescription || '';
  document.getElementById('footerText').value = settings.footerText || '';

  if (settings.heroContent) {
    const h = settings.heroContent;
    document.getElementById('heroBadge').value = h.badge || '';
    document.getElementById('heroTitleThin').value = h.titleThin || '';
    document.getElementById('heroTitleBold').value = h.titleBold || '';
    document.getElementById('heroSubtitle').value = h.subtitle || '';
    document.getElementById('heroCtaText').value = h.ctaText || '';
    document.getElementById('heroCtaLink').value = h.ctaLink || '';
    document.getElementById('heroGhostText').value = h.ghostText || '';
    document.getElementById('heroGhostLink').value = h.ghostLink || '';
  }

  if (settings.headerLogo) document.querySelector('#headerLogoPreview img').src = settings.headerLogo;
  if (settings.headerDarkLogo) document.querySelector('#headerDarkLogoPreview img').src = settings.headerDarkLogo;
  if (settings.heroLogo) document.querySelector('#heroLogoPreview img').src = settings.heroLogo;
  if (settings.favicon) document.querySelector('#faviconPreview img').src = settings.favicon;

  if (settings.features) {
    document.getElementById('featuresLabel').value = settings.features.label || '';
    document.getElementById('featuresTitle').value = settings.features.title || '';
  }
  if (settings.modules) {
    document.getElementById('modulesLabel').value = settings.modules.label || '';
    document.getElementById('modulesTitle').value = settings.modules.title || '';
    document.getElementById('modulesDesc').value = settings.modules.desc || '';
  }
  if (settings.pricing) {
    document.getElementById('pricingLabel').value = settings.pricing.label || '';
    document.getElementById('pricingTitle').value = settings.pricing.title || '';
    document.getElementById('pricingDesc').value = settings.pricing.desc || '';
  }
  if (settings.testimonials) {
    document.getElementById('testimonialsLabel').value = settings.testimonials.label || '';
    document.getElementById('testimonialsTitle').value = settings.testimonials.title || '';
    document.getElementById('testimonialsDesc').value = settings.testimonials.desc || '';
  }
  if (settings.aboutSection) {
    document.getElementById('aboutLabel').value = settings.aboutSection.label || '';
    document.getElementById('aboutTitle').value = settings.aboutSection.title || '';
    document.getElementById('aboutDesc').value = settings.aboutSection.desc || '';
    document.getElementById('aboutStats').value = JSON.stringify(settings.aboutSection.stats || [], null, 2);
  }
  if (settings.appSection) {
    document.getElementById('appLabel').value = settings.appSection.label || '';
    document.getElementById('appTitle').value = settings.appSection.title || '';
    document.getElementById('appDesc').value = settings.appSection.desc || '';
    document.getElementById('appFeatures').value = (settings.appSection.features || []).join('\n');
    document.getElementById('appStats').value = JSON.stringify(settings.appSection.stats || [], null, 2);
  }
  if (settings.ctaSection) {
    document.getElementById('ctaTitle').value = settings.ctaSection.title || '';
    document.getElementById('ctaDesc').value = settings.ctaSection.desc || '';
  }

  renderFeatures();
  renderModules();
  renderPricing();
  renderTestimonials();
  renderMenuItems();
}

async function commitSettingsMutation(mutator, successMessage, afterSuccess) {
  const previous = cloneSettingsSnapshot();
  mutator();
  const ok = await saveSettings();
  if (!ok) {
    settings = previous;
    return false;
  }
  if (typeof afterSuccess === 'function') afterSuccess();
  if (successMessage) showToast(successMessage);
  return true;
}

// ===== GENERAL =====
async function saveGeneral() {
  await commitSettingsMutation(() => {
    settings.siteTitle = document.getElementById('siteTitle').value;
    settings.siteDescription = document.getElementById('siteDescription').value;
  }, 'General settings saved');
}

// ===== LOGOS =====
async function uploadLogo(key) {
  const inputMap = { headerLogo: 'headerLogoInput', headerDarkLogo: 'headerDarkLogoInput', heroLogo: 'heroLogoInput', favicon: 'faviconInput' };
  const previewMap = { headerLogo: 'headerLogoPreview', headerDarkLogo: 'headerDarkLogoPreview', heroLogo: 'heroLogoPreview', favicon: 'faviconPreview' };
  const input = document.getElementById(inputMap[key]);
  if (!input.files.length) { showToast('Choose a file first', true); return; }
  const formData = new FormData();
  formData.append('file', input.files[0]);
  try {
    const res = await fetch('/api/upload', {
      method: 'POST',
      headers: authHeaders(),
      body: formData,
    });
    if (res.status === 401) { clearAdminTokenAndRedirect(); return; }
    const data = await res.json();
    if (data.success) {
      const ok = await commitSettingsMutation(() => {
        settings[key] = data.path;
      }, 'Logo uploaded & saved to database', () => {
        document.querySelector('#' + previewMap[key] + ' img').src = data.path + '?t=' + Date.now();
      });
      if (!ok) return;
    } else showToast(data.error || 'Upload failed', true);
  } catch { showToast('Upload failed', true); }
}

['headerLogo', 'headerDarkLogo', 'heroLogo', 'favicon'].forEach(key => {
  const inputMap = { headerLogo: 'headerLogoInput', headerDarkLogo: 'headerDarkLogoInput', heroLogo: 'heroLogoInput', favicon: 'faviconInput' };
  const previewMap = { headerLogo: 'headerLogoPreview', headerDarkLogo: 'headerDarkLogoPreview', heroLogo: 'heroLogoPreview', favicon: 'faviconPreview' };
  const el = document.getElementById(inputMap[key]);
  if (el) {
    el.addEventListener('change', () => {
      if (el.files && el.files[0]) {
        const reader = new FileReader();
        reader.onload = (ev) => {
          document.querySelector('#' + previewMap[key] + ' img').src = ev.target.result;
        };
        reader.readAsDataURL(el.files[0]);
      }
    });
  }
});

// ===== MENU =====
function renderMenuItems() {
  const list = document.getElementById('menuList');
  const items = settings.navItems || [];
  list.innerHTML = items.map((item, i) => `
    <div class="item-row"><div class="item-info"><div class="item-label">${esc(item.label)}</div><div class="item-href">${esc(item.href)}</div></div>
    <div class="item-actions"><button class="btn-icon" onclick="editMenuItem(${i})" title="Edit"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg></button><button class="btn-icon" onclick="deleteMenuItem(${i})" title="Delete" style="border-color:#7f1d1d;color:#ef4444;"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button></div></div>
  `).join('');
}

async function addMenuItem() {
  const label = document.getElementById('newMenuLabel').value.trim();
  const href = document.getElementById('newMenuHref').value.trim();
  if (!label || !href) { showToast('Fill both fields', true); return; }
  await commitSettingsMutation(() => {
    if (!settings.navItems) settings.navItems = [];
    settings.navItems.push({ label, href });
  }, 'Menu item added', () => {
    document.getElementById('newMenuLabel').value = '';
    document.getElementById('newMenuHref').value = '';
    renderMenuItems();
  });
}

function editMenuItem(i) {
  const item = settings.navItems[i];
  showModal('Edit Menu Item', `
    <div class="form-group"><label>Label</label><input type="text" id="editLabel" value="${esc(item.label)}"></div>
    <div class="form-group"><label>Link</label><input type="text" id="editHref" value="${esc(item.href)}"></div>
  `, async () => {
    const label = document.getElementById('editLabel').value.trim();
    const href = document.getElementById('editHref').value.trim();
    if (!label || !href) { showToast('Fill both fields', true); return false; }
    return await commitSettingsMutation(() => {
      settings.navItems[i] = { label, href };
    }, 'Menu updated', renderMenuItems);
  });
}

function deleteMenuItem(i) {
  showConfirmModal('Delete Menu Item', 'Remove this navigation link permanently?', async () => {
    return await commitSettingsMutation(() => {
      settings.navItems.splice(i, 1);
    }, 'Menu item deleted', renderMenuItems);
  });
}

// ===== HERO =====
async function saveHero() {
  await commitSettingsMutation(() => {
    settings.heroContent = {
      badge: document.getElementById('heroBadge').value,
      titleThin: document.getElementById('heroTitleThin').value,
      titleBold: document.getElementById('heroTitleBold').value,
      subtitle: document.getElementById('heroSubtitle').value,
      ctaText: document.getElementById('heroCtaText').value,
      ctaLink: document.getElementById('heroCtaLink').value,
      ghostText: document.getElementById('heroGhostText').value,
      ghostLink: document.getElementById('heroGhostLink').value,
    };
  }, 'Hero section saved');
}

// ===== FEATURES =====
function renderFeatures() {
  const list = document.getElementById('featuresList');
  const items = settings.features?.items || [];
  list.innerHTML = items.map((item, i) => `
    <div class="item-row"><div class="item-info"><div class="item-label">${esc(item.title)}</div><div class="item-href">${esc(item.desc)}</div></div>
    <div class="item-actions"><button class="btn-icon" onclick="editFeature(${i})" title="Edit"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg></button><button class="btn-icon" onclick="deleteFeature(${i})" title="Delete" style="border-color:#7f1d1d;color:#ef4444;"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button></div></div>
  `).join('');
}

async function saveFeaturesHeader() {
  await commitSettingsMutation(() => {
    if (!settings.features) settings.features = { items: [] };
    settings.features.label = document.getElementById('featuresLabel').value;
    settings.features.title = document.getElementById('featuresTitle').value;
  }, 'Features header saved');
}

async function addFeature() {
  const title = document.getElementById('newFeatureTitle').value.trim();
  const desc = document.getElementById('newFeatureDesc').value.trim();
  const color = document.getElementById('newFeatureColor').value;
  if (!title) { showToast('Title required', true); return; }
  await commitSettingsMutation(() => {
    if (!settings.features) settings.features = { items: [] };
    if (!settings.features.items) settings.features.items = [];
    settings.features.items.push({ title, desc, color });
  }, 'Feature added', () => {
    document.getElementById('newFeatureTitle').value = '';
    document.getElementById('newFeatureDesc').value = '';
    renderFeatures();
  });
}

function editFeature(i) {
  const item = settings.features.items[i];
  showModal('Edit Feature', `
    <div class="form-group"><label>Title</label><input type="text" id="editFTitle" value="${esc(item.title)}"></div>
    <div class="form-group"><label>Description</label><textarea id="editFDesc" rows="2">${esc(item.desc)}</textarea></div>
    <div class="form-group"><label>Color</label><select id="editFColor"><option value="green" ${item.color==='green'?'selected':''}>Green</option><option value="blue" ${item.color==='blue'?'selected':''}>Blue</option><option value="purple" ${item.color==='purple'?'selected':''}>Purple</option><option value="orange" ${item.color==='orange'?'selected':''}>Orange</option><option value="pink" ${item.color==='pink'?'selected':''}>Pink</option><option value="teal" ${item.color==='teal'?'selected':''}>Teal</option></select></div>
  `, async () => {
    const title = document.getElementById('editFTitle').value.trim();
    if (!title) { showToast('Title required', true); return false; }
    return await commitSettingsMutation(() => {
      settings.features.items[i] = {
        title,
        desc: document.getElementById('editFDesc').value,
        color: document.getElementById('editFColor').value,
      };
    }, 'Feature updated', renderFeatures);
  });
}

function deleteFeature(i) {
  showConfirmModal('Delete Feature', 'Remove this feature card permanently?', async () => {
    return await commitSettingsMutation(() => {
      settings.features.items.splice(i, 1);
    }, 'Feature deleted', renderFeatures);
  });
}

// ===== MODULES =====
function renderModules() {
  const list = document.getElementById('modulesList');
  const items = settings.modules?.items || [];
  list.innerHTML = items.map((item, i) => `
    <div class="item-row"><div class="item-info"><div class="item-label">${esc(item.title)}</div><div class="item-href">${esc(item.desc)}</div></div>
    <div class="item-actions"><button class="btn-icon" onclick="editModule(${i})" title="Edit"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg></button><button class="btn-icon" onclick="deleteModule(${i})" title="Delete" style="border-color:#7f1d1d;color:#ef4444;"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button></div></div>
  `).join('');
}

async function saveModulesHeader() {
  await commitSettingsMutation(() => {
    if (!settings.modules) settings.modules = { items: [] };
    settings.modules.label = document.getElementById('modulesLabel').value;
    settings.modules.title = document.getElementById('modulesTitle').value;
    settings.modules.desc = document.getElementById('modulesDesc').value;
  }, 'Modules header saved');
}

async function addModule() {
  const title = document.getElementById('newModuleTitle').value.trim();
  const desc = document.getElementById('newModuleDesc').value.trim();
  if (!title) { showToast('Title required', true); return; }
  await commitSettingsMutation(() => {
    if (!settings.modules) settings.modules = { items: [] };
    if (!settings.modules.items) settings.modules.items = [];
    settings.modules.items.push({ title, desc });
  }, 'Module added', () => {
    document.getElementById('newModuleTitle').value = '';
    document.getElementById('newModuleDesc').value = '';
    renderModules();
  });
}

function editModule(i) {
  const item = settings.modules.items[i];
  showModal('Edit Module', `
    <div class="form-group"><label>Title</label><input type="text" id="editMTitle" value="${esc(item.title)}"></div>
    <div class="form-group"><label>Description</label><textarea id="editMDesc" rows="2">${esc(item.desc)}</textarea></div>
  `, async () => {
    const title = document.getElementById('editMTitle').value.trim();
    if (!title) { showToast('Title required', true); return false; }
    return await commitSettingsMutation(() => {
      settings.modules.items[i] = { title, desc: document.getElementById('editMDesc').value };
    }, 'Module updated', renderModules);
  });
}

function deleteModule(i) {
  showConfirmModal('Delete Module', 'Remove this module card permanently?', async () => {
    return await commitSettingsMutation(() => {
      settings.modules.items.splice(i, 1);
    }, 'Module deleted', renderModules);
  });
}

// ===== PRICING =====
function renderPricing() {
  const list = document.getElementById('pricingList');
  const items = settings.pricing?.plans || [];
  list.innerHTML = items.map((item, i) => `
    <div class="item-row"><div class="item-info"><div class="item-label">${esc(item.title)} — ${esc(item.price)}</div><div class="item-href">${esc(item.period)}${item.featured ? ' ⭐ Featured' : ''}</div></div>
    <div class="item-actions"><button class="btn-icon" onclick="editPlan(${i})" title="Edit"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg></button><button class="btn-icon" onclick="deletePlan(${i})" title="Delete" style="border-color:#7f1d1d;color:#ef4444;"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button></div></div>
  `).join('');
}

async function savePricingHeader() {
  await commitSettingsMutation(() => {
    if (!settings.pricing) settings.pricing = { plans: [] };
    settings.pricing.label = document.getElementById('pricingLabel').value;
    settings.pricing.title = document.getElementById('pricingTitle').value;
    settings.pricing.desc = document.getElementById('pricingDesc').value;
  }, 'Pricing header saved');
}

async function addPricingPlan() {
  const title = document.getElementById('newPlanTitle').value.trim();
  const price = document.getElementById('newPlanPrice').value.trim();
  if (!title || !price) { showToast('Title and price required', true); return; }
  await commitSettingsMutation(() => {
    if (!settings.pricing) settings.pricing = { plans: [] };
    if (!settings.pricing.plans) settings.pricing.plans = [];
    settings.pricing.plans.push({
      title,
      desc: document.getElementById('newPlanDesc').value,
      price,
      period: document.getElementById('newPlanPeriod').value,
      btnText: document.getElementById('newPlanBtnText').value,
      btnLink: document.getElementById('newPlanBtnLink').value,
      badge: document.getElementById('newPlanBadge').value || undefined,
      featured: document.getElementById('newPlanFeatured').value === 'true',
      features: document.getElementById('newPlanFeatures').value.split('\n').filter(f => f.trim()),
    });
  }, 'Plan added', () => {
    ['newPlanTitle','newPlanDesc','newPlanPrice','newPlanPeriod','newPlanBtnText','newPlanBtnLink','newPlanBadge','newPlanFeatures'].forEach(id => {
      document.getElementById(id).value = '';
    });
    renderPricing();
  });
}

function editPlan(i) {
  const p = settings.pricing.plans[i];
  showModal('Edit Plan', `
    <div class="form-group"><label>Title</label><input type="text" id="editPTitle" value="${esc(p.title)}"></div>
    <div class="form-group"><label>Description</label><input type="text" id="editPDesc" value="${esc(p.desc)}"></div>
    <div class="form-row"><div class="form-group"><label>Price</label><input type="text" id="editPPrice" value="${esc(p.price)}"></div><div class="form-group"><label>Period</label><input type="text" id="editPPeriod" value="${esc(p.period)}"></div></div>
    <div class="form-row"><div class="form-group"><label>Button Text</label><input type="text" id="editPBtnText" value="${esc(p.btnText)}"></div><div class="form-group"><label>Button Link</label><input type="text" id="editPBtnLink" value="${esc(p.btnLink)}"></div></div>
    <div class="form-group"><label>Features (one per line)</label><textarea id="editPFeatures" rows="3">${esc((p.features||[]).join('\n'))}</textarea></div>
    <div class="form-row"><div class="form-group"><label>Badge</label><input type="text" id="editPBadge" value="${esc(p.badge||'')}"></div><div class="form-group"><label>Featured</label><select id="editPFeatured"><option value="true" ${p.featured?'selected':''}>Yes</option><option value="false" ${!p.featured?'selected':''}>No</option></select></div></div>
  `, async () => {
    const title = document.getElementById('editPTitle').value.trim();
    const price = document.getElementById('editPPrice').value.trim();
    if (!title || !price) { showToast('Title and price required', true); return false; }
    return await commitSettingsMutation(() => {
      settings.pricing.plans[i] = {
        title,
        desc: document.getElementById('editPDesc').value,
        price,
        period: document.getElementById('editPPeriod').value,
        btnText: document.getElementById('editPBtnText').value,
        btnLink: document.getElementById('editPBtnLink').value,
        badge: document.getElementById('editPBadge').value || undefined,
        featured: document.getElementById('editPFeatured').value === 'true',
        features: document.getElementById('editPFeatures').value.split('\n').filter(f => f.trim()),
      };
    }, 'Plan updated', renderPricing);
  });
}

function deletePlan(i) {
  showConfirmModal('Delete Pricing Plan', 'Remove this pricing plan permanently?', async () => {
    return await commitSettingsMutation(() => {
      settings.pricing.plans.splice(i, 1);
    }, 'Plan deleted', renderPricing);
  });
}

// ===== TESTIMONIALS =====
function renderTestimonials() {
  const list = document.getElementById('testimonialsList');
  const items = settings.testimonials?.items || [];
  list.innerHTML = items.map((item, i) => `
    <div class="item-row"><div class="item-info"><div class="item-label">${esc(item.name)} — ${esc(item.role)}</div><div class="item-href">${esc(item.text).substring(0, 80)}...</div></div>
    <div class="item-actions"><button class="btn-icon" onclick="editTestimonial(${i})" title="Edit"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg></button><button class="btn-icon" onclick="deleteTestimonial(${i})" title="Delete" style="border-color:#7f1d1d;color:#ef4444;"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button></div></div>
  `).join('');
}

async function saveTestimonialsHeader() {
  await commitSettingsMutation(() => {
    if (!settings.testimonials) settings.testimonials = { items: [] };
    settings.testimonials.label = document.getElementById('testimonialsLabel').value;
    settings.testimonials.title = document.getElementById('testimonialsTitle').value;
    settings.testimonials.desc = document.getElementById('testimonialsDesc').value;
  }, 'Testimonials header saved');
}

async function addTestimonial() {
  const text = document.getElementById('newTestimonialText').value.trim();
  const name = document.getElementById('newTestimonialName').value.trim();
  const role = document.getElementById('newTestimonialRole').value.trim();
  if (!text || !name) { showToast('Text and name required', true); return; }
  await commitSettingsMutation(() => {
    if (!settings.testimonials) settings.testimonials = { items: [] };
    if (!settings.testimonials.items) settings.testimonials.items = [];
    settings.testimonials.items.push({ text, name, role });
  }, 'Testimonial added', () => {
    document.getElementById('newTestimonialText').value = '';
    document.getElementById('newTestimonialName').value = '';
    document.getElementById('newTestimonialRole').value = '';
    renderTestimonials();
  });
}

function editTestimonial(i) {
  const item = settings.testimonials.items[i];
  showModal('Edit Testimonial', `
    <div class="form-group"><label>Review Text</label><textarea id="editTText" rows="3">${esc(item.text)}</textarea></div>
    <div class="form-row"><div class="form-group"><label>Name</label><input type="text" id="editTName" value="${esc(item.name)}"></div><div class="form-group"><label>Role</label><input type="text" id="editTRole" value="${esc(item.role)}"></div></div>
  `, async () => {
    const text = document.getElementById('editTText').value.trim();
    const name = document.getElementById('editTName').value.trim();
    if (!text || !name) { showToast('Text and name required', true); return false; }
    return await commitSettingsMutation(() => {
      settings.testimonials.items[i] = {
        ...item,
        text,
        name,
        role: document.getElementById('editTRole').value,
      };
    }, 'Testimonial updated', renderTestimonials);
  });
}

function deleteTestimonial(i) {
  showConfirmModal('Delete Testimonial', 'Remove this testimonial permanently?', async () => {
    return await commitSettingsMutation(() => {
      settings.testimonials.items.splice(i, 1);
    }, 'Testimonial deleted', renderTestimonials);
  });
}

// ===== ABOUT =====
async function saveAbout() {
  let parsedStats = [];
  try {
    parsedStats = JSON.parse(document.getElementById('aboutStats').value || '[]');
  } catch {
    showToast('Invalid JSON in About Stats field', true);
    return;
  }
  await commitSettingsMutation(() => {
    settings.aboutSection = {
      label: document.getElementById('aboutLabel').value,
      title: document.getElementById('aboutTitle').value,
      desc: document.getElementById('aboutDesc').value,
      stats: parsedStats,
    };
  }, 'About section saved');
}

// ===== APP =====
async function saveApp() {
  let parsedStats = [];
  try {
    parsedStats = JSON.parse(document.getElementById('appStats').value || '[]');
  } catch {
    showToast('Invalid JSON in App Stats field', true);
    return;
  }
  await commitSettingsMutation(() => {
    settings.appSection = {
      label: document.getElementById('appLabel').value,
      title: document.getElementById('appTitle').value,
      desc: document.getElementById('appDesc').value,
      features: document.getElementById('appFeatures').value.split('\n').filter(f => f.trim()),
      stats: parsedStats,
    };
  }, 'App section saved');
}

// ===== CTA =====
async function saveCta() {
  await commitSettingsMutation(() => {
    settings.ctaSection = {
      title: document.getElementById('ctaTitle').value,
      desc: document.getElementById('ctaDesc').value,
    };
  }, 'CTA section saved');
}

// ===== FOOTER =====
async function saveFooter() {
  await commitSettingsMutation(() => {
    settings.footerText = document.getElementById('footerText').value;
  }, 'Footer saved');
}

// ===== TRIAL REQUESTS =====
async function loadTrialRequests() {
  const list = document.getElementById('trialsList');
  if (!list) return;
  try {
    const res = await fetch('/api/trial-requests', { cache: 'no-store', headers: authHeaders() });
    if (res.status === 401) { clearAdminTokenAndRedirect(); return; }
    const data = await res.json();
    const items = data.items || [];
    if (!items.length) {
      list.innerHTML = '<div class="item-row"><div class="item-info"><div class="item-label">No trial requests yet</div><div class="item-href">Submissions from the homepage #contact form will appear here.</div></div></div>';
      return;
    }
    list.innerHTML = items.map(item => `
      <div class="item-row" style="align-items:flex-start;">
        <div class="item-info">
          <div class="item-label">${esc(item.company_name)} — ${esc(item.contact_name)}</div>
          <div class="item-href">${esc(item.email)}${item.phone ? ' · ' + esc(item.phone) : ''} · ${esc(item.plan_interest)} · ${esc(item.employees_count)} users</div>
          ${item.notes ? `<div class="item-href" style="margin-top:0.25rem;color:#d4d4d4;">${esc(item.notes)}</div>` : ''}
        </div>
        <div class="item-actions" style="align-items:center;">
          <select onchange="updateTrialStatus(${item.id}, this.value)" style="background:#0a0a0a;border:1px solid #333;color:#fafafa;border-radius:6px;padding:0.25rem 0.5rem;font-size:0.75rem;">
            <option value="new" ${item.status==='new'?'selected':''}>New</option>
            <option value="contacted" ${item.status==='contacted'?'selected':''}>Contacted</option>
            <option value="qualified" ${item.status==='qualified'?'selected':''}>Qualified</option>
            <option value="converted" ${item.status==='converted'?'selected':''}>Converted</option>
          </select>
          <button class="btn-icon" onclick="deleteTrialRequest(${item.id})" title="Delete" style="border-color:#7f1d1d;color:#ef4444;">
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </button>
        </div>
      </div>
    `).join('');
  } catch {
    showToast('Failed to load trial requests', true);
  }
}

async function updateTrialStatus(id, status) {
  try {
    const res = await fetch('/api/trial-requests/' + id, {
      method: 'PATCH',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ status }),
    });
    if (res.status === 401) { clearAdminTokenAndRedirect(); return; }
    if (res.ok) showToast('Lead status updated');
    else showToast('Failed to update status', true);
  } catch { showToast('Failed to update status', true); }
}

function deleteTrialRequest(id) {
  showConfirmModal('Delete Trial Request', 'Remove this lead permanently?', async () => {
    try {
      const res = await fetch('/api/trial-requests/' + id, { method: 'DELETE', headers: authHeaders() });
      if (res.status === 401) { clearAdminTokenAndRedirect(); return false; }
      if (res.ok) { await loadTrialRequests(); showToast('Lead deleted'); return true; }
      showToast('Delete failed', true);
      return false;
    } catch { showToast('Delete failed', true); return false; }
  });
}

// ===== CLIENTS =====
async function loadClients() {
  const list = document.getElementById('clientsList');
  if (!list) return;
  try {
    const res = await fetch('/api/clients', { cache: 'no-store' });
    const data = await res.json();
    const items = data.items || [];
    list.innerHTML = items.map(item => `
      <div class="item-row">
        <div class="item-info">
          <div class="item-label">${esc(item.name)}</div>
          <div class="item-href">${esc(item.industry)}${item.logo_url ? ' · ' + esc(item.logo_url) : ''}</div>
        </div>
        <div class="item-actions">
          <button class="btn-icon" onclick="deleteClientRecord(${item.id})" title="Delete" style="border-color:#7f1d1d;color:#ef4444;">
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </button>
        </div>
      </div>
    `).join('');
  } catch {
    showToast('Failed to load clients', true);
  }
}

async function addClientRecord() {
  const name = document.getElementById('newClientName').value.trim();
  const industry = document.getElementById('newClientIndustry').value;
  const logo_url = document.getElementById('newClientLogo').value.trim();
  if (!name) { showToast('Company name required', true); return; }
  try {
    const res = await fetch('/api/clients', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name, industry, logo_url }),
    });
    if (res.status === 401) { clearAdminTokenAndRedirect(); return; }
    const data = await res.json();
    if (res.ok && data.success) {
      document.getElementById('newClientName').value = '';
      document.getElementById('newClientLogo').value = '';
      await loadClients();
      showToast('Client added');
    } else showToast(data.error || 'Failed to add client', true);
  } catch { showToast('Failed to add client', true); }
}

function deleteClientRecord(id) {
  showConfirmModal('Remove Client', 'Remove this client from the directory permanently?', async () => {
    try {
      const res = await fetch('/api/clients/' + id, { method: 'DELETE', headers: authHeaders() });
      if (res.status === 401) { clearAdminTokenAndRedirect(); return false; }
      if (res.ok) { await loadClients(); showToast('Client removed'); return true; }
      showToast('Failed to delete client', true);
      return false;
    } catch { showToast('Failed to delete client', true); return false; }
  });
}

// ===== COMMUNITY =====
async function loadCommunityPosts() {
  const list = document.getElementById('communityList');
  if (!list) return;
  try {
    const res = await fetch('/api/community', { cache: 'no-store' });
    const data = await res.json();
    const items = data.items || [];
    list.innerHTML = items.map(item => `
      <div class="item-row">
        <div class="item-info">
          <div class="item-label">${esc(item.title)}</div>
          <div class="item-href">${esc(item.category)} · ${esc(item.author)} · ${esc(item.summary).substring(0, 80)}...</div>
        </div>
        <div class="item-actions">
          <button class="btn-icon" onclick="deleteCommunityPost(${item.id})" title="Delete" style="border-color:#7f1d1d;color:#ef4444;">
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </button>
        </div>
      </div>
    `).join('');
  } catch {
    showToast('Failed to load community posts', true);
  }
}

async function addCommunityPost() {
  const title = document.getElementById('newPostTitle').value.trim();
  const category = document.getElementById('newPostCategory').value;
  const summary = document.getElementById('newPostSummary').value.trim();
  const author = document.getElementById('newPostAuthor').value.trim();
  if (!title || !summary) { showToast('Title and summary required', true); return; }
  try {
    const res = await fetch('/api/community', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ title, category, summary, author }),
    });
    if (res.status === 401) { clearAdminTokenAndRedirect(); return; }
    const data = await res.json();
    if (res.ok && data.success) {
      document.getElementById('newPostTitle').value = '';
      document.getElementById('newPostSummary').value = '';
      await loadCommunityPosts();
      showToast('Post published');
    } else showToast(data.error || 'Failed to publish', true);
  } catch { showToast('Failed to publish', true); }
}

function deleteCommunityPost(id) {
  showConfirmModal('Delete Post', 'Delete this community post permanently?', async () => {
    try {
      const res = await fetch('/api/community/' + id, { method: 'DELETE', headers: authHeaders() });
      if (res.status === 401) { clearAdminTokenAndRedirect(); return false; }
      if (res.ok) { await loadCommunityPosts(); showToast('Post deleted'); return true; }
      showToast('Delete failed', true);
      return false;
    } catch { showToast('Delete failed', true); return false; }
  });
}

// ===== DATABASE STATUS =====
async function loadDbStatus() {
  const card = document.getElementById('dbStatusCard');
  if (!card) return;
  try {
    const res = await fetch('/api/db-status', { cache: 'no-store' });
    const st = await res.json();
    const color = st.connected ? '#C8E614' : '#f59e0b';
    card.innerHTML = `
      <div style="display:grid;gap:0.75rem;font-size:0.85rem;">
        <div><strong style="color:${color};">${esc(st.provider)}</strong> (${esc(st.mode)})</div>
        ${st.host ? `<div style="color:#a3a3a3;">Host: <span style="color:#fafafa;">${esc(st.host)}</span></div>` : ''}
        ${st.envVarUsed ? `<div style="color:#a3a3a3;">Env Variable: <span style="color:#fafafa;">${esc(st.envVarUsed)}</span></div>` : ''}
        ${st.error ? `<div style="color:#fca5a5;font-size:0.8rem;line-height:1.4;">${esc(st.error)}</div>` : ''}
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:0.5rem;margin-top:0.25rem;">
          <div style="background:#0a0a0a;border:1px solid #262626;border-radius:8px;padding:0.6rem;"><div style="color:#737373;font-size:0.7rem;">Settings</div><div style="font-size:1.1rem;font-weight:700;">${st.tables?.site_settings ?? 0}</div></div>
          <div style="background:#0a0a0a;border:1px solid #262626;border-radius:8px;padding:0.6rem;"><div style="color:#737373;font-size:0.7rem;">Trial Leads</div><div style="font-size:1.1rem;font-weight:700;">${st.tables?.trial_requests ?? 0}</div></div>
          <div style="background:#0a0a0a;border:1px solid #262626;border-radius:8px;padding:0.6rem;"><div style="color:#737373;font-size:0.7rem;">Clients</div><div style="font-size:1.1rem;font-weight:700;">${st.tables?.clients ?? 0}</div></div>
          <div style="background:#0a0a0a;border:1px solid #262626;border-radius:8px;padding:0.6rem;"><div style="color:#737373;font-size:0.7rem;">Community</div><div style="font-size:1.1rem;font-weight:700;">${st.tables?.community_posts ?? 0}</div></div>
          <div style="background:#0a0a0a;border:1px solid #262626;border-radius:8px;padding:0.6rem;"><div style="color:#737373;font-size:0.7rem;">Media Assets</div><div style="font-size:1.1rem;font-weight:700;">${st.tables?.media_assets ?? 0}</div></div>
        </div>
      </div>
    `;
  } catch {
    card.innerHTML = '<p style="color:#ef4444;font-size:0.85rem;">Unable to fetch database status.</p>';
  }
}

// ===== UTILS =====
async function saveSettings() {
  try {
    const res = await fetch('/api/settings', {
      method: 'POST',
      cache: 'no-store',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(settings),
    });
    if (res.status === 401) {
      clearAdminTokenAndRedirect();
      return false;
    }
    const data = await res.json();
    if (res.ok && data.success) {
      settings = data.settings;
      return true;
    }
    showToast(data.error || 'Save failed', true);
    return false;
  } catch {
    showToast('Save failed', true);
    return false;
  }
}

function showToast(msg, isError = false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'toast' + (isError ? ' error' : '');
  clearTimeout(t._t);
  t._t = setTimeout(() => t.className = 'toast hidden', 3000);
}

function esc(str) {
  const d = document.createElement('div');
  d.textContent = str == null ? '' : String(str);
  return d.innerHTML;
}

function showModal(title, bodyHtml, onSave) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `<div class="modal"><h3>${esc(title)}</h3>${bodyHtml}<div class="modal-actions"><button class="btn btn-outline" id="modalCancelBtn">Cancel</button><button class="btn btn-primary" id="modalSaveBtn">Save</button></div></div>`;
  document.body.appendChild(overlay);
  overlay.querySelector('#modalCancelBtn').addEventListener('click', () => overlay.remove());
  const saveBtn = overlay.querySelector('#modalSaveBtn');
  saveBtn.addEventListener('click', async () => {
    saveBtn.disabled = true;
    try {
      const ok = await onSave();
      if (ok !== false) overlay.remove();
    } finally {
      saveBtn.disabled = false;
    }
  });
}

function showConfirmModal(title, message, onConfirm) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `<div class="modal"><h3>${esc(title)}</h3><p style="color:#a3a3a3;font-size:0.9rem;margin:0.5rem 0 1.25rem;">${esc(message)}</p><div class="modal-actions"><button class="btn btn-outline" id="confirmCancelBtn">Cancel</button><button class="btn btn-primary" id="confirmOkBtn" style="background:#ef4444;color:#fff;border-color:#ef4444;">Delete</button></div></div>`;
  document.body.appendChild(overlay);
  overlay.querySelector('#confirmCancelBtn').addEventListener('click', () => overlay.remove());
  const okBtn = overlay.querySelector('#confirmOkBtn');
  okBtn.addEventListener('click', async () => {
    okBtn.disabled = true;
    try {
      const ok = await onConfirm();
      if (ok !== false) overlay.remove();
    } finally {
      okBtn.disabled = false;
    }
  });
}

loadSettings();
loadDbStatus();
