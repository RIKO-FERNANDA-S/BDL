import 'dotenv/config'
import pg from 'pg'

const { Pool } = pg

const DATABASE_URL = process.env.DATABASE_URL
if (!DATABASE_URL) {
  throw new Error('DATABASE_URL belum diatur di file be/.env')
}

function buildPoolerConfig() {
  const parsed = new URL(DATABASE_URL)
  const ref = parsed.hostname.replace(/^db\./, '').replace(/\.supabase\.co$/, '')
  const poolerHost = process.env.SUPABASE_POOLER_HOST
  if (!poolerHost || !ref) return null

  const poolerPort = Number(process.env.SUPABASE_POOLER_PORT || 5432)
  const dbName = parsed.pathname.replace(/^\//, '') || 'postgres'
  const baseUser = decodeURIComponent(parsed.username || 'postgres')
  const user = baseUser.includes('.') ? baseUser : `${baseUser}.${ref}`

  return {
    host: poolerHost,
    port: poolerPort,
    user,
    password: decodeURIComponent(parsed.password || ''),
    database: dbName,
    ssl: { rejectUnauthorized: false },
    max: POOL_MAX,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 8000,
  }
}

// Pengaturan opsional untuk server online (mis. Vercel). Bila tidak diisi, perilaku sama seperti semula.
//   DB_MODE=pooler : langsung memakai Supabase Pooler (IPv4) tanpa mencoba koneksi direct (IPv6) dulu
//   DB_POOL_MAX    : jumlah koneksi maksimum per server (bawaan 10; di Vercel cukup 3)
const POOL_MAX = Number(process.env.DB_POOL_MAX || 10)
const LANGSUNG_POOLER = String(process.env.DB_MODE || '').toLowerCase() === 'pooler'

let activePool = null
let activeMode = 'uninitialized'
let activeHost = ''
let initPromise = null

function createDirectPool() {
  const parsed = new URL(DATABASE_URL)
  activeHost = parsed.hostname
  return new Pool({
    connectionString: DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    max: POOL_MAX,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  })
}

async function initPool() {
  if (activePool) return activePool

  if (LANGSUNG_POOLER) {
    const poolerCfg = buildPoolerConfig()
    if (!poolerCfg) throw new Error('DB_MODE=pooler tetapi SUPABASE_POOLER_HOST belum diatur')
    const poolerPool = new Pool(poolerCfg)
    try {
      await poolerPool.query('SELECT 1')
    } catch (err) {
      await poolerPool.end().catch(() => {})
      throw err
    }
    activePool = poolerPool
    activeMode = 'pooler-ipv4'
    activeHost = poolerCfg.host
    console.log(`[DB] Terhubung ke Supabase via Pooler (${activeHost}:${poolerCfg.port})`)
    return activePool
  }

  const directPool = createDirectPool()
  try {
    await directPool.query('SELECT 1')
    activePool = directPool
    activeMode = 'direct'
    console.log(`[DB] Terhubung langsung ke Supabase PostgreSQL (${activeHost})`)
    return activePool
  } catch (directErr) {
    await directPool.end().catch(() => {})
    const poolerCfg = buildPoolerConfig()
    if (!poolerCfg) {
      throw directErr
    }

    const poolerPool = new Pool(poolerCfg)
    try {
      await poolerPool.query('SELECT 1')
      activePool = poolerPool
      activeMode = 'pooler-ipv4'
      activeHost = poolerCfg.host
      console.log(`[DB] Terhubung ke Supabase via IPv4 Pooler (${activeHost}:${poolerCfg.port})`)
      return activePool
    } catch (poolerErr) {
      await poolerPool.end().catch(() => {})
      throw new Error(
        `Gagal koneksi direct (${directErr.message}) & pooler (${poolerErr.message})`
      )
    }
  }
}

export async function getPool() {
  if (activePool) return activePool
  if (!initPromise) {
    initPromise = initPool().catch((err) => {
      initPromise = null
      throw err
    })
  }
  return initPromise
}

export async function query(text, params = []) {
  const pool = await getPool()
  return pool.query(text, params)
}

export async function withTransaction(callback) {
  const pool = await getPool()
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await callback(client)
    await client.query('COMMIT')
    return result
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    client.release()
  }
}

export function getConnectionInfo() {
  return {
    mode: activeMode,
    host: activeHost,
  }
}
