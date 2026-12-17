# Backend GO Closerz (Node.js + Express + Supabase PostgreSQL)

Cara menyiapkan `.env`, menjalankan server, dan menyiapkan database ada di [README utama](../README.md).

```powershell
npm install
npm run dev        # http://localhost:8000, otomatis restart saat file berubah
```

## File

| File | Isi |
|---|---|
| `server.js` | Semua endpoint API |
| `auth.js` | Akun & hak akses: hash password (scrypt), token login, rute `/api/auth/*` dan `/api/akun/*`, pembatas rute admin |
| `email.js` | Pengiriman email link reset password lewat SMTP (`nodemailer`) |
| `buat_admin.js` | `npm run buat-admin -- email "Nama"`: membuat akun admin / mengganti password-nya |
| `db.js` | Koneksi PostgreSQL (`pg`), fallback ke Supabase Pooler (IPv4), helper `withTransaction` |
| `seed.js` | Membuat 8 tabel dasar (`supabase_schema.sql`) dan data awal bila database masih kosong |
| `run_sql.js` | Menjalankan satu file `.sql`: `node run_sql.js sql/nama_file.sql` |
| `sql/` | Skema tambahan, view, function, trigger, data contoh (lihat README utama bagian 7) |

### Backend versi awal (PHP + MySQL)

File berikut adalah backend pertama proyek ini. Isinya tetap disimpan sebagai arsip. Website sekarang memakai `server.js`, dan alamat lamanya masih bisa dipanggil karena dilayani oleh `server.js` dengan database Supabase.

| File | Isi | Sekarang dilayani oleh |
|---|---|---|
| `db.php` | Koneksi MySQL (`mysqli`) | `db.js` |
| `database.sql` | Skema tabel versi MySQL | `supabase_schema.sql` + `sql/` |
| `produk.php` | Data produk & batch, tambah produk | `GET /produk.php` (= `/api/produk-batch`), `POST /produk.php` |
| `orders.php` | Daftar & buat pesanan | `GET`/`POST /orders.php` (= `/api/orders`) |
| `pay_order.php` | Ubah status bayar/kirim pesanan | `PATCH`/`POST /pay_order.php` |
| `update_batch.php` | Ubah batch PO | `PATCH`/`POST /update_batch.php` |

Sejak ada akun admin, alamat `.php` mengikuti aturan yang sama dengan alamat `/api/...`-nya: `GET /produk.php` dan `POST /orders.php` terbuka, sisanya khusus admin.

File PHP hanya bisa jalan di server PHP dengan database MySQL sendiri (mis. XAMPP), dan tidak punya fitur katalog, stok, maupun laporan.

## Endpoint

Semua query memakai parameter (`$1, $2, …`), aman dari SQL injection. Perubahan yang menyentuh lebih dari satu tabel dijalankan dalam transaksi.

**Hak akses.** Token login dikirim di header `Authorization: Bearer <token>`.
- Terbuka untuk umum: `/health`, `/api/meta`, `GET /api/katalog`, `GET /api/bands`, `GET /api/produk-batch` (`/produk.php`), `POST /api/orders` (`/orders.php`, checkout), dan `/api/auth/*`.
- Perlu login (pembeli/admin): `/api/akun/*`.
- Semua endpoint lain khusus admin: tanpa token → 401, token pembeli → 403.
- Di database, semua tabel memakai Row Level Security dan role publik Supabase (`anon`, `authenticated`) tidak punya akses (`sql/keamanan_rls.sql`). Data hanya bisa diambil lewat backend ini.

**Akun**
- `POST /api/auth/daftar` (`email`, `password` min. 8 karakter, `nama`), `POST /api/auth/masuk`, `POST /api/auth/keluar`, `GET /api/auth/saya`
- `POST /api/auth/cek-email`: apakah email sudah terdaftar (untuk form Sign Up)
- `POST /api/auth/lupa-password` (`email`): kirim link reset ke email. Jawabannya selalu sama, terdaftar atau tidak. Butuh pengaturan SMTP, tanpa itu 503
- `POST /api/auth/reset-password` (`token`, `password`): token sekali pakai, berlaku 30 menit. Semua sesi lama akun itu ikut keluar
- `GET /api/akun/pesanan`: riwayat pesanan akun yang login
- `POST /api/akun/klaim-pesanan`: memindahkan riwayat pesanan lama dari browser (harus cocok `order_id` dan `kode_pesanan`)
- Login, cek email, dan lupa password dibatasi jumlah percobaannya (429 bila terlalu sering)

**Umum**
- `GET /health`: status koneksi database dan jumlah data
- `GET /api/meta`: data referensi `region`, `status_barang`, `metode_payment`
- `GET /api/produk-batch` (alamat lama: `GET /produk.php`): data awal website & admin (batch + batch aktif, produk, metode bayar, status kirim, region)

**Katalog website & grup K-Pop**
- `GET /api/katalog`: kartu yang tampil (view `v_katalog`, termasuk sisa stok) dan daftar grup
- `POST /api/katalog`: tambah kartu (`band_id`, `nama_member`, `edisi`, `harga`, `jenis_stok`, `sisa_stok`, `gambar_url`)
- `PATCH /api/katalog/:id`: ubah kartu (`harga`, `jenis_stok`, `sisa_stok`, `edisi`, `gambar_url`, `tampil`). `sisa_stok` disimpan sebagai `stok_awal = sisa_stok + kartu yang sudah dipesan`
- `PUT /api/katalog/urutan`: simpan urutan (`product_ids` sesuai urutan baru)
- `GET /api/bands`, `POST /api/bands`, `DELETE /api/bands/:id`: grup K-Pop. Grup yang sudah punya produk tidak bisa dihapus

**CRUD**
- Produk: `GET /api/products`, `POST /api/products`, `PATCH /api/products/:id`, `DELETE /api/products/:id`
- Batch PO: `GET /api/batches`, `POST /api/batches`, `PATCH /api/batches/:id`, `DELETE /api/batches/:id`
- Buyer: `GET /api/buyers`, `POST /api/buyers`, `PATCH /api/buyers/:id`, `DELETE /api/buyers/:id`
- Pesanan: `GET /api/orders`, `POST /api/orders`, `PATCH /api/orders/:id`, `DELETE /api/orders/:id`

Daftar (`GET`) menerima `search`, `limit` (maks. 200), dan `offset`, serta mengembalikan `total`.

`POST /api/orders` dari checkout website mengirim `product_id`: harga diambil dari database dan sisa stok Ready Stock dicek di dalam transaksi (`SELECT … FOR UPDATE`). Tanpa `batch_id`, pesanan masuk ke batch yang aktif. Bila pembeli login, pesanan dicatat ke akunnya (`pesanan.akun_id`) dan memakai data buyer milik akun itu. Isian `buyer_id`, `status_payment`, dan `metode_id` → `PAID` hanya dipakai bila yang mengirim admin; dari website status selalu `UNPAID`.

Data pengiriman dikirim sebagai isian terpisah dan disimpan di kolomnya sendiri: `alamat_kirim`, `ongkir` (angka ≥ 0), `skema_bayar` (`DP50` / `LUNAS`). Nomor HP disimpan ke `pesanan.no_hp_kirim`, dan `notes` hanya berisi catatan pembeli. Nilai yang tidak valid ditolak dengan 400. Admin bisa mengubah keempat kolom ini lewat `PATCH /api/orders/:id`, dan pencarian `GET /api/orders?search=` ikut mencari di alamat.

**Laporan Penjualan**
- `GET /api/laporan`, `GET /api/laporan/detail`: parameter `dari`, `sampai` (YYYY-MM-DD), `status` (`PAID` / `UNPAID` / `SEMUA`), `hari` (mis. `6,7`), `band`, `member` (`0` = barang grup/set), `batch`, `jenis` (`PO` / `READY`)
- `GET /api/laporan/opsi`: daftar band, member, dan batch untuk filter

**Laporan Toko**
- `GET /api/reports/stok`, `GET /api/reports/batch`, `GET /api/reports/piutang`
- `GET /api/reports/buyer?dari=&sampai=`
