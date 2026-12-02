import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { Pool } from 'pg';
import { createClient } from '@insforge/sdk';

export type DbMode = 'postgres' | 'insforge-rest' | 'local-fallback';

export interface DbStatus {
  mode: DbMode;
  connected: boolean;
  provider: string;
  host: string | null;
  envVarUsed: string | null;
  error: string | null;
  tables: {
    site_settings: number;
    trial_requests: number;
    clients: number;
    community_posts: number;
    media_assets: number;
  };
}

export interface TrialRequest {
  id: number;
  company_name: string;
  contact_name: string;
  email: string;
  phone: string;
  plan_interest: string;
  employees_count: string;
  notes: string;
  status: 'new' | 'contacted' | 'qualified' | 'converted';
  created_at: string;
}

export interface ClientRecord {
  id: number;
  name: string;
  industry: 'manufacturing' | 'trading' | 'distributor' | 'construction' | 'services';
  logo_url: string;
  website: string;
  featured: boolean;
  created_at: string;
}

export interface CommunityPost {
  id: number;
  title: string;
  category: 'Announcements' | 'Tips & Tricks' | 'Updates';
  summary: string;
  content: string;
  author: string;
  published_at: string;
}

export interface MediaAsset {
  id: number;
  filename: string;
  mime_type: string;
  data_url: string;
  created_at: string;
}

interface FallbackStore {
  settings: Record<string, any>;
  trial_requests: TrialRequest[];
  clients: ClientRecord[];
  community_posts: CommunityPost[];
  media_assets: MediaAsset[];
  sessions: Array<{ token: string; expires_at: string }>;
  nextId: {
    trial_requests: number;
    clients: number;
    community_posts: number;
    media_assets: number;
  };
}

const SITE_DIR = path.resolve(process.cwd(), 'site');
const SETTINGS_SEED_PATH = path.join(SITE_DIR, 'data', 'site-settings.json');
const FALLBACK_DB_PATH = path.join(SITE_DIR, 'data', 'db-store.json');

const DEFAULT_CLIENTS: Array<Omit<ClientRecord, 'id' | 'created_at'>> = [
  { name: 'Samtek', industry: 'manufacturing', logo_url: 'images/clients/samtek.png', website: '', featured: true },
  { name: 'ASK', industry: 'trading', logo_url: 'images/clients/ask.png', website: '', featured: true },
  { name: 'Mehak Food', industry: 'manufacturing', logo_url: 'images/clients/mehak-food.png', website: '', featured: true },
  { name: 'Safa', industry: 'trading', logo_url: 'images/clients/safa.png', website: '', featured: true },
  { name: 'NORPAK', industry: 'distributor', logo_url: 'images/clients/norpak.png', website: '', featured: true },
  { name: 'Shercon', industry: 'manufacturing', logo_url: 'images/clients/shercon.png', website: '', featured: true },
  { name: 'ITPK', industry: 'trading', logo_url: 'images/clients/itpk.png', website: '', featured: true },
  { name: 'Siduque and Son', industry: 'construction', logo_url: 'images/clients/siduque.png', website: '', featured: true },
  { name: 'SATCO', industry: 'manufacturing', logo_url: 'images/clients/satco.png', website: '', featured: true },
  { name: 'Hydrotech', industry: 'manufacturing', logo_url: 'images/clients/hydrotech.jpeg', website: '', featured: true },
  { name: 'Dar Ul Ehsan', industry: 'trading', logo_url: 'images/clients/dar-ul-ehsan.jpeg', website: '', featured: true },
  { name: 'ZRA', industry: 'construction', logo_url: 'images/clients/zra.jpeg', website: '', featured: true },
  { name: 'LB', industry: 'distributor', logo_url: 'images/clients/lb.png', website: '', featured: true },
  { name: 'Al Asr', industry: 'trading', logo_url: 'images/clients/al-asr.png', website: '', featured: true },
  { name: 'Law', industry: 'construction', logo_url: 'images/clients/law.png', website: '', featured: true },
  { name: 'Parle', industry: 'manufacturing', logo_url: 'images/clients/parle.png', website: '', featured: true },
  { name: 'Amina', industry: 'manufacturing', logo_url: 'images/clients/amina.jpeg', website: '', featured: true },
  { name: 'AR', industry: 'trading', logo_url: 'images/clients/ar.png', website: '', featured: true },
  { name: 'Al Aziz Traders', industry: 'trading', logo_url: 'images/clients/al-aziz.jpeg', website: '', featured: true },
  { name: 'Autonic', industry: 'manufacturing', logo_url: 'images/clients/autonic.jpeg', website: '', featured: true },
  { name: 'Takmeel', industry: 'construction', logo_url: 'images/clients/takmeel.jpeg', website: '', featured: true },
  { name: 'Rukhsar', industry: 'manufacturing', logo_url: 'images/clients/rukhsar.jpeg', website: '', featured: true },
  { name: 'Alhadeed Tech', industry: 'manufacturing', logo_url: 'images/clients/alhadeed.png', website: '', featured: true },
];

const DEFAULT_POSTS: Array<Omit<CommunityPost, 'id' | 'published_at'>> = [
  {
    title: 'Introducing Bins ERP 2.0 - Enhanced Features',
    category: 'Announcements',
    summary: 'We are excited to announce the launch of Bins ERP 2.0 with enhanced features including improved inventory management, real-time analytics, and seamless integration with FBR digital invoicing.',
    content: 'Bins ERP 2.0 brings faster multi-warehouse reconciliation, real-time financial dashboards, and turnkey FBR Digital Invoicing integration.',
    author: 'Bins ERP Team',
  },
  {
    title: 'How to Streamline Your Purchase Management',
    category: 'Tips & Tricks',
    summary: 'Learn how to optimize your purchase management workflow with Bins ERP. From vendor management to purchase orders, discover the best practices for efficient procurement.',
    content: 'Automate purchase requisitions, vendor price comparisons, GRNs, and 3-way invoice matching directly inside the Purchase module.',
    author: 'Product Ops',
  },
  {
    title: 'FBR Digital Invoicing Integration Guide',
    category: 'Updates',
    summary: 'Step-by-step guide to setting up FBR digital invoicing integration with Bins ERP. Ensure compliance with Pakistan\'s tax regulations while automating your invoicing process.',
    content: 'Configure your NTN/STRN credentials once and automatically transmit compliant digital invoices with QR verification codes.',
    author: 'Compliance Engineering',
  },
  {
    title: 'Inventory Management Best Practices',
    category: 'Tips & Tricks',
    summary: 'Master your inventory with these proven strategies. Learn about stock optimization, reorder points, and how to use Bins ERP\'s inventory reports for better decision-making.',
    content: 'Use minimum stock alerts, batch tracking, and warehouse transfer approvals to eliminate dead stock and stockouts.',
    author: 'Supply Chain Team',
  },
  {
    title: 'Bins ERP Mobile App - Order Booking on the Go',
    category: 'Announcements',
    summary: 'Download our new mobile app for order booking. Sales representatives can now place orders directly from their phones, with automatic sync to the main ERP system.',
    content: 'Built with offline-first local storage and live field route tracking so sales reps never miss an order even in low-connectivity zones.',
    author: 'Mobile Team',
  },
  {
    title: 'HR Module - New Features for Employee Management',
    category: 'Updates',
    summary: 'Explore the new features in our HR module including employee categories, department management, and comprehensive workforce analytics for better human resource planning.',
    content: 'Manage attendance, shifts, payroll runs, deductions, and employee loan ledgers from one unified HR console.',
    author: 'HR Solutions Team',
  },
];

function readSeedSettings(): Record<string, any> {
  try {
    return JSON.parse(fs.readFileSync(SETTINGS_SEED_PATH, 'utf8'));
  } catch {
    return {};
  }
}

function normalizeDbValue(raw: string): string {
  let v = raw.trim();
  // Handle accidental KEY=VALUE paste inside Secret value
  const kvMatch = v.match(/^[A-Z0-9_]+\s*=\s*(.+)$/i);
  if (kvMatch && !/^https?:\/\//i.test(v) && !/^postgres(ql)?:\/\//i.test(v)) {
    v = kvMatch[1].trim();
  }
  // Handle accidental `psql '...'` copy-paste
  const psqlMatch = v.match(/^psql\s+['"]?(postgres(?:ql)?:\/\/[^'"\s]+)['"]?$/i);
  if (psqlMatch) {
    v = psqlMatch[1];
  }
  // Strip wrapping quotes
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    v = v.slice(1, -1).trim();
  }
  // Handle bare InsForge hostname without https://
  if (/^[a-z0-9.-]+\.insforge\.(app|dev|io)(\/.*)?$/i.test(v)) {
    v = 'https://' + v;
  }
  return v;
}

function detectDatabaseConfig(): { url: string | null; envVarUsed: string | null; apiKey: string | null } {
  const priorityKeys = [
    'INSFORGE_DATABASE_URL',
    'INSFORGE_DB_URL',
    'DATABASE_URL',
    'INSFORGE_URL',
    'POSTGRES_URL',
    'PG_URL',
  ];

  let envVarUsed: string | null = null;
  let url: string | null = null;

  for (const key of priorityKeys) {
    const val = process.env[key]?.trim();
    if (val) {
      envVarUsed = key;
      url = normalizeDbValue(val);
      break;
    }
  }

  if (!url) {
    for (const [key, raw] of Object.entries(process.env)) {
      if (/insforge/i.test(key) && /url|db|uri|conn/i.test(key) && raw?.trim()) {
        envVarUsed = key;
        url = normalizeDbValue(raw.trim());
        break;
      }
    }
  }

  const apiKey =
    process.env.INSFORGE_API_KEY?.trim() ||
    process.env.INSFORGE_ANON_KEY?.trim() ||
    process.env.INSFORGE_SECRET_KEY?.trim() ||
    process.env.INSFORGE_SERVICE_KEY?.trim() ||
    null;

  return { url, envVarUsed, apiKey };
}

function sanitizeHost(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    return parsed.host || null;
  } catch {
    return null;
  }
}

class DatabaseManager {
  private mode: DbMode = 'local-fallback';
  private pool: Pool | null = null;
  private insforgeClient: ReturnType<typeof createClient> | null = null;
  private insforgeBaseUrl: string | null = null;
  private insforgeApiKey: string | null = null;
  private envVarUsed: string | null = null;
  private host: string | null = null;
  private lastError: string | null = null;
  private initialized = false;
  private fallbackStore: FallbackStore | null = null;

  async init(): Promise<void> {
    if (this.initialized) return;

    const { url, envVarUsed, apiKey } = detectDatabaseConfig();
    this.envVarUsed = envVarUsed;
    this.insforgeApiKey = apiKey;

    if (url && /^postgres(ql)?:\/\//i.test(url)) {
      this.host = sanitizeHost(url);
      const connected = await this.initPostgres(url);
      if (connected) {
        this.mode = 'postgres';
        this.initialized = true;
        return;
      }
    } else if (url && /^https?:\/\//i.test(url)) {
      this.host = sanitizeHost(url);
      this.insforgeBaseUrl = url.replace(/\/+$/, '');
      const connected = await this.initInsforgeRest(this.insforgeBaseUrl, apiKey);
      if (connected) {
        this.mode = 'insforge-rest';
        this.initialized = true;
        return;
      }
    } else if (!url) {
      this.lastError =
        'No INSFORGE_DATABASE_URL or DATABASE_URL environment variable detected in runtime; using local fallback store.';
    } else {
      this.lastError = `Unrecognized database URL scheme in ${envVarUsed || 'secret'}. Expected postgresql:// or https://.`;
    }

    this.initFallbackStore();
    this.mode = 'local-fallback';
    this.initialized = true;
  }

  private async initPostgres(connectionString: string): Promise<boolean> {
    const tryConnect = async (sslConfig: false | { rejectUnauthorized: boolean }) => {
      const candidate = new Pool({
        connectionString,
        ssl: sslConfig,
        max: 5,
        connectionTimeoutMillis: 6000,
        idleTimeoutMillis: 30000,
      });
      await candidate.query('SELECT 1');
      return candidate;
    };

    try {
      try {
        this.pool = await tryConnect({ rejectUnauthorized: false });
      } catch (sslErr: any) {
        if (/does not support SSL/i.test(sslErr?.message || '')) {
          this.pool = await tryConnect(false);
        } else {
          throw sslErr;
        }
      }

      await this.ensurePostgresSchema();
      await this.seedPostgresIfEmpty();
      this.lastError = null;
      console.log(`[DB] Connected to PostgreSQL (${this.host || 'remote'}) via ${this.envVarUsed}`);
      return true;
    } catch (err: any) {
      this.lastError = err?.message || 'Failed to connect to PostgreSQL';
      console.warn(`[DB] PostgreSQL connection failed (${this.lastError}). Falling back to local store.`);
      if (this.pool) {
        await this.pool.end().catch(() => {});
        this.pool = null;
      }
      return false;
    }
  }

  private async ensurePostgresSchema(): Promise<void> {
    if (!this.pool) return;
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS site_settings (
        id TEXT PRIMARY KEY,
        data JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS trial_requests (
        id SERIAL PRIMARY KEY,
        company_name TEXT NOT NULL,
        contact_name TEXT NOT NULL,
        email TEXT NOT NULL,
        phone TEXT DEFAULT '',
        plan_interest TEXT DEFAULT 'Yearly Plan',
        employees_count TEXT DEFAULT '1-25',
        notes TEXT DEFAULT '',
        status TEXT NOT NULL DEFAULT 'new',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS clients (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        industry TEXT NOT NULL DEFAULT 'manufacturing',
        logo_url TEXT DEFAULT '',
        website TEXT DEFAULT '',
        featured BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS community_posts (
        id SERIAL PRIMARY KEY,
        title TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'Announcements',
        summary TEXT NOT NULL,
        content TEXT DEFAULT '',
        author TEXT NOT NULL DEFAULT 'Bins ERP Team',
        published_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS media_assets (
        id SERIAL PRIMARY KEY,
        filename TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        data_url TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS admin_sessions (
        token TEXT PRIMARY KEY,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        expires_at TIMESTAMPTZ NOT NULL
      );
    `);
  }

  private async seedPostgresIfEmpty(): Promise<void> {
    if (!this.pool) return;

    const settingsCount = await this.pool.query('SELECT COUNT(*)::int AS cnt FROM site_settings');
    if (settingsCount.rows[0].cnt === 0) {
      const seed = readSeedSettings();
      await this.pool.query('INSERT INTO site_settings (id, data) VALUES ($1, $2::jsonb)', [
        'default',
        JSON.stringify(seed),
      ]);
    }

    const clientsCount = await this.pool.query('SELECT COUNT(*)::int AS cnt FROM clients');
    if (clientsCount.rows[0].cnt === 0) {
      for (const c of DEFAULT_CLIENTS) {
        await this.pool.query(
          'INSERT INTO clients (name, industry, logo_url, website, featured) VALUES ($1, $2, $3, $4, $5)',
          [c.name, c.industry, c.logo_url, c.website, c.featured]
        );
      }
    }

    const postsCount = await this.pool.query('SELECT COUNT(*)::int AS cnt FROM community_posts');
    if (postsCount.rows[0].cnt === 0) {
      for (const p of DEFAULT_POSTS) {
        await this.pool.query(
          'INSERT INTO community_posts (title, category, summary, content, author) VALUES ($1, $2, $3, $4, $5)',
          [p.title, p.category, p.summary, p.content, p.author]
        );
      }
    }
  }

  private async initInsforgeRest(baseUrl: string, apiKey: string | null): Promise<boolean> {
    try {
      this.insforgeClient = createClient({
        baseUrl,
        anonKey: apiKey || undefined,
      });

      // Verify connectivity via InsForge database records endpoint
      const { error } = await this.insforgeClient.database
        .from('site_settings')
        .select('id')
        .limit(1);

      if (error && !/does not exist|42P01|PGRST/i.test(error.message || '')) {
        throw new Error(error.message || 'InsForge REST connectivity check failed');
      }

      // If site_settings is empty, try seeding
      const { data: existingSettings, error: selectErr } = await this.insforgeClient.database
        .from('site_settings')
        .select('id')
        .eq('id', 'default')
        .limit(1);

      if (selectErr) {
        this.lastError = `Connected to InsForge REST (${this.host}), but table query failed: ${selectErr.message}`;
        return false;
      }

      if (!existingSettings || existingSettings.length === 0) {
        const seed = readSeedSettings();
        await this.insforgeClient.database
          .from('site_settings')
          .insert([{ id: 'default', data: seed }]);
      }

      const { count: clientCount } = await this.insforgeClient.database
        .from('clients')
        .select('id', { count: 'exact', head: true });
      if ((clientCount ?? 0) === 0) {
        await this.insforgeClient.database.from('clients').insert(DEFAULT_CLIENTS);
      }

      const { count: postCount } = await this.insforgeClient.database
        .from('community_posts')
        .select('id', { count: 'exact', head: true });
      if ((postCount ?? 0) === 0) {
        await this.insforgeClient.database.from('community_posts').insert(DEFAULT_POSTS);
      }

      this.lastError = null;
      console.log(`[DB] Connected to InsForge REST (${this.host}) via ${this.envVarUsed}`);
      return true;
    } catch (err: any) {
      this.lastError = err?.message || 'Failed to connect to InsForge REST API';
      console.warn(`[DB] InsForge REST connection failed (${this.lastError}). Falling back to local store.`);
      this.insforgeClient = null;
      return false;
    }
  }

  private initFallbackStore(): void {
    try {
      if (fs.existsSync(FALLBACK_DB_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(FALLBACK_DB_PATH, 'utf8'));
        this.fallbackStore = parsed;
        return;
      }
    } catch {
      // recreate below
    }

    const now = new Date().toISOString();
    this.fallbackStore = {
      settings: readSeedSettings(),
      trial_requests: [],
      clients: DEFAULT_CLIENTS.map((c, idx) => ({ ...c, id: idx + 1, created_at: now })),
      community_posts: DEFAULT_POSTS.map((p, idx) => ({ ...p, id: idx + 1, published_at: now })),
      media_assets: [],
      sessions: [],
      nextId: {
        trial_requests: 1,
        clients: DEFAULT_CLIENTS.length + 1,
        community_posts: DEFAULT_POSTS.length + 1,
        media_assets: 1,
      },
    };
    this.persistFallback();
  }

  private persistFallback(): void {
    if (!this.fallbackStore) return;
    fs.mkdirSync(path.dirname(FALLBACK_DB_PATH), { recursive: true });
    fs.writeFileSync(FALLBACK_DB_PATH, JSON.stringify(this.fallbackStore, null, 2), 'utf8');
    // Keep site-settings.json synchronized as well
    fs.writeFileSync(SETTINGS_SEED_PATH, JSON.stringify(this.fallbackStore.settings, null, 2), 'utf8');
  }

  // ===== STATUS =====
  async getStatus(): Promise<DbStatus> {
    await this.init();
    if (this.mode === 'postgres' && this.pool) {
      const [s, t, c, p, m] = await Promise.all([
        this.pool.query('SELECT COUNT(*)::int AS cnt FROM site_settings'),
        this.pool.query('SELECT COUNT(*)::int AS cnt FROM trial_requests'),
        this.pool.query('SELECT COUNT(*)::int AS cnt FROM clients'),
        this.pool.query('SELECT COUNT(*)::int AS cnt FROM community_posts'),
        this.pool.query('SELECT COUNT(*)::int AS cnt FROM media_assets'),
      ]);
      return {
        mode: 'postgres',
        connected: true,
        provider: 'InsForge PostgreSQL',
        host: this.host,
        envVarUsed: this.envVarUsed,
        error: null,
        tables: {
          site_settings: s.rows[0].cnt,
          trial_requests: t.rows[0].cnt,
          clients: c.rows[0].cnt,
          community_posts: p.rows[0].cnt,
          media_assets: m.rows[0].cnt,
        },
      };
    }

    if (this.mode === 'insforge-rest' && this.insforgeClient) {
      const [s, t, c, p, m] = await Promise.all([
        this.insforgeClient.database.from('site_settings').select('id', { count: 'exact', head: true }),
        this.insforgeClient.database.from('trial_requests').select('id', { count: 'exact', head: true }),
        this.insforgeClient.database.from('clients').select('id', { count: 'exact', head: true }),
        this.insforgeClient.database.from('community_posts').select('id', { count: 'exact', head: true }),
        this.insforgeClient.database.from('media_assets').select('id', { count: 'exact', head: true }),
      ]);
      return {
        mode: 'insforge-rest',
        connected: true,
        provider: 'InsForge REST API',
        host: this.host,
        envVarUsed: this.envVarUsed,
        error: null,
        tables: {
          site_settings: s.count ?? 0,
          trial_requests: t.count ?? 0,
          clients: c.count ?? 0,
          community_posts: p.count ?? 0,
          media_assets: m.count ?? 0,
        },
      };
    }

    const st = this.fallbackStore!;
    return {
      mode: 'local-fallback',
      connected: false,
      provider: 'Local JSON Store (Fallback)',
      host: this.host,
      envVarUsed: this.envVarUsed,
      error: this.lastError,
      tables: {
        site_settings: Object.keys(st.settings).length > 0 ? 1 : 0,
        trial_requests: st.trial_requests.length,
        clients: st.clients.length,
        community_posts: st.community_posts.length,
        media_assets: st.media_assets.length,
      },
    };
  }

  // ===== AUTH SESSIONS =====
  async createSession(): Promise<string> {
    await this.init();
    const token = 'bins-' + crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7).toISOString(); // 7 days

    if (this.mode === 'postgres' && this.pool) {
      await this.pool.query('DELETE FROM admin_sessions WHERE expires_at < NOW()');
      await this.pool.query('INSERT INTO admin_sessions (token, expires_at) VALUES ($1, $2)', [
        token,
        expiresAt,
      ]);
      return token;
    }

    if (this.mode === 'insforge-rest' && this.insforgeClient) {
      await this.insforgeClient.database
        .from('admin_sessions')
        .insert([{ token, expires_at: expiresAt }]);
      return token;
    }

    this.fallbackStore!.sessions = this.fallbackStore!.sessions.filter(
      (s) => new Date(s.expires_at).getTime() > Date.now()
    );
    this.fallbackStore!.sessions.push({ token, expires_at: expiresAt });
    this.persistFallback();
    return token;
  }

  async verifySession(token: string | undefined): Promise<boolean> {
    if (!token) return false;
    await this.init();

    if (this.mode === 'postgres' && this.pool) {
      const res = await this.pool.query(
        'SELECT 1 FROM admin_sessions WHERE token = $1 AND expires_at > NOW() LIMIT 1',
        [token]
      );
      return res.rowCount! > 0;
    }

    if (this.mode === 'insforge-rest' && this.insforgeClient) {
      const { data } = await this.insforgeClient.database
        .from('admin_sessions')
        .select('token, expires_at')
        .eq('token', token)
        .limit(1);
      if (!data?.length) return false;
      return new Date(data[0].expires_at).getTime() > Date.now();
    }

    const found = this.fallbackStore!.sessions.find((s) => s.token === token);
    return !!found && new Date(found.expires_at).getTime() > Date.now();
  }

  async deleteSession(token: string | undefined): Promise<void> {
    if (!token) return;
    await this.init();

    if (this.mode === 'postgres' && this.pool) {
      await this.pool.query('DELETE FROM admin_sessions WHERE token = $1', [token]);
      return;
    }

    if (this.mode === 'insforge-rest' && this.insforgeClient) {
      await this.insforgeClient.database.from('admin_sessions').delete().eq('token', token);
      return;
    }

    this.fallbackStore!.sessions = this.fallbackStore!.sessions.filter((s) => s.token !== token);
    this.persistFallback();
  }

  // ===== SITE SETTINGS =====
  async getSettings(): Promise<Record<string, any>> {
    await this.init();

    if (this.mode === 'postgres' && this.pool) {
      const res = await this.pool.query('SELECT data FROM site_settings WHERE id = $1', ['default']);
      return res.rows[0]?.data || readSeedSettings();
    }

    if (this.mode === 'insforge-rest' && this.insforgeClient) {
      const { data } = await this.insforgeClient.database
        .from('site_settings')
        .select('data')
        .eq('id', 'default')
        .limit(1);
      return data?.[0]?.data || readSeedSettings();
    }

    return this.fallbackStore!.settings;
  }

  async saveSettings(merged: Record<string, any>): Promise<Record<string, any>> {
    await this.init();

    if (this.mode === 'postgres' && this.pool) {
      await this.pool.query(
        `INSERT INTO site_settings (id, data, updated_at)
         VALUES ($1, $2::jsonb, NOW())
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
        ['default', JSON.stringify(merged)]
      );
      return merged;
    }

    if (this.mode === 'insforge-rest' && this.insforgeClient) {
      const { data: existing } = await this.insforgeClient.database
        .from('site_settings')
        .select('id')
        .eq('id', 'default')
        .limit(1);

      if (existing && existing.length > 0) {
        const { error } = await this.insforgeClient.database
          .from('site_settings')
          .update({ data: merged, updated_at: new Date().toISOString() })
          .eq('id', 'default');
        if (error) throw new Error(error.message);
      } else {
        const { error } = await this.insforgeClient.database
          .from('site_settings')
          .insert([{ id: 'default', data: merged }]);
        if (error) throw new Error(error.message);
      }
      return merged;
    }

    this.fallbackStore!.settings = merged;
    this.persistFallback();
    return merged;
  }

  // ===== TRIAL REQUESTS =====
  async listTrialRequests(): Promise<TrialRequest[]> {
    await this.init();
    if (this.mode === 'postgres' && this.pool) {
      const res = await this.pool.query('SELECT * FROM trial_requests ORDER BY created_at DESC');
      return res.rows;
    }
    if (this.mode === 'insforge-rest' && this.insforgeClient) {
      const { data } = await this.insforgeClient.database
        .from('trial_requests')
        .select('*')
        .order('created_at', { ascending: false });
      return (data as TrialRequest[]) || [];
    }
    return [...this.fallbackStore!.trial_requests].sort((a, b) => b.id - a.id);
  }

  async createTrialRequest(input: {
    company_name: string;
    contact_name: string;
    email: string;
    phone?: string;
    plan_interest?: string;
    employees_count?: string;
    notes?: string;
  }): Promise<TrialRequest> {
    await this.init();
    const record = {
      company_name: input.company_name.trim(),
      contact_name: input.contact_name.trim(),
      email: input.email.trim(),
      phone: (input.phone || '').trim(),
      plan_interest: (input.plan_interest || 'Yearly Plan').trim(),
      employees_count: (input.employees_count || '1-25').trim(),
      notes: (input.notes || '').trim(),
      status: 'new' as const,
    };

    if (this.mode === 'postgres' && this.pool) {
      const res = await this.pool.query(
        `INSERT INTO trial_requests (company_name, contact_name, email, phone, plan_interest, employees_count, notes, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [
          record.company_name,
          record.contact_name,
          record.email,
          record.phone,
          record.plan_interest,
          record.employees_count,
          record.notes,
          record.status,
        ]
      );
      return res.rows[0];
    }

    if (this.mode === 'insforge-rest' && this.insforgeClient) {
      const { data, error } = await this.insforgeClient.database
        .from('trial_requests')
        .insert([record])
        .select();
      if (error) throw new Error(error.message);
      return data![0] as TrialRequest;
    }

    const created: TrialRequest = {
      id: this.fallbackStore!.nextId.trial_requests++,
      ...record,
      created_at: new Date().toISOString(),
    };
    this.fallbackStore!.trial_requests.unshift(created);
    this.persistFallback();
    return created;
  }

  async updateTrialStatus(id: number, status: TrialRequest['status']): Promise<TrialRequest | null> {
    await this.init();
    if (this.mode === 'postgres' && this.pool) {
      const res = await this.pool.query(
        'UPDATE trial_requests SET status = $1 WHERE id = $2 RETURNING *',
        [status, id]
      );
      return res.rows[0] || null;
    }
    if (this.mode === 'insforge-rest' && this.insforgeClient) {
      const { data } = await this.insforgeClient.database
        .from('trial_requests')
        .update({ status })
        .eq('id', id)
        .select();
      return (data?.[0] as TrialRequest) || null;
    }
    const item = this.fallbackStore!.trial_requests.find((t) => t.id === id);
    if (!item) return null;
    item.status = status;
    this.persistFallback();
    return item;
  }

  async deleteTrialRequest(id: number): Promise<void> {
    await this.init();
    if (this.mode === 'postgres' && this.pool) {
      await this.pool.query('DELETE FROM trial_requests WHERE id = $1', [id]);
      return;
    }
    if (this.mode === 'insforge-rest' && this.insforgeClient) {
      await this.insforgeClient.database.from('trial_requests').delete().eq('id', id);
      return;
    }
    this.fallbackStore!.trial_requests = this.fallbackStore!.trial_requests.filter((t) => t.id !== id);
    this.persistFallback();
  }

  // ===== CLIENTS =====
  async listClients(): Promise<ClientRecord[]> {
    await this.init();
    if (this.mode === 'postgres' && this.pool) {
      const res = await this.pool.query('SELECT * FROM clients ORDER BY id ASC');
      return res.rows;
    }
    if (this.mode === 'insforge-rest' && this.insforgeClient) {
      const { data } = await this.insforgeClient.database
        .from('clients')
        .select('*')
        .order('id', { ascending: true });
      return (data as ClientRecord[]) || [];
    }
    return this.fallbackStore!.clients;
  }

  async createClient(input: {
    name: string;
    industry: ClientRecord['industry'];
    logo_url?: string;
    website?: string;
  }): Promise<ClientRecord> {
    await this.init();
    const record = {
      name: input.name.trim(),
      industry: input.industry,
      logo_url: (input.logo_url || '').trim(),
      website: (input.website || '').trim(),
      featured: true,
    };

    if (this.mode === 'postgres' && this.pool) {
      const res = await this.pool.query(
        `INSERT INTO clients (name, industry, logo_url, website, featured)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [record.name, record.industry, record.logo_url, record.website, record.featured]
      );
      return res.rows[0];
    }

    if (this.mode === 'insforge-rest' && this.insforgeClient) {
      const { data, error } = await this.insforgeClient.database
        .from('clients')
        .insert([record])
        .select();
      if (error) throw new Error(error.message);
      return data![0] as ClientRecord;
    }

    const created: ClientRecord = {
      id: this.fallbackStore!.nextId.clients++,
      ...record,
      created_at: new Date().toISOString(),
    };
    this.fallbackStore!.clients.push(created);
    this.persistFallback();
    return created;
  }

  async deleteClient(id: number): Promise<void> {
    await this.init();
    if (this.mode === 'postgres' && this.pool) {
      await this.pool.query('DELETE FROM clients WHERE id = $1', [id]);
      return;
    }
    if (this.mode === 'insforge-rest' && this.insforgeClient) {
      await this.insforgeClient.database.from('clients').delete().eq('id', id);
      return;
    }
    this.fallbackStore!.clients = this.fallbackStore!.clients.filter((c) => c.id !== id);
    this.persistFallback();
  }

  // ===== COMMUNITY POSTS =====
  async listCommunityPosts(): Promise<CommunityPost[]> {
    await this.init();
    if (this.mode === 'postgres' && this.pool) {
      const res = await this.pool.query('SELECT * FROM community_posts ORDER BY published_at DESC, id DESC');
      return res.rows;
    }
    if (this.mode === 'insforge-rest' && this.insforgeClient) {
      const { data } = await this.insforgeClient.database
        .from('community_posts')
        .select('*')
        .order('published_at', { ascending: false });
      return (data as CommunityPost[]) || [];
    }
    return [...this.fallbackStore!.community_posts].sort((a, b) => b.id - a.id);
  }

  async createCommunityPost(input: {
    title: string;
    category: CommunityPost['category'];
    summary: string;
    content?: string;
    author?: string;
  }): Promise<CommunityPost> {
    await this.init();
    const record = {
      title: input.title.trim(),
      category: input.category,
      summary: input.summary.trim(),
      content: (input.content || input.summary).trim(),
      author: (input.author || 'Bins ERP Team').trim(),
    };

    if (this.mode === 'postgres' && this.pool) {
      const res = await this.pool.query(
        `INSERT INTO community_posts (title, category, summary, content, author)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [record.title, record.category, record.summary, record.content, record.author]
      );
      return res.rows[0];
    }

    if (this.mode === 'insforge-rest' && this.insforgeClient) {
      const { data, error } = await this.insforgeClient.database
        .from('community_posts')
        .insert([record])
        .select();
      if (error) throw new Error(error.message);
      return data![0] as CommunityPost;
    }

    const created: CommunityPost = {
      id: this.fallbackStore!.nextId.community_posts++,
      ...record,
      published_at: new Date().toISOString(),
    };
    this.fallbackStore!.community_posts.unshift(created);
    this.persistFallback();
    return created;
  }

  async deleteCommunityPost(id: number): Promise<void> {
    await this.init();
    if (this.mode === 'postgres' && this.pool) {
      await this.pool.query('DELETE FROM community_posts WHERE id = $1', [id]);
      return;
    }
    if (this.mode === 'insforge-rest' && this.insforgeClient) {
      await this.insforgeClient.database.from('community_posts').delete().eq('id', id);
      return;
    }
    this.fallbackStore!.community_posts = this.fallbackStore!.community_posts.filter((p) => p.id !== id);
    this.persistFallback();
  }

  // ===== MEDIA ASSETS =====
  async saveMediaAsset(filename: string, mimeType: string, buffer: Buffer): Promise<number> {
    await this.init();
    const dataUrl = `data:${mimeType};base64,${buffer.toString('base64')}`;

    if (this.mode === 'postgres' && this.pool) {
      const res = await this.pool.query(
        'INSERT INTO media_assets (filename, mime_type, data_url) VALUES ($1, $2, $3) RETURNING id',
        [filename, mimeType, dataUrl]
      );
      return res.rows[0].id;
    }

    if (this.mode === 'insforge-rest' && this.insforgeClient) {
      const { data, error } = await this.insforgeClient.database
        .from('media_assets')
        .insert([{ filename, mime_type: mimeType, data_url: dataUrl }])
        .select('id');
      if (error) throw new Error(error.message);
      return data![0].id;
    }

    const id = this.fallbackStore!.nextId.media_assets++;
    this.fallbackStore!.media_assets.push({
      id,
      filename,
      mime_type: mimeType,
      data_url: dataUrl,
      created_at: new Date().toISOString(),
    });
    this.persistFallback();
    return id;
  }

  async getMediaAsset(id: number): Promise<{ mime_type: string; buffer: Buffer } | null> {
    await this.init();
    let row: { mime_type: string; data_url: string } | null = null;

    if (this.mode === 'postgres' && this.pool) {
      const res = await this.pool.query('SELECT mime_type, data_url FROM media_assets WHERE id = $1', [id]);
      row = res.rows[0] || null;
    } else if (this.mode === 'insforge-rest' && this.insforgeClient) {
      const { data } = await this.insforgeClient.database
        .from('media_assets')
        .select('mime_type, data_url')
        .eq('id', id)
        .limit(1);
      row = (data?.[0] as { mime_type: string; data_url: string }) || null;
    } else {
      const found = this.fallbackStore!.media_assets.find((m) => m.id === id);
      row = found ? { mime_type: found.mime_type, data_url: found.data_url } : null;
    }

    if (!row) return null;
    const base64Part = row.data_url.split(',')[1] || '';
    return {
      mime_type: row.mime_type,
      buffer: Buffer.from(base64Part, 'base64'),
    };
  }
}

export const db = new DatabaseManager();
