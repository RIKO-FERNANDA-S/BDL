-- =============================================================================
-- DATA DUMMY LAPORAN PENJUALAN — GO Closerz
-- =============================================================================
-- Membuat 50 pesanan contoh dengan tanggal ACAK sepanjang tahun 2026
-- (1 Januari – 31 Desember), memakai buyer, produk, batch, dan metode pembayaran yang
-- SUDAH ADA di database. Ubah v_dari / v_sampai / v_total di bawah bila perlu.
--
-- Semua pesanan dummy ditandai notes diawali '[DUMMY]', sehingga:
--   * mudah dibedakan dari data asli (kolom is_dummy di v_penjualan)
--   * bisa dihapus bersih dengan file hapus_dummy_laporan_penjualan.sql
--
-- Aman dijalankan berulang: dummy lama dihapus dulu, lalu dibuat ulang.
-- Hasilnya selalu sama karena memakai setseed().
-- Prasyarat: laporan_penjualan.sql sudah dijalankan (kolom tanggal_pesanan).
-- =============================================================================

DO $$
DECLARE
  v_dari      CONSTANT DATE := DATE '2026-01-01';
  v_sampai    CONSTANT DATE := DATE '2026-12-31';
  v_total     CONSTANT INT  := 50;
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
  -- Hapus dummy lama (detail dulu, baru pesanan)
  DELETE FROM detail_pesanan
  WHERE order_id IN (SELECT order_id FROM pesanan WHERE notes LIKE '[DUMMY]%');
  DELETE FROM pesanan WHERE notes LIKE '[DUMMY]%';

  PERFORM setseed(0.412504);

  -- Ambil referensi yang sudah ada
  SELECT array_agg(buyer_id)  INTO v_buyers
  FROM (SELECT buyer_id FROM buyer ORDER BY buyer_id LIMIT 60) s;

  SELECT array_agg(product_id) INTO v_produk
  FROM (SELECT product_id FROM produk
        WHERE harga BETWEEN 10000 AND 100000
        ORDER BY product_id LIMIT 40) s;

  SELECT array_agg(metode_id) INTO v_metode FROM metode_payment;

  SELECT batch_id INTO v_batch_id
  FROM batch ORDER BY is_active DESC, batch_id DESC LIMIT 1;

  IF v_buyers IS NULL OR v_produk IS NULL OR v_metode IS NULL OR v_batch_id IS NULL THEN
    RAISE EXCEPTION 'Data referensi (buyer/produk/metode/batch) belum lengkap';
  END IF;

  FOR i IN 1..v_total LOOP
      -- Tanggal acak di dalam rentang v_dari .. v_sampai
      v_hari := v_dari + floor(random() * (v_sampai - v_dari + 1))::int;

      -- 90% PAID, 10% UNPAID
      IF random() < 0.9 THEN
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
        COALESCE(fn_batch_untuk_tanggal(v_hari), v_batch_id), v_metode_id, 0, 0, v_status,
        '[DUMMY] Data uji laporan penjualan',
        -- jam acak antara 09:00 dan 22:59 WIB
        ((v_hari + make_interval(hours => 9 + floor(random() * 14)::int,
                                 mins  => floor(random() * 60)::int))::timestamp
          AT TIME ZONE 'Asia/Jakarta')
      )
      RETURNING order_id INTO v_order_id;

      -- 1..3 produk per pesanan, masing-masing 1..3 pcs
      v_items := 1 + floor(random() * 3)::int;
      FOR j IN 1..v_items LOOP
        v_pid := v_produk[1 + floor(random() * array_length(v_produk, 1))::int];
        SELECT harga INTO v_harga FROM produk WHERE product_id = v_pid;
        v_qty := 1 + floor(random() * 3)::int;

        INSERT INTO detail_pesanan (order_id, product_id, jumlah_barang, harga_barang, done_checkout_buyer)
        VALUES (v_order_id, v_pid, v_qty, v_harga, TRUE);
      END LOOP;

      -- Total pesanan dihitung dari detail
      UPDATE pesanan p
      SET total_barang = s.qty, total_harga = s.total
      FROM (SELECT SUM(jumlah_barang) AS qty, SUM(jumlah_barang * harga_barang) AS total
            FROM detail_pesanan WHERE order_id = v_order_id) s
      WHERE p.order_id = v_order_id;
  END LOOP;
END $$;

-- Cek hasil:
-- SELECT COUNT(*), SUM(total_harga), MIN(tanggal), MAX(tanggal)
-- FROM v_penjualan WHERE is_dummy;
