import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { IncomingForm } from 'formidable';
import pg, { type Pool as PgPool } from 'pg';
const { Pool } = pg;

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = process.cwd();
const DATA_DIR = path.join(ROOT_DIR, 'data');
const SETTINGS_FILE = process.env.SITE_SETTINGS_FILE || path.join(DATA_DIR, 'site-settings.json');
const CREDENTIALS_FILE = process.env.ADMIN_CREDENTIALS_FILE || path.join(DATA_DIR, 'admin-credentials.json');
const UPLOADS_DIR = path.join(ROOT_DIR, 'uploads');

const SESSION_TTL_SECONDS = 8 * 60 * 60;
const PASSWORD_MIN_LENGTH = 14;
const PASSWORD_MAX_LENGTH = 128;
const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;
const LOCAL_COOKIE = 'bins_admin_session';
const SECURE_COOKIE = '__Host-bins_admin_session';

const ALLOWED_IMAGE_TYPES = new Set([
  'image/gif',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/svg+xml',
  'image/webp',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);

const EXT_TO_MIME: Record<string, string> = {
  '.gif': 'image/gif',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

const MIME_TO_EXT: Record<string, string> = {
  'image/gif': '.gif',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/svg+xml': '.svg',
  'image/webp': '.webp',
  'image/x-icon': '.ico',
  'image/vnd.microsoft.icon': '.ico',
};

type JsonObject = Record<string, any>;

const memorySessions = new Map<string, number>();
const revokedSessions = new Set<string>();

type SettingsSchema = 'singleton' | 'id_data' | null;
let dbPool: PgPool | null = null;
let dbAvailable = false;
let dbLastAttemptAt = 0;
let dbInitPromise: Promise<void> | null = null;
let settingsSchema: SettingsSchema = null;

function ensureDirs(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  } catch {
    // Ignore on read-only serverless filesystems
  }
}

function readJsonFileSync<T>(filePath: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

function getBundledDefaultSettings(): JsonObject {
  const raw = process.env.BUNDLED_SITE_SETTINGS_JSON;
  if (typeof raw === 'string' && raw.length > 0) {
    try {
      return JSON.parse(raw) as JsonObject;
    } catch {
      // Ignore malformed bundled fallback
    }
  }
  return {};
}

function writeJsonFileSync(filePath: string, data: unknown): boolean {
  try {
    ensureDirs();
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
    return true;
  } catch {
    return false;
  }
}

function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function validateStrongPassword(password: unknown): password is string {
  if (
    typeof password !== 'string' ||
    password.length < PASSWORD_MIN_LENGTH ||
    password.length > PASSWORD_MAX_LENGTH
  ) {
    return false;
  }
  const normalized = password.toLowerCase();
  return !['admin123', 'password', 'qwerty'].some((weak) => normalized.includes(weak));
}

function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  return new Promise((resolve, reject) => {
    crypto.scrypt(
      password,
      salt,
      64,
      { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
      (error, derivedKey) => {
        if (error) return reject(error);
        resolve(`scrypt$16384$8$1$${salt.toString('hex')}$${derivedKey.toString('hex')}`);
      }
    );
  });
}

function verifyPasswordHash(password: string, encodedHash: string): Promise<boolean> {
  if (typeof password !== 'string' || typeof encodedHash !== 'string') {
    return Promise.resolve(false);
  }
  const [algorithm, n, r, p, saltHex, keyHex] = encodedHash.split('$');
  if (
    algorithm !== 'scrypt' ||
    n !== '16384' ||
    r !== '8' ||
    p !== '1' ||
    !/^[a-f0-9]{32}$/i.test(saltHex || '') ||
    !/^[a-f0-9]{128}$/i.test(keyHex || '')
  ) {
    return Promise.resolve(false);
  }
  const salt = Buffer.from(saltHex, 'hex');
  const expectedKey = Buffer.from(keyHex, 'hex');
  return new Promise((resolve, reject) => {
    crypto.scrypt(
      password,
      salt,
      expectedKey.length,
      { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
      (error, derivedKey) => {
        if (error) return reject(error);
        resolve(crypto.timingSafeEqual(expectedKey, derivedKey));
      }
    );
  });
}

function timingSafeStringMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function findDatabaseConnectionString(): string | null {
  const preferredKeys = [
    'DATABASE_URL',
    'SUPABASE_DB_URL',
    'SUPABASE_DATABASE_URL',
    'SUPABASE_POOLER_URL',
    'SUPABASE_URI',
    'POSTGRES_URL',
    'POSTGRES_PRISMA_URL',
    'INSFORGE_DATABASE_URL',
  ];
  for (const key of preferredKeys) {
    const val = process.env[key];
    if (typeof val === 'string' && /^postgres(ql)?:\/\//i.test(val.trim())) {
      return val.trim();
    }
  }
  for (const [key, val] of Object.entries(process.env)) {
    if (
      typeof val === 'string' &&
      /^(postgres|postgresql):\/\//i.test(val.trim()) &&
      /supabase|pooler|db|database|postgres|pg/i.test(key)
    ) {
      return val.trim();
    }
  }
  return null;
}

function needsSsl(connStr: string): boolean {
  try {
    const parsed = new URL(connStr);
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') {
      return parsed.searchParams.get('sslmode') === 'require';
    }
    return parsed.searchParams.get('sslmode') !== 'disable';
  } catch {
    return true;
  }
}

let dbLastError: string | null = null;

async function initDbIfConfigured(): Promise<void> {
  if (dbAvailable && dbPool) return;
  if (dbInitPromise) {
    await dbInitPromise;
    return;
  }
  const now = Date.now();
  if (dbLastAttemptAt && now - dbLastAttemptAt < 15000) return;

  dbInitPromise = (async () => {
    dbLastAttemptAt = Date.now();
    const connStr = findDatabaseConnectionString();
    if (!connStr) {
      dbLastError = 'No PostgreSQL connection URI configured in environment.';
      return;
    }

  try {
    const pool = new Pool({
      connectionString: connStr,
      ssl: needsSsl(connStr) ? { rejectUnauthorized: false } : undefined,
      max: 5,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 8000,
    });

    await pool.query(`
      CREATE TABLE IF NOT EXISTS admin_auth_credentials (
        singleton SMALLINT PRIMARY KEY CHECK (singleton = 1),
        password_hash TEXT NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS admin_auth_sessions (
        session_hash CHAR(64) PRIMARY KEY,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        expires_at TIMESTAMPTZ NOT NULL
      );
      CREATE INDEX IF NOT EXISTS admin_auth_sessions_expires_at_idx
        ON admin_auth_sessions (expires_at);
      CREATE TABLE IF NOT EXISTS site_uploads (
        id UUID PRIMARY KEY,
        content_type TEXT NOT NULL,
        content BYTEA NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    const colsResult = await pool.query<{ column_name: string }>(
      `SELECT column_name
       FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'site_settings'`
    );
    const colNames = new Set(colsResult.rows.map((r) => r.column_name));

    if (colNames.size === 0) {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS site_settings (
          singleton SMALLINT PRIMARY KEY CHECK (singleton = 1),
          settings JSONB NOT NULL DEFAULT '{}'::jsonb,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
      `);
      settingsSchema = 'singleton';
    } else if (colNames.has('singleton') && colNames.has('settings')) {
      settingsSchema = 'singleton';
    } else if (colNames.has('id') && colNames.has('data')) {
      settingsSchema = 'id_data';
    }

    dbPool = pool;
    dbAvailable = true;
    dbLastError = null;

    const defaultSettings = readJsonFileSync<JsonObject>(SETTINGS_FILE, getBundledDefaultSettings());
    if (settingsSchema === 'singleton') {
      const existing = await pool.query('SELECT settings FROM site_settings WHERE singleton = 1');
      if (!existing.rows.length && Object.keys(defaultSettings).length > 0) {
        await pool.query(
          'INSERT INTO site_settings (singleton, settings) VALUES (1, $1::jsonb) ON CONFLICT (singleton) DO NOTHING',
          [JSON.stringify(defaultSettings)]
        );
      }
    } else if (settingsSchema === 'id_data') {
      const existing = await pool.query('SELECT data FROM site_settings WHERE id = $1', ['default']);
      if (!existing.rows.length && Object.keys(defaultSettings).length > 0) {
        await pool.query(
          'INSERT INTO site_settings (id, data) VALUES ($1, $2::jsonb) ON CONFLICT (id) DO NOTHING',
          ['default', JSON.stringify(defaultSettings)]
        );
      }
    }
  } catch (error: any) {
    dbLastError = error?.message || 'Database connection failed';
    console.warn('Database unavailable, falling back to local JSON/file storage:', dbLastError);
    dbPool = null;
    dbAvailable = false;
    settingsSchema = null;
  }
  })().finally(() => {
    dbInitPromise = null;
  });

  await dbInitPromise;
}

async function readSettings(): Promise<JsonObject> {
  await initDbIfConfigured();
  if (dbAvailable && dbPool && settingsSchema) {
    try {
      if (settingsSchema === 'singleton') {
        const res = await dbPool.query<{ settings: JsonObject }>(
          'SELECT settings FROM site_settings WHERE singleton = 1'
        );
        if (res.rows[0]?.settings) return res.rows[0].settings;
      } else {
        const res = await dbPool.query<{ data: JsonObject }>(
          'SELECT data FROM site_settings WHERE id = $1',
          ['default']
        );
        if (res.rows[0]?.data) return res.rows[0].data;
      }
    } catch {
      // Fall back to file
    }
  }
  return readJsonFileSync<JsonObject>(SETTINGS_FILE, getBundledDefaultSettings());
}

async function writeSettings(nextSettings: JsonObject): Promise<JsonObject> {
  await initDbIfConfigured();
  let persisted = false;
  if (dbAvailable && dbPool && settingsSchema) {
    try {
      if (settingsSchema === 'singleton') {
        await dbPool.query(
          `INSERT INTO site_settings (singleton, settings)
           VALUES (1, $1::jsonb)
           ON CONFLICT (singleton) DO UPDATE
           SET settings = EXCLUDED.settings, updated_at = now()`,
          [JSON.stringify(nextSettings)]
        );
      } else {
        await dbPool.query(
          `INSERT INTO site_settings (id, data)
           VALUES ($1, $2::jsonb)
           ON CONFLICT (id) DO UPDATE
           SET data = EXCLUDED.data, updated_at = now()`,
          ['default', JSON.stringify(nextSettings)]
        );
      }
      persisted = true;
    } catch {
      // Fall through to local file fallback
    }
  }
  const wroteFile = writeJsonFileSync(SETTINGS_FILE, nextSettings);
  if (!persisted && !wroteFile) {
    throw new Error('Database is not configured. Set DATABASE_URL in environment variables to save settings.');
  }
  return nextSettings;
}

async function getStoredPasswordHash(): Promise<string | null> {
  await initDbIfConfigured();
  if (dbAvailable && dbPool) {
    try {
      const res = await dbPool.query<{ password_hash: string }>(
        'SELECT password_hash FROM admin_auth_credentials WHERE singleton = 1'
      );
      if (res.rows[0]?.password_hash) return res.rows[0].password_hash;
    } catch {
      // Fall back to file
    }
  }
  const creds = readJsonFileSync<{ passwordHash?: string } | null>(CREDENTIALS_FILE, null);
  return creds && typeof creds.passwordHash === 'string' ? creds.passwordHash : null;
}

async function savePasswordHash(passwordHash: string): Promise<void> {
  await initDbIfConfigured();
  let persisted = false;
  if (dbAvailable && dbPool) {
    try {
      await dbPool.query(
        `INSERT INTO admin_auth_credentials (singleton, password_hash)
         VALUES (1, $1)
         ON CONFLICT (singleton) DO UPDATE
         SET password_hash = EXCLUDED.password_hash, updated_at = now()`,
        [passwordHash]
      );
      persisted = true;
    } catch {
      // Fall through to local file fallback
    }
  }
  const wroteFile = writeJsonFileSync(CREDENTIALS_FILE, {
    passwordHash,
    updatedAt: new Date().toISOString(),
  });
  if (!persisted && !wroteFile) {
    throw new Error('Database is not configured. Set DATABASE_URL in environment variables to update password.');
  }
}

function getSessionSecret(): string {
  const material =
    process.env.SESSION_SECRET ||
    findDatabaseConnectionString() ||
    process.env.ADMIN_PASSWORD ||
    'bins-erp-fallback-session-secret';
  return crypto.createHash('sha256').update(material).digest('hex');
}

function signSessionToken(id: string, expMs: number): string {
  const payload = `${id}.${expMs}`;
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySignedToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [id, expStr, sig] = parts;
  if (!id || !/^\d+$/.test(expStr) || !sig) return false;
  const expMs = Number(expStr);
  if (!Number.isFinite(expMs) || expMs <= Date.now()) return false;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`${id}.${expStr}`)
    .digest('base64url');
  return timingSafeStringMatch(sig, expectedSig);
}

async function createSessionToken(): Promise<string> {
  await initDbIfConfigured();
  const id = crypto.randomBytes(24).toString('base64url');
  const exp = Date.now() + SESSION_TTL_SECONDS * 1000;
  const token = signSessionToken(id, exp);
  memorySessions.set(hashSessionToken(token), exp);

  if (dbAvailable && dbPool) {
    try {
      await dbPool.query(
        `INSERT INTO admin_auth_sessions (session_hash, expires_at)
         VALUES ($1, now() + ($2 * interval '1 second'))`,
        [hashSessionToken(token), SESSION_TTL_SECONDS]
      );
      await dbPool.query('DELETE FROM admin_auth_sessions WHERE expires_at <= now()');
    } catch {
      // Signed token & memory session still valid
    }
  }
  return token;
}

async function isValidSession(token: string | null): Promise<boolean> {
  if (!token || !/^[A-Za-z0-9_.-]{30,180}$/.test(token)) return false;
  const hashed = hashSessionToken(token);
  if (revokedSessions.has(hashed)) return false;

  await initDbIfConfigured();
  if (dbAvailable && dbPool) {
    try {
      const res = await dbPool.query(
        'SELECT 1 FROM admin_auth_sessions WHERE session_hash = $1 AND expires_at > now()',
        [hashed]
      );
      if (res.rowCount && res.rowCount > 0) {
        memorySessions.set(hashed, Date.now() + SESSION_TTL_SECONDS * 1000);
        return true;
      }
      // If signed token is valid and DB query returned 0, it was logged out or password rotated
      if (verifySignedToken(token)) return false;
    } catch {
      // Fall back to memory/signature on transient DB error
    }
  }

  const memExp = memorySessions.get(hashed);
  if (memExp && memExp > Date.now()) return true;
  if (memExp && memExp <= Date.now()) memorySessions.delete(hashed);

  return verifySignedToken(token);
}

async function revokeSession(token: string | null): Promise<void> {
  if (!token) return;
  const hashed = hashSessionToken(token);
  memorySessions.delete(hashed);
  revokedSessions.add(hashed);
  await initDbIfConfigured();
  if (dbAvailable && dbPool) {
    try {
      await dbPool.query('DELETE FROM admin_auth_sessions WHERE session_hash = $1', [hashed]);
    } catch {
      // Ignore
    }
  }
}

async function revokeAllSessions(): Promise<void> {
  for (const key of memorySessions.keys()) revokedSessions.add(key);
  memorySessions.clear();
  await initDbIfConfigured();
  if (dbAvailable && dbPool) {
    try {
      await dbPool.query('DELETE FROM admin_auth_sessions');
    } catch {
      // Ignore
    }
  }
}

function getSessionToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = (req.headers.cookie || '').split(';');
  for (const cookie of cookies) {
    const sep = cookie.indexOf('=');
    if (sep < 0) continue;
    const name = cookie.slice(0, sep).trim();
    if (name === LOCAL_COOKIE || name === SECURE_COOKIE) {
      return cookie.slice(sep + 1).trim();
    }
  }
  return null;
}

function isHttpsRequest(req: Request): boolean {
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0].trim() === 'https') return true;
  return Boolean(req.secure);
}

function setSessionCookie(req: Request, res: Response, token: string, maxAge = SESSION_TTL_SECONDS): void {
  const https = isHttpsRequest(req);
  const cookieAttrs = https
    ? `Path=/; HttpOnly; SameSite=None; Secure; Partitioned; Max-Age=${maxAge}`
    : `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
  res.setHeader('Set-Cookie', `${LOCAL_COOKIE}=${token}; ${cookieAttrs}`);
}

function isSameOriginMutation(req: Request): boolean {
  const origin = req.headers.origin;
  if (!origin || typeof origin !== 'string') return true;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const forwardedHost = req.headers['x-forwarded-host'];
    const rawHost = typeof forwardedHost === 'string' && forwardedHost
      ? forwardedHost.split(',')[0].trim()
      : req.headers.host;
    if (!rawHost) return false;
    return originHost === rawHost.toLowerCase();
  } catch {
    return false;
  }
}

function parseMultipartUpload(req: Request): Promise<{ mimetype: string; buffer: Buffer; ext: string }> {
  return new Promise((resolve, reject) => {
    const ct = req.headers['content-type'] || '';
    if (ct.includes('multipart/form-data')) {
      const form = new IncomingForm({
        maxFiles: 1,
        maxFileSize: MAX_UPLOAD_BYTES,
        multiples: false,
      });
      form.parse(req, async (err, _fields, files) => {
        if (err) return reject(err);
        const uploaded = files.file;
        const file = Array.isArray(uploaded) ? uploaded[0] : uploaded;
        if (!file) {
          return reject(Object.assign(new Error('Choose an image to upload.'), { statusCode: 400 }));
        }
        try {
          const rawMime = (file.mimetype || 'application/octet-stream').split(';')[0].trim().toLowerCase();
          const mimetype = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
          if (file.size > MAX_UPLOAD_BYTES || !ALLOWED_IMAGE_TYPES.has(mimetype)) {
            return reject(
              Object.assign(new Error('Upload a supported image no larger than 3 MB.'), { statusCode: 400 })
            );
          }
          const buffer = await fsp.readFile(file.filepath);
          const ext = MIME_TO_EXT[mimetype] || path.extname(file.originalFilename || '') || '.bin';
          resolve({ mimetype, buffer, ext });
        } catch (readErr) {
          reject(readErr);
        } finally {
          if (file.filepath) await fsp.unlink(file.filepath).catch(() => {});
        }
      });
      return;
    }

    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_UPLOAD_BYTES) {
        req.destroy();
        reject(Object.assign(new Error('Image must be no larger than 3 MB.'), { statusCode: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const buffer = Buffer.concat(chunks);
      const mimetype = ct.split(';')[0].trim() || 'application/octet-stream';
      const ext = MIME_TO_EXT[mimetype] || '.bin';
      resolve({ mimetype, buffer, ext });
    });
    req.on('error', reject);
  });
}

async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const hasBearer =
    typeof req.headers.authorization === 'string' && req.headers.authorization.startsWith('Bearer ');
  if (!hasBearer && req.method !== 'GET' && req.method !== 'HEAD' && !isSameOriginMutation(req)) {
    res.status(403).json({ success: false, error: 'Cross-origin request blocked.' });
    return;
  }
  const token = getSessionToken(req);
  if (!(await isValidSession(token))) {
    res.status(401).json({ success: false, error: 'Authentication required.' });
    return;
  }
  next();
}

const app = express();
app.set('etag', false);
app.set('trust proxy', true);

app.use('/api', (req, res, next) => {
  if (!req.path.startsWith('/uploads/')) {
    res.setHeader('Cache-Control', 'no-store');
  }
  next();
});

const rawJsonParser = express.json({ limit: '1mb' });
const jsonParser = (req: Request, res: Response, next: NextFunction): void => {
  if (Buffer.isBuffer(req.body)) {
    try {
      const raw = req.body.toString('utf8').trim();
      req.body = raw ? JSON.parse(raw) : {};
      next();
    } catch {
      res.status(400).json({ success: false, error: 'Invalid JSON payload.' });
    }
    return;
  }
  if (req.body !== undefined && typeof req.body === 'object') {
    next();
    return;
  }
  if (typeof req.body === 'string') {
    try {
      req.body = req.body.trim() ? JSON.parse(req.body) : {};
      next();
    } catch {
      res.status(400).json({ success: false, error: 'Invalid JSON payload.' });
    }
    return;
  }
  rawJsonParser(req, res, next);
};

app.post('/api/login', jsonParser, async (req, res) => {
  try {
    const password = req.body?.password;
    if (typeof password !== 'string' || password.length === 0 || password.length > PASSWORD_MAX_LENGTH) {
      res.status(400).json({ success: false, error: 'Enter a valid password.' });
      return;
    }

    const storedHash = await getStoredPasswordHash();
    let valid = false;
    if (storedHash) {
      valid = await verifyPasswordHash(password, storedHash);
    } else {
      const expectedPassword = process.env.ADMIN_PASSWORD || 'admin123';
      valid = timingSafeStringMatch(password, expectedPassword);
    }

    if (!valid) {
      res.status(401).json({ success: false, error: 'Invalid password. Try again.' });
      return;
    }

    const token = await createSessionToken();
    setSessionCookie(req, res, token);
    res.status(200).json({ success: true, token });
  } catch (error) {
    console.error('Admin login error:', error);
    res.status(500).json({ success: false, error: 'Login failed.' });
  }
});

app.get('/api/admin/session', async (req, res) => {
  const token = getSessionToken(req);
  if (!(await isValidSession(token))) {
    res.status(401).json({ success: false, error: 'Not signed in.' });
    return;
  }
  res.status(200).json({ success: true });
});

app.post('/api/admin/logout', async (req, res) => {
  const token = getSessionToken(req);
  await revokeSession(token);
  setSessionCookie(req, res, '', 0);
  res.status(200).json({ success: true });
});

app.post('/api/admin/change-password', jsonParser, async (req, res) => {
  try {
    const token = getSessionToken(req);
    if (!(await isValidSession(token))) {
      res.status(401).json({ success: false, error: 'Authentication required.' });
      return;
    }

    const currentPassword = req.body?.currentPassword;
    const newPassword = req.body?.newPassword;
    if (!validateStrongPassword(newPassword)) {
      res.status(400).json({
        success: false,
        error: `Use a unique password between ${PASSWORD_MIN_LENGTH} and ${PASSWORD_MAX_LENGTH} characters.`,
      });
      return;
    }

    const storedHash = await getStoredPasswordHash();
    let currentMatches = false;
    if (storedHash) {
      currentMatches = typeof currentPassword === 'string' && (await verifyPasswordHash(currentPassword, storedHash));
    } else {
      const expected = process.env.ADMIN_PASSWORD || 'admin123';
      currentMatches = typeof currentPassword === 'string' && timingSafeStringMatch(currentPassword, expected);
    }

    if (!currentMatches) {
      res.status(401).json({ success: false, error: 'Current password is incorrect.' });
      return;
    }
    if (storedHash && (await verifyPasswordHash(newPassword, storedHash))) {
      res.status(400).json({ success: false, error: 'Choose a password you have not used here.' });
      return;
    }

    const nextHash = await hashPassword(newPassword);
    await savePasswordHash(nextHash);
    await revokeAllSessions();
    const newToken = await createSessionToken();
    setSessionCookie(req, res, newToken);
    res.status(200).json({ success: true, token: newToken });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(503).json({ success: false, error: 'Password service is temporarily unavailable.' });
  }
});

app.get('/api/settings', async (_req, res) => {
  try {
    const settings = await readSettings();
    res.status(200).json(settings);
  } catch (error) {
    console.error('Load settings error:', error);
    res.status(503).json({ success: false, error: 'Site settings are temporarily unavailable.' });
  }
});

app.post('/api/settings', requireAdmin, jsonParser, async (req, res) => {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    res.status(400).json({ success: false, error: 'Settings must be a JSON object.' });
    return;
  }
  try {
    const current = await readSettings();
    const merged = Object.assign({}, current, body);
    await writeSettings(merged);
    res.status(200).json({ success: true, settings: merged });
  } catch (error) {
    console.error('Save settings error:', error);
    res.status(503).json({ success: false, error: 'Site settings could not be saved.' });
  }
});

app.post('/api/settings/update', requireAdmin, jsonParser, async (req, res) => {
  try {
    const settings = await readSettings();
    const { key, value } = req.body || {};
    if (typeof key === 'string' && key && value !== undefined) {
      const keys = key.split('.');
      let cursor: JsonObject = settings;
      for (let i = 0; i < keys.length - 1; i++) {
        if (!cursor[keys[i]] || typeof cursor[keys[i]] !== 'object') {
          cursor[keys[i]] = {};
        }
        cursor = cursor[keys[i]];
      }
      cursor[keys[keys.length - 1]] = value;
      await writeSettings(settings);
    }
    res.status(200).json({ success: true, settings });
  } catch (error) {
    console.error('Update setting error:', error);
    res.status(503).json({ success: false, error: 'Site settings could not be updated.' });
  }
});

app.post('/api/nav/add', requireAdmin, jsonParser, async (req, res) => {
  const settings = await readSettings();
  if (!Array.isArray(settings.navItems)) settings.navItems = [];
  settings.navItems.push({ label: req.body?.label, href: req.body?.href });
  await writeSettings(settings);
  res.status(200).json({ success: true, navItems: settings.navItems });
});

app.post('/api/nav/update', requireAdmin, jsonParser, async (req, res) => {
  const settings = await readSettings();
  const idx = req.body?.index;
  if (Array.isArray(settings.navItems) && typeof idx === 'number' && settings.navItems[idx] !== undefined) {
    settings.navItems[idx] = { label: req.body?.label, href: req.body?.href };
    await writeSettings(settings);
  }
  res.status(200).json({ success: true, navItems: settings.navItems });
});

app.post('/api/nav/delete', requireAdmin, jsonParser, async (req, res) => {
  const settings = await readSettings();
  const idx = req.body?.index;
  if (Array.isArray(settings.navItems) && typeof idx === 'number') {
    settings.navItems.splice(idx, 1);
    await writeSettings(settings);
  }
  res.status(200).json({ success: true, navItems: settings.navItems });
});

app.post('/api/upload', requireAdmin, async (req, res) => {
  try {
    const { mimetype, buffer, ext } = await parseMultipartUpload(req);
    const id = crypto.randomUUID();
    let stored = false;

    await initDbIfConfigured();
    if (dbAvailable && dbPool) {
      try {
        await dbPool.query(
          'INSERT INTO site_uploads (id, content_type, content) VALUES ($1, $2, $3)',
          [id, mimetype, buffer]
        );
        stored = true;
      } catch {
        // Fall back to disk storage
      }
    }

    try {
      ensureDirs();
      await fsp.writeFile(path.join(UPLOADS_DIR, `${id}${ext}`), buffer);
      stored = true;
    } catch {
      // Ignore on read-only serverless filesystem when DB already stored the upload
    }

    if (!stored) {
      res.status(503).json({ success: false, error: 'Upload storage is unavailable.' });
      return;
    }

    res.status(200).json({ success: true, path: `/api/uploads/${id}` });
  } catch (error: any) {
    const status =
      error?.httpCode === 413 || error?.code === 1009 || error?.code === 'LIMIT_FILE_SIZE'
        ? 413
        : error?.statusCode || 500;
    res.status(status).json({
      success: false,
      error: status === 413 ? 'Image must be no larger than 3 MB.' : error?.message || 'Upload failed.',
    });
  }
});

app.get('/api/uploads/:id', async (req, res) => {
  const id = req.params.id;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    res.status(404).json({ success: false, error: 'Image not found.' });
    return;
  }

  await initDbIfConfigured();
  if (dbAvailable && dbPool) {
    try {
      const result = await dbPool.query<{ content_type: string; content: Buffer }>(
        'SELECT content_type, content FROM site_uploads WHERE id = $1',
        [id]
      );
      if (result.rows.length) {
        res.setHeader('Content-Type', result.rows[0].content_type);
        res.setHeader('Content-Length', String(result.rows[0].content.length));
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
        res.status(200).send(result.rows[0].content);
        return;
      }
    } catch {
      // Fall back to disk lookup
    }
  }

  try {
    ensureDirs();
    const files = await fsp.readdir(UPLOADS_DIR);
    const match = files.find((f) => f.startsWith(`${id}.`) || f === id);
    if (!match) {
      res.status(404).json({ success: false, error: 'Image not found.' });
      return;
    }
    const ext = path.extname(match).toLowerCase();
    const content = await fsp.readFile(path.join(UPLOADS_DIR, match));
    res.setHeader('Content-Type', EXT_TO_MIME[ext] || 'application/octet-stream');
    res.setHeader('Content-Length', String(content.length));
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
    res.status(200).send(content);
    return;
  } catch {
    res.status(404).json({ success: false, error: 'Image not found.' });
  }
});

app.post('/api/upload/delete', requireAdmin, jsonParser, async (req, res) => {
  const targetPath = req.body?.path;
  if (typeof targetPath === 'string' && targetPath.startsWith('/api/uploads/')) {
    const id = targetPath.slice('/api/uploads/'.length);
    if (/^[0-9a-f-]{36}$/i.test(id)) {
      await initDbIfConfigured();
      if (dbAvailable && dbPool) {
        await dbPool.query('DELETE FROM site_uploads WHERE id = $1', [id]).catch(() => {});
      }
      const files = await fsp.readdir(UPLOADS_DIR).catch(() => [] as string[]);
      for (const file of files) {
        if (file.startsWith(`${id}.`) || file === id) {
          await fsp.unlink(path.join(UPLOADS_DIR, file)).catch(() => {});
        }
      }
    }
  } else if (typeof targetPath === 'string' && targetPath.startsWith('uploads/')) {
    const resolved = path.resolve(ROOT_DIR, targetPath);
    if (resolved.startsWith(path.resolve(UPLOADS_DIR) + path.sep)) {
      await fsp.unlink(resolved).catch(() => {});
    }
  }
  res.status(200).json({ success: true });
});

app.get('/api/health', async (_req, res) => {
  await initDbIfConfigured();
  res.status(200).json({
    ok: true,
    storage: dbAvailable ? 'postgres' : 'local-file',
    dbConnected: dbAvailable,
    schema: settingsSchema,
    error: dbAvailable ? null : dbLastError,
  });
});

if (!process.env.VERCEL && !process.env.IS_VERCEL_BUNDLE) {
  // Block direct static access to sensitive or internal files
  app.use((req, res, next) => {
    const reqPath = req.path.toLowerCase();
    if (
      reqPath.startsWith('/.git') ||
      reqPath.startsWith('/.env') ||
      reqPath.startsWith('/api/') ||
      reqPath === '/server.ts' ||
      reqPath === '/server.local.js' ||
      reqPath === '/data/admin-credentials.json'
    ) {
      res.status(404).send('Not Found');
      return;
    }
    next();
  });

  app.use(express.static(ROOT_DIR, { extensions: ['html'] }));

  app.get('/', (_req, res) => {
    res.sendFile(path.join(ROOT_DIR, 'index.html'));
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
    void initDbIfConfigured();
  });
}

export const vercelConfig = {
  api: {
    bodyParser: false,
  },
};

export function vercelHandler(req: any, res: any) {
  if (req && typeof req.url === 'string') {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      const subpath = parsed.searchParams.get('__path');
      if (subpath !== null) {
        parsed.searchParams.delete('__path');
        const qs = parsed.searchParams.toString();
        const cleanSubpath = subpath.replace(/^\/+/, '');
        req.url = `/api/${cleanSubpath}${qs ? `?${qs}` : ''}`;
      }
    } catch {
      // Keep original req.url if unparseable
    }
  }

  // Ensure Express can read/assign req.query even if Vercel attached a getter-only descriptor
  if (req) {
    const queryDesc = Object.getOwnPropertyDescriptor(req, 'query');
    if (queryDesc && queryDesc.get && !queryDesc.set && queryDesc.configurable) {
      let existingQuery: any = undefined;
      try {
        existingQuery = req.query;
      } catch {
        existingQuery = undefined;
      }
      delete req.query;
      if (existingQuery && typeof existingQuery === 'object' && !('__path' in existingQuery)) {
        Object.defineProperty(req, 'query', {
          value: existingQuery,
          writable: true,
          enumerable: true,
          configurable: true,
        });
      }
    }
  }

  return app(req, res);
}

export default app;
