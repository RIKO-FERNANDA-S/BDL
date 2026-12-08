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

## 6. Troubleshooting Singkat
- **Status di `/admin` masih `Offline`:** Pastikan terminal backend (`be/`) aktif di port `8000` dan `fe/.env` berisi `VITE_API_BASE_URL=http://localhost:8000`. Jika baru mengubah `.env`, restart server terkait.
- **Gagal koneksi database di `be/`:** Periksa kembali password pada `DATABASE_URL` di `be/.env` dan pastikan koneksi internet aktif.
- **Menghentikan server:** Tekan `Ctrl + C` di masing-masing terminal.
