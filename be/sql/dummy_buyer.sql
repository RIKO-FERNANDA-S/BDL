-- =============================================================================
-- DATA DUMMY BUYER — GO Closerz
-- =============================================================================
-- Menambah 20 buyer contoh. Penanda data dummy (keduanya harus cocok):
--   * no_hp berpola '0812-0000-00xx'
--   * email berakhiran '@example.com' (domain khusus contoh, pasti bukan asli)
-- Catatan: beberapa buyer lama tim juga memakai '@example.com', jadi pola
-- no_hp yang membedakan buyer dari file ini.
-- Aman dijalankan berulang: buyer dengan email yang sama tidak dibuat dua kali.
-- Hapus dengan: hapus_dummy_buyer.sql
-- =============================================================================

INSERT INTO buyer (nama_buyer, no_hp, email)
SELECT v.nama_buyer, v.no_hp, v.email
FROM (VALUES
  ('Alya Putri',       '0812-0000-0001', 'alya.putri@example.com'),
  ('Bima Saputra',     '0812-0000-0002', 'bima.saputra@example.com'),
  ('Citra Lestari',    '0812-0000-0003', 'citra.lestari@example.com'),
  ('Dimas Pratama',    '0812-0000-0004', 'dimas.pratama@example.com'),
  ('Eka Wulandari',    '0812-0000-0005', 'eka.wulandari@example.com'),
  ('Fajar Nugroho',    '0812-0000-0006', 'fajar.nugroho@example.com'),
  ('Gita Maharani',    '0812-0000-0007', 'gita.maharani@example.com'),
  ('Hana Safitri',     '0812-0000-0008', 'hana.safitri@example.com'),
  ('Indra Kusuma',     '0812-0000-0009', 'indra.kusuma@example.com'),
  ('Jihan Aulia',      '0812-0000-0010', 'jihan.aulia@example.com'),
  ('Kevin Wijaya',     '0812-0000-0011', 'kevin.wijaya@example.com'),
  ('Laras Anggraini',  '0812-0000-0012', 'laras.anggraini@example.com'),
  ('Mira Septiani',    '0812-0000-0013', 'mira.septiani@example.com'),
  ('Naufal Ramadhan',  '0812-0000-0014', 'naufal.ramadhan@example.com'),
  ('Olivia Hartono',   '0812-0000-0015', 'olivia.hartono@example.com'),
  ('Putri Ayuningtyas','0812-0000-0016', 'putri.ayuningtyas@example.com'),
  ('Rizky Firmansyah', '0812-0000-0017', 'rizky.firmansyah@example.com'),
  ('Salsa Nabila',     '0812-0000-0018', 'salsa.nabila@example.com'),
  ('Tasya Amelia',     '0812-0000-0019', 'tasya.amelia@example.com'),
  ('Yudha Prasetyo',   '0812-0000-0020', 'yudha.prasetyo@example.com')
) AS v(nama_buyer, no_hp, email)
WHERE NOT EXISTS (SELECT 1 FROM buyer b WHERE LOWER(b.email) = LOWER(v.email));

-- Cek hasil:
-- SELECT * FROM buyer WHERE email LIKE '%@example.com' ORDER BY buyer_id;
