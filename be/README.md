# Backend GO Closerz (Node.js + Express + Supabase PostgreSQL)

## Konfigurasi `.env`
File `be/.env` sudah disiapkan dengan `DATABASE_URL` Supabase PostgreSQL dan fallback IPv4 Supavisor Pooler:

```env
DATABASE_URL="postgresql://postgres:PASSWORD@db.PROJECT_REF.supabase.co:5432/postgres"
SUPABASE_POOLER_HOST="aws-1-ap-northeast-1.pooler.supabase.com"
SUPABASE_POOLER_PORT=5432
PORT=8000
```

## Menjalankan Backend
```powershell
cd be
npm install
npm run dev
```

Server berjalan di `http://localhost:8000`.

## Daftar Endpoint CRUD
- `GET /health` — Cek koneksi PostgreSQL Supabase & jumlah data tabel
- `GET /api/meta` — Ambil data referensi `region`, `status_barang`, dan `metode_payment`
- **Produk**: `GET /api/products`, `POST /api/products`, `PATCH /api/products/:id`, `DELETE /api/products/:id`
- **Batch PO**: `GET /api/batches`, `POST /api/batches`, `PATCH /api/batches/:id`, `DELETE /api/batches/:id`
- **Buyer**: `GET /api/buyers`, `POST /api/buyers`, `PATCH /api/buyers/:id`, `DELETE /api/buyers/:id`
- **Pesanan**: `GET /api/orders`, `POST /api/orders`, `PATCH /api/orders/:id`, `DELETE /api/orders/:id`
- Endpoint kompatibilitas: `/produk.php`, `/orders.php`, `/pay_order.php`, `/update_batch.php`
