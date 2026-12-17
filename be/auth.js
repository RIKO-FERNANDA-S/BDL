// ─────────────────────────────────────────────────────────────────────────────
// Akun pembeli & admin (tabel akun, sesi_akun, reset_password; lihat sql/akun.sql)
//
// - Password disimpan sebagai hash scrypt (bawaan Node.js), tidak pernah apa adanya.
// - Login menghasilkan token acak. Browser hanya menyimpan token ini; database
//   menyimpan hash SHA-256-nya di sesi_akun.
// - Endpoint admin hanya bisa dipanggil dengan token akun berperan 'admin'.
// ─────────────────────────────────────────────────────────────────────────────
import crypto from 'node:crypto'
import { promisify } from 'node:util'
import { query, withTransaction } from './db.js'
import { emailSiap, kirimEmailReset } from './email.js'

const scrypt = promisify(crypto.scrypt)

const SESI_PEMBELI_HARI = 30
const SESI_ADMIN_JAM = 12
const RESET_MENIT = 30
export const PASSWORD_MIN = 8

// ── Password & token ────────────────────────────────────────────────────────
export async function hashPassword(password) {
  const salt = crypto.randomBytes(16)
  const hash = await scrypt(String(password), salt, 64)
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`
}

export async function cocokPassword(password, simpanan) {
  const [jenis, saltB64, hashB64] = String(simpanan || '').split('$')
  if (jenis !== 'scrypt' || !saltB64 || !hashB64) return false
  const hashTersimpan = Buffer.from(hashB64, 'base64')
  const hash = await scrypt(String(password), Buffer.from(saltB64, 'base64'), hashTersimpan.length)
  return crypto.timingSafeEqual(hash, hashTersimpan)
}

const tokenBaru = () => crypto.randomBytes(32).toString('base64url')
const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex')

const bersihkanEmail = (v) => String(v || '').trim().toLowerCase()
const emailValid = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 120

function cekPasswordBaru(password) {
  const p = String(password || '')
  if (p.length < PASSWORD_MIN) return `Password minimal ${PASSWORD_MIN} karakter`
  if (p.length > 200) return 'Password terlalu panjang'
  return null
}

const akunPublik = (a) => ({ akun_id: a.akun_id, email: a.email, nama: a.nama, peran: a.peran })

async function buatSesi(akun) {
  const token = tokenBaru()
  const interval = akun.peran === 'admin' ? `${SESI_ADMIN_JAM} hours` : `${SESI_PEMBELI_HARI} days`
  await query(
    `INSERT INTO sesi_akun (token_hash, akun_id, berlaku_sampai)
     VALUES ($1, $2, NOW() + $3::interval)`,
    [sha256(token), akun.akun_id, interval]
  )
  // Sesi kedaluwarsa dibersihkan sesekali
  query('DELETE FROM sesi_akun WHERE berlaku_sampai < NOW()').catch(() => {})
  return token
}

// ── Pembatas percobaan (login, cek email, lupa password) ────────────────────
const percobaan = new Map()
function terlaluSering(kunci, maks = 10, menit = 15) {
  const now = Date.now()
  const daftar = (percobaan.get(kunci) || []).filter((t) => now - t < menit * 60_000)
  daftar.push(now)
  percobaan.set(kunci, daftar)
  if (percobaan.size > 5000) percobaan.clear()
  return daftar.length > maks
}
const ipDari = (req) => req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket.remoteAddress || ''

// ── Middleware ──────────────────────────────────────────────────────────────
// Membaca token "Authorization: Bearer ..." → req.akun (atau null)
export async function bacaAkun(req, _res, next) {
  req.akun = null
  const header = String(req.headers.authorization || '')
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!token) return next()
  try {
    const r = await query(
      `SELECT a.akun_id, a.email, a.nama, a.peran, a.buyer_id
       FROM sesi_akun s JOIN akun a ON a.akun_id = s.akun_id
       WHERE s.token_hash = $1 AND s.berlaku_sampai > NOW()`,
      [sha256(token)]
    )
    req.akun = r.rows[0] || null
    req.tokenHash = req.akun ? sha256(token) : null
  } catch (err) {
    console.error('Gagal membaca sesi akun', err)
  }
  next()
}

// Rute yang boleh dibuka tanpa login admin. Semua rute lain wajib token admin.
const RUTE_PUBLIK = [
  ['GET', /^\/(health|api\/health)?$/],
  ['GET', /^\/api\/meta$/],
  ['GET', /^\/api\/katalog$/],
  ['GET', /^\/api\/bands$/],
  ['GET', /^\/(produk\.php|api\/produk-batch)$/],
  ['POST', /^\/(api\/orders|orders\.php)$/], // checkout website
  ['*', /^\/api\/auth\//],
]

export function aturAkses(req, res, next) {
  if (req.method === 'OPTIONS') return next()
  const path = req.path.replace(/\/+$/, '') || '/'
  const publik = RUTE_PUBLIK.some(([m, re]) => (m === '*' || m === req.method) && re.test(path))
  if (publik) return next()
  if (path.startsWith('/api/akun/')) {
    return req.akun ? next() : res.status(401).json({ error: 'Silakan login terlebih dahulu' })
  }
  if (!req.akun) return res.status(401).json({ error: 'Silakan login sebagai admin terlebih dahulu' })
  if (req.akun.peran !== 'admin') return res.status(403).json({ error: 'Hanya admin yang boleh mengakses data ini' })
  next()
}

// ── Rute akun ───────────────────────────────────────────────────────────────
export function pasangRuteAkun(app) {
  // Daftar akun pembeli baru
  app.post('/api/auth/daftar', async (req, res) => {
    try {
      const email = bersihkanEmail(req.body?.email)
      const password = String(req.body?.password || '')
      const nama = String(req.body?.nama || '').trim().slice(0, 120) || email.split('@')[0]
      if (!emailValid(email)) return res.status(400).json({ error: 'Format email tidak valid' })
      const salahPw = cekPasswordBaru(password)
      if (salahPw) return res.status(400).json({ error: salahPw })
      if (terlaluSering(`daftar:${ipDari(req)}`, 20, 60)) {
        return res.status(429).json({ error: 'Terlalu banyak percobaan. Coba lagi nanti.' })
      }
      const hash = await hashPassword(password)
      const r = await query(
        `INSERT INTO akun (email, nama, password_hash) VALUES ($1, $2, $3)
         ON CONFLICT DO NOTHING
         RETURNING akun_id, email, nama, peran`,
        [email, nama, hash]
      )
      if (r.rowCount === 0) return res.status(409).json({ error: 'Email ini sudah terdaftar. Silakan login.' })
      const akun = r.rows[0]
      // tanpa_sesi: form Sign Up mengarahkan ke halaman login, jadi belum perlu token
      const token = req.body?.tanpa_sesi ? null : await buatSesi(akun)
      res.status(201).json({ token, akun: akunPublik(akun) })
    } catch (err) {
      console.error('Gagal mendaftarkan akun', err)
      res.status(500).json({ error: 'Gagal mendaftarkan akun' })
    }
  })

  // Login (pembeli maupun admin)
  app.post('/api/auth/masuk', async (req, res) => {
    try {
      const email = bersihkanEmail(req.body?.email)
      const password = String(req.body?.password || '')
      if (!email || !password) return res.status(400).json({ error: 'Email dan password wajib diisi' })
      if (terlaluSering(`masuk:${ipDari(req)}:${email}`)) {
        return res.status(429).json({ error: 'Terlalu banyak percobaan login. Coba lagi 15 menit lagi.' })
      }
      const r = await query('SELECT * FROM akun WHERE LOWER(email) = $1', [email])
      const akun = r.rows[0]
      if (!akun || !(await cocokPassword(password, akun.password_hash))) {
        return res.status(401).json({ error: 'Email atau password salah' })
      }
      res.json({ token: await buatSesi(akun), akun: akunPublik(akun) })
    } catch (err) {
      console.error('Gagal login', err)
      res.status(500).json({ error: 'Gagal login' })
    }
  })

  // Dipakai form Sign Up / Login untuk memberi pesan yang jelas
  app.post('/api/auth/cek-email', async (req, res) => {
    try {
      const email = bersihkanEmail(req.body?.email)
      if (!emailValid(email)) return res.status(400).json({ error: 'Format email tidak valid' })
      if (terlaluSering(`cek:${ipDari(req)}`, 30)) {
        return res.status(429).json({ error: 'Terlalu banyak percobaan. Coba lagi nanti.' })
      }
      const r = await query('SELECT 1 FROM akun WHERE LOWER(email) = $1', [email])
      res.json({ terdaftar: r.rowCount > 0 })
    } catch (err) {
      console.error('Gagal mengecek email', err)
      res.status(500).json({ error: 'Gagal mengecek email' })
    }
  })

  app.get('/api/auth/saya', (req, res) => {
    if (!req.akun) return res.status(401).json({ error: 'Sesi login sudah berakhir' })
    res.json({ akun: akunPublik(req.akun) })
  })

  app.post('/api/auth/keluar', async (req, res) => {
    if (req.tokenHash) await query('DELETE FROM sesi_akun WHERE token_hash = $1', [req.tokenHash]).catch(() => {})
    res.json({ ok: true })
  })

  // Lupa password: kirim link reset ke email (jawaban selalu sama agar tidak
  // bisa dipakai menebak email mana yang terdaftar)
  app.post('/api/auth/lupa-password', async (req, res) => {
    const pesan = 'Kalau email tersebut terdaftar, link reset password sudah dikirim. Periksa juga folder Spam.'
    try {
      const email = bersihkanEmail(req.body?.email)
      if (!emailValid(email)) return res.status(400).json({ error: 'Format email tidak valid' })
      const keKonsol = process.env.RESET_LINK_DI_KONSOL === '1'
      if (!emailSiap() && !keKonsol) {
        return res.status(503).json({ error: 'Fitur reset password lewat email belum diaktifkan. Hubungi admin GO Closerz.' })
      }
      if (terlaluSering(`lupa:${ipDari(req)}`, 5, 15) || terlaluSering(`lupa:${email}`, 3, 15)) {
        return res.status(429).json({ error: 'Terlalu banyak permintaan. Coba lagi 15 menit lagi.' })
      }
      const r = await query('SELECT akun_id, email, nama FROM akun WHERE LOWER(email) = $1', [email])
      const akun = r.rows[0]
      if (akun) {
        const token = tokenBaru()
        await query(
          `INSERT INTO reset_password (token_hash, akun_id, berlaku_sampai)
           VALUES ($1, $2, NOW() + $3::interval)`,
          [sha256(token), akun.akun_id, `${RESET_MENIT} minutes`]
        )
        const appUrl = String(process.env.APP_URL || 'http://localhost:5173').replace(/\/+$/, '')
        const link = `${appUrl}/reset-password?token=${encodeURIComponent(token)}`
        if (emailSiap()) {
          await kirimEmailReset({ ke: akun.email, nama: akun.nama, link, menit: RESET_MENIT })
        } else {
          console.log(`[RESET PASSWORD] ${akun.email}: ${link}`)
        }
      }
      res.json({ message: pesan })
    } catch (err) {
      console.error('Gagal memproses lupa password', err)
      res.status(500).json({ error: 'Gagal mengirim email reset password. Coba lagi nanti.' })
    }
  })

  // Simpan password baru dari link reset
  app.post('/api/auth/reset-password', async (req, res) => {
    try {
      const token = String(req.body?.token || '')
      const salahPw = cekPasswordBaru(req.body?.password)
      if (!token) return res.status(400).json({ error: 'Link reset tidak valid' })
      if (salahPw) return res.status(400).json({ error: salahPw })
      const hash = await hashPassword(req.body.password)
      const hasil = await withTransaction(async (client) => {
        const r = await client.query(
          `UPDATE reset_password SET dipakai_pada = NOW()
           WHERE token_hash = $1 AND dipakai_pada IS NULL AND berlaku_sampai > NOW()
           RETURNING akun_id`,
          [sha256(token)]
        )
        if (r.rowCount === 0) return null
        const akunId = r.rows[0].akun_id
        await client.query('UPDATE akun SET password_hash = $2 WHERE akun_id = $1', [akunId, hash])
        // Semua sesi lama keluar & link reset lain tidak berlaku lagi
        await client.query('DELETE FROM sesi_akun WHERE akun_id = $1', [akunId])
        await client.query(
          'UPDATE reset_password SET dipakai_pada = NOW() WHERE akun_id = $1 AND dipakai_pada IS NULL',
          [akunId]
        )
        const a = await client.query('SELECT email FROM akun WHERE akun_id = $1', [akunId])
        return a.rows[0]
      })
      if (!hasil) {
        return res.status(400).json({ error: 'Link reset sudah tidak berlaku. Silakan minta link baru.' })
      }
      res.json({ message: 'Password berhasil diganti. Silakan login dengan password baru.', email: hasil.email })
    } catch (err) {
      console.error('Gagal reset password', err)
      res.status(500).json({ error: 'Gagal mengganti password' })
    }
  })

  // Riwayat pesanan milik akun yang sedang login
  app.get('/api/akun/pesanan', async (req, res) => {
    try {
      const r = await query(
        `SELECT p.order_id, p.kode_pesanan, p.tanggal_pesanan, p.total_harga, p.total_barang,
                p.status_payment, p.notes, p.ongkir, p.skema_bayar,
                COALESCE(json_agg(json_build_object(
                  'nama_barang', pr.nama_barang,
                  'nama_band', b.nama_band,
                  'jumlah', d.jumlah_barang,
                  'harga', d.harga_barang,
                  'jenis_stok', d.jenis_stok
                ) ORDER BY d.detail_id) FILTER (WHERE d.detail_id IS NOT NULL), '[]') AS items
         FROM pesanan p
         LEFT JOIN detail_pesanan d ON d.order_id = p.order_id
         LEFT JOIN produk pr ON pr.product_id = d.product_id
         LEFT JOIN band b ON b.band_id = pr.band_id
         WHERE p.akun_id = $1
         GROUP BY p.order_id
         ORDER BY p.tanggal_pesanan DESC NULLS LAST, p.order_id DESC
         LIMIT 100`,
        [req.akun.akun_id]
      )
      res.json({ orders: r.rows })
    } catch (err) {
      console.error('Gagal memuat riwayat pesanan', err)
      res.status(500).json({ error: 'Gagal memuat riwayat pesanan' })
    }
  })

  // Memindahkan riwayat pesanan lama (yang dulu dicatat di browser) ke akun ini.
  // Hanya pesanan yang order_id DAN kode_pesanan-nya cocok serta belum punya akun.
  app.post('/api/akun/klaim-pesanan', async (req, res) => {
    try {
      const daftar = (Array.isArray(req.body?.pesanan) ? req.body.pesanan : []).slice(0, 200)
      const pasangan = daftar
        .map((p) => [Number(p.order_id), String(p.kode_pesanan || '').trim().toUpperCase()])
        .filter(([id, k]) => Number.isInteger(id) && id > 0 && k)
      const ids = pasangan.map(([id]) => id)
      const kode = pasangan.map(([, k]) => k)
      if (ids.length === 0) return res.json({ diklaim: 0 })
      const r = await query(
        `UPDATE pesanan p SET akun_id = $1
         FROM unnest($2::int[], $3::text[]) AS x(order_id, kode)
         WHERE p.order_id = x.order_id AND UPPER(p.kode_pesanan) = x.kode AND p.akun_id IS NULL`,
        [req.akun.akun_id, ids, kode]
      )
      res.json({ diklaim: r.rowCount })
    } catch (err) {
      console.error('Gagal memindahkan riwayat pesanan', err)
      res.status(500).json({ error: 'Gagal memindahkan riwayat pesanan' })
    }
  })
}
