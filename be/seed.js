import 'dotenv/config'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getPool, withTransaction } from './db.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

async function run() {
  const schemaPath = path.join(__dirname, 'supabase_schema.sql')
  const schemaSql = await fs.readFile(schemaPath, 'utf8')
  const pool = await getPool()

  await pool.query(schemaSql)
  console.log('[SEED] Skema tabel berhasil dibuat / dipastikan ada.')

  await withTransaction(async (client) => {
    const existing = await client.query('SELECT COUNT(*)::int AS cnt FROM produk')
    if (existing.rows[0].cnt > 0) {
      console.log(`[SEED] Data sudah ada (${existing.rows[0].cnt} produk). Lewati seeding ulang.`)
      return
    }

    await client.query(`
      INSERT INTO region (kode_region, nama_region) VALUES
      ('KR', 'Korea Selatan'),
      ('CH', 'China'),
      ('JP', 'Jepang')
    `)

    await client.query(`
      INSERT INTO status_barang (nama_status) VALUES
      ('ORDERED'),
      ('OTW WH LUAR'),
      ('ARRIVED WH LUAR'),
      ('OTW WH INA'),
      ('ARRIVED WH INA'),
      ('DONE RILIS TAX')
    `)

    await client.query(`
      INSERT INTO metode_payment (nama_metode) VALUES
      ('QRIS'),
      ('BCA'),
      ('Seabank'),
      ('Dana'),
      ('OVO'),
      ('Gopay'),
      ('SPAY')
    `)

    await client.query(`
      INSERT INTO batch (no_batch, tanggal_batch, deadline_po, resi, is_active, region_id, status_id) VALUES
      ('Batch 01', '2026-10-10', '2026-10-20 23:59:59+07', 'KR-88210491', FALSE, 1, 6),
      ('Batch 02', '2026-11-01', '2026-11-10 23:59:59+07', 'CH-55019283', FALSE, 2, 5),
      ('Batch 03', '2026-11-18', '2026-11-28 23:59:59+07', 'JP-77391022', FALSE, 3, 4),
      ('Batch 04', '2026-12-01', '2026-12-20 23:59:59+07', NULL, TRUE, 1, 1)
    `)

    await client.query(`
      INSERT INTO produk (nama_barang, harga, gambar_url) VALUES
      ('MINWOOK - Photocard Album Ver. A (ETERNALT)', 18000, NULL),
      ('JINGXIANG - Photocard Album Ver. A (ETERNALT)', 20000, NULL),
      ('YEOJUN - Photocard Album Ver. A (ETERNALT)', 18000, NULL),
      ('SUNGMIN - Photocard Album Ver. B (DUSK)', 18000, NULL),
      ('SEUNGHO - Photocard Album Ver. B (DUSK)', 18000, NULL),
      ('KENSHIN - Lucky Draw Hologram Silver', 45000, NULL),
      ('KYOUNGBAE - POB Weverse Special Pink', 38000, NULL),
      ('MINWOOK - Soundwave Lucky Draw Ver. 2', 42000, NULL),
      ('JINGXIANG - Makestar Fansign Benefit', 35000, NULL),
      ('CYE Full Member Set (7 Photocards)', 125000, NULL)
    `)

    await client.query(`
      INSERT INTO buyer (nama_buyer, no_hp, email) VALUES
      ('Nabila Putri', '081234567801', 'nabila@example.com'),
      ('Rafi Pratama', '081298765432', 'rafi@example.com'),
      ('Salsa Aulia', '085611223344', 'salsa@example.com'),
      ('Dinda Kirana', '087855667788', 'dinda@example.com'),
      ('Bima Sakti', '081344556677', 'bima@example.com')
    `)

    await client.query(`
      INSERT INTO pesanan (buyer_id, batch_id, metode_id, total_harga, total_barang, status_payment, notes) VALUES
      (1, 4, 1, 38000, 2, 'PAID', 'DP Lunas via QRIS - Minwook & Jingxiang Ver. A'),
      (2, 4, 2, 63000, 2, 'PAID', 'Full Payment BCA - Kenshin LD & Yeojun'),
      (3, 4, NULL, 56000, 2, 'UNPAID', 'Menunggu konfirmasi transfer DP 50%'),
      (4, 3, 3, 125000, 1, 'PAID', 'Set 7 Member CYE - Seabank'),
      (5, 2, 4, 36000, 2, 'PAID', 'Sungmin & Seungho Ver. B - Dana')
    `)

    await client.query(`
      INSERT INTO detail_pesanan (order_id, product_id, jumlah_barang, harga_barang, done_checkout_buyer) VALUES
      (1, 1, 1, 18000, TRUE),
      (1, 2, 1, 20000, TRUE),
      (2, 6, 1, 45000, TRUE),
      (2, 3, 1, 18000, TRUE),
      (3, 7, 1, 38000, FALSE),
      (3, 4, 1, 18000, FALSE),
      (4, 10, 1, 125000, TRUE),
      (5, 4, 1, 18000, TRUE),
      (5, 5, 1, 18000, TRUE)
    `)

    console.log('[SEED] Data dummy berhasil dimasukkan ke seluruh tabel.')
  })

  const counts = await pool.query(`
    SELECT
      (SELECT COUNT(*)::int FROM region) AS region,
      (SELECT COUNT(*)::int FROM status_barang) AS status_barang,
      (SELECT COUNT(*)::int FROM metode_payment) AS metode_payment,
      (SELECT COUNT(*)::int FROM batch) AS batch,
      (SELECT COUNT(*)::int FROM produk) AS produk,
      (SELECT COUNT(*)::int FROM buyer) AS buyer,
      (SELECT COUNT(*)::int FROM pesanan) AS pesanan,
      (SELECT COUNT(*)::int FROM detail_pesanan) AS detail_pesanan
  `)
  console.log('[SEED] Jumlah data:', counts.rows[0])
  await pool.end()
}

run().catch((err) => {
  console.error('[SEED] Gagal:', err)
  process.exit(1)
})
