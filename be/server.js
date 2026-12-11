import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { getPool, query, withTransaction, getConnectionInfo } from './db.js'

const app = express()
const PORT = Number(process.env.PORT || 8000)

app.use(cors({ origin: '*' }))
app.use(express.json({ limit: '10mb' }))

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
app.get('/produk.php', async (req, res) => {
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
      query('SELECT * FROM produk ORDER BY product_id DESC LIMIT $1', [prodLimit]),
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
    const whereClause = search ? 'WHERE nama_barang ILIKE $1' : ''
    const params = search ? [`%${search}%`, limit, offset] : [limit, offset]
    const listSql = search
      ? `SELECT * FROM produk ${whereClause} ORDER BY product_id DESC LIMIT $2 OFFSET $3`
      : `SELECT * FROM produk ORDER BY product_id DESC LIMIT $1 OFFSET $2`
    const countSql = search
      ? `SELECT COUNT(*)::int AS total FROM produk ${whereClause}`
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

    if (!namaBarang) {
      return res.status(400).json({ error: 'nama_barang wajib diisi' })
    }
    if (Number.isNaN(harga) || harga < 0) {
      return res.status(400).json({ error: 'harga tidak valid' })
    }

    const result = await query(
      'INSERT INTO produk (nama_barang, harga, gambar_url) VALUES ($1, $2, $3) RETURNING *',
      [namaBarang, harga, gambarUrl]
    )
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

    if (!namaBarang) {
      return res.status(400).json({ error: 'nama_barang tidak boleh kosong' })
    }
    if (Number.isNaN(harga) || harga < 0) {
      return res.status(400).json({ error: 'harga tidak valid' })
    }

    const updated = await query(
      'UPDATE produk SET nama_barang = $1, harga = $2, gambar_url = $3 WHERE product_id = $4 RETURNING *',
      [namaBarang, harga, gambarUrl, id]
    )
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
app.get(['/api/orders', '/orders.php'], async (req, res) => {
  try {
    const { limit, offset, search } = parsePagination(req, 50, 200)
    const statusFilter = String(req.query.status || '').trim().toUpperCase()

    const conditions = []
    const params = []
    if (search) {
      params.push(`%${search}%`)
      conditions.push(
        `(b.nama_buyer ILIKE $${params.length} OR bt.no_batch ILIKE $${params.length} OR CAST(p.order_id AS TEXT) = $${params.length} OR COALESCE(p.notes, '') ILIKE $${params.length})`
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
    let buyerId = Number(req.body?.buyer_id || 0)
    const namaBuyer = String(req.body?.nama_buyer || '').trim()
    const noHp = req.body?.no_hp ? String(req.body.no_hp).trim() : null
    const email = req.body?.email ? String(req.body.email).trim() : null
    let batchId = Number(req.body?.batch_id || 0)
    const metodeId =
      req.body?.metode_id !== undefined && req.body?.metode_id !== null && req.body?.metode_id !== ''
        ? Number(req.body.metode_id)
        : null
    const notes = req.body?.notes ? String(req.body.notes) : null
    const items = Array.isArray(req.body?.items) ? req.body.items : []

    if ((buyerId <= 0 && !namaBuyer) || items.length === 0) {
      return res.status(400).json({
        error: 'buyer_id (atau nama_buyer) dan items wajib diisi',
      })
    }

    let totalBarang = 0
    let totalHarga = 0
    for (const item of items) {
      const jml = Number(item.jumlah_barang || 0)
      const harga = Number(item.harga_barang ?? 0)
      if (jml <= 0 || Number.isNaN(harga) || harga < 0) {
        return res.status(400).json({
          error: 'jumlah_barang atau harga_barang tidak valid',
        })
      }
      totalBarang += jml
      totalHarga += jml * harga
    }

    const statusPayment = req.body?.status_payment
      ? String(req.body.status_payment).toUpperCase()
      : metodeId
      ? 'PAID'
      : 'UNPAID'

    const created = await withTransaction(async (client) => {
      if (buyerId <= 0) {
        const foundBuyer = await client.query(
          'SELECT buyer_id FROM buyer WHERE LOWER(nama_buyer) = LOWER($1) LIMIT 1',
          [namaBuyer]
        )
        if (foundBuyer.rowCount > 0) {
          buyerId = foundBuyer.rows[0].buyer_id
        } else {
          const insBuyer = await client.query(
            'INSERT INTO buyer (nama_buyer, no_hp, email) VALUES ($1, $2, $3) RETURNING buyer_id',
            [namaBuyer, noHp, email]
          )
          buyerId = insBuyer.rows[0].buyer_id
        }
      }

      if (batchId <= 0) {
        const latestBatch = await client.query(
          'SELECT batch_id FROM batch ORDER BY batch_id DESC LIMIT 1'
        )
        if (latestBatch.rowCount === 0) {
          throw new Error('Belum ada data batch di database')
        }
        batchId = latestBatch.rows[0].batch_id
      }

      const orderRes = await client.query(
        `INSERT INTO pesanan (buyer_id, batch_id, metode_id, total_harga, total_barang, status_payment, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [buyerId, batchId, metodeId, totalHarga, totalBarang, statusPayment, notes]
      )
      const order = orderRes.rows[0]

      for (const item of items) {
        let validPid = 0
        const pid = Number(item.product_id || 0)
        if (pid > 0) {
          const foundProd = await client.query(
            'SELECT product_id FROM produk WHERE product_id = $1 LIMIT 1',
            [pid]
          )
          if (foundProd.rowCount > 0) {
            validPid = foundProd.rows[0].product_id
          }
        }

        if (validPid <= 0) {
          const namaBarang =
            String(item.nama_barang || '').trim() || `Photocard #${pid > 0 ? pid : 'Item'}`
          const foundByName = await client.query(
            'SELECT product_id FROM produk WHERE LOWER(nama_barang) = LOWER($1) LIMIT 1',
            [namaBarang]
          )
          if (foundByName.rowCount > 0) {
            validPid = foundByName.rows[0].product_id
          } else {
            const insProd = await client.query(
              'INSERT INTO produk (nama_barang, harga) VALUES ($1, $2) RETURNING product_id',
              [namaBarang, Number(item.harga_barang ?? 0)]
            )
            validPid = insProd.rows[0].product_id
          }
        }

        await client.query(
          `INSERT INTO detail_pesanan (order_id, product_id, jumlah_barang, harga_barang, done_checkout_buyer)
           VALUES ($1, $2, $3, $4, true)`,
          [order.order_id, validPid, Number(item.jumlah_barang), Number(item.harga_barang ?? 0)]
        )
      }

      return order
    })

    res.status(201).json({
      message: 'Pesanan berhasil dibuat',
      order: created,
      order_id: created.order_id,
      buyer_id: created.buyer_id,
      batch_id: created.batch_id,
      total_barang: created.total_barang,
      total_harga: created.total_harga,
      status_payment: created.status_payment,
    })
  } catch (err) {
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

    const updated = await query(
      `UPDATE pesanan
       SET metode_id = $1, status_payment = $2, notes = $3, batch_id = $4
       WHERE order_id = $5
       RETURNING *`,
      [metodeId, statusPayment, notes, batchId, orderId]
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
