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

File PHP hanya bisa jalan di server PHP dengan database MySQL sendiri (mis. XAMPP), dan tidak punya fitur katalog, stok, maupun laporan.

## Endpoint

Semua query memakai parameter (`$1, $2, …`), aman dari SQL injection. Perubahan yang menyentuh lebih dari satu tabel dijalankan dalam transaksi.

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

`POST /api/orders` dari checkout website mengirim `product_id`: harga diambil dari database dan sisa stok Ready Stock dicek di dalam transaksi (`SELECT … FOR UPDATE`). Tanpa `batch_id`, pesanan masuk ke batch yang aktif.

**Laporan Penjualan**
- `GET /api/laporan`, `GET /api/laporan/detail`: parameter `dari`, `sampai` (YYYY-MM-DD), `status` (`PAID` / `UNPAID` / `SEMUA`), `hari` (mis. `6,7`), `band`, `member` (`0` = barang grup/set), `batch`, `jenis` (`PO` / `READY`)
- `GET /api/laporan/opsi`: daftar band, member, dan batch untuk filter

**Laporan Toko**
- `GET /api/reports/stok`, `GET /api/reports/batch`, `GET /api/reports/piutang`
- `GET /api/reports/buyer?dari=&sampai=`
