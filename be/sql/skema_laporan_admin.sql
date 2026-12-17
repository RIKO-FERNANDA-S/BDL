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
--   1. produk.stok_awal  : kuota stok per produk (sebelumnya hanya di browser)
--   2. pesanan.kode_pesanan : kode GCZ yang dipegang buyer, unik, terisi otomatis
--   3. Index tambahan untuk laporan per batch & per buyer
--   5. Jenis stok Pre-Order / Ready Stock (produk & detail_pesanan)
--   6. Nomor HP buyer yang sebelumnya hanya tersimpan di catatan pesanan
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


-- -----------------------------------------------------------------------------
-- 5. JENIS STOK: PRE-ORDER atau READY STOCK
-- -----------------------------------------------------------------------------
-- Sebelumnya status "Ready Stock / Pre-Order" hanya tersimpan di katalog browser
-- (localStorage), sehingga laporan tidak bisa menghitungnya.
--   produk.jenis_stok         : jenis bawaan produk saat ini (bisa diubah admin)
--   detail_pesanan.jenis_stok : jenis SAAT BARANG DIBELI. Disimpan per baris
--                               pesanan supaya laporan lama tidak ikut berubah
--                               ketika admin mengganti status produk.
-- Nilai: 'PO' (Pre-Order) atau 'READY' (Ready Stock).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema = 'public' AND table_name = 'produk' AND column_name = 'jenis_stok') THEN
    ALTER TABLE produk ADD COLUMN jenis_stok VARCHAR(5) NOT NULL DEFAULT 'PO';
    -- Isi awal mengikuti status kartu di katalog bawaan toko (figmaCatalog.js).
    -- Hanya dijalankan sekali saat kolom dibuat, supaya pilihan admin tidak tertimpa.
    UPDATE produk SET jenis_stok = 'READY'
    WHERE nama_barang IN (
      'MINWOOK - Photocard Album Ver. A (ETERNAL...)',
      'YEOJUN - Photocard Album Ver. A (ETERNA...)',
      'SEUNGHO - Photocard Album Ver. B (DUSK)',
      'KYOUNGBAE - POB Weverse Special Pink',
      'JISOO - Photocard Album Ver. A (BORN PINK)',
      'JENNIE - Photocard Album Ver. A (BORN PINK)',
      'LISA - Photocard Album Ver. B (BORN PINK)',
      'JIWOO - Photocard Album Ver. A (The Chase)',
      'YUHA - Photocard Album Ver. A (The Chase)',
      'STELLA - Photocard Album Ver. A (The Chase)',
      'A-NA - Photocard Album Ver. B (The Chase)',
      'IAN - Photocard Album Ver. B (The Chase)'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'produk_jenis_stok_cek') THEN
    ALTER TABLE produk ADD CONSTRAINT produk_jenis_stok_cek CHECK (jenis_stok IN ('PO', 'READY'));
  END IF;
END $$;

ALTER TABLE detail_pesanan ADD COLUMN IF NOT EXISTS jenis_stok VARCHAR(5);

-- Barang yang sudah terjual: ambil jenis produknya saat ini
UPDATE detail_pesanan d
SET    jenis_stok = p.jenis_stok
FROM   produk p
WHERE  p.product_id = d.product_id
  AND  d.jenis_stok IS NULL;
UPDATE detail_pesanan SET jenis_stok = 'PO' WHERE jenis_stok IS NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'detail_pesanan_jenis_stok_cek') THEN
    ALTER TABLE detail_pesanan
      ADD CONSTRAINT detail_pesanan_jenis_stok_cek CHECK (jenis_stok IN ('PO', 'READY'));
  END IF;
END $$;

-- Pesanan baru tanpa jenis_stok (mis. dari aplikasi versi lama) otomatis
-- memakai jenis bawaan produknya. Trigger BEFORE berjalan sebelum NOT NULL dicek.
CREATE OR REPLACE FUNCTION fn_detail_isi_jenis_stok()
RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.jenis_stok IS NULL THEN
    SELECT p.jenis_stok INTO NEW.jenis_stok FROM produk p WHERE p.product_id = NEW.product_id;
    NEW.jenis_stok := COALESCE(NEW.jenis_stok, 'PO');
  END IF;
  NEW.jenis_stok := UPPER(NEW.jenis_stok);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_detail_isi_jenis_stok ON detail_pesanan;
CREATE TRIGGER trg_detail_isi_jenis_stok
BEFORE INSERT OR UPDATE OF jenis_stok, product_id ON detail_pesanan
FOR EACH ROW
EXECUTE FUNCTION fn_detail_isi_jenis_stok();

ALTER TABLE detail_pesanan ALTER COLUMN jenis_stok SET NOT NULL;


-- -----------------------------------------------------------------------------
-- 6. NOMOR HP BUYER DARI CHECKOUT WEBSITE
-- -----------------------------------------------------------------------------
-- Checkout lama hanya menulis nomor HP ke pesanan.notes ("HP: 08xx | ..."),
-- sehingga buyer.no_hp kosong dan tidak tampil di admin. Isi dari pesanan
-- terbaru buyer tersebut. Hanya mengisi yang masih kosong.
UPDATE buyer b
SET    no_hp = x.hp
FROM (
  SELECT DISTINCT ON (p.buyer_id)
         p.buyer_id,
         NULLIF(TRIM(SUBSTRING(p.notes FROM 'HP:\s*([^|]+)')), '') AS hp
  FROM pesanan p
  WHERE p.notes ~ 'HP:\s*[^|\s]'
  ORDER BY p.buyer_id, p.tanggal_pesanan DESC NULLS LAST, p.order_id DESC
) x
WHERE x.buyer_id = b.buyer_id
  AND (b.no_hp IS NULL OR TRIM(b.no_hp) = '')
  AND x.hp IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_buyer_no_hp ON buyer (no_hp);
CREATE INDEX IF NOT EXISTS idx_buyer_email ON buyer (LOWER(email));
