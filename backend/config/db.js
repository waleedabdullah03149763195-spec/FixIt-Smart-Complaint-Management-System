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
    return {
      connectionString: databaseUrl,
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
export async function connectDB() {
  try {
    const result = await pool.query(
      'SELECT current_database() AS database, inet_server_addr() AS host'
    )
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
