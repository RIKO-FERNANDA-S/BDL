// Membuat akun admin baru, atau mengganti password akun admin yang sudah ada.
//
//   npm run buat-admin -- admin@contoh.com "Nama Admin"
//
// Password diketik saat diminta (tidak tampil di layar), atau diisi lewat
// variabel lingkungan ADMIN_PASSWORD. Password tidak pernah disimpan di kode.
import 'dotenv/config'
import readline from 'node:readline'
import { query, getPool } from './db.js'
import { hashPassword, PASSWORD_MIN } from './auth.js'

function tanyaTersembunyi(label) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true })
    rl._writeToOutput = (s) => {
      if (s.includes(label)) rl.output.write(s)
      else if (s.includes('\n') || s.includes('\r')) rl.output.write('\n')
    }
    rl.question(label, (jawaban) => {
      rl.close()
      resolve(jawaban)
    })
  })
}

const email = String(process.argv[2] || '').trim().toLowerCase()
const nama = String(process.argv[3] || 'Admin GO Closerz').trim()

if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('Pemakaian: npm run buat-admin -- email@contoh.com "Nama Admin"')
  process.exit(1)
}

try {
  let password = process.env.ADMIN_PASSWORD || ''
  if (!password) {
    password = await tanyaTersembunyi(`Password untuk ${email} (min. ${PASSWORD_MIN} karakter): `)
    const ulang = await tanyaTersembunyi('Ulangi password: ')
    if (password !== ulang) throw new Error('Password tidak sama')
  }
  if (password.length < PASSWORD_MIN) throw new Error(`Password minimal ${PASSWORD_MIN} karakter`)

  const hash = await hashPassword(password)
  const r = await query(
    `INSERT INTO akun (email, nama, password_hash, peran)
     VALUES ($1, $2, $3, 'admin')
     ON CONFLICT ((LOWER(email))) DO UPDATE
       SET password_hash = EXCLUDED.password_hash, peran = 'admin', nama = EXCLUDED.nama
     RETURNING akun_id, (xmax = 0) AS baru`,
    [email, nama, hash]
  )
  // Sesi lama akun ini dikeluarkan agar password baru langsung berlaku
  await query('DELETE FROM sesi_akun WHERE akun_id = $1', [r.rows[0].akun_id])
  console.log(r.rows[0].baru ? `Akun admin ${email} dibuat.` : `Password & peran admin ${email} diperbarui.`)
} catch (err) {
  console.error('Gagal:', err.message)
  process.exitCode = 1
} finally {
  await (await getPool()).end()
}
