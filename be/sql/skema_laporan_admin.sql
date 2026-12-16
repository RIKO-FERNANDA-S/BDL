-- =============================================================================
-- PERUBAHAN SKEMA UNTUK LAPORAN ADMIN — GO Closerz
-- =============================================================================
-- Diadaptasi dari "Rancangan Laporan Admin GO Closerz" (PDF), disesuaikan dengan
-- skema yang sudah ada:
--   * TIDAK membuat tabel idol. Relasi produk → idol sudah ada lewat tabel
--     band & member (band_member.sql), lengkap untuk CYE, BLACKPINK, dan
--     Hearts2Hearts. Tabel idol baru hanya akan menduplikasi data itu.
--   * TIDAK menambah tanggal_pesanan lagi (sudah ada di laporan_penjualan.sql).
--
-- Yang ditambahkan di sini:
--   1. produk.stok_awal  : kuota slot per produk (sebelumnya hanya di browser)
--   2. pesanan.kode_pesanan : kode GCZ yang dipegang buyer, unik, terisi otomatis
--   3. Index tambahan untuk laporan per batch & per buyer
--
-- Prasyarat: band_member.sql. Aman dijalankan berulang.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. STOK AWAL PRODUK
-- -----------------------------------------------------------------------------
-- 0 berarti stok belum diatur admin (laporan stok menandainya "BELUM DIATUR").
ALTER TABLE produk ADD COLUMN IF NOT EXISTS stok_awal INT NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'produk_stok_awal_cek') THEN
    ALTER TABLE produk ADD CONSTRAINT produk_stok_awal_cek CHECK (stok_awal >= 0);
  END IF;
END $$;


-- -----------------------------------------------------------------------------
-- 2. KODE PESANAN (GCZ-...)
-- -----------------------------------------------------------------------------
ALTER TABLE pesanan ADD COLUMN IF NOT EXISTS kode_pesanan VARCHAR(30);

-- 2a. Pesanan lama dari checkout menyimpan kodenya di teks notes ("Kode: GCZ-XXXX")
UPDATE pesanan
SET kode_pesanan = substring(notes FROM 'Kode: (GCZ-[A-Za-z0-9]+)')
WHERE kode_pesanan IS NULL
  AND notes ~ 'Kode: GCZ-[A-Za-z0-9]+';

-- 2b. Bila ada kode kembar dari notes, hanya pesanan pertama yang memakainya
UPDATE pesanan p
SET kode_pesanan = NULL
WHERE p.kode_pesanan IS NOT NULL
  AND EXISTS (SELECT 1 FROM pesanan q
              WHERE q.kode_pesanan = p.kode_pesanan AND q.order_id < p.order_id);

-- 2c. Sisanya (pesanan dari admin / data dummy) dibuatkan kode dari order_id
UPDATE pesanan
SET kode_pesanan = 'GCZ-' || LPAD(order_id::text, 4, '0')
WHERE kode_pesanan IS NULL;

-- 2d. Pesanan baru tanpa kode otomatis mendapat kode dari order_id.
--     Di BEFORE INSERT, order_id sudah terisi dari SERIAL.
CREATE OR REPLACE FUNCTION fn_pesanan_isi_kode()
RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.kode_pesanan IS NULL OR TRIM(NEW.kode_pesanan) = '' THEN
    NEW.kode_pesanan := 'GCZ-' || LPAD(NEW.order_id::text, 4, '0');
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_pesanan_isi_kode ON pesanan;
CREATE TRIGGER trg_pesanan_isi_kode
BEFORE INSERT ON pesanan
FOR EACH ROW
EXECUTE FUNCTION fn_pesanan_isi_kode();

ALTER TABLE pesanan ALTER COLUMN kode_pesanan SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_pesanan_kode ON pesanan (kode_pesanan);


-- -----------------------------------------------------------------------------
-- 3. BATCH YANG SESUAI UNTUK SEBUAH TANGGAL
-- -----------------------------------------------------------------------------
-- Mengembalikan batch_id yang masa PO-nya (tanggal_batch s/d deadline_po)
-- mencakup tanggal tersebut. Bila tanggal jatuh di sela antar-batch, dipilih
-- batch dengan masa PO terdekat. Dipakai skrip data dummy agar pesanan tidak
-- masuk ke batch yang periodenya tidak sesuai.
CREATE OR REPLACE FUNCTION fn_batch_untuk_tanggal(p_tanggal DATE)
RETURNS INT
LANGUAGE sql STABLE AS $$
  SELECT b.batch_id
  FROM batch b
  CROSS JOIN LATERAL (
    SELECT b.tanggal_batch AS awal,
           COALESCE((b.deadline_po AT TIME ZONE 'Asia/Jakarta')::date, b.tanggal_batch) AS akhir
  ) w
  WHERE b.tanggal_batch IS NOT NULL
  ORDER BY
    (p_tanggal BETWEEN w.awal AND w.akhir) DESC,
    LEAST(ABS(p_tanggal - w.awal), ABS(p_tanggal - w.akhir)) ASC,
    b.batch_id DESC
  LIMIT 1;
$$;


-- -----------------------------------------------------------------------------
-- 4. INDEX TAMBAHAN
-- -----------------------------------------------------------------------------
-- PostgreSQL tidak membuat index otomatis untuk foreign key.
CREATE INDEX IF NOT EXISTS idx_pesanan_batch ON pesanan (batch_id);
CREATE INDEX IF NOT EXISTS idx_pesanan_buyer ON pesanan (buyer_id);
