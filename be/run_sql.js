// Menjalankan satu file .sql ke database Supabase yang ada di be/.env
// Pemakaian: node run_sql.js sql/laporan_penjualan.sql
import 'dotenv/config'
import fs from 'node:fs/promises'
import path from 'node:path'
import { getPool } from './db.js'

const file = process.argv[2]
if (!file) {
  console.error('Pemakaian: node run_sql.js <file.sql>')
  process.exit(1)
}

try {
  const sql = await fs.readFile(path.resolve(file), 'utf8')
  const pool = await getPool()
  await pool.query(sql)
  console.log(`[SQL] Berhasil menjalankan ${file}`)
  await pool.end()
} catch (err) {
  console.error(`[SQL] Gagal menjalankan ${file}: ${err.message}`)
  process.exit(1)
}
