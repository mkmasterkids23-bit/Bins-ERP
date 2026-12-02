import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { IncomingForm } from 'formidable';
import { db } from './server/db.ts';

const PORT = Number(process.env.PORT) || 3000;
const SITE_DIR = path.resolve(process.cwd(), 'site');

function getAdminPassword(): string {
  const configured = process.env.ADMIN_PASSWORD?.trim();
  return configured || 'admin123';
}

function extractToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const headerToken = req.headers['x-admin-token'];
  if (typeof headerToken === 'string' && headerToken.trim()) {
    return headerToken.trim();
  }
  return undefined;
}

async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const token = extractToken(req);
    const valid = await db.verifySession(token);
    if (!valid) {
      res.status(401).json({ success: false, error: 'Unauthorized: valid admin session required' });
      return;
    }
    next();
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Auth verification failed' });
  }
}

const app = express();
app.set('etag', false);

app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Admin-Token');
  if (req.path.startsWith('/api/') && !req.path.startsWith('/api/media/')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  }
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

// Parse JSON for API routes except raw/multipart /api/upload
app.use((req, res, next) => {
  if (req.path === '/api/upload') {
    next();
    return;
  }
  express.json({ limit: '2mb' })(req, res, next);
});

// ===== DATABASE & HEALTH =====
app.get('/api/db-status', async (_req, res) => {
  try {
    const status = await db.getStatus();
    res.json(status);
  } catch (err: any) {
    res.status(500).json({ connected: false, error: err?.message || 'Failed to read DB status' });
  }
});

// ===== AUTH =====
app.post('/api/login', async (req, res) => {
  try {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password === getAdminPassword()) {
      const token = await db.createSession();
      res.json({ success: true, token });
    } else {
      res.status(401).json({ success: false, error: 'Invalid password' });
    }
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Login failed' });
  }
});

app.post('/api/logout', async (req, res) => {
  try {
    await db.deleteSession(extractToken(req));
    res.json({ success: true });
  } catch {
    res.json({ success: true });
  }
});

app.get('/api/session/verify', async (req, res) => {
  const valid = await db.verifySession(extractToken(req));
  res.json({ valid });
});

// ===== SITE SETTINGS =====
app.get('/api/settings', async (_req, res) => {
  try {
    const settings = await db.getSettings();
    res.json(settings);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load settings' });
  }
});

app.post('/api/settings', requireAdmin, async (req, res) => {
  try {
    const current = await db.getSettings();
    const merged = { ...current, ...(req.body || {}) };
    await db.saveSettings(merged);
    res.json({ success: true, settings: merged });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to save settings' });
  }
});

app.post('/api/settings/update', requireAdmin, async (req, res) => {
  try {
    const settings = await db.getSettings();
    const { key, value } = req.body || {};
    if (typeof key === 'string' && key.trim() && value !== undefined) {
      const parts = key.split('.');
      let obj: any = settings;
      for (let i = 0; i < parts.length - 1; i++) {
        if (!obj[parts[i]] || typeof obj[parts[i]] !== 'object') {
          obj[parts[i]] = {};
        }
        obj = obj[parts[i]];
      }
      obj[parts[parts.length - 1]] = value;
      await db.saveSettings(settings);
    }
    res.json({ success: true, settings });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to update setting' });
  }
});

// ===== NAVIGATION ITEMS =====
app.post('/api/nav/add', requireAdmin, async (req, res) => {
  try {
    const settings = await db.getSettings();
    if (!Array.isArray(settings.navItems)) settings.navItems = [];
    const label = String(req.body?.label || '').trim();
    const href = String(req.body?.href || '').trim();
    if (!label || !href) {
      res.status(400).json({ success: false, error: 'Label and href are required' });
      return;
    }
    settings.navItems.push({ label, href });
    await db.saveSettings(settings);
    res.json({ success: true, navItems: settings.navItems });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to add nav item' });
  }
});

app.post('/api/nav/update', requireAdmin, async (req, res) => {
  try {
    const settings = await db.getSettings();
    const idx = Number(req.body?.index);
    const label = String(req.body?.label || '').trim();
    const href = String(req.body?.href || '').trim();
    if (Array.isArray(settings.navItems) && settings.navItems[idx]) {
      settings.navItems[idx] = { label, href };
      await db.saveSettings(settings);
    }
    res.json({ success: true, navItems: settings.navItems || [] });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to update nav item' });
  }
});

app.post('/api/nav/delete', requireAdmin, async (req, res) => {
  try {
    const settings = await db.getSettings();
    const idx = Number(req.body?.index);
    if (Array.isArray(settings.navItems) && Number.isInteger(idx) && idx >= 0 && idx < settings.navItems.length) {
      settings.navItems.splice(idx, 1);
      await db.saveSettings(settings);
    }
    res.json({ success: true, navItems: settings.navItems || [] });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to delete nav item' });
  }
});

// ===== FILE UPLOADS (PERSISTED IN DB) =====
app.post('/api/upload', requireAdmin, async (req, res) => {
  try {
    const contentType = req.headers['content-type'] || '';
    let buffer: Buffer;
    let mimeType = 'image/png';
    let filename = `upload-${Date.now()}.png`;

    if (contentType.includes('multipart/form-data')) {
      const parsed = await new Promise<{ buffer: Buffer; mimeType: string; filename: string }>((resolve, reject) => {
        const form = new IncomingForm({ multiples: false, maxFileSize: 4 * 1024 * 1024 });
        form.parse(req, (err, _fields, files) => {
          if (err) return reject(err);
          const fileList = files.file;
          const file = Array.isArray(fileList) ? fileList[0] : fileList;
          if (!file) return reject(new Error('No file uploaded'));
          const data = fs.readFileSync(file.filepath);
          fs.unlink(file.filepath, () => {});
          resolve({
            buffer: data,
            mimeType: file.mimetype || 'image/png',
            filename: file.originalFilename || `upload-${Date.now()}.png`,
          });
        });
      });
      buffer = parsed.buffer;
      mimeType = parsed.mimeType;
      filename = parsed.filename;
    } else {
      const chunks: Buffer[] = [];
      await new Promise<void>((resolve, reject) => {
        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('end', () => resolve());
        req.on('error', reject);
      });
      buffer = Buffer.concat(chunks);
      mimeType = contentType.split(';')[0] || 'image/png';
    }

    const mediaId = await db.saveMediaAsset(filename, mimeType, buffer);
    res.json({ success: true, path: `/api/media/${mediaId}` });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Upload failed' });
  }
});

app.get('/api/media/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).send('Invalid media ID');
      return;
    }
    const asset = await db.getMediaAsset(id);
    if (!asset) {
      res.status(404).send('Not Found');
      return;
    }
    res.setHeader('Content-Type', asset.mime_type);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(asset.buffer);
  } catch {
    res.status(500).send('Failed to load media');
  }
});

app.post('/api/upload/delete', requireAdmin, async (_req, res) => {
  res.json({ success: true });
});

// ===== TRIAL REQUESTS / LEADS =====
app.get('/api/trial-requests', requireAdmin, async (_req, res) => {
  try {
    const items = await db.listTrialRequests();
    res.json({ success: true, items });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to load trial requests' });
  }
});

app.post('/api/trial-requests', async (req, res) => {
  try {
    const { company_name, contact_name, email, phone, plan_interest, employees_count, notes } = req.body || {};
    if (!company_name?.trim() || !contact_name?.trim() || !email?.trim()) {
      res.status(400).json({
        success: false,
        error: 'Company name, contact name, and email are required.',
      });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
      return;
    }
    const created = await db.createTrialRequest({
      company_name,
      contact_name,
      email,
      phone,
      plan_interest,
      employees_count,
      notes,
    });
    res.status(201).json({ success: true, item: created });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to submit request' });
  }
});

app.patch('/api/trial-requests/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const status = req.body?.status;
    if (!['new', 'contacted', 'qualified', 'converted'].includes(status)) {
      res.status(400).json({ success: false, error: 'Invalid status' });
      return;
    }
    const updated = await db.updateTrialStatus(id, status);
    if (!updated) {
      res.status(404).json({ success: false, error: 'Trial request not found' });
      return;
    }
    res.json({ success: true, item: updated });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to update status' });
  }
});

app.delete('/api/trial-requests/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    await db.deleteTrialRequest(id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to delete trial request' });
  }
});

// ===== CLIENTS =====
app.get('/api/clients', async (_req, res) => {
  try {
    const items = await db.listClients();
    res.json({ success: true, items });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to load clients' });
  }
});

app.post('/api/clients', requireAdmin, async (req, res) => {
  try {
    const { name, industry, logo_url, website } = req.body || {};
    if (!name?.trim()) {
      res.status(400).json({ success: false, error: 'Client name is required' });
      return;
    }
    const validIndustries = ['manufacturing', 'trading', 'distributor', 'construction', 'services'];
    const safeIndustry = validIndustries.includes(industry) ? industry : 'manufacturing';
    const created = await db.createClient({
      name,
      industry: safeIndustry,
      logo_url,
      website,
    });
    res.status(201).json({ success: true, item: created });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to add client' });
  }
});

app.delete('/api/clients/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    await db.deleteClient(id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to delete client' });
  }
});

// ===== COMMUNITY POSTS =====
app.get('/api/community', async (_req, res) => {
  try {
    const items = await db.listCommunityPosts();
    res.json({ success: true, items });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to load community posts' });
  }
});

app.post('/api/community', requireAdmin, async (req, res) => {
  try {
    const { title, category, summary, content, author } = req.body || {};
    if (!title?.trim() || !summary?.trim()) {
      res.status(400).json({ success: false, error: 'Title and summary are required' });
      return;
    }
    const validCategories = ['Announcements', 'Tips & Tricks', 'Updates'];
    const safeCategory = validCategories.includes(category) ? category : 'Announcements';
    const created = await db.createCommunityPost({
      title,
      category: safeCategory,
      summary,
      content,
      author,
    });
    res.status(201).json({ success: true, item: created });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to publish post' });
  }
});

app.delete('/api/community/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    await db.deleteCommunityPost(id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to delete post' });
  }
});

// ===== STATIC SITE SERVING =====
app.use('/assets', express.static(path.resolve(process.cwd(), 'public', 'assets')));
app.use(express.static(SITE_DIR, { extensions: ['html'] }));

app.get('/', (_req, res) => {
  res.sendFile(path.join(SITE_DIR, 'index.html'));
});

async function startServer() {
  await db.init();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Bins ERP server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
