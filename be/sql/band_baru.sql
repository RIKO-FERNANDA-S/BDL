-- =============================================================================
-- BAND BARU: BLACKPINK & HEARTS2HEARTS — GO Closerz
-- =============================================================================
-- Menambah 2 band beserta seluruh member-nya, lalu produk photocard untuk tiap
-- member + 1 set lengkap per band. Band & member produk terisi OTOMATIS oleh
-- trigger trg_produk_band_member (lihat band_member.sql) dari nama produknya.
--
-- Nama produk sengaja sama dengan "NAMA - edisi" di katalog toko
-- (fe/src/data/figmaCatalog.js), supaya checkout langsung menemukan produknya.
--
-- Prasyarat: band_member.sql sudah dijalankan. Aman dijalankan berulang.
-- =============================================================================

-- 1. Band
INSERT INTO band (nama_band, nama_lengkap) VALUES
  ('BLACKPINK',     'BLACKPINK'),
  ('Hearts2Hearts', 'Hearts2Hearts')
ON CONFLICT (nama_band) DO NOTHING;

-- 2. Member
INSERT INTO member (band_id, nama_member)
SELECT b.band_id, v.nama_member
FROM (VALUES
  ('BLACKPINK',     'JISOO'),
  ('BLACKPINK',     'JENNIE'),
  ('BLACKPINK',     'ROSÉ'),
  ('BLACKPINK',     'LISA'),
  ('Hearts2Hearts', 'JIWOO'),
  ('Hearts2Hearts', 'CARMEN'),
  ('Hearts2Hearts', 'YUHA'),
  ('Hearts2Hearts', 'STELLA'),
  ('Hearts2Hearts', 'JUUN'),
  ('Hearts2Hearts', 'A-NA'),
  ('Hearts2Hearts', 'IAN'),
  ('Hearts2Hearts', 'YE-ON')
) AS v(nama_band, nama_member)
JOIN band b ON b.nama_band = v.nama_band
ON CONFLICT (band_id, nama_member) DO NOTHING;

-- 3. Produk (band_id & member_id diisi trigger)
INSERT INTO produk (nama_barang, harga)
SELECT v.nama_barang, v.harga
FROM (VALUES
  ('JISOO - Photocard Album Ver. A (BORN PINK)',       25000),
  ('JENNIE - Photocard Album Ver. A (BORN PINK)',      25000),
  ('ROSÉ - Photocard Album Ver. B (BORN PINK)',        25000),
  ('LISA - Photocard Album Ver. B (BORN PINK)',        25000),
  ('BLACKPINK Full Member Set (4 Photocards)',          90000),
  ('JIWOO - Photocard Album Ver. A (The Chase)',       22000),
  ('CARMEN - Photocard Album Ver. A (The Chase)',      22000),
  ('YUHA - Photocard Album Ver. A (The Chase)',        22000),
  ('STELLA - Photocard Album Ver. A (The Chase)',      22000),
  ('JUUN - Photocard Album Ver. B (The Chase)',        22000),
  ('A-NA - Photocard Album Ver. B (The Chase)',        22000),
  ('IAN - Photocard Album Ver. B (The Chase)',         22000),
  ('YE-ON - Photocard Album Ver. B (The Chase)',       22000),
  ('Hearts2Hearts Full Member Set (8 Photocards)',     160000)
) AS v(nama_barang, harga)
WHERE NOT EXISTS (SELECT 1 FROM produk p WHERE LOWER(p.nama_barang) = LOWER(v.nama_barang));

-- Cek hasil:
-- SELECT b.nama_band, m.nama_member, p.nama_barang, p.harga
-- FROM produk p
-- JOIN band b ON b.band_id = p.band_id
-- LEFT JOIN member m ON m.member_id = p.member_id
-- WHERE b.nama_band IN ('BLACKPINK', 'Hearts2Hearts')
-- ORDER BY b.nama_band, m.nama_member NULLS LAST;
