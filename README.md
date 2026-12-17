# GO Closerz

Toko pre-order photocard K-Pop untuk tugas mata kuliah Basis Data.

| Folder | Isi |
|---|---|
| `fe/` | Frontend **React 18 + Vite**: website toko dan panel admin. Di-deploy ke **Vercel**. |
| `be/` | Backend **Node.js + Express** yang terhubung ke database **PostgreSQL di Supabase**. |
| `be/sql/` | Semua skema tambahan, view, function, trigger, dan data contoh dalam bentuk file SQL. |
| `docs/` | ERD database (`ERD.md` dan `erd.png`). |

---

## 1. Prasyarat

- **Git**
- **Node.js 20 atau lebih baru** beserta `npm` (backend membutuhkan Node 20+)

```powershell
node -v
npm -v
```

---

## 2. Clone repository

```powershell
git clone https://github.com/RIKO-FERNANDA-S/BDL.git
cd BDL
```

---

## 3. Backend (`be/`)

Buka **Terminal 1** di folder proyek.

```powershell
cd be
npm install
Copy-Item .env.example .env      # Git Bash / macOS / Linux: cp .env.example .env
```

Isi `be/.env` dengan connection string Supabase tim (minta password database ke ketua tim, **jangan di-commit**):

```env
DATABASE_URL="postgresql://postgres:PASSWORD@db.PROJECT_REF.supabase.co:5432/postgres"
SUPABASE_POOLER_HOST="aws-1-ap-southeast-1.pooler.supabase.com"
SUPABASE_POOLER_PORT=5432
PORT=8000
```

`SUPABASE_POOLER_HOST` dipakai otomatis oleh `be/db.js` bila jaringan tidak mendukung IPv6.

Jalankan:

```powershell
npm run dev
```

Cek di browser: `http://localhost:8000/health` harus menampilkan `"status": "ok"` dan jumlah data.

### Menyiapkan database

- **Memakai database Supabase tim** (yang biasa): tidak perlu menjalankan apa pun, semua tabel dan data sudah ada.
- **Database Supabase baru / kosong**:

  ```powershell
  npm run seed        # 8 tabel dasar + data awal (be/supabase_schema.sql)
  npm run sql:setup   # band & member, kolom tambahan, view, function, trigger, katalog website, akun
  npm run buat-admin -- email-admin@contoh.com "Nama Admin"   # password diketik saat diminta
  ```

  Opsional, data contoh untuk laporan:

  ```powershell
  npm run sql:dummy-stok       # stok awal contoh
  npm run sql:dummy            # 50 pesanan dummy
  npm run sql:dummy-buyer      # 20 buyer dummy
  ```

Semua file SQL aman dijalankan berulang. Daftar lengkapnya ada di bagian 7.

---

## 4. Frontend (`fe/`)

Biarkan Terminal 1 tetap berjalan, lalu buka **Terminal 2**.

```powershell
cd fe
npm install
Copy-Item .env.example .env
npm run dev
```

Isi `fe/.env`:

```env
VITE_API_BASE_URL=http://localhost:8000
```

Buka `http://localhost:5173/`.

---

## 5. Deploy ke Vercel

**Status saat ini:** frontend sudah online di Vercel. Backend belum online, sehingga website di Vercel memanggil `http://localhost:8000` dan fitur yang membutuhkan database (katalog, login, checkout, admin) hanya berfungsi di laptop yang sedang menjalankan backend. Langkah menaruh backend online ada di bagian *Backend di Vercel* di bawah.

### Frontend

Frontend otomatis ter-deploy ulang setiap kali ada push ke repository.

- **Root Directory** project Vercel: `fe`
- Build command `npm run build`, output folder `dist` (bawaan Vite)
- `fe/vercel.json` mengarahkan semua alamat halaman (mis. `/admin`) ke `index.html` agar refresh tidak menghasilkan 404.
- `fe/vite.config.js` otomatis memakai alamat dasar `/` di Vercel dan saat `npm run dev`. Untuk build di luar Vercel, alamat dasarnya `/BDL/` (peninggalan GitHub Pages), kecuali `VITE_BASE_PATH` diisi, mis. `VITE_BASE_PATH=/`.
- `fe/public/404.html` dan skrip kecil di `fe/index.html` adalah pengalih alamat untuk hosting statis seperti GitHub Pages. Di Vercel tidak berpengaruh, tetapi tetap disimpan.
- **Environment Variable** di Vercel: `VITE_API_BASE_URL` = alamat backend yang bisa diakses dari internet. Bila tidak diisi, website memanggil `http://localhost:8000`, yang hanya berfungsi di laptop yang sedang menjalankan backend.

### Backend di Vercel

Backend di-deploy sebagai project Vercel **kedua** dari repository yang sama. Vercel mengenali Express secara otomatis (`be/server.js` mengekspor `app`) dan menjalankannya sebagai satu Vercel Function.

1. Vercel → **Add New → Project** → pilih repository ini. Bila repository tidak muncul (karena milik akun GitHub orang lain), **fork** dulu ke akun GitHub sendiri lalu import fork tersebut. Setiap ada perubahan di repository utama, klik **Sync fork** di GitHub agar backend ikut diperbarui.
2. **Root Directory**: `be`. Framework Preset: **Express** (terdeteksi otomatis). Build command dan output dibiarkan kosong.
3. **Environment Variables**, cukup lima ini (yang tebal berbeda dari `be/.env` di laptop):

   | Nama | Nilai |
   |---|---|
   | `DATABASE_URL` | sama seperti di laptop |
   | `SUPABASE_POOLER_HOST` | `aws-1-ap-southeast-1.pooler.supabase.com` |
   | `SUPABASE_POOLER_PORT` | **`6543`** (mode transaksi, cocok untuk serverless) |
   | `DB_MODE` | **`pooler`** (Vercel tidak bisa memakai koneksi IPv6 langsung) |
   | `DB_POOL_MAX` | **`3`** |

4. Deploy, lalu buka `https://<alamat-backend>.vercel.app/health`. Harus muncul `"status":"ok"` dan `"mode":"pooler-ipv4"`.
5. Di project Vercel **frontend** (dilakukan pemilik project frontend): Settings → Environment Variables → `VITE_API_BASE_URL` = `https://<alamat-backend>.vercel.app` (tanpa `/` di akhir), lalu **Redeploy**.

Catatan: batas percobaan login (rate limit) disimpan di memori, jadi di Vercel berlaku per instance server.

---

## 6. Cara memakai

### Pembeli
1. Buka halaman utama `/`. Katalog, harga, sisa stok, dan filter grup K-Pop dibaca dari database.
2. Daftar (password minimal 8 karakter) / login, tambahkan kartu ke keranjang, lalu checkout.
3. Saat checkout, server mengambil harga dari database, mengecek sisa stok Ready Stock, dan menyimpan pesanan ke batch yang sedang aktif. Bila stok tidak cukup, pesanan ditolak.
4. Riwayat pesanan ada di menu profil, dibaca dari database sehingga sama di HP maupun laptop.
5. **Lupa password belum aktif untuk sementara.** Tombol **FORGOT PASSWORD** menampilkan pesan "Fitur reset password lewat email belum diaktifkan. Hubungi admin GO Closerz." Untuk sementara, pembeli yang lupa password belum bisa menggantinya sendiri.

### Admin
Login di `/login` dengan akun admin, lalu buka `/admin`. Akun admin tersimpan di tabel `akun` (peran `admin`) dan dibuat atau diganti password-nya dengan:

```powershell
cd be
npm run buat-admin -- email-admin@contoh.com "Nama Admin"
```

Password tidak ditulis di kode maupun README. Semua endpoint admin di backend hanya bisa dipanggil setelah login sebagai admin.

| Menu | Fungsi |
|---|---|
| Ringkasan | Jumlah kartu, pesanan, produk, dan batch aktif |
| Daftar Photocard | Kartu yang tampil di website: urutan, harga, status (Pre-Order / Ready Stock), sisa stok, link foto, sembunyikan kartu |
| Tambah Grup & Kartu | Menambah grup K-Pop (tabel `band`) dan kartu baru |
| Pesanan / Buyer / Produk / Batch PO | CRUD langsung ke database. Di Produk, centang *Tampil di katalog website* untuk menampilkan produk di halaman utama |
| Laporan Penjualan | Laporan per hari, bulan, tahun, rentang bebas, atau per batch. Bisa diunduh sebagai PDF dan Excel sesuai periode yang dipilih |
| Laporan Toko | Sisa stok, rekap batch, tagihan belum lunas, buyer teratas. Bisa diunduh sebagai PDF dan Excel |

### Data yang disimpan di browser
Hanya token login, profil singkat untuk tampilan, tema terang/gelap, dan cadangan batch aktif. Akun, password (dalam bentuk hash), riwayat pesanan, katalog, dan semua data toko ada di database.

Akun dan riwayat pesanan dari versi lama website (yang dulu tersimpan di browser) dipindahkan otomatis ke database saat pemiliknya login di browser yang sama.

---

## 7. Database

### Tabel (13) dan relasi

Diagram ERD lengkap (kolom, PK/FK, aturan hapus, view): [docs/ERD.md](docs/ERD.md), versi gambar [docs/erd.png](docs/erd.png).

| Tabel | Isi | Relasi (foreign key) |
|---|---|---|
| `region` | Asal batch (Korea Selatan, China, Jepang) | |
| `status_barang` | Status pengiriman batch | |
| `metode_payment` | Metode pembayaran | |
| `band` | Grup K-Pop | |
| `member` | Member grup | `band_id` → `band` |
| `batch` | Batch pre-order (masa PO, resi, batch aktif) | `region_id` → `region`, `status_id` → `status_barang` |
| `produk` | Photocard: harga, stok awal, jenis stok, tampil di katalog | `band_id` → `band`, `member_id` → `member` |
| `buyer` | Pembeli | |
| `pesanan` | Nota pesanan (kode `GCZ-xxxx`, status bayar, HP & alamat kirim, ongkir, skema DP50/LUNAS, catatan) | `buyer_id` → `buyer`, `batch_id` → `batch`, `metode_id` → `metode_payment`, `akun_id` → `akun` |
| `detail_pesanan` | Isi nota | `order_id` → `pesanan` (ON DELETE CASCADE), `product_id` → `produk` |
| `akun` | Akun login pembeli & admin (email unik, hash password, peran) | `buyer_id` → `buyer` |
| `sesi_akun` | Sesi login (hanya hash token) | `akun_id` → `akun` (ON DELETE CASCADE) |
| `reset_password` | Token link lupa password (sekali pakai, 30 menit) | `akun_id` → `akun` (ON DELETE CASCADE) |

### View, function, trigger

- **View:** `v_katalog`, `v_laporan_stok`, `v_rekap_batch`, `v_piutang`, `v_penjualan`, `v_penjualan_item`
- **Function laporan:** `fn_laporan_ringkasan`, `fn_laporan_harian`, `fn_laporan_mingguan`, `fn_laporan_bulanan`, `fn_laporan_per_hari`, `fn_laporan_produk_terlaris`, `fn_laporan_per_metode`, `fn_laporan_per_member`, `fn_laporan_jenis_stok`, `fn_laporan_per_batch`, `fn_laporan_detail`, `fn_laporan_buyer_teratas`
- **Trigger:**
  - `trg_produk_band_member`: mengisi band & member produk dari namanya (`MINWOOK - …` → CYE · MINWOOK)
  - `trg_pesanan_isi_kode`: membuat kode pesanan `GCZ-0001` otomatis
  - `trg_detail_isi_jenis_stok`: mengisi jenis stok (PO/READY) detail pesanan dari produknya

### File SQL (`be/sql/`)

| File | Isi |
|---|---|
| `../supabase_schema.sql` | 8 tabel dasar (dipakai `npm run seed`) |
| `band_member.sql` | Tabel `band` & `member`, kolom `produk.band_id` / `member_id`, trigger `trg_produk_band_member` |
| `skema_laporan_admin.sql` | `produk.stok_awal`, `pesanan.kode_pesanan` (+trigger), kolom `jenis_stok`, index, `fn_batch_untuk_tanggal` |
| `laporan_penjualan.sql` | `pesanan.tanggal_pesanan`, view `v_penjualan*`, semua function `fn_laporan_*` laporan penjualan |
| `laporan_admin.sql` | View `v_laporan_stok`, `v_rekap_batch`, `v_piutang`, function `fn_laporan_buyer_teratas` |
| `band_baru.sql` | Band BLACKPINK & Hearts2Hearts beserta member dan produknya |
| `katalog_website.sql` | Kolom `produk.tampil_di_katalog` & `urutan_katalog`, view `v_katalog`, isi awal 19 kartu katalog |
| `akun.sql` | Tabel `akun`, `sesi_akun`, `reset_password`, kolom `pesanan.akun_id` |
| `pengiriman_pesanan.sql` | Kolom `pesanan.no_hp_kirim`, `alamat_kirim`, `ongkir`, `skema_bayar` (+CHECK). Memindahkan data lama yang dulu digabung di `notes` |
| `keamanan_rls.sql` | Row Level Security di semua tabel, view `security_invoker`, mencabut akses role `anon`/`authenticated` Supabase. Jalankan paling akhir |
| `dummy_*.sql` | Data contoh (stok awal, pesanan, buyer) |
| `hapus_dummy_*.sql` | Menghapus data contoh |

| Perintah (`be/`) | Menjalankan |
|---|---|
| `npm run sql:setup` | Semua file skema berurutan + `band_baru.sql` + `katalog_website.sql` + `akun.sql` + `pengiriman_pesanan.sql` + `keamanan_rls.sql` |
| `npm run sql:akun` | Hanya `akun.sql` |
| `npm run sql:pengiriman` | Hanya `pengiriman_pesanan.sql` |
| `npm run sql:rls` | Hanya `keamanan_rls.sql`. Jalankan ulang setelah menjalankan file SQL lain satu per satu, karena view yang dibuat ulang kehilangan `security_invoker` |
| `npm run buat-admin -- email "Nama"` | Membuat akun admin / mengganti password admin |
| `npm run sql:laporan` | Hanya 4 file skema laporan |
| `npm run sql:katalog` | Hanya `katalog_website.sql` |
| `npm run sql:band-baru` | Hanya `band_baru.sql` |
| `npm run sql:dummy`, `sql:dummy-stok`, `sql:dummy-buyer`, `sql:dummy-pesanan-buyer`, `sql:dummy-band-baru` | Data contoh |
| `npm run sql:hapus-dummy`, `sql:hapus-dummy-buyer` | Hapus data contoh |

Daftar endpoint API ada di [be/README.md](be/README.md).

Backend versi awal (PHP + MySQL: `be/*.php` dan `be/database.sql`) tetap disimpan sebagai arsip. Alamat `.php`-nya masih bisa dipanggil karena dilayani `server.js`. Penjelasannya ada di [be/README.md](be/README.md).

---

## 8. Aset dan lisensi

- Desain tampilan dibuat tim UI di Figma.
- Foto artis memakai foto berlisensi bebas dari Wikimedia Commons (CC BY / CC BY-SA) dan hanya contoh isi katalog. Sumber, pembuat, dan lisensi tiap foto tercatat di `fe/src/assets/members/CREDITS.md` dan ditampilkan di halaman **/kredit** (tautan di footer website).
- Font Figtree dan Unbounded memakai lisensi SIL Open Font License 1.1 (teks lisensi di `fe/src/assets/fonts/`).

---

## 9. Troubleshooting

- **Admin menampilkan "Database tidak terhubung":** pastikan backend berjalan di port 8000 dan `fe/.env` berisi `VITE_API_BASE_URL=http://localhost:8000`. Setelah mengubah `.env`, restart server terkait.
- **Backend gagal terhubung ke database:** periksa password di `DATABASE_URL` (`be/.env`) dan koneksi internet.
- **Website di Vercel tidak menampilkan katalog:** cek Environment Variable `VITE_API_BASE_URL` di Vercel, lalu redeploy.
- **Tidak bisa masuk panel admin:** pastikan akun admin sudah dibuat dengan `npm run buat-admin` (lihat bagian 6). Sesi admin berlaku 12 jam, setelah itu login lagi.
- **Lupa password menampilkan "belum diaktifkan":** memang belum diaktifkan untuk sementara (lihat bagian 6).
- **Repository tidak muncul saat import di Vercel:** fork repository ke akun GitHub sendiri, lalu import fork-nya (lihat bagian 5).
- **Menghentikan server:** tekan `Ctrl + C` di masing-masing terminal.
