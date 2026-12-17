-- ════════════════════════════════════════════════════════════════════════════
-- KATALOG WEBSITE DI DATABASE
-- Sebelumnya daftar kartu, sisa stok, dan grup K-Pop di halaman utama disimpan
-- di browser (localStorage), sehingga tiap komputer bisa menampilkan isi yang
-- berbeda. Sekarang semuanya dibaca dari database:
--   grup K-Pop  = tabel band
--   kartu       = baris produk dengan tampil_di_katalog = TRUE
--   sisa stok   = produk.stok_awal − semua kartu yang sudah dipesan
--
-- Aman dijalankan berulang kali (idempoten).
-- Jalankan: npm run sql:katalog (atau npm run sql:setup untuk database baru)
-- ════════════════════════════════════════════════════════════════════════════

-- 1. Kolom baru di produk ──────────────────────────────────────────────────────
ALTER TABLE produk ADD COLUMN IF NOT EXISTS tampil_di_katalog BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE produk ADD COLUMN IF NOT EXISTS urutan_katalog INT;

COMMENT ON COLUMN produk.tampil_di_katalog IS
  'TRUE = produk tampil sebagai kartu di halaman utama website. FALSE = disembunyikan (data penjualan tetap ada).';
COMMENT ON COLUMN produk.urutan_katalog IS
  'Posisi kartu di katalog website (1 = paling depan). Diatur admin lewat menu Daftar Photocard.';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_produk_urutan_katalog') THEN
    ALTER TABLE produk
      ADD CONSTRAINT chk_produk_urutan_katalog CHECK (urutan_katalog IS NULL OR urutan_katalog > 0);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_produk_katalog
  ON produk (urutan_katalog)
  WHERE tampil_di_katalog;

-- 2. Isi awal: 19 kartu yang selama ini tampil di website ───────────────────────
--    Dicocokkan lewat nama produk. Bila nama utama tidak ada (mis. database baru
--    dari seed.js), dipakai nama cadangan. Hanya dijalankan selama belum ada satu
--    pun kartu yang diatur, jadi urutan/pilihan admin tidak tertimpa saat file ini
--    dijalankan lagi. Jalankan SETELAH band_baru.sql (npm run sql:setup sudah urut).
WITH daftar(urutan, nama_utama, nama_cadangan) AS (
  VALUES
  ( 1, 'MINWOOK - Photocard Album Ver. A (ETERNAL...)', 'MINWOOK - Photocard Album Ver. A (ETERNALT)'),
  ( 2, 'JINGXIANG - Photocard Album Ver. A (ETERNALT)', NULL),
  ( 3, 'YEOJUN - Photocard Album Ver. A (ETERNA...)',   'YEOJUN - Photocard Album Ver. A (ETERNALT)'),
  ( 4, 'SUNGMIN - Photocard Album Ver. B (DUSK)',       NULL),
  ( 5, 'SEUNGHO - Photocard Album Ver. B (DUSK)',       NULL),
  ( 6, 'KENSHIN - Lucky Draw Hologram Silver',          NULL),
  ( 7, 'KYOUNGBAE - POB Weverse Special Pink',          NULL),
  ( 8, 'JISOO - Photocard Album Ver. A (BORN PINK)',    NULL),
  ( 9, 'JENNIE - Photocard Album Ver. A (BORN PINK)',   NULL),
  (10, 'ROSÉ - Photocard Album Ver. B (BORN PINK)',     NULL),
  (11, 'LISA - Photocard Album Ver. B (BORN PINK)',     NULL),
  (12, 'JIWOO - Photocard Album Ver. A (The Chase)',    NULL),
  (13, 'CARMEN - Photocard Album Ver. A (The Chase)',   NULL),
  (14, 'YUHA - Photocard Album Ver. A (The Chase)',     NULL),
  (15, 'STELLA - Photocard Album Ver. A (The Chase)',   NULL),
  (16, 'JUUN - Photocard Album Ver. B (The Chase)',     NULL),
  (17, 'A-NA - Photocard Album Ver. B (The Chase)',     NULL),
  (18, 'IAN - Photocard Album Ver. B (The Chase)',      NULL),
  (19, 'YE-ON - Photocard Album Ver. B (The Chase)',    NULL)
),
pilihan AS (
  SELECT d.urutan,
         COALESCE(
           (SELECT p.product_id FROM produk p WHERE p.nama_barang = d.nama_utama ORDER BY p.product_id LIMIT 1),
           (SELECT p.product_id FROM produk p WHERE p.nama_barang = d.nama_cadangan ORDER BY p.product_id LIMIT 1)
         ) AS product_id
  FROM daftar d
)
UPDATE produk p
SET tampil_di_katalog = TRUE,
    urutan_katalog    = pl.urutan
FROM pilihan pl
WHERE p.product_id = pl.product_id
  AND NOT EXISTS (SELECT 1 FROM produk x WHERE x.urutan_katalog IS NOT NULL);

-- 3. View katalog: kartu yang tampil + grup, member, dan sisa stok ─────────────
--    Sisa stok dihitung sama seperti v_laporan_stok (pesanan belum lunas juga
--    mengurangi stok karena kartunya sudah dipegang pembeli).
CREATE OR REPLACE VIEW v_katalog AS
SELECT
  p.product_id,
  p.nama_barang,
  p.harga,
  p.gambar_url,
  p.jenis_stok,
  p.stok_awal,
  p.urutan_katalog,
  p.band_id,
  b.nama_band,
  b.nama_lengkap,
  p.member_id,
  m.nama_member,
  COALESCE(t.total_dipesan, 0)::INT                         AS total_dipesan,
  GREATEST(p.stok_awal - COALESCE(t.total_dipesan, 0), 0)::INT AS sisa_stok
FROM produk p
LEFT JOIN band   b ON b.band_id   = p.band_id
LEFT JOIN member m ON m.member_id = p.member_id
LEFT JOIN (
  SELECT d.product_id, SUM(d.jumlah_barang) AS total_dipesan
  FROM detail_pesanan d
  GROUP BY d.product_id
) t ON t.product_id = p.product_id
WHERE p.tampil_di_katalog;

COMMENT ON VIEW v_katalog IS
  'Kartu yang tampil di halaman utama website, lengkap dengan grup, member, dan sisa stok.';
