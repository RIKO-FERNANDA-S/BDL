-- Skema Database PostgreSQL (Supabase) untuk GO Closerz

CREATE TABLE IF NOT EXISTS region (
  region_id SERIAL PRIMARY KEY,
  kode_region VARCHAR(20) NOT NULL,
  nama_region VARCHAR(100) NOT NULL
);

CREATE TABLE IF NOT EXISTS status_barang (
  status_id SERIAL PRIMARY KEY,
  nama_status VARCHAR(100) NOT NULL
);

CREATE TABLE IF NOT EXISTS metode_payment (
  metode_id SERIAL PRIMARY KEY,
  nama_metode VARCHAR(80) NOT NULL
);

CREATE TABLE IF NOT EXISTS batch (
  batch_id SERIAL PRIMARY KEY,
  no_batch VARCHAR(50) NOT NULL,
  tanggal_batch DATE DEFAULT CURRENT_DATE,
  deadline_po TIMESTAMPTZ DEFAULT NULL,
  resi VARCHAR(100) DEFAULT NULL,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  region_id INT REFERENCES region(region_id),
  status_id INT REFERENCES status_barang(status_id)
);

CREATE TABLE IF NOT EXISTS produk (
  product_id SERIAL PRIMARY KEY,
  nama_barang VARCHAR(150) NOT NULL,
  harga NUMERIC(12, 2) NOT NULL DEFAULT 0,
  gambar_url TEXT DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS buyer (
  buyer_id SERIAL PRIMARY KEY,
  nama_buyer VARCHAR(120) NOT NULL,
  no_hp VARCHAR(40) DEFAULT NULL,
  email VARCHAR(120) DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS pesanan (
  order_id SERIAL PRIMARY KEY,
  total_harga NUMERIC(12, 2) DEFAULT 0,
  total_barang INT DEFAULT 0,
  status_payment VARCHAR(30) DEFAULT 'UNPAID',
  notes TEXT DEFAULT NULL,
  buyer_id INT REFERENCES buyer(buyer_id),
  batch_id INT REFERENCES batch(batch_id),
  metode_id INT REFERENCES metode_payment(metode_id)
);

CREATE TABLE IF NOT EXISTS detail_pesanan (
  detail_id SERIAL PRIMARY KEY,
  order_id INT REFERENCES pesanan(order_id) ON DELETE CASCADE,
  product_id INT REFERENCES produk(product_id),
  jumlah_barang INT NOT NULL,
  harga_barang NUMERIC(12, 2) NOT NULL,
  done_checkout_buyer BOOLEAN DEFAULT FALSE
);
