-- =============================================================================
-- DATA DUMMY: 20 PESANAN DARI BUYER BARU — GO Closerz
-- =============================================================================
-- Membuat 20 pesanan contoh dengan tanggal ACAK sepanjang 2026, dibeli oleh
-- beberapa buyer dari dummy_buyer.sql (no_hp '0812-0000-00xx').
--
-- * Pesanan dummy lain (mis. dari dummy_laporan_penjualan.sql) TIDAK dihapus.
-- * Aman dijalankan ulang: pesanan dari file ini saja yang dibuat ulang.
-- * notes diawali '[DUMMY]', jadi ikut terhapus oleh hapus_dummy_laporan_penjualan.sql
-- Prasyarat: laporan_penjualan.sql dan dummy_buyer.sql sudah dijalankan.
-- =============================================================================

DO $$
DECLARE
  v_dari      CONSTANT DATE := DATE '2026-01-01';
  v_sampai    CONSTANT DATE := DATE '2026-12-31';
  v_total     CONSTANT INT  := 20;
  v_catatan   CONSTANT TEXT := '[DUMMY] Pesanan buyer baru';
  v_hari      DATE;
  v_items     INT;
  v_order_id  INT;
  v_buyers    INT[];
  v_produk    INT[];
  v_metode    INT[];
  v_batch_id  INT;
  v_pid       INT;
  v_harga     NUMERIC;
  v_qty       INT;
  v_status    TEXT;
  v_metode_id INT;
BEGIN
  -- Buat ulang hanya pesanan dari file ini
  DELETE FROM detail_pesanan
  WHERE order_id IN (SELECT order_id FROM pesanan WHERE notes = v_catatan);
  DELETE FROM pesanan WHERE notes = v_catatan;

  PERFORM setseed(0.2026);

  -- "Beberapa buyer": 8 buyer baru dipilih acak dari buyer dummy
  SELECT array_agg(buyer_id) INTO v_buyers
  FROM (SELECT buyer_id FROM buyer
        WHERE no_hp LIKE '0812-0000-00%' AND email LIKE '%@example.com'
        ORDER BY random() LIMIT 8) s;

  SELECT array_agg(product_id) INTO v_produk
  FROM (SELECT product_id FROM produk WHERE harga > 0 ORDER BY product_id) s;

  SELECT array_agg(metode_id) INTO v_metode FROM metode_payment;

  SELECT batch_id INTO v_batch_id
  FROM batch ORDER BY is_active DESC, batch_id DESC LIMIT 1;

  IF v_buyers IS NULL THEN
    RAISE EXCEPTION 'Buyer baru belum ada. Jalankan dummy_buyer.sql dulu.';
  END IF;
  IF v_produk IS NULL OR v_metode IS NULL OR v_batch_id IS NULL THEN
    RAISE EXCEPTION 'Data referensi (produk/metode/batch) belum lengkap';
  END IF;

  FOR i IN 1..v_total LOOP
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
      v_buyers[1 + floor(random() * array_length(v_buyers, 1))::int],
      COALESCE(fn_batch_untuk_tanggal(v_hari), v_batch_id), v_metode_id, 0, 0, v_status, v_catatan,
      ((v_hari + make_interval(hours => 9 + floor(random() * 14)::int,
                               mins  => floor(random() * 60)::int))::timestamp
        AT TIME ZONE 'Asia/Jakarta')
    )
    RETURNING order_id INTO v_order_id;

    v_items := 1 + floor(random() * 3)::int;
    FOR j IN 1..v_items LOOP
      v_pid := v_produk[1 + floor(random() * array_length(v_produk, 1))::int];
      SELECT harga INTO v_harga FROM produk WHERE product_id = v_pid;
      v_qty := 1 + floor(random() * 3)::int;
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
-- SELECT b.nama_buyer, COUNT(*) FROM pesanan p JOIN buyer b USING (buyer_id)
-- WHERE p.notes = '[DUMMY] Pesanan buyer baru' GROUP BY 1 ORDER BY 2 DESC;
