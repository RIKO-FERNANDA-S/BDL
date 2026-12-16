# GO Closerz — Panduan Menjalankan Proyek (FE + BE + Supabase)

Aplikasi katalog & pre-order photocard K-Pop (**Frontend React + Vite** di folder `fe/` dan **Backend Express + PostgreSQL Supabase** di folder `be/`).

---

## 1. Prasyarat
Pastikan sudah terpasang di laptop:
1. **Git**
2. **Node.js** (versi **18 atau lebih baru**, disarankan **20+**) beserta `npm`

Cek di PowerShell / Terminal:
```powershell
node -v
npm -v
```

---

## 2. Clone Repository
```powershell
git clone https://github.com/RIKO-FERNANDA-S/BDL.git
cd BDL
```

---

## 3. Setup & Jalankan Backend (`be/`)
> Buka **Terminal 1** di folder proyek (`BDL`).

1. Masuk ke folder `be` dan install dependensi:
   ```powershell
   cd be
   npm install
   ```

2. Buat file `.env` dari `.env.example`:
   ```powershell
   Copy-Item .env.example .env
   ```
   *(Jika memakai Git Bash / macOS / Linux: `cp .env.example .env`)*

3. Buka file `be/.env` dan isi `DATABASE_URL` dengan connection string Supabase PostgreSQL tim:
   ```env
   DATABASE_URL="postgresql://postgres:PASSWORD_SUPABASE@db.tpswsynwwohufjjrcths.supabase.co:5432/postgres"
   SUPABASE_POOLER_HOST="aws-1-ap-northeast-1.pooler.supabase.com"
   SUPABASE_POOLER_PORT=5432
   PORT=8000
   ```
   > **Catatan:** `SUPABASE_POOLER_HOST` digunakan otomatis sebagai fallback IPv4 oleh `be/db.js` jika jaringan lokal tidak mendukung koneksi IPv6 langsung ke `db.*.supabase.co`.

4. Jalankan server backend:
   ```powershell
   npm run dev
   ```
   Jika berhasil akan tampil:
   ```text
   [API] GO Closerz Backend berjalan di http://localhost:8000
   [DB] Terhubung ke Supabase via IPv4 Pooler (aws-1-ap-northeast-1.pooler.supabase.com:5432)
   ```
   Cek endpoint kesehatan di browser: `http://localhost:8000/health`

---

## 4. Setup & Jalankan Frontend (`fe/`)
> Biarkan **Terminal 1** tetap berjalan, lalu buka **Terminal 2** di folder proyek (`BDL`).

1. Masuk ke folder `fe` dan install dependensi:
   ```powershell
   cd fe
   npm install
   ```

2. Buat file `.env` dari `.env.example`:
   ```powershell
   Copy-Item .env.example .env
   ```
   Pastikan isi `fe/.env`:
   ```env
   VITE_API_BASE_URL=http://localhost:8000
   ```

3. Jalankan server development frontend:
   ```powershell
   npm run dev
   ```

4. Buka aplikasi di browser:
   ```text
   http://localhost:5173/
   ```

---

## 5. Menguji Koneksi Database & CRUD
1. Buka `http://localhost:5173/login`.
2. Login menggunakan akun Admin:
   - **Email:** `admin@closerz.com`
   - **Password:** `admin412504`
3. Pada halaman `/admin`, scroll ke bagian **Database Supabase PostgreSQL (CRUD)**:
   - Pastikan status bertuliskan **Terhubung** beserta jumlah data (`Produk`, `Batch`, `Buyer`, `Pesanan`).
   - Tersedia 4 tab CRUD (**Produk**, **Batch PO**, **Buyer**, **Pesanan**) untuk melakukan **Create**, **Read/Cari**, **Update**, dan **Delete** langsung ke Supabase.
4. Untuk alur pembeli, pilih photocard di halaman utama (`/`), buka `/keranjang`, lalu lanjut ke `/checkout` agar pesanan tersimpan ke tabel `pesanan` dan `detail_pesanan` di Supabase.

---

## 6. Laporan Penjualan (Admin → Laporan Penjualan)
Semua logika laporan ditulis dalam SQL di folder `be/sql/` dan dijalankan di Supabase:

| File | Isi |
|---|---|
| `band_member.sql` | Tabel `band` & `member`, kolom `produk.band_id` / `produk.member_id`, dan TRIGGER `trg_produk_band_member` yang mengisi band/member produk otomatis dari namanya (`MINWOOK - ...` → CYE · MINWOOK). Pilihan admin selalu menang dan band selalu mengikuti member |
| `skema_laporan_admin.sql` | Kolom `produk.stok_awal` (CHECK ≥ 0), `pesanan.kode_pesanan` (UNIQUE, trigger isi otomatis `GCZ-0001`), index `pesanan(batch_id)` & `pesanan(buyer_id)` |
| `laporan_penjualan.sql` | Kolom `pesanan.tanggal_pesanan`, VIEW `v_penjualan` & `v_penjualan_item`, dan FUNCTION `fn_laporan_ringkasan`, `fn_laporan_harian`, `fn_laporan_bulanan` (+LAG), `fn_laporan_mingguan` (+batch berjalan), `fn_laporan_per_hari`, `fn_laporan_produk_terlaris`, `fn_laporan_per_metode` (+porsi), `fn_laporan_per_member` (+RANK, kontribusi), `fn_laporan_detail` |
| `laporan_admin.sql` | VIEW `v_laporan_stok`, `v_rekap_batch`, `v_piutang` dan FUNCTION `fn_laporan_buyer_teratas` (HAVING di atas rata-rata) |
| `dummy_stok_awal.sql` | Mengisi `stok_awal` contoh untuk produk yang stoknya masih 0 |
| `dummy_batch_2026.sql` / `hapus_dummy_batch.sql` | 9 batch uji bulanan Jan–Sep 2026 "(uji)" dan pemindahan pesanan dummy ke batch yang sesuai tanggalnya (`fn_batch_untuk_tanggal`) / menghapus batch uji yang sudah kosong |
| `dummy_laporan_penjualan.sql` | 50 pesanan dummy, tanggal acak sepanjang 2026 (notes diawali `[DUMMY]`) |
| `band_baru.sql` | Band BLACKPINK (4 member) & Hearts2Hearts (8 member) beserta produk photocard tiap member dan set grup |
| `dummy_buyer.sql` / `dummy_pesanan_buyer_baru.sql` | 20 buyer dummy dan 20 pesanan dummy dari buyer tersebut |
| `dummy_band_baru.sql` | 20 buyer dummy lagi, masing-masing 1 pesanan produk BLACKPINK / Hearts2Hearts bertanggal acak di 2026 |
| `hapus_dummy_laporan_penjualan.sql` / `hapus_dummy_buyer.sql` | Menghapus pesanan dummy / buyer dummy |

Jalankan dari folder `be` (atau tempel isi file ke Supabase SQL Editor, urut: `band_member.sql` → `skema_laporan_admin.sql` → `laporan_penjualan.sql` → `laporan_admin.sql`):
```powershell
npm run sql:laporan        # wajib sekali (4 file di atas berurutan), aman diulang
npm run sql:dummy-stok     # opsional: stok awal contoh
npm run sql:dummy          # opsional: isi data dummy
npm run sql:hapus-dummy    # hapus data dummy
```
Endpoint API: `GET /api/laporan` dan `GET /api/laporan/detail` dengan parameter `dari`, `sampai` (YYYY-MM-DD), `status` (`PAID`/`UNPAID`/`SEMUA`), `hari` (mis. `6,7` = Sabtu & Minggu), `band` (band_id), `member` (member_id; `0` = barang grup/set). Daftar band & member: `GET /api/laporan/opsi`. Laporan Toko: `GET /api/reports/stok`, `/api/reports/batch`, `/api/reports/piutang`, `/api/reports/buyer?dari=&sampai=`.

---

## 7. Troubleshooting Singkat
- **Status di `/admin` masih `Offline`:** Pastikan terminal backend (`be/`) aktif di port `8000` dan `fe/.env` berisi `VITE_API_BASE_URL=http://localhost:8000`. Jika baru mengubah `.env`, restart server terkait.
- **Gagal koneksi database di `be/`:** Periksa kembali password pada `DATABASE_URL` di `be/.env` dan pastikan koneksi internet aktif.
- **Menghentikan server:** Tekan `Ctrl + C` di masing-masing terminal.
