CREATE DATABASE IF NOT EXISTS go_closerz;
USE go_closerz;

CREATE TABLE REGION (
  region_id INT AUTO_INCREMENT PRIMARY KEY,
  kode_region VARCHAR(20) NOT NULL,
  nama_region VARCHAR(100) NOT NULL
);

CREATE TABLE STATUS_BARANG (
  status_id INT AUTO_INCREMENT PRIMARY KEY,
  nama_status VARCHAR(100) NOT NULL
);

CREATE TABLE BATCH (
  batch_id INT AUTO_INCREMENT PRIMARY KEY,
  region_id INT NOT NULL,
  status_id INT NOT NULL,
  no_batch VARCHAR(50) NOT NULL,
  tanggal_batch DATE NOT NULL,
  resi VARCHAR(100) DEFAULT NULL,
  FOREIGN KEY (region_id) REFERENCES REGION(region_id),
  FOREIGN KEY (status_id) REFERENCES STATUS_BARANG(status_id)
);

CREATE TABLE BUYER (
  buyer_id INT AUTO_INCREMENT PRIMARY KEY,
  nama_buyer VARCHAR(120) NOT NULL
);

CREATE TABLE METODE_PAYMENT (
  metode_id INT AUTO_INCREMENT PRIMARY KEY,
  nama_metode VARCHAR(80) NOT NULL
);

CREATE TABLE PRODUK (
  product_id INT AUTO_INCREMENT PRIMARY KEY,
  nama_barang VARCHAR(150) NOT NULL
);

CREATE TABLE PESANAN (
  order_id INT AUTO_INCREMENT PRIMARY KEY,
  buyer_id INT NOT NULL,
  batch_id INT NOT NULL,
  metode_id INT DEFAULT NULL,
  total_harga BIGINT NOT NULL DEFAULT 0,
  total_barang INT NOT NULL DEFAULT 0,
  status_payment VARCHAR(30) NOT NULL DEFAULT 'UNPAID',
  notes TEXT DEFAULT NULL,
  FOREIGN KEY (buyer_id) REFERENCES BUYER(buyer_id),
  FOREIGN KEY (batch_id) REFERENCES BATCH(batch_id),
  FOREIGN KEY (metode_id) REFERENCES METODE_PAYMENT(metode_id)
);

CREATE TABLE DETAIL_PESANAN (
  detail_id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  product_id INT NOT NULL,
  jumlah_barang INT NOT NULL,
  harga_barang BIGINT NOT NULL,
  done_checkout_buyer TINYINT(1) NOT NULL DEFAULT 0,
  FOREIGN KEY (order_id) REFERENCES PESANAN(order_id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES PRODUK(product_id)
);

INSERT INTO REGION (kode_region, nama_region) VALUES
('KR', 'Korea'),
('ON', 'Online / Lainnya');

INSERT INTO STATUS_BARANG (nama_status) VALUES
('Open PO'),
('Dalam Pengiriman'),
('Tiba di Indonesia');

INSERT INTO METODE_PAYMENT (nama_metode) VALUES
('QRIS'),
('Transfer Bank'),
('E-Wallet');

INSERT INTO BATCH (region_id, status_id, no_batch, tanggal_batch, resi) VALUES
(1, 1, 'Batch 04', '2026-12-01', NULL);

INSERT INTO PRODUK (nama_barang) VALUES
('Photocard Minwook Ver 01'),
('Photocard Jing Ver 02');

INSERT INTO BUYER (nama_buyer) VALUES
('Buyer Contoh');
