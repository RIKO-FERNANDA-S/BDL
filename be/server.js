import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { getPool, query, withTransaction, getConnectionInfo } from './db.js'
import { bacaAkun, aturAkses, pasangRuteAkun } from './auth.js'

const app = express()
const PORT = Number(process.env.PORT || 8000)

app.use(cors({ origin: '*' }))
app.use(express.json({ limit: '10mb' }))

// Akun & hak akses (lihat auth.js dan sql/akun.sql): token login dibaca dari header
// Authorization. Katalog, checkout, dan login terbuka untuk umum; rute lain khusus admin.
app.use(bacaAkun)
app.use(aturAkses)
pasangRuteAkun(app)

function parsePagination(req, defaultLimit = 50, maxLimit = 200) {
  const limit = Math.min(maxLimit, Math.max(1, Number(req.query.limit) || defaultLimit))
  const offset = Math.max(0, Number(req.query.offset) || 0)
  const search = String(req.query.search || '').trim()
  return { limit, offset, search }
}

function handlePgError(res, err, fallbackMsg) {
  if (err?.code === '23503') {
    return res.status(409).json({
      error: 'Data masih digunakan oleh data lain (foreign key constraint)',
    })
  }
  if (err?.code === '23505') {
    return res.status(409).json({
      error: 'Data duplikat sudah ada di database',
    })
  }
  console.error(fallbackMsg, err)
  return res.status(500).json({ error: `${fallbackMsg}: ${err.message}` })
}

let batchSchemaReadyPromise = null

function ensureBatchSchema() {
  if (!batchSchemaReadyPromise) {
    batchSchemaReadyPromise = (async () => {
      await query(
        'ALTER TABLE batch ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT FALSE'
      )
      const activeRes = await query(
        'SELECT batch_id FROM batch WHERE is_active = TRUE LIMIT 1'
      )
      if (activeRes.rowCount === 0) {
        await query(`
          UPDATE batch
          SET is_active = TRUE
          WHERE batch_id = (
            SELECT batch_id
            FROM batch
            ORDER BY (deadline_po IS NOT NULL AND deadline_po > NOW()) DESC, batch_id DESC
            LIMIT 1
          )
        `)
      }
    })().catch((err) => {
      batchSchemaReadyPromise = null
      throw err
    })
  }
  return batchSchemaReadyPromise
}

// ── HEALTH & META ──────────────────────────────────────────────────────────
app.get(['/', '/health', '/api/health'], async (_req, res) => {
  try {
    const timeRes = await query('SELECT NOW() AS server_time')
    const countRes = await query(`
      SELECT
        (SELECT COUNT(*)::int FROM produk) AS produk,
        (SELECT COUNT(*)::int FROM batch) AS batch,
        (SELECT COUNT(*)::int FROM buyer) AS buyer,
        (SELECT COUNT(*)::int FROM pesanan) AS pesanan
    `)
    res.json({
      status: 'ok',
      database: 'supabase-postgresql',
      ...getConnectionInfo(),
      server_time: timeRes.rows[0].server_time,
      counts: countRes.rows[0],
    })
  } catch (err) {
    res.status(500).json({ status: 'error', error: err.message })
  }
})

app.get('/api/meta', async (_req, res) => {
  try {
    const [regions, statuses, paymentMethods] = await Promise.all([
      query('SELECT * FROM region ORDER BY region_id ASC'),
      query('SELECT * FROM status_barang ORDER BY status_id ASC'),
      query('SELECT * FROM metode_payment ORDER BY metode_id ASC'),
    ])
    res.json({
      regions: regions.rows,
      statuses: statuses.rows,
      payment_methods: paymentMethods.rows,
    })
  } catch (err) {
    handlePgError(res, err, 'Gagal memuat data referensi')
  }
})

// ── PRODUK CRUD (+ /produk.php compatibility) ───────────────────────────────
// Produk selalu dikirim beserta nama band & member-nya (lihat sql/band_member.sql)
const PRODUK_SELECT = `
  SELECT p.*, b.nama_band, m.nama_member
  FROM produk p
  LEFT JOIN band b   ON b.band_id   = p.band_id
  LEFT JOIN member m ON m.member_id = p.member_id`

// stok_awal: bilangan bulat >= 0
function parseStokAwal(value) {
  const n = Number(value)
  return Number.isInteger(n) && n >= 0 ? n : null
}

// jenis_stok: 'PO' (Pre-Order) / 'READY' (Ready Stock). Label katalog juga diterima.
// Nilai lain / kosong → null (database memakai jenis bawaan produk).
function parseJenisStok(value) {
  const v = String(value ?? '').trim().toUpperCase().replace(/[\s_-]+/g, '')
  if (v === 'PO' || v === 'PREORDER') return 'PO'
  if (v === 'READY' || v === 'READYSTOCK') return 'READY'
  return null
}

// band_id / member_id: null = kosong (trigger menebak dari nama), angka > 0 = pilihan admin
function parseIdOpsional(value) {
  if (value === null || value === '' || value === undefined) return null
  const n = Number(value)
  return Number.isInteger(n) && n > 0 ? n : NaN
}

// Data awal panel admin & website dalam satu permintaan:
// batch (+ batch aktif), produk, metode pembayaran, status kirim, region
app.get(['/produk.php', '/api/produk-batch'], async (req, res) => {
  try {
    await ensureBatchSchema()
    const prodLimit = Math.min(200, Math.max(1, Number(req.query.limit) || 100))
    const batchLimit = Math.min(200, Math.max(1, Number(req.query.batch_limit) || 50))
    const [batches, products, paymentMethods, statuses, regions] = await Promise.all([
      query(
        `SELECT b.*, r.kode_region, r.nama_region, s.nama_status
         FROM batch b
         LEFT JOIN region r ON b.region_id = r.region_id
         LEFT JOIN status_barang s ON b.status_id = s.status_id
         ORDER BY b.batch_id DESC
         LIMIT $1`,
        [batchLimit]
      ),
      query(`${PRODUK_SELECT} ORDER BY p.product_id DESC LIMIT $1`, [prodLimit]),
      query('SELECT * FROM metode_payment ORDER BY metode_id ASC'),
      query('SELECT * FROM status_barang ORDER BY status_id ASC'),
      query('SELECT * FROM region ORDER BY region_id ASC'),
    ])
    const activeBatch =
      batches.rows.find((b) => b.is_active) || batches.rows[0] || null
    res.json({
      active_batch: activeBatch,
      batches: batches.rows,
      products: products.rows,
      payment_methods: paymentMethods.rows,
      statuses: statuses.rows,
      regions: regions.rows,
    })
  } catch (err) {
    handlePgError(res, err, 'Gagal mengambil data produk & batch')
  }
})

app.get('/api/products', async (req, res) => {
  try {
    const { limit, offset, search } = parsePagination(req, 50, 200)
    // Pencarian juga mencocokkan nama band & member
    const whereClause = search
      ? "WHERE p.nama_barang ILIKE $1 OR COALESCE(b.nama_band, '') ILIKE $1 OR COALESCE(m.nama_member, '') ILIKE $1"
      : ''
    const params = search ? [`%${search}%`, limit, offset] : [limit, offset]
    const listSql = search
      ? `${PRODUK_SELECT} ${whereClause} ORDER BY p.product_id DESC LIMIT $2 OFFSET $3`
      : `${PRODUK_SELECT} ORDER BY p.product_id DESC LIMIT $1 OFFSET $2`
    const countSql = search
      ? `SELECT COUNT(*)::int AS total FROM (${PRODUK_SELECT} ${whereClause}) x`
      : 'SELECT COUNT(*)::int AS total FROM produk'

    const [listRes, countRes] = await Promise.all([
      query(listSql, params),
      query(countSql, search ? [`%${search}%`] : []),
    ])

    res.json({
      products: listRes.rows,
      total: countRes.rows[0].total,
      limit,
      offset,
    })
  } catch (err) {
    handlePgError(res, err, 'Gagal mengambil daftar produk')
  }
})

app.post(['/api/products', '/produk.php'], async (req, res) => {
  try {
    const namaBarang = String(req.body?.nama_barang || '').trim()
    const harga = Number(req.body?.harga ?? 0)
    const gambarUrl = req.body?.gambar_url ? String(req.body.gambar_url).trim() : null

    const stokAwal = req.body?.stok_awal !== undefined ? parseStokAwal(req.body.stok_awal) : 0
    const bandId = parseIdOpsional(req.body?.band_id)
    const memberId = parseIdOpsional(req.body?.member_id)
    const jenisStok = parseJenisStok(req.body?.jenis_stok) || 'PO'

    if (!namaBarang) {
      return res.status(400).json({ error: 'nama_barang wajib diisi' })
    }
    if (Number.isNaN(harga) || harga < 0) {
      return res.status(400).json({ error: 'harga tidak valid' })
    }
    if (stokAwal === null) {
      return res.status(400).json({ error: 'stok_awal harus bilangan bulat 0 atau lebih' })
    }
    if (Number.isNaN(bandId) || Number.isNaN(memberId)) {
      return res.status(400).json({ error: 'band_id / member_id tidak valid' })
    }

    // band_id & member_id kosong → trigger trg_produk_band_member menebak dari nama
    const inserted = await query(
      `INSERT INTO produk (nama_barang, harga, gambar_url, stok_awal, band_id, member_id, jenis_stok)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING product_id`,
      [namaBarang, harga, gambarUrl, stokAwal, bandId, memberId, jenisStok]
    )
    const result = await query(`${PRODUK_SELECT} WHERE p.product_id = $1`, [inserted.rows[0].product_id])
    const created = result.rows[0]
    res.status(201).json({
      message: 'Produk berhasil ditambahkan',
      product: created,
      ...created,
    })
  } catch (err) {
    handlePgError(res, err, 'Gagal menambahkan produk')
  }
})

app.patch('/api/products/:id', updateProductHandler)
app.put('/api/products/:id', updateProductHandler)

async function updateProductHandler(req, res) {
  try {
    const id = Number(req.params.id)
    if (!id) return res.status(400).json({ error: 'product_id tidak valid' })

    const existing = await query('SELECT * FROM produk WHERE product_id = $1', [id])
    if (existing.rowCount === 0) {
      return res.status(404).json({ error: 'Produk tidak ditemukan' })
    }

    const current = existing.rows[0]
    const namaBarang =
      req.body?.nama_barang !== undefined
        ? String(req.body.nama_barang).trim()
        : current.nama_barang
    const harga =
      req.body?.harga !== undefined ? Number(req.body.harga) : Number(current.harga)
    const gambarUrl =
      req.body?.gambar_url !== undefined
        ? req.body.gambar_url
          ? String(req.body.gambar_url).trim()
          : null
        : current.gambar_url

    const stokAwal =
      req.body?.stok_awal !== undefined ? parseStokAwal(req.body.stok_awal) : current.stok_awal
    // Band/member hanya berubah bila dikirim. Keduanya null = tebak otomatis dari nama.
    const bandId = 'band_id' in (req.body || {}) ? parseIdOpsional(req.body.band_id) : current.band_id
    const memberId = 'member_id' in (req.body || {}) ? parseIdOpsional(req.body.member_id) : current.member_id
    const jenisStok =
      req.body?.jenis_stok !== undefined ? parseJenisStok(req.body.jenis_stok) : current.jenis_stok || 'PO'

    if (!namaBarang) {
      return res.status(400).json({ error: 'nama_barang tidak boleh kosong' })
    }
    if (Number.isNaN(harga) || harga < 0) {
      return res.status(400).json({ error: 'harga tidak valid' })
    }
    if (stokAwal === null) {
      return res.status(400).json({ error: 'stok_awal harus bilangan bulat 0 atau lebih' })
    }
    if (Number.isNaN(bandId) || Number.isNaN(memberId)) {
      return res.status(400).json({ error: 'band_id / member_id tidak valid' })
    }
    if (!jenisStok) {
      return res.status(400).json({ error: "jenis_stok harus 'PO' atau 'READY'" })
    }

    await query(
      `UPDATE produk
       SET nama_barang = $1, harga = $2, gambar_url = $3, stok_awal = $4, band_id = $5, member_id = $6,
           jenis_stok = $8
       WHERE product_id = $7`,
      [namaBarang, harga, gambarUrl, stokAwal, bandId, memberId, id, jenisStok]
    )
    const updated = await query(`${PRODUK_SELECT} WHERE p.product_id = $1`, [id])
    res.json({
      message: 'Produk berhasil diperbarui',
      product: updated.rows[0],
    })
  } catch (err) {
    handlePgError(res, err, 'Gagal memperbarui produk')
  }
}

app.delete('/api/products/:id', async (req, res) => {
  try {
    const id = Number(req.params.id)
    if (!id) return res.status(400).json({ error: 'product_id tidak valid' })

    const deleted = await query('DELETE FROM produk WHERE product_id = $1 RETURNING *', [id])
    if (deleted.rowCount === 0) {
      return res.status(404).json({ error: 'Produk tidak ditemukan' })
    }
    res.json({ message: 'Produk berhasil dihapus', product: deleted.rows[0] })
  } catch (err) {
    handlePgError(res, err, 'Gagal menghapus produk')
  }
})

// ── KATALOG WEBSITE & GRUP K-POP (lihat sql/katalog_website.sql) ────────────
// Kartu katalog = produk dengan tampil_di_katalog = TRUE, grup = tabel band.
// Sisa stok selalu dihitung dari database: stok_awal − semua kartu yang dipesan.
const KATALOG_SELECT = 'SELECT * FROM v_katalog ORDER BY urutan_katalog NULLS LAST, product_id'
const BAND_SELECT = `
  SELECT b.band_id, b.nama_band, b.nama_lengkap,
         COUNT(p.product_id) FILTER (WHERE p.tampil_di_katalog)::int AS jumlah_kartu,
         COUNT(p.product_id)::int AS jumlah_produk
  FROM band b
  LEFT JOIN produk p ON p.band_id = b.band_id
  GROUP BY b.band_id
  ORDER BY b.band_id`

// Total kartu yang sudah dipesan untuk satu produk (lunas + belum lunas)
async function totalDipesan(client, productId) {
  const r = await client.query(
    'SELECT COALESCE(SUM(jumlah_barang), 0)::int AS n FROM detail_pesanan WHERE product_id = $1',
    [productId]
  )
  return r.rows[0].n
}

function parseSisaStok(value) {
  const n = Number(value)
  return Number.isInteger(n) && n >= 0 ? n : null
}

function parseGambarUrl(value) {
  const url = String(value ?? '').trim()
  if (!url) return null
  return /^https?:\/\/\S+$/i.test(url) ? url : undefined
}

app.get('/api/katalog', async (_req, res) => {
  try {
    const [cards, bands] = await Promise.all([query(KATALOG_SELECT), query(BAND_SELECT)])
    res.json({ cards: cards.rows, groups: bands.rows })
  } catch (err) {
    handlePgError(res, err, 'Gagal memuat katalog')
  }
})

// Urutan kartu: kirim product_ids sesuai urutan baru (yang pertama tampil paling depan)
app.put('/api/katalog/urutan', async (req, res) => {
  const ids = Array.isArray(req.body?.product_ids) ? req.body.product_ids.map(Number) : []
  if (ids.length === 0 || ids.some((id) => !Number.isInteger(id) || id <= 0)) {
    return res.status(400).json({ error: 'product_ids harus berisi daftar ID produk' })
  }
  try {
    await withTransaction(async (client) => {
      await client.query(
        `UPDATE produk p
         SET urutan_katalog = u.urutan
         FROM unnest($1::int[]) WITH ORDINALITY AS u(product_id, urutan)
         WHERE p.product_id = u.product_id AND p.tampil_di_katalog`,
        [ids]
      )
    })
    const cards = await query(KATALOG_SELECT)
    res.json({ message: 'Urutan katalog disimpan', cards: cards.rows })
  } catch (err) {
    handlePgError(res, err, 'Gagal menyimpan urutan katalog')
  }
})

// Tambah kartu ke katalog. Member dicari di grup tsb; bila belum ada, dibuat.
app.post('/api/katalog', async (req, res) => {
  const bandId = Number(req.body?.band_id)
  const namaMember = String(req.body?.nama_member || '').trim().toUpperCase()
  const edisi = String(req.body?.edisi || '').trim() || 'Photocard Album Ver. A'
  const harga = Number(req.body?.harga)
  const jenisStok = parseJenisStok(req.body?.jenis_stok) || 'READY'
  const sisaStok = parseSisaStok(req.body?.sisa_stok ?? 0)
  const gambarUrl = parseGambarUrl(req.body?.gambar_url)

  if (!Number.isInteger(bandId) || bandId <= 0) return res.status(400).json({ error: 'Pilih grup terlebih dahulu' })
  if (!namaMember) return res.status(400).json({ error: 'Nama member wajib diisi' })
  if (Number.isNaN(harga) || harga < 0) return res.status(400).json({ error: 'Harga tidak valid' })
  if (sisaStok === null) return res.status(400).json({ error: 'Stok harus bilangan bulat 0 atau lebih' })
  if (gambarUrl === undefined) return res.status(400).json({ error: 'Link foto harus diawali http:// atau https://' })

  const namaBarang = `${namaMember} - ${edisi}`
  try {
    const productId = await withTransaction(async (client) => {
      const band = await client.query('SELECT band_id FROM band WHERE band_id = $1', [bandId])
      if (band.rowCount === 0) {
        const e = new Error('Grup tidak ditemukan')
        e.status = 404
        throw e
      }

      let member = await client.query(
        'SELECT member_id FROM member WHERE band_id = $1 AND UPPER(nama_member) = $2',
        [bandId, namaMember]
      )
      if (member.rowCount === 0) {
        member = await client.query(
          'INSERT INTO member (band_id, nama_member) VALUES ($1, $2) RETURNING member_id',
          [bandId, namaMember]
        )
      }
      const memberId = member.rows[0].member_id

      const urutan = await client.query(
        'SELECT COALESCE(MAX(urutan_katalog), 0) + 1 AS n FROM produk WHERE tampil_di_katalog'
      )

      // Produk dengan nama sama yang pernah disembunyikan → tampilkan lagi
      const lama = await client.query(
        'SELECT product_id, tampil_di_katalog FROM produk WHERE LOWER(nama_barang) = LOWER($1) LIMIT 1 FOR UPDATE',
        [namaBarang]
      )
      if (lama.rowCount > 0) {
        if (lama.rows[0].tampil_di_katalog) {
          const e = new Error(`"${namaBarang}" sudah ada di katalog`)
          e.status = 409
          throw e
        }
        const id = lama.rows[0].product_id
        const dipesan = await totalDipesan(client, id)
        await client.query(
          `UPDATE produk
           SET harga = $2, jenis_stok = $3, stok_awal = $4, gambar_url = COALESCE($5, gambar_url),
               band_id = $6, member_id = $7, tampil_di_katalog = TRUE, urutan_katalog = $8
           WHERE product_id = $1`,
          [id, harga, jenisStok, sisaStok + dipesan, gambarUrl, bandId, memberId, urutan.rows[0].n]
        )
        return id
      }

      const ins = await client.query(
        `INSERT INTO produk (nama_barang, harga, gambar_url, stok_awal, band_id, member_id, jenis_stok,
                             tampil_di_katalog, urutan_katalog)
         VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE, $8)
         RETURNING product_id`,
        [namaBarang, harga, gambarUrl, sisaStok, bandId, memberId, jenisStok, urutan.rows[0].n]
      )
      return ins.rows[0].product_id
    })
    const card = await query('SELECT * FROM v_katalog WHERE product_id = $1', [productId])
    res.status(201).json({ message: 'Kartu ditambahkan ke katalog', card: card.rows[0] })
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message })
    handlePgError(res, err, 'Gagal menambahkan kartu')
  }
})

// Ubah kartu katalog. sisa_stok yang dikirim admin disimpan sebagai
// stok_awal = sisa_stok + kartu yang sudah dipesan, supaya laporan tetap benar.
app.patch('/api/katalog/:id', async (req, res) => {
  const id = Number(req.params.id)
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'product_id tidak valid' })
  const body = req.body || {}

  try {
    await withTransaction(async (client) => {
      const cur = await client.query(
        `SELECT p.*, m.nama_member FROM produk p
         LEFT JOIN member m ON m.member_id = p.member_id
         WHERE p.product_id = $1 FOR UPDATE OF p`,
        [id]
      )
      if (cur.rowCount === 0) {
        const e = new Error('Produk tidak ditemukan')
        e.status = 404
        throw e
      }
      const p = cur.rows[0]

      const harga = body.harga !== undefined ? Number(body.harga) : Number(p.harga)
      const jenisStok = body.jenis_stok !== undefined ? parseJenisStok(body.jenis_stok) : p.jenis_stok
      const tampil = body.tampil !== undefined ? Boolean(body.tampil) : p.tampil_di_katalog
      const gambarUrl = body.gambar_url !== undefined ? parseGambarUrl(body.gambar_url) : p.gambar_url

      if (Number.isNaN(harga) || harga < 0) throw Object.assign(new Error('Harga tidak valid'), { status: 400 })
      if (!jenisStok) throw Object.assign(new Error("jenis_stok harus 'PO' atau 'READY'"), { status: 400 })
      if (gambarUrl === undefined) {
        throw Object.assign(new Error('Link foto harus diawali http:// atau https://'), { status: 400 })
      }

      let stokAwal = p.stok_awal
      if (body.sisa_stok !== undefined) {
        const sisa = parseSisaStok(body.sisa_stok)
        if (sisa === null) throw Object.assign(new Error('Stok harus bilangan bulat 0 atau lebih'), { status: 400 })
        stokAwal = sisa + (await totalDipesan(client, id))
      }

      // Edisi diubah → nama produk ikut berubah ("MEMBER - edisi"); member & band tetap
      let namaBarang = p.nama_barang
      if (body.edisi !== undefined && String(body.edisi).trim()) {
        const awalan = p.nama_member || p.nama_barang.split(' - ')[0]
        namaBarang = `${awalan} - ${String(body.edisi).trim()}`
      }

      let urutan = p.urutan_katalog
      if (tampil && !p.tampil_di_katalog) {
        const r = await client.query(
          'SELECT COALESCE(MAX(urutan_katalog), 0) + 1 AS n FROM produk WHERE tampil_di_katalog'
        )
        urutan = r.rows[0].n
      }
      if (!tampil) urutan = null

      await client.query(
        `UPDATE produk
         SET nama_barang = $2, harga = $3, jenis_stok = $4, stok_awal = $5, gambar_url = $6,
             tampil_di_katalog = $7, urutan_katalog = $8
         WHERE product_id = $1`,
        [id, namaBarang, harga, jenisStok, stokAwal, gambarUrl, tampil, urutan]
      )
    })
    const card = await query(
      `SELECT v.* FROM v_katalog v WHERE v.product_id = $1`,
      [id]
    )
    res.json({ message: 'Kartu diperbarui', card: card.rows[0] || null })
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message })
    handlePgError(res, err, 'Gagal memperbarui kartu')
  }
})

app.get('/api/bands', async (_req, res) => {
  try {
    const bands = await query(BAND_SELECT)
    res.json({ groups: bands.rows })
  } catch (err) {
    handlePgError(res, err, 'Gagal memuat grup')
  }
})

app.post('/api/bands', async (req, res) => {
  const namaBand = String(req.body?.nama_band || '').trim()
  const namaLengkap = String(req.body?.nama_lengkap || '').trim() || namaBand
  if (!namaBand) return res.status(400).json({ error: 'Nama grup wajib diisi' })
  try {
    const dup = await query('SELECT 1 FROM band WHERE LOWER(nama_band) = LOWER($1)', [namaBand])
    if (dup.rowCount > 0) return res.status(409).json({ error: `Grup ${namaBand} sudah ada` })
    const ins = await query(
      'INSERT INTO band (nama_band, nama_lengkap) VALUES ($1, $2) RETURNING *',
      [namaBand, namaLengkap]
    )
    res.status(201).json({ message: 'Grup ditambahkan', group: ins.rows[0] })
  } catch (err) {
    handlePgError(res, err, 'Gagal menambahkan grup')
  }
})

// Grup hanya bisa dihapus bila belum punya produk (riwayat penjualan tidak boleh hilang).
// Member grup tsb yang belum dipakai produk ikut dihapus.
app.delete('/api/bands/:id', async (req, res) => {
  const id = Number(req.params.id)
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'band_id tidak valid' })
  try {
    const result = await withTransaction(async (client) => {
      const band = await client.query('SELECT * FROM band WHERE band_id = $1 FOR UPDATE', [id])
      if (band.rowCount === 0) throw Object.assign(new Error('Grup tidak ditemukan'), { status: 404 })
      const produk = await client.query('SELECT COUNT(*)::int AS n FROM produk WHERE band_id = $1', [id])
      if (produk.rows[0].n > 0) {
        throw Object.assign(
          new Error(
            `Grup ${band.rows[0].nama_band} masih punya ${produk.rows[0].n} produk di database, jadi tidak bisa dihapus. ` +
              'Kartunya bisa disembunyikan dari katalog lewat menu Daftar Photocard.'
          ),
          { status: 409 }
        )
      }
      await client.query('DELETE FROM member WHERE band_id = $1', [id])
      await client.query('DELETE FROM band WHERE band_id = $1', [id])
      return band.rows[0]
    })
    res.json({ message: 'Grup dihapus', group: result })
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message })
    handlePgError(res, err, 'Gagal menghapus grup')
  }
})

// ── BATCH CRUD (+ /update_batch.php compatibility) ─────────────────────────
app.get('/api/batches', async (req, res) => {
  try {
    await ensureBatchSchema()
    const { limit, offset, search } = parsePagination(req, 50, 200)
    const whereClause = search
      ? 'WHERE b.no_batch ILIKE $1 OR COALESCE(b.resi, \'\') ILIKE $1 OR COALESCE(r.nama_region, \'\') ILIKE $1'
      : ''
    const listSql = search
      ? `SELECT b.*, r.kode_region, r.nama_region, s.nama_status
         FROM batch b
         LEFT JOIN region r ON b.region_id = r.region_id
         LEFT JOIN status_barang s ON b.status_id = s.status_id
         ${whereClause}
         ORDER BY b.batch_id DESC LIMIT $2 OFFSET $3`
      : `SELECT b.*, r.kode_region, r.nama_region, s.nama_status
         FROM batch b
         LEFT JOIN region r ON b.region_id = r.region_id
         LEFT JOIN status_barang s ON b.status_id = s.status_id
         ORDER BY b.batch_id DESC LIMIT $1 OFFSET $2`
    const countSql = search
      ? `SELECT COUNT(*)::int AS total FROM batch b LEFT JOIN region r ON b.region_id = r.region_id ${whereClause}`
      : 'SELECT COUNT(*)::int AS total FROM batch'

    const [listRes, countRes] = await Promise.all([
      query(listSql, search ? [`%${search}%`, limit, offset] : [limit, offset]),
      query(countSql, search ? [`%${search}%`] : []),
    ])

    res.json({
      batches: listRes.rows,
      total: countRes.rows[0].total,
      limit,
      offset,
    })
  } catch (err) {
    handlePgError(res, err, 'Gagal mengambil daftar batch')
  }
})

app.post('/api/batches', async (req, res) => {
  try {
    await ensureBatchSchema()
    const noBatch = String(req.body?.no_batch || '').trim()
    const regionId = Number(req.body?.region_id || 0)
    const statusId = Number(req.body?.status_id || 0)
    const tanggalBatch = req.body?.tanggal_batch || new Date().toISOString().slice(0, 10)
    const deadlinePo =
      req.body?.deadline_po && String(req.body.deadline_po).trim() !== ''
        ? String(req.body.deadline_po).trim()
        : null
    const resi = req.body?.resi ? String(req.body.resi).trim() : null
    const isActive = Boolean(req.body?.is_active)

    if (!noBatch || regionId <= 0 || statusId <= 0) {
      return res.status(400).json({ error: 'no_batch, region_id, dan status_id wajib diisi' })
    }

    const inserted = await withTransaction(async (client) => {
      if (isActive) {
        await client.query('UPDATE batch SET is_active = FALSE')
      }
      return client.query(
        `INSERT INTO batch (no_batch, tanggal_batch, deadline_po, resi, is_active, region_id, status_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [noBatch, tanggalBatch, deadlinePo, resi, isActive, regionId, statusId]
      )
    })
    res.status(201).json({
      message: 'Batch berhasil dibuat',
      batch: inserted.rows[0],
    })
  } catch (err) {
    handlePgError(res, err, 'Gagal membuat batch')
  }
})

app.patch('/api/batches/:id', updateBatchHandler)
app.put('/api/batches/:id', updateBatchHandler)
app.patch('/update_batch.php', updateBatchHandler)
app.post('/update_batch.php', updateBatchHandler)

async function updateBatchHandler(req, res) {
  try {
    await ensureBatchSchema()
    const batchId = Number(req.params.id || req.body?.batch_id || 0)
    if (!batchId) return res.status(400).json({ error: 'batch_id wajib diisi' })

    const existing = await query('SELECT * FROM batch WHERE batch_id = $1', [batchId])
    if (existing.rowCount === 0) {
      return res.status(404).json({ error: 'Batch tidak ditemukan' })
    }
    const current = existing.rows[0]

    const statusId =
      req.body?.status_id !== undefined ? Number(req.body.status_id) : current.status_id
    const regionId =
      req.body?.region_id !== undefined ? Number(req.body.region_id) : current.region_id
    const noBatch =
      req.body?.no_batch !== undefined ? String(req.body.no_batch).trim() : current.no_batch
    const tanggalBatch =
      req.body?.tanggal_batch !== undefined ? req.body.tanggal_batch : current.tanggal_batch
    const deadlinePo =
      req.body?.deadline_po !== undefined
        ? req.body.deadline_po && String(req.body.deadline_po).trim() !== ''
          ? String(req.body.deadline_po).trim()
          : null
        : current.deadline_po
    const resi =
      req.body?.resi !== undefined
        ? req.body.resi && String(req.body.resi).trim() !== ''
          ? String(req.body.resi).trim()
          : null
        : current.resi
    const isActive =
      req.body?.is_active !== undefined ? Boolean(req.body.is_active) : Boolean(current.is_active)

    if (!noBatch || statusId <= 0) {
      return res.status(400).json({ error: 'no_batch dan status_id harus valid' })
    }

    const updated = await withTransaction(async (client) => {
      if (isActive) {
        await client.query('UPDATE batch SET is_active = FALSE WHERE batch_id <> $1', [batchId])
      }
      return client.query(
        `UPDATE batch
         SET no_batch = $1, tanggal_batch = $2, deadline_po = $3, resi = $4, region_id = $5, status_id = $6, is_active = $7
         WHERE batch_id = $8
         RETURNING *`,
        [noBatch, tanggalBatch, deadlinePo, resi, regionId, statusId, isActive, batchId]
      )
    })
    res.json({
      message: 'Data batch berhasil diperbarui',
      batch: updated.rows[0],
      ...updated.rows[0],
    })
  } catch (err) {
    handlePgError(res, err, 'Gagal memperbarui data batch')
  }
}

app.delete('/api/batches/:id', async (req, res) => {
  try {
    await ensureBatchSchema()
    const id = Number(req.params.id)
    if (!id) return res.status(400).json({ error: 'batch_id tidak valid' })

    const deleted = await withTransaction(async (client) => {
      const delRes = await client.query('DELETE FROM batch WHERE batch_id = $1 RETURNING *', [id])
      if (delRes.rowCount > 0 && delRes.rows[0]?.is_active) {
        await client.query(`
          UPDATE batch
          SET is_active = TRUE
          WHERE batch_id = (
            SELECT batch_id FROM batch ORDER BY batch_id DESC LIMIT 1
          )
        `)
      }
      return delRes
    })
    if (deleted.rowCount === 0) {
      return res.status(404).json({ error: 'Batch tidak ditemukan' })
    }
    res.json({ message: 'Batch berhasil dihapus', batch: deleted.rows[0] })
  } catch (err) {
    handlePgError(res, err, 'Gagal menghapus batch')
  }
})

// ── BUYER CRUD ─────────────────────────────────────────────────────────────
app.get('/api/buyers', async (req, res) => {
  try {
    const { limit, offset, search } = parsePagination(req, 50, 200)
    const whereClause = search
      ? 'WHERE nama_buyer ILIKE $1 OR COALESCE(email, \'\') ILIKE $1 OR COALESCE(no_hp, \'\') ILIKE $1'
      : ''
    const listSql = search
      ? `SELECT * FROM buyer ${whereClause} ORDER BY buyer_id DESC LIMIT $2 OFFSET $3`
      : `SELECT * FROM buyer ORDER BY buyer_id DESC LIMIT $1 OFFSET $2`
    const countSql = search
      ? `SELECT COUNT(*)::int AS total FROM buyer ${whereClause}`
      : 'SELECT COUNT(*)::int AS total FROM buyer'

    const [listRes, countRes] = await Promise.all([
      query(listSql, search ? [`%${search}%`, limit, offset] : [limit, offset]),
      query(countSql, search ? [`%${search}%`] : []),
    ])
    res.json({
      buyers: listRes.rows,
      total: countRes.rows[0].total,
      limit,
      offset,
    })
  } catch (err) {
    handlePgError(res, err, 'Gagal mengambil daftar buyer')
  }
})

app.post('/api/buyers', async (req, res) => {
  try {
    const namaBuyer = String(req.body?.nama_buyer || '').trim()
    const noHp = req.body?.no_hp ? String(req.body.no_hp).trim() : null
    const email = req.body?.email ? String(req.body.email).trim() : null

    if (!namaBuyer) {
      return res.status(400).json({ error: 'nama_buyer wajib diisi' })
    }

    const inserted = await query(
      'INSERT INTO buyer (nama_buyer, no_hp, email) VALUES ($1, $2, $3) RETURNING *',
      [namaBuyer, noHp, email]
    )
    res.status(201).json({
      message: 'Buyer berhasil ditambahkan',
      buyer: inserted.rows[0],
    })
  } catch (err) {
    handlePgError(res, err, 'Gagal menambahkan buyer')
  }
})

app.patch('/api/buyers/:id', updateBuyerHandler)
app.put('/api/buyers/:id', updateBuyerHandler)

async function updateBuyerHandler(req, res) {
  try {
    const id = Number(req.params.id)
    if (!id) return res.status(400).json({ error: 'buyer_id tidak valid' })

    const existing = await query('SELECT * FROM buyer WHERE buyer_id = $1', [id])
    if (existing.rowCount === 0) {
      return res.status(404).json({ error: 'Buyer tidak ditemukan' })
    }
    const current = existing.rows[0]

    const namaBuyer =
      req.body?.nama_buyer !== undefined
        ? String(req.body.nama_buyer).trim()
        : current.nama_buyer
    const noHp =
      req.body?.no_hp !== undefined
        ? req.body.no_hp
          ? String(req.body.no_hp).trim()
          : null
        : current.no_hp
    const email =
      req.body?.email !== undefined
        ? req.body.email
          ? String(req.body.email).trim()
          : null
        : current.email

    if (!namaBuyer) {
      return res.status(400).json({ error: 'nama_buyer tidak boleh kosong' })
    }

    const updated = await query(
      'UPDATE buyer SET nama_buyer = $1, no_hp = $2, email = $3 WHERE buyer_id = $4 RETURNING *',
      [namaBuyer, noHp, email, id]
    )
    res.json({ message: 'Buyer berhasil diperbarui', buyer: updated.rows[0] })
  } catch (err) {
    handlePgError(res, err, 'Gagal memperbarui buyer')
  }
}

app.delete('/api/buyers/:id', async (req, res) => {
  try {
    const id = Number(req.params.id)
    if (!id) return res.status(400).json({ error: 'buyer_id tidak valid' })

    const deleted = await query('DELETE FROM buyer WHERE buyer_id = $1 RETURNING *', [id])
    if (deleted.rowCount === 0) {
      return res.status(404).json({ error: 'Buyer tidak ditemukan' })
    }
    res.json({ message: 'Buyer berhasil dihapus', buyer: deleted.rows[0] })
  } catch (err) {
    handlePgError(res, err, 'Gagal menghapus buyer')
  }
})

// ── ORDERS CRUD (+ /orders.php & /pay_order.php compatibility) ──────────────
// Data pengiriman pesanan (kolom no_hp_kirim, alamat_kirim, ongkir, skema_bayar; lihat
// sql/pengiriman_pesanan.sql). undefined = tidak diisi, NaN/false = tidak valid.
function parseOngkir(value) {
  if (value === undefined || value === null || value === '') return undefined
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 && n <= 10_000_000 ? Math.round(n) : NaN
}
function parseSkemaBayar(value) {
  if (value === undefined || value === null || value === '') return undefined
  const v = String(value).trim().toUpperCase()
  if (v === 'DP50' || v === 'DP 50%' || v === 'DP') return 'DP50'
  if (v === 'LUNAS' || v === 'FULL') return 'LUNAS'
  return false
}
const teksOpsional = (value, maks) =>
  value === undefined ? undefined : String(value ?? '').trim().slice(0, maks) || null

app.get(['/api/orders', '/orders.php'], async (req, res) => {
  try {
    const { limit, offset, search } = parsePagination(req, 50, 200)
    const statusFilter = String(req.query.status || '').trim().toUpperCase()

    const conditions = []
    const params = []
    if (search) {
      params.push(`%${search}%`)
      conditions.push(
        `(b.nama_buyer ILIKE $${params.length} OR bt.no_batch ILIKE $${params.length} OR CAST(p.order_id AS TEXT) = $${params.length} OR COALESCE(p.notes, '') ILIKE $${params.length} OR COALESCE(p.alamat_kirim, '') ILIKE $${params.length} OR p.kode_pesanan ILIKE $${params.length})`
      )
    }
    if (statusFilter === 'PAID' || statusFilter === 'UNPAID') {
      params.push(statusFilter)
      conditions.push(`UPPER(p.status_payment) = $${params.length}`)
    }
    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

    const countRes = await query(
      `SELECT COUNT(*)::int AS total
       FROM pesanan p
       LEFT JOIN buyer b ON p.buyer_id = b.buyer_id
       LEFT JOIN batch bt ON p.batch_id = bt.batch_id
       ${whereSql}`,
      params
    )

    const listParams = [...params, limit, offset]
    const ordersRes = await query(
      `SELECT p.*, b.nama_buyer, b.no_hp, b.email, bt.no_batch, mp.nama_metode
       FROM pesanan p
       LEFT JOIN buyer b ON p.buyer_id = b.buyer_id
       LEFT JOIN batch bt ON p.batch_id = bt.batch_id
       LEFT JOIN metode_payment mp ON p.metode_id = mp.metode_id
       ${whereSql}
       ORDER BY p.order_id DESC
       LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
      listParams
    )

    const orders = ordersRes.rows
    if (orders.length > 0) {
      const orderIds = orders.map((o) => o.order_id)
      const detailRes = await query(
        `SELECT d.*, pr.nama_barang
         FROM detail_pesanan d
         LEFT JOIN produk pr ON d.product_id = pr.product_id
         WHERE d.order_id = ANY($1::int[])
         ORDER BY d.detail_id ASC`,
        [orderIds]
      )
      const byOrder = new Map()
      for (const item of detailRes.rows) {
        if (!byOrder.has(item.order_id)) byOrder.set(item.order_id, [])
        byOrder.get(item.order_id).push(item)
      }
      for (const order of orders) {
        order.items = byOrder.get(order.order_id) || []
      }
    }

    res.json({
      orders,
      total: countRes.rows[0].total,
      limit,
      offset,
    })
  } catch (err) {
    handlePgError(res, err, 'Gagal mengambil daftar pesanan')
  }
})

app.post(['/api/orders', '/orders.php'], async (req, res) => {
  try {
    // Checkout dari website (bukan admin) tidak boleh memilih buyer_id atau status bayar sendiri
    const olehAdmin = req.akun?.peran === 'admin'
    const akunPembeli = req.akun && !olehAdmin ? req.akun : null
    let buyerId = olehAdmin ? Number(req.body?.buyer_id || 0) : Number(akunPembeli?.buyer_id || 0)
    const namaBuyer = String(req.body?.nama_buyer || '').trim()
    const noHp = req.body?.no_hp ? String(req.body.no_hp).trim() : null
    const emailBody = req.body?.email ? String(req.body.email).trim() : null
    const email = akunPembeli ? akunPembeli.email : emailBody
    let batchId = Number(req.body?.batch_id || 0)
    const metodeId =
      req.body?.metode_id !== undefined && req.body?.metode_id !== null && req.body?.metode_id !== ''
        ? Number(req.body.metode_id)
        : null
    const notes = req.body?.notes ? String(req.body.notes) : null
    const alamatKirim = teksOpsional(req.body?.alamat_kirim, 500) ?? null
    const ongkir = parseOngkir(req.body?.ongkir) ?? 0
    const skemaBayar = parseSkemaBayar(req.body?.skema_bayar) ?? null
    if (Number.isNaN(ongkir)) return res.status(400).json({ error: 'ongkir tidak valid' })
    if (skemaBayar === false) return res.status(400).json({ error: 'skema_bayar harus DP50 atau LUNAS' })
    const items = Array.isArray(req.body?.items) ? req.body.items : []
    // Kode GCZ dari checkout disimpan apa adanya; kosong → dibuat trigger dari order_id
    const kodeRaw = req.body?.kode_pesanan ? String(req.body.kode_pesanan).trim().toUpperCase() : ''
    const kodePesanan = kodeRaw || null
    if (kodePesanan && !/^GCZ-[A-Z0-9]{3,20}$/.test(kodePesanan)) {
      return res.status(400).json({ error: 'kode_pesanan harus berformat GCZ-XXXX' })
    }

    if ((buyerId <= 0 && !namaBuyer) || items.length === 0) {
      return res.status(400).json({
        error: 'buyer_id (atau nama_buyer) dan items wajib diisi',
      })
    }

    for (const item of items) {
      const jml = Number(item.jumlah_barang || 0)
      const harga = Number(item.harga_barang ?? 0)
      if (!Number.isInteger(jml) || jml <= 0 || Number.isNaN(harga) || harga < 0) {
        return res.status(400).json({
          error: 'jumlah_barang atau harga_barang tidak valid',
        })
      }
    }

    const statusPayment = !olehAdmin
      ? 'UNPAID'
      : req.body?.status_payment
      ? String(req.body.status_payment).toUpperCase()
      : metodeId
      ? 'PAID'
      : 'UNPAID'

    const created = await withTransaction(async (client) => {
      if (buyerId <= 0) {
        // Cocokkan buyer lama: email akun → nomor HP → nama (yang HP-nya kosong / sama).
        // Nama sama tapi HP berbeda dianggap orang lain → buyer baru.
        const hpDigits = noHp ? noHp.replace(/\D/g, '') : ''
        let foundBuyer = { rowCount: 0, rows: [] }
        if (email) {
          foundBuyer = await client.query(
            `SELECT buyer_id FROM buyer
             WHERE LOWER(email) = LOWER($1)
               AND NOT EXISTS (SELECT 1 FROM akun WHERE akun.buyer_id = buyer.buyer_id)
             ORDER BY buyer_id LIMIT 1`,
            [email]
          )
        }
        // Akun pembeli hanya dicocokkan lewat email akunnya (di atas), bukan nama/HP orang lain
        if (foundBuyer.rowCount === 0 && hpDigits && !akunPembeli) {
          foundBuyer = await client.query(
            `SELECT buyer_id FROM buyer
             WHERE regexp_replace(COALESCE(no_hp, ''), '\\D', '', 'g') = $1
               AND LOWER(nama_buyer) = LOWER($2)
             ORDER BY buyer_id LIMIT 1`,
            [hpDigits, namaBuyer]
          )
        }
        if (foundBuyer.rowCount === 0 && !akunPembeli) {
          foundBuyer = await client.query(
            `SELECT buyer_id FROM buyer
             WHERE LOWER(nama_buyer) = LOWER($1)
               AND ($2 = '' OR COALESCE(no_hp, '') = '' OR regexp_replace(no_hp, '\\D', '', 'g') = $2)
             ORDER BY buyer_id LIMIT 1`,
            [namaBuyer, hpDigits]
          )
        }
        if (foundBuyer.rowCount > 0) {
          buyerId = foundBuyer.rows[0].buyer_id
          // Lengkapi data kontak yang masih kosong; nomor HP terbaru dari checkout dipakai
          await client.query(
            `UPDATE buyer
             SET no_hp = COALESCE($2, no_hp),
                 email = COALESCE(NULLIF(email, ''), $3)
             WHERE buyer_id = $1`,
            [buyerId, noHp, email]
          )
        } else {
          const insBuyer = await client.query(
            'INSERT INTO buyer (nama_buyer, no_hp, email) VALUES ($1, $2, $3) RETURNING buyer_id',
            [namaBuyer, noHp, email]
          )
          buyerId = insBuyer.rows[0].buyer_id
        }
        // Akun pembeli: buyer ini menjadi data buyer milik akunnya untuk checkout berikutnya
        if (akunPembeli) {
          await client.query(
            `UPDATE akun SET buyer_id = $2
             WHERE akun_id = $1 AND buyer_id IS NULL
               AND NOT EXISTS (SELECT 1 FROM akun WHERE buyer_id = $2)`,
            [akunPembeli.akun_id, buyerId]
          )
        }
      } else if (akunPembeli && noHp) {
        await client.query('UPDATE buyer SET no_hp = $2 WHERE buyer_id = $1', [buyerId, noHp])
      }

      // Tanpa batch_id → pakai batch yang sedang aktif di website (bukan sekadar batch terbaru)
      if (batchId <= 0) {
        const aktif = await client.query(
          'SELECT batch_id FROM batch ORDER BY is_active DESC, batch_id DESC LIMIT 1'
        )
        if (aktif.rowCount === 0) {
          throw new Error('Belum ada data batch di database')
        }
        batchId = aktif.rows[0].batch_id
      }

      // 1) Tentukan produk, harga, dan jenis stok tiap item.
      //    - Checkout website mengirim product_id → harga & jenis stok diambil dari database,
      //      dan stok Ready dicek di sini (baris produk dikunci FOR UPDATE agar dua pembeli
      //      tidak bisa mengambil kartu terakhir yang sama).
      //    - Pesanan manual admin mengirim nama produk + harga satuan yang diketik admin.
      const baris = []
      for (const item of items) {
        const jml = Number(item.jumlah_barang)
        const pid = Number(item.product_id || 0)
        let produk = null
        if (pid > 0) {
          const found = await client.query(
            'SELECT product_id, nama_barang, harga, jenis_stok, stok_awal FROM produk WHERE product_id = $1 FOR UPDATE',
            [pid]
          )
          produk = found.rows[0] || null
        }

        if (produk) {
          const jenis = produk.jenis_stok || parseJenisStok(item.jenis_stok) || 'PO'
          if (jenis === 'READY') {
            const sisa = produk.stok_awal - (await totalDipesan(client, produk.product_id))
            if (jml > sisa) {
              throw Object.assign(
                new Error(
                  sisa > 0
                    ? `Stok ${produk.nama_barang} tinggal ${sisa} kartu`
                    : `Stok ${produk.nama_barang} sudah habis`
                ),
                { status: 409 }
              )
            }
          }
          baris.push({ productId: produk.product_id, jml, harga: Number(produk.harga), jenis })
          continue
        }

        const namaBarang =
          String(item.nama_barang || '').trim() || `Photocard #${pid > 0 ? pid : 'Item'}`
        const foundByName = await client.query(
          'SELECT product_id FROM produk WHERE LOWER(nama_barang) = LOWER($1) LIMIT 1',
          [namaBarang]
        )
        let productId
        if (foundByName.rowCount > 0) {
          productId = foundByName.rows[0].product_id
        } else {
          const insProd = await client.query(
            'INSERT INTO produk (nama_barang, harga) VALUES ($1, $2) RETURNING product_id',
            [namaBarang, Number(item.harga_barang ?? 0)]
          )
          productId = insProd.rows[0].product_id
        }
        // jenis_stok kosong → trigger memakai jenis bawaan produk
        baris.push({
          productId,
          jml,
          harga: Number(item.harga_barang ?? 0),
          jenis: parseJenisStok(item.jenis_stok),
        })
      }

      const totalBarang = baris.reduce((s, b) => s + b.jml, 0)
      const totalHarga = baris.reduce((s, b) => s + b.jml * b.harga, 0)

      // 2) Simpan pesanan dan detailnya
      const orderRes = await client.query(
        `INSERT INTO pesanan (buyer_id, batch_id, metode_id, total_harga, total_barang, status_payment, notes, kode_pesanan, akun_id,
                              no_hp_kirim, alamat_kirim, ongkir, skema_bayar)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         RETURNING *`,
        [buyerId, batchId, metodeId, totalHarga, totalBarang, statusPayment, notes, kodePesanan, req.akun?.akun_id ?? null,
         noHp, alamatKirim, ongkir, skemaBayar]
      )
      const order = orderRes.rows[0]

      for (const b of baris) {
        await client.query(
          `INSERT INTO detail_pesanan (order_id, product_id, jumlah_barang, harga_barang, done_checkout_buyer, jenis_stok)
           VALUES ($1, $2, $3, $4, true, $5)`,
          [order.order_id, b.productId, b.jml, b.harga, b.jenis]
        )
      }

      return order
    })

    res.status(201).json({
      message: 'Pesanan berhasil dibuat',
      order: created,
      order_id: created.order_id,
      kode_pesanan: created.kode_pesanan,
      buyer_id: created.buyer_id,
      batch_id: created.batch_id,
      total_barang: created.total_barang,
      total_harga: created.total_harga,
      status_payment: created.status_payment,
    })
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message })
    handlePgError(res, err, 'Gagal menyimpan pesanan')
  }
})

app.patch('/api/orders/:id', updateOrderHandler)
app.put('/api/orders/:id', updateOrderHandler)
app.patch('/pay_order.php', updateOrderHandler)
app.post('/pay_order.php', updateOrderHandler)

async function updateOrderHandler(req, res) {
  try {
    const orderId = Number(req.params.id || req.body?.order_id || 0)
    if (!orderId) return res.status(400).json({ error: 'order_id wajib diisi' })

    const existing = await query('SELECT * FROM pesanan WHERE order_id = $1', [orderId])
    if (existing.rowCount === 0) {
      return res.status(404).json({ error: 'Pesanan tidak ditemukan' })
    }
    const current = existing.rows[0]

    const metodeId =
      req.body?.metode_id !== undefined
        ? req.body.metode_id
          ? Number(req.body.metode_id)
          : null
        : current.metode_id
    const statusPayment =
      req.body?.status_payment !== undefined
        ? String(req.body.status_payment).toUpperCase()
        : current.status_payment
    const notes = req.body?.notes !== undefined ? req.body.notes : current.notes
    const batchId =
      req.body?.batch_id !== undefined ? Number(req.body.batch_id) : current.batch_id
    const ongkir = parseOngkir(req.body?.ongkir)
    const skemaBayar = parseSkemaBayar(req.body?.skema_bayar)
    if (Number.isNaN(ongkir)) return res.status(400).json({ error: 'ongkir tidak valid' })
    if (skemaBayar === false) return res.status(400).json({ error: 'skema_bayar harus DP50 atau LUNAS' })
    const noHpKirim = teksOpsional(req.body?.no_hp_kirim, 40)
    const alamatKirim = teksOpsional(req.body?.alamat_kirim, 500)

    const updated = await query(
      `UPDATE pesanan
       SET metode_id = $1, status_payment = $2, notes = $3, batch_id = $4,
           no_hp_kirim = $6, alamat_kirim = $7, ongkir = $8, skema_bayar = $9
       WHERE order_id = $5
       RETURNING *`,
      [
        metodeId, statusPayment, notes, batchId, orderId,
        noHpKirim === undefined ? current.no_hp_kirim : noHpKirim,
        alamatKirim === undefined ? current.alamat_kirim : alamatKirim,
        ongkir === undefined ? current.ongkir : ongkir,
        skemaBayar === undefined ? current.skema_bayar : skemaBayar,
      ]
    )

    res.json({
      message: 'Pesanan berhasil diperbarui',
      order: updated.rows[0],
      ...updated.rows[0],
    })
  } catch (err) {
    handlePgError(res, err, 'Gagal memperbarui pesanan')
  }
}

app.delete('/api/orders/:id', async (req, res) => {
  try {
    const id = Number(req.params.id)
    if (!id) return res.status(400).json({ error: 'order_id tidak valid' })

    const deleted = await withTransaction(async (client) => {
      await client.query('DELETE FROM detail_pesanan WHERE order_id = $1', [id])
      return client.query('DELETE FROM pesanan WHERE order_id = $1 RETURNING *', [id])
    })

    if (deleted.rowCount === 0) {
      return res.status(404).json({ error: 'Pesanan tidak ditemukan' })
    }
    res.json({ message: 'Pesanan berhasil dihapus', order: deleted.rows[0] })
  } catch (err) {
    handlePgError(res, err, 'Gagal menghapus pesanan')
  }
})

// ── LAPORAN PENJUALAN (memanggil VIEW & FUNCTION di sql/laporan_penjualan.sql) ──
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function parseLaporanFilter(req) {
  const dari = String(req.query.dari || '').trim()
  const sampai = String(req.query.sampai || '').trim()
  if (!DATE_RE.test(dari) || !DATE_RE.test(sampai)) {
    return { error: 'Parameter dari & sampai wajib berformat YYYY-MM-DD' }
  }
  if (dari > sampai) {
    return { error: 'Tanggal awal tidak boleh melebihi tanggal akhir' }
  }
  const statusRaw = String(req.query.status || 'PAID').trim().toUpperCase()
  const status = ['PAID', 'UNPAID', 'SEMUA'].includes(statusRaw) ? statusRaw : 'PAID'
  const hari = String(req.query.hari || '')
    .split(',')
    .map((h) => Number(h))
    .filter((h) => Number.isInteger(h) && h >= 1 && h <= 7)
  // band: id band, kosong = semua band
  // member: id member, 0 = hanya barang grup/set, kosong = semua member
  const bandRaw = String(req.query.band ?? '').trim()
  const memberRaw = String(req.query.member ?? '').trim()
  const band = bandRaw === '' ? null : Number(bandRaw)
  const member = memberRaw === '' ? null : Number(memberRaw)
  if ((band !== null && (!Number.isInteger(band) || band <= 0)) ||
      (member !== null && (!Number.isInteger(member) || member < 0))) {
    return { error: 'Parameter band / member tidak valid' }
  }
  // batch: id batch, kosong = semua batch. jenis: PO / READY, kosong = semua jenis
  const batchRaw = String(req.query.batch ?? '').trim()
  const batch = batchRaw === '' ? null : Number(batchRaw)
  if (batch !== null && (!Number.isInteger(batch) || batch <= 0)) {
    return { error: 'Parameter batch tidak valid' }
  }
  const jenis = parseJenisStok(req.query.jenis)
  return { params: [dari, sampai, status, hari.length > 0 ? hari : null, band, member, batch, jenis] }
}

// Daftar band beserta member-nya, untuk pilihan filter laporan
app.get('/api/laporan/opsi', async (_req, res) => {
  try {
    const result = await query(`
      SELECT b.band_id, b.nama_band, b.nama_lengkap,
             COALESCE(json_agg(json_build_object('member_id', m.member_id, 'nama_member', m.nama_member)
                               ORDER BY m.nama_member) FILTER (WHERE m.member_id IS NOT NULL), '[]') AS members
      FROM band b
      LEFT JOIN member m ON m.band_id = b.band_id
      GROUP BY b.band_id
      ORDER BY b.nama_band
    `)
    // Daftar batch + rentang tanggal yang mencakup masa PO dan semua pesanannya,
    // dipakai untuk pilihan "Per batch" di laporan.
    const batches = await query(`
      SELECT b.batch_id, b.no_batch, b.is_active,
             COALESCE(r.nama_region, '-') AS nama_region,
             COALESCE(s.nama_status, '-') AS status_pengiriman,
             b.tanggal_batch::text AS mulai_po,
             (b.deadline_po AT TIME ZONE 'Asia/Jakarta')::date::text AS tutup_po,
             LEAST(b.tanggal_batch, MIN((p.tanggal_pesanan AT TIME ZONE 'Asia/Jakarta')::date))::text AS dari,
             GREATEST((b.deadline_po AT TIME ZONE 'Asia/Jakarta')::date, b.tanggal_batch,
                      MAX((p.tanggal_pesanan AT TIME ZONE 'Asia/Jakarta')::date))::text AS sampai,
             COUNT(p.order_id)::int AS jumlah_pesanan
      FROM batch b
      LEFT JOIN region r        ON r.region_id = b.region_id
      LEFT JOIN status_barang s ON s.status_id = b.status_id
      LEFT JOIN pesanan p       ON p.batch_id  = b.batch_id
      GROUP BY b.batch_id, r.nama_region, s.nama_status
      ORDER BY b.tanggal_batch DESC NULLS LAST, b.batch_id DESC
    `)
    res.json({ bands: result.rows, batches: batches.rows })
  } catch (err) {
    handlePgError(res, err, 'Gagal memuat daftar band & member')
  }
})

const FILTER_ARGS = '$1, $2, $3, $4, $5, $6, $7, $8'

app.get('/api/laporan', async (req, res) => {
  const filter = parseLaporanFilter(req)
  if (filter.error) return res.status(400).json({ error: filter.error })
  const p = filter.params
  try {
    const [ringkasan, harian, bulanan, mingguan, perHari, terlaris, perMetode, perMember, jenisStok, perBatch] = await Promise.all([
      query(`SELECT * FROM fn_laporan_ringkasan(${FILTER_ARGS})`, p),
      query(
        `SELECT tanggal::text AS tanggal, nama_hari, jumlah_pesanan::int, total_barang::int, total_pendapatan::float8 AS total_pendapatan FROM fn_laporan_harian(${FILTER_ARGS})`,
        p
      ),
      query(
        `SELECT bulan::text AS bulan, nama_bulan, jumlah_pesanan::int, total_barang::int,
                total_pendapatan::float8 AS total_pendapatan, sudah_dibayar::float8 AS sudah_dibayar,
                belum_dibayar::float8 AS belum_dibayar, buyer_unik::int, rata_rata_pesanan::float8 AS rata_rata_pesanan,
                pertumbuhan_persen::float8 AS pertumbuhan_persen
         FROM fn_laporan_bulanan(${FILTER_ARGS})`,
        p
      ),
      query(
        `SELECT awal_minggu::text AS awal_minggu, akhir_minggu::text AS akhir_minggu, minggu_ke,
                jumlah_pesanan::int, total_barang::int, total_pendapatan::float8 AS total_pendapatan,
                sudah_dibayar::float8 AS sudah_dibayar, belum_dibayar::float8 AS belum_dibayar,
                buyer_unik::int, rata_rata_pesanan::float8 AS rata_rata_pesanan,
                pertumbuhan_persen::float8 AS pertumbuhan_persen, batch_berjalan
         FROM fn_laporan_mingguan(${FILTER_ARGS})`,
        p
      ),
      query(
        `SELECT hari_ke, nama_hari, jumlah_pesanan::int, total_pendapatan::float8 AS total_pendapatan FROM fn_laporan_per_hari(${FILTER_ARGS})`,
        p
      ),
      query(
        `SELECT product_id, nama_barang, jumlah_terjual::int, jumlah_pesanan::int, total_pendapatan::float8 AS total_pendapatan FROM fn_laporan_produk_terlaris(${FILTER_ARGS}, 10)`,
        p
      ),
      query(
        `SELECT nama_metode, jumlah_pesanan::int, total_pendapatan::float8 AS total_pendapatan,
                persen_pesanan::float8 AS persen_pesanan
         FROM fn_laporan_per_metode(${FILTER_ARGS})`,
        p
      ),
      query(
        `SELECT peringkat::int, band_id, nama_band, member_id, nama_member, jumlah_varian::int,
                jumlah_terjual::int, terjual_lunas::int, jumlah_pesanan::int,
                total_pendapatan::float8 AS total_pendapatan, pendapatan_lunas::float8 AS pendapatan_lunas,
                buyer_unik::int, kontribusi_persen::float8 AS kontribusi_persen, produk_terlaris
         FROM fn_laporan_per_member(${FILTER_ARGS})`,
        p
      ),
      query(
        `SELECT jenis_stok, label, jumlah_pesanan::int, total_barang::int,
                total_pendapatan::float8 AS total_pendapatan, sudah_dibayar::float8 AS sudah_dibayar,
                persen_barang::float8 AS persen_barang, persen_pendapatan::float8 AS persen_pendapatan
         FROM fn_laporan_jenis_stok(${FILTER_ARGS})`,
        p
      ),
      query(
        `SELECT batch_id, no_batch, nama_region, status_pengiriman, is_active,
                mulai_po::text AS mulai_po, tutup_po::text AS tutup_po,
                pesanan_pertama::text AS pesanan_pertama, pesanan_terakhir::text AS pesanan_terakhir,
                jumlah_pesanan::int, buyer_unik::int, total_barang::int, barang_po::int, barang_ready::int,
                total_pendapatan::float8 AS total_pendapatan, pendapatan_po::float8 AS pendapatan_po,
                pendapatan_ready::float8 AS pendapatan_ready, sudah_dibayar::float8 AS sudah_dibayar,
                belum_dibayar::float8 AS belum_dibayar, kontribusi_persen::float8 AS kontribusi_persen
         FROM fn_laporan_per_batch(${FILTER_ARGS})`,
        p
      ),
    ])
    const r = ringkasan.rows[0] || {}
    res.json({
      filter: {
        dari: p[0], sampai: p[1], status: p[2], hari: p[3] || [], band: p[4], member: p[5], batch: p[6], jenis: p[7],
      },
      ringkasan: {
        jumlah_pesanan: Number(r.jumlah_pesanan || 0),
        total_barang: Number(r.total_barang || 0),
        total_pendapatan: Number(r.total_pendapatan || 0),
        rata_rata_pesanan: Number(r.rata_rata_pesanan || 0),
        jumlah_buyer: Number(r.jumlah_buyer || 0),
        jumlah_hari_aktif: Number(r.jumlah_hari_aktif || 0),
      },
      harian: harian.rows,
      bulanan: bulanan.rows,
      mingguan: mingguan.rows,
      per_hari: perHari.rows,
      produk_terlaris: terlaris.rows,
      per_metode: perMetode.rows,
      per_member: perMember.rows,
      jenis_stok: jenisStok.rows,
      per_batch: perBatch.rows,
    })
  } catch (err) {
    handlePgError(res, err, 'Gagal memuat laporan penjualan')
  }
})

app.get('/api/laporan/detail', async (req, res) => {
  const filter = parseLaporanFilter(req)
  if (filter.error) return res.status(400).json({ error: filter.error })
  try {
    const result = await query(
      `SELECT order_id, tanggal::text AS tanggal, nama_hari, nama_buyer, no_batch, daftar_produk,
              total_barang::int AS total_barang, total_harga::float8 AS total_harga, nama_metode, status_payment,
              is_dummy, kode_pesanan, batch_id, barang_po::int AS barang_po, barang_ready::int AS barang_ready
       FROM fn_laporan_detail(${FILTER_ARGS})`,
      filter.params
    )
    res.json({ rows: result.rows, total: result.rowCount })
  } catch (err) {
    handlePgError(res, err, 'Gagal memuat detail laporan')
  }
})

// ── LAPORAN ADMIN (sql/laporan_admin.sql) ──────────────────────────────────
// Laporan 1: stok barang
app.get('/api/reports/stok', async (_req, res) => {
  try {
    const result = await query(`
      SELECT product_id, nama_barang, nama_band, nama_member, harga::float8 AS harga, stok_awal,
             terjual_lunas::int, dipesan_belum_lunas::int, total_dipesan::int, sisa_stok::int,
             persen_terpakai::float8 AS persen_terpakai, status_stok
      FROM v_laporan_stok
      ORDER BY CASE status_stok WHEN 'HABIS' THEN 1 WHEN 'MENIPIS' THEN 2 WHEN 'BELUM DIATUR' THEN 3 ELSE 4 END,
               sisa_stok, nama_barang`)
    const ringkasan = { HABIS: 0, MENIPIS: 0, AMAN: 0, 'BELUM DIATUR': 0 }
    for (const r of result.rows) ringkasan[r.status_stok] = (ringkasan[r.status_stok] || 0) + 1
    res.json({ rows: result.rows, ringkasan })
  } catch (err) {
    handlePgError(res, err, 'Gagal memuat laporan stok')
  }
})

// Laporan 4: rekap per batch
app.get('/api/reports/batch', async (_req, res) => {
  try {
    const result = await query(`
      SELECT batch_id, no_batch, is_active, nama_region, status_pengiriman,
             tanggal_batch::text AS tanggal_batch, tutup_po::text AS tutup_po,
             jumlah_pesanan::int, jumlah_buyer::int, jumlah_kartu::int, omzet::float8 AS omzet,
             sudah_dibayar::float8 AS sudah_dibayar, piutang::float8 AS piutang,
             persen_lunas::float8 AS persen_lunas
      FROM v_rekap_batch
      ORDER BY tanggal_batch NULLS LAST, batch_id`)
    res.json({ rows: result.rows })
  } catch (err) {
    handlePgError(res, err, 'Gagal memuat rekap batch')
  }
})

// Laporan 5: piutang (pesanan belum lunas) + ringkasan per kelompok umur
app.get('/api/reports/piutang', async (_req, res) => {
  try {
    const [rows, ringkasan] = await Promise.all([
      query(`
        SELECT order_id, kode_pesanan, buyer_id, nama_buyer, no_hp, email, no_batch,
               total_barang, total_harga::float8 AS total_harga, tanggal_pesanan::text AS tanggal_pesanan,
               umur_hari, kelompok_umur, is_dummy,
               nota_belum_lunas_buyer::int, total_piutang_buyer::float8 AS total_piutang_buyer
        FROM v_piutang
        ORDER BY umur_hari DESC NULLS LAST, total_harga DESC`),
      query(`
        SELECT kelompok_umur, COUNT(*)::int AS jumlah_nota, SUM(total_harga)::float8 AS total_piutang
        FROM v_piutang
        GROUP BY kelompok_umur
        ORDER BY kelompok_umur`),
    ])
    res.json({ rows: rows.rows, ringkasan: ringkasan.rows })
  } catch (err) {
    handlePgError(res, err, 'Gagal memuat laporan piutang')
  }
})

// Laporan 6: buyer teratas (di atas rata-rata) pada rentang tanggal
app.get('/api/reports/buyer', async (req, res) => {
  const dari = String(req.query.dari || '').trim()
  const sampai = String(req.query.sampai || '').trim()
  if (!DATE_RE.test(dari) || !DATE_RE.test(sampai) || dari > sampai) {
    return res.status(400).json({ error: 'Parameter dari & sampai wajib berformat YYYY-MM-DD' })
  }
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10))
  try {
    const result = await query(
      `SELECT peringkat::int, buyer_id, nama_buyer, no_hp, jumlah_pesanan::int, jumlah_kartu::int,
              total_belanja::float8 AS total_belanja, belum_dibayar::float8 AS belum_dibayar,
              terakhir_beli::text AS terakhir_beli, idol_favorit, rata_rata_buyer::float8 AS rata_rata_buyer
       FROM fn_laporan_buyer_teratas($1, $2, $3)`,
      [dari, sampai, limit]
    )
    res.json({ rows: result.rows, rata_rata_buyer: result.rows[0]?.rata_rata_buyer ?? null })
  } catch (err) {
    handlePgError(res, err, 'Gagal memuat laporan buyer teratas')
  }
})

// Boot server & pre-warm DB pool
app.listen(PORT, async () => {
  console.log(`[API] GO Closerz Backend berjalan di http://localhost:${PORT}`)
  try {
    await getPool()
    await ensureBatchSchema()
  } catch (err) {
    console.error('[DB] Peringatan awal koneksi:', err.message)
  }
})

// Untuk hosting serverless (Vercel): Vercel menjalankan app ini sebagai satu Vercel Function
export default app
