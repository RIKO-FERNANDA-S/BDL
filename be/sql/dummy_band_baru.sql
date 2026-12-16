-- =============================================================================
-- DATA DUMMY: 20 PEMBELI + 20 PESANAN BAND BARU — GO Closerz
-- =============================================================================
-- 1. Menambah 20 pembeli dummy (no_hp '0813-0000-00xx', email '@example.com')
-- 2. Setiap pembeli membuat 1 pesanan (total 20) berisi photocard BLACKPINK
--    dan/atau Hearts2Hearts, dengan tanggal ACAK sepanjang tahun 2026.
--
-- * Pesanan ditandai notes '[DUMMY] Pesanan band baru' → ikut terhapus oleh
--   hapus_dummy_laporan_penjualan.sql. Pembeli dihapus dengan hapus_dummy_buyer.sql.
-- * Aman dijalankan ulang: pesanan dari file ini dibuat ulang, pembeli tidak dobel.
-- Prasyarat: laporan_penjualan.sql dan band_baru.sql sudah dijalankan.
-- =============================================================================

-- 1. Pembeli dummy
INSERT INTO buyer (nama_buyer, no_hp, email)
SELECT v.nama_buyer, v.no_hp, v.email
FROM (VALUES
  ('Amanda Kirana',     '0813-0000-0001', 'amanda.kirana@example.com'),
  ('Bagas Wicaksono',   '0813-0000-0002', 'bagas.wicaksono@example.com'),
  ('Chelsea Angelina',  '0813-0000-0003', 'chelsea.angelina@example.com'),
  ('Daffa Alfarizi',    '0813-0000-0004', 'daffa.alfarizi@example.com'),
  ('Elvira Damayanti',  '0813-0000-0005', 'elvira.damayanti@example.com'),
  ('Farhan Maulana',    '0813-0000-0006', 'farhan.maulana@example.com'),
  ('Gabriella Tanoto',  '0813-0000-0007', 'gabriella.tanoto@example.com'),
  ('Hilmi Syahputra',   '0813-0000-0008', 'hilmi.syahputra@example.com'),
  ('Intan Permatasari', '0813-0000-0009', 'intan.permatasari@example.com'),
  ('Joanna Setiawan',   '0813-0000-0010', 'joanna.setiawan@example.com'),
  ('Kirana Larasati',   '0813-0000-0011', 'kirana.larasati@example.com'),
  ('Lutfi Hakim',       '0813-0000-0012', 'lutfi.hakim@example.com'),
  ('Michelle Gunawan',  '0813-0000-0013', 'michelle.gunawan@example.com'),
  ('Nadia Rahmawati',   '0813-0000-0014', 'nadia.rahmawati@example.com'),
  ('Oktavia Sari',      '0813-0000-0015', 'oktavia.sari@example.com'),
  ('Prisilla Halim',    '0813-0000-0016', 'prisilla.halim@example.com'),
  ('Qonita Azzahra',    '0813-0000-0017', 'qonita.azzahra@example.com'),
  ('Raisa Anindya',     '0813-0000-0018', 'raisa.anindya@example.com'),
  ('Shafira Putri',     '0813-0000-0019', 'shafira.putri@example.com'),
  ('Vania Kusumawardani','0813-0000-0020','vania.kusumawardani@example.com')
) AS v(nama_buyer, no_hp, email)
WHERE NOT EXISTS (SELECT 1 FROM buyer b WHERE LOWER(b.email) = LOWER(v.email));


-- 2. Satu pesanan per pembeli dummy di atas
DO $$
DECLARE
  v_dari      CONSTANT DATE := DATE '2026-01-01';
  v_sampai    CONSTANT DATE := DATE '2026-12-31';
  v_catatan   CONSTANT TEXT := '[DUMMY] Pesanan band baru';
  v_buyer     RECORD;
  v_hari      DATE;
  v_items     INT;
  v_order_id  INT;
  v_produk    INT[];
  v_metode    INT[];
  v_batch_id  INT;
  v_pid       INT;
  v_harga     NUMERIC;
  v_qty       INT;
  v_status    TEXT;
  v_metode_id INT;
BEGIN
  DELETE FROM detail_pesanan
  WHERE order_id IN (SELECT order_id FROM pesanan WHERE notes = v_catatan);
  DELETE FROM pesanan WHERE notes = v_catatan;

  PERFORM setseed(0.426);

  -- Produk milik BLACKPINK & Hearts2Hearts
  SELECT array_agg(p.product_id ORDER BY p.product_id) INTO v_produk
  FROM produk p
  JOIN band b ON b.band_id = p.band_id
  WHERE b.nama_band IN ('BLACKPINK', 'Hearts2Hearts') AND p.harga > 0;

  SELECT array_agg(metode_id) INTO v_metode FROM metode_payment;
  SELECT batch_id INTO v_batch_id FROM batch ORDER BY is_active DESC, batch_id DESC LIMIT 1;

  IF v_produk IS NULL THEN
    RAISE EXCEPTION 'Produk band baru belum ada. Jalankan band_baru.sql dulu.';
  END IF;

  FOR v_buyer IN
    SELECT buyer_id FROM buyer
    WHERE no_hp LIKE '0813-0000-00%' AND email LIKE '%@example.com'
    ORDER BY buyer_id
  LOOP
    -- Tanggal acak (hari & bulan acak) sepanjang 2026
    v_hari := v_dari + floor(random() * (v_sampai - v_dari + 1))::int;

    IF random() < 0.85 THEN
      v_status    := 'PAID';
      v_metode_id := v_metode[1 + floor(random() * array_length(v_metode, 1))::int];
    ELSE
      v_status    := 'UNPAID';
      v_metode_id := NULL;
    END IF;

    INSERT INTO pesanan (buyer_id, batch_id, metode_id, total_harga, total_barang,
                         status_payment, notes, tanggal_pesanan)
    VALUES (
      v_buyer.buyer_id, COALESCE(fn_batch_untuk_tanggal(v_hari), v_batch_id), v_metode_id, 0, 0, v_status, v_catatan,
      ((v_hari + make_interval(hours => 9 + floor(random() * 14)::int,
                               mins  => floor(random() * 60)::int))::timestamp
        AT TIME ZONE 'Asia/Jakarta')
    )
    RETURNING order_id INTO v_order_id;

    v_items := 1 + floor(random() * 3)::int;
    FOR j IN 1..v_items LOOP
      v_pid := v_produk[1 + floor(random() * array_length(v_produk, 1))::int];
      SELECT harga INTO v_harga FROM produk WHERE product_id = v_pid;
      v_qty := 1 + floor(random() * 2)::int;
      INSERT INTO detail_pesanan (order_id, product_id, jumlah_barang, harga_barang, done_checkout_buyer)
      VALUES (v_order_id, v_pid, v_qty, v_harga, TRUE);
    END LOOP;

    UPDATE pesanan p
    SET total_barang = s.qty, total_harga = s.total
    FROM (SELECT SUM(jumlah_barang) AS qty, SUM(jumlah_barang * harga_barang) AS total
          FROM detail_pesanan WHERE order_id = v_order_id) s
    WHERE p.order_id = v_order_id;
  END LOOP;
END $$;

-- Cek hasil:
-- SELECT nama_band, nama_member, SUM(jumlah_barang), SUM(subtotal)
-- FROM v_penjualan_item i JOIN pesanan p USING (order_id)
-- WHERE p.notes = '[DUMMY] Pesanan band baru' GROUP BY 1, 2 ORDER BY 1, 2;
