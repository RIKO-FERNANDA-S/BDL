# Backend GO Closerz (PHP Native + MySQL)

## Cara Menjalankan di Lokal (XAMPP/LAMPP)
1. Jalankan Apache dan MySQL di XAMPP/LAMPP.
2. Buka phpMyAdmin (`http://localhost/phpmyadmin`) dan jalankan isi file `database.sql`.
3. Salin seluruh file `.php` di folder `be/` ke dalam `htdocs/go-closerz-api/`.
4. Akses API melalui `http://localhost/go-closerz-api/`.

## Daftar Endpoint
- `GET /produk.php` — Ambil daftar batch dan produk
- `GET /orders.php` — Ambil daftar pesanan
- `POST /orders.php` — Buat pesanan baru beserta detail item
- `PATCH /pay_order.php` — Konfirmasi pembayaran pesanan
- `PATCH /update_batch.php` — Update status dan resi batch
