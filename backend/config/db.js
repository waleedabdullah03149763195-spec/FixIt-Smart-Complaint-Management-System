import pg from 'pg'

const { Pool } = pg

/**
 * PostgreSQL connection pool for FixIt.
 *
 * Configuration (in order of priority):
 *   1. DATABASE_URL — e.g. postgresql://fixit_user:secret@localhost:5432/fixit_db
 *   2. Individual PG* variables: PGHOST, PGPORT, PGUSER, PGPASSWORD, PGDATABASE
 *   3. Sensible local defaults (database `fixit_db`, user `fixit`)
 *
 * Never put credentials in code — they come from the environment / .env only.
 */
function buildPoolConfig() {
  // TEST_DATABASE_URL is honoured too, so `npm test` can point at a
  // throwaway database without touching the dev DATABASE_URL.
  const databaseUrl =
    process.env.DATABASE_URL?.trim() || process.env.TEST_DATABASE_URL?.trim()
  if (databaseUrl) {
    // Cloud PostgreSQL (Supabase, Neon, ...) requires SSL. Enable it when
    // the URL asks for it, DATABASE_SSL=true is set, or the host is a
    // known cloud provider — local PostgreSQL stays plain.
    const needsSsl =
      process.env.DATABASE_SSL === 'true' ||
      /sslmode=(require|verify-ca|verify-full)/i.test(databaseUrl) ||
      /(supabase\.(co|com)|neon\.tech)/i.test(databaseUrl)
    return {
      connectionString: databaseUrl,
      ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
      max: Number(process.env.PGPOOL_MAX) || 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 8_000,
    }
  }

  return {
    host: process.env.PGHOST || 'localhost',
    port: Number(process.env.PGPORT) || 5432,
    user: process.env.PGUSER || 'fixit',
    password: process.env.PGPASSWORD || undefined,
    database: process.env.PGDATABASE || 'fixit_db',
    max: Number(process.env.PGPOOL_MAX) || 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 8_000,
  }
}

export const pool = new Pool(buildPoolConfig())

pool.on('error', (error) => {
  console.error(`[FixIt DB] Unexpected pool error: ${error.message}`)
})

/** Run a parameterized query. Always use $1, $2, ... placeholders. */
export async function query(text, params = []) {
  return pool.query(text, params)
}

/** True when the pool can reach PostgreSQL right now. */
export async function isDbConnected() {
  try {
    await pool.query('SELECT 1')
    return true
  } catch {
    return false
  }
}

/**
 * Test the database connection and report the result.
 * Returns { connected, host, database, error } — same shape as before,
 * so server.js and the health endpoint keep working unchanged.
 */
let migrationsPromise = null
/** Add columns newer code needs; safe to call repeatedly (once per instance). */
export function ensureMigrations() {
  if (!migrationsPromise) {
    migrationsPromise = (async () => {
      for (const sql of [
        "ALTER TABLE complaints ADD COLUMN IF NOT EXISTS attachments JSONB NOT NULL DEFAULT '[]'::jsonb",
        'ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT',
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS settings JSONB NOT NULL DEFAULT '{}'::jsonb",
        'ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE',
        "ALTER TABLE complaints ADD COLUMN IF NOT EXISTS reporter_phone VARCHAR(30)",
        "ALTER TABLE complaints ADD COLUMN IF NOT EXISTS admin_remarks JSONB NOT NULL DEFAULT '[]'::jsonb",
        "ALTER TABLE feedback ADD COLUMN IF NOT EXISTS admin_note TEXT NOT NULL DEFAULT ''",
        'ALTER TABLE feedback ADD COLUMN IF NOT EXISTS reviewed BOOLEAN NOT NULL DEFAULT FALSE',
        "CREATE TABLE IF NOT EXISTS system_settings (id INTEGER PRIMARY KEY CHECK (id = 1), settings JSONB NOT NULL DEFAULT '{}'::jsonb, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())",
        "CREATE TABLE IF NOT EXISTS contact_messages (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), full_name VARCHAR(100) NOT NULL, email VARCHAR(254) NOT NULL, subject VARCHAR(150) NOT NULL, message TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())",
        'CREATE INDEX IF NOT EXISTS idx_contact_messages_created_at ON contact_messages (created_at DESC)',
        'ALTER TABLE users ADD COLUMN IF NOT EXISTS manager_id UUID REFERENCES users (id) ON DELETE SET NULL',
        'CREATE INDEX IF NOT EXISTS idx_users_manager_id ON users (manager_id)',
        `CREATE TABLE IF NOT EXISTS assignment_history (
           id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
           complaint_id UUID NOT NULL REFERENCES complaints (id) ON DELETE CASCADE,
           technician_id UUID REFERENCES users (id) ON DELETE SET NULL,
           assigned_by UUID REFERENCES users (id) ON DELETE SET NULL,
           action VARCHAR(20) NOT NULL CHECK (action IN ('assigned','reassigned','unassigned')),
           created_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
        'CREATE INDEX IF NOT EXISTS idx_assignment_history_complaint ON assignment_history (complaint_id, created_at DESC)',
        // Backfill: link a technician to the manager of the same
        // department only when exactly one such manager exists
        // (unambiguous); otherwise leave unlinked for admin to set.
        `UPDATE users t SET manager_id = m.id
           FROM users m
          WHERE t.role = 'technician' AND t.manager_id IS NULL
            AND m.role = 'manager'
            AND LOWER(m.department) = LOWER(t.department) AND t.department <> ''
            AND (SELECT COUNT(*) FROM users m2
                  WHERE m2.role = 'manager'
                    AND LOWER(m2.department) = LOWER(t.department)) = 1`,
      ]) {
        await pool.query(sql).catch(() => {})
      }
    })()
  }
  return migrationsPromise
}

export async function connectDB() {
  try {
    const result = await pool.query(
      'SELECT current_database() AS database, inet_server_addr() AS host'
    )
    await ensureMigrations()
    const row = result.rows[0] || {}
    return {
      connected: true,
      host: row.host || process.env.PGHOST || 'localhost',
      database: row.database || process.env.PGDATABASE || 'fixit_db',
    }
  } catch (error) {
    return {
      connected: false,
      error:
        error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND'
          ? 'Could not reach PostgreSQL. Is it running on the configured host/port?'
          : error.message || 'Unable to connect to PostgreSQL.',
    }
  }
}

/**
 * Live database status for GET /api/health.
 * Shape kept compatible with the old Mongoose version:
 * { state: 'connected' | 'disconnected', readyState: 1 | 0, name }
 */
export async function getDatabaseStatus() {
  try {
    const result = await pool.query('SELECT current_database() AS name')
    return {
      state: 'connected',
      readyState: 1,
      name: result.rows[0]?.name || null,
    }
  } catch {
    return { state: 'disconnected', readyState: 0, name: null }
  }
}
