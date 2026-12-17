# Frontend GO Closerz (React + Vite)

Cara menjalankan bersama backend dan cara deploy ke Vercel ada di [README utama](../README.md).

```powershell
npm install
npm run dev       # http://localhost:5173
npm run build     # hasil build ke folder dist/
npm run preview   # mencoba hasil build secara lokal
```

`fe/.env` berisi alamat backend:

```env
VITE_API_BASE_URL=http://localhost:8000
```

## Struktur

| Lokasi | Isi |
|---|---|
| `src/App.jsx` | Daftar halaman (`/`, `/login`, `/signup`, `/lupa-password`, `/reset-password`, `/keranjang`, `/checkout`, `/kredit`, `/admin`) |
| `src/context/AppContext.jsx` | Data bersama: katalog & grup dari database, keranjang, login, data panel admin |
| `src/services/api.js` | Semua pemanggilan API backend |
| `src/components/` | Halaman website, panel admin, Laporan Penjualan, Laporan Toko |
| `src/data/figmaCatalog.js` | Foto bawaan member & warna kartu (isi katalog sendiri dibaca dari database). `POSISI_CYE` menentukan potongan foto grup untuk tiap member CYE |
| `src/data/kredit.js` | Daftar kredit foto, font, dan library untuk halaman `/kredit` |
| `src/assets/members/CREDITS.md` | Atribusi lengkap foto member (Wikimedia Commons, Creative Commons) |
| `src/assets/fonts/OFL-*.txt` | Lisensi SIL OFL font Figtree & Unbounded |
| `public/favicon.ico`, `public/apple-touch-icon.png` | Ikon tab browser & ikon saat disimpan ke layar utama HP |
| `src/utils/` | Ekspor laporan ke PDF/Excel |
| `vercel.json` | Semua alamat halaman diarahkan ke `index.html` (untuk React Router) |
| `vite.config.js` | Alamat dasar `/` di Vercel & `npm run dev`, `/BDL/` untuk build lain (atur dengan `VITE_BASE_PATH`) |
| `public/404.html` | Pengalih alamat untuk hosting statis (GitHub Pages); tidak berpengaruh di Vercel |

Halaman utama bisa dibuka tanpa login; login diperlukan untuk menambah kartu ke keranjang. Akun, password (hash), dan riwayat pesanan disimpan di database lewat backend; browser hanya menyimpan token login (`closerz_auth_token`). Akun lama yang dulu tersimpan di `localStorage` dipindahkan otomatis saat pemiliknya login. Halaman tambahan: `/lupa-password`, `/reset-password?token=…`, dan `/kredit`. Tanggal tutup PO di website diambil dari batch yang aktif di database.
