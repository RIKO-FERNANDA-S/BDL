-- =============================================================================
-- LAPORAN ADMIN TAMBAHAN — GO Closerz
-- =============================================================================
-- Diadaptasi dari "Rancangan Laporan Admin GO Closerz" (PDF) ke skema yang
-- sebenarnya (band & member, bukan tabel idol):
--   Laporan 1  v_laporan_stok            : sisa stok per produk (HABIS/MENIPIS/AMAN)
--   Laporan 4  v_rekap_batch             : omzet, uang masuk, piutang per batch
--   Laporan 5  v_piutang                 : pesanan belum lunas + umur piutang
--   Laporan 6  fn_laporan_buyer_teratas  : buyer dengan belanja di atas rata-rata
-- Laporan 2, 3, 7 ada di laporan_penjualan.sql (fn_laporan_bulanan,
-- fn_laporan_mingguan, fn_laporan_per_member, fn_laporan_per_metode).
--
-- Prasyarat: band_member.sql, skema_laporan_admin.sql, laporan_penjualan.sql.
-- Aman dijalankan berulang.
-- =============================================================================

DROP VIEW IF EXISTS v_laporan_stok;
DROP VIEW IF EXISTS v_rekap_batch;
DROP VIEW IF EXISTS v_piutang;


-- -----------------------------------------------------------------------------
-- LAPORAN 1 — STOK BARANG
-- -----------------------------------------------------------------------------
-- Subquery di FROM (t) menjumlahkan kartu per produk SATU KALI; FILTER memisahkan
-- kartu dari pesanan PAID dan UNPAID tanpa query terpisah. LEFT JOIN menjaga
-- produk yang belum pernah dipesan tetap muncul. Pesanan UNPAID ikut mengurangi
-- sisa stok karena slotnya sudah dipegang buyer. Sisa minus = overbooking.
CREATE VIEW v_laporan_stok AS
SELECT
  p.product_id,
  p.nama_barang,
  COALESCE(b.nama_band, 'Tanpa band')                                     AS nama_band,
  COALESCE(m.nama_member,
           CASE WHEN p.band_id IS NOT NULL THEN 'Grup / set' ELSE '-' END) AS nama_member,
  p.harga,
  p.stok_awal,
  COALESCE(t.terjual_lunas, 0)                                            AS terjual_lunas,
  COALESCE(t.dipesan_belum_lunas, 0)                                      AS dipesan_belum_lunas,
  COALESCE(t.total_dipesan, 0)                                            AS total_dipesan,
  p.stok_awal - COALESCE(t.total_dipesan, 0)                              AS sisa_stok,
  ROUND(100.0 * COALESCE(t.total_dipesan, 0) / NULLIF(p.stok_awal, 0), 1) AS persen_terpakai,
  CASE
    WHEN p.stok_awal = 0                                                       THEN 'BELUM DIATUR'
    WHEN p.stok_awal - COALESCE(t.total_dipesan, 0) <= 0                      THEN 'HABIS'
    WHEN p.stok_awal - COALESCE(t.total_dipesan, 0) <= CEIL(p.stok_awal * 0.2) THEN 'MENIPIS'
    ELSE 'AMAN'
  END                                                                     AS status_stok
FROM produk p
LEFT JOIN band   b ON b.band_id   = p.band_id
LEFT JOIN member m ON m.member_id = p.member_id
LEFT JOIN (
  SELECT d.product_id,
         SUM(d.jumlah_barang)                                                AS total_dipesan,
         SUM(d.jumlah_barang) FILTER (WHERE UPPER(ps.status_payment) = 'PAID')   AS terjual_lunas,
         SUM(d.jumlah_barang) FILTER (WHERE UPPER(ps.status_payment) <> 'PAID')  AS dipesan_belum_lunas
  FROM detail_pesanan d
  JOIN pesanan ps ON ps.order_id = d.order_id
  GROUP BY d.product_id
) t ON t.product_id = p.product_id;


-- -----------------------------------------------------------------------------
-- LAPORAN 4 — REKAP PER BATCH
-- -----------------------------------------------------------------------------
-- Dimulai dari batch lalu LEFT JOIN 4 tabel, sehingga batch tanpa pesanan tetap
-- muncul. Semua kolom non-agregat masuk GROUP BY. FILTER membagi uang menjadi
-- sudah dibayar dan piutang dalam satu kali baca tabel pesanan.
CREATE VIEW v_rekap_batch AS
SELECT
  b.batch_id,
  b.no_batch,
  b.is_active,
  COALESCE(r.nama_region, '-')                                                  AS nama_region,
  COALESCE(s.nama_status, '-')                                                  AS status_pengiriman,
  b.tanggal_batch,
  (b.deadline_po AT TIME ZONE 'Asia/Jakarta')::date                             AS tutup_po,
  COUNT(ps.order_id)                                                            AS jumlah_pesanan,
  COUNT(DISTINCT ps.buyer_id)                                                   AS jumlah_buyer,
  COALESCE(SUM(ps.total_barang), 0)                                             AS jumlah_kartu,
  COALESCE(SUM(ps.total_harga), 0)                                              AS omzet,
  COALESCE(SUM(ps.total_harga) FILTER (WHERE UPPER(ps.status_payment) = 'PAID'), 0)  AS sudah_dibayar,
  COALESCE(SUM(ps.total_harga) FILTER (WHERE UPPER(ps.status_payment) <> 'PAID'), 0) AS piutang,
  ROUND(100.0 * COUNT(ps.order_id) FILTER (WHERE UPPER(ps.status_payment) = 'PAID')
        / NULLIF(COUNT(ps.order_id), 0), 1)                                     AS persen_lunas
FROM batch b
LEFT JOIN region        r  ON r.region_id = b.region_id
LEFT JOIN status_barang s  ON s.status_id = b.status_id
LEFT JOIN pesanan       ps ON ps.batch_id = b.batch_id
GROUP BY b.batch_id, b.no_batch, b.is_active, r.nama_region, s.nama_status, b.tanggal_batch, b.deadline_po;


-- -----------------------------------------------------------------------------
-- LAPORAN 5 — PESANAN BELUM LUNAS (PIUTANG)
-- -----------------------------------------------------------------------------
-- Umur piutang = tanggal hari ini (WIB) dikurangi tanggal pesan; di PostgreSQL
-- DATE - DATE langsung menghasilkan jumlah hari. CASE membuat kelompok umur
-- (angka di depan menjaga urutan saat diurutkan sebagai teks). Dua subquery
-- berkorelasi menghitung jumlah & nilai nota belum lunas milik buyer yang sama.
CREATE VIEW v_piutang AS
SELECT
  x.*,
  CASE
    WHEN x.umur_hari IS NULL THEN '4. Tanpa tanggal'
    WHEN x.umur_hari <= 3    THEN '1. 0-3 hari'
    WHEN x.umur_hari <= 7    THEN '2. 4-7 hari'
    ELSE                          '3. Lebih dari 7 hari'
  END AS kelompok_umur
FROM (
  SELECT
    ps.order_id,
    ps.kode_pesanan,
    ps.buyer_id,
    COALESCE(pb.nama_buyer, '-')                                    AS nama_buyer,
    pb.no_hp,
    pb.email,
    COALESCE(bt.no_batch, '-')                                      AS no_batch,
    ps.total_barang,
    ps.total_harga,
    (ps.tanggal_pesanan AT TIME ZONE 'Asia/Jakarta')::date          AS tanggal_pesanan,
    GREATEST(0, (NOW() AT TIME ZONE 'Asia/Jakarta')::date
                - (ps.tanggal_pesanan AT TIME ZONE 'Asia/Jakarta')::date) AS umur_hari,
    COALESCE(ps.notes, '') LIKE '[DUMMY]%'                          AS is_dummy,
    (SELECT COUNT(*) FROM pesanan z
      WHERE z.buyer_id = ps.buyer_id AND UPPER(z.status_payment) <> 'PAID') AS nota_belum_lunas_buyer,
    (SELECT COALESCE(SUM(z.total_harga), 0) FROM pesanan z
      WHERE z.buyer_id = ps.buyer_id AND UPPER(z.status_payment) <> 'PAID') AS total_piutang_buyer
  FROM pesanan ps
  LEFT JOIN buyer pb ON pb.buyer_id = ps.buyer_id
  LEFT JOIN batch bt ON bt.batch_id = ps.batch_id
  WHERE UPPER(ps.status_payment) <> 'PAID'
) x;


-- -----------------------------------------------------------------------------
-- LAPORAN 6 — BUYER TERATAS
-- -----------------------------------------------------------------------------
-- Select di dalam select di dalam select:
--   * HAVING membandingkan total belanja tiap buyer dengan rata-rata total belanja
--     semua buyer pada periode yang sama (subquery bertingkat). WHERE tidak bisa
--     dipakai karena bekerja sebelum GROUP BY.
--   * Subquery berkorelasi idol_favorit menelusuri barang buyer tersebut sampai ke
--     member & band, lalu mengambil member dengan kartu terbanyak.
DROP FUNCTION IF EXISTS fn_laporan_buyer_teratas(DATE, DATE, INT);
CREATE FUNCTION fn_laporan_buyer_teratas(
  p_dari DATE, p_sampai DATE, p_limit INT DEFAULT 10
) RETURNS TABLE (
  peringkat        BIGINT,
  buyer_id         INT,
  nama_buyer       TEXT,
  no_hp            TEXT,
  jumlah_pesanan   BIGINT,
  jumlah_kartu     BIGINT,
  total_belanja    NUMERIC,
  belum_dibayar    NUMERIC,
  terakhir_beli    DATE,
  idol_favorit     TEXT,
  rata_rata_buyer  NUMERIC
)
LANGUAGE sql STABLE AS $$
  WITH pesanan_periode AS (
    SELECT v.* FROM v_penjualan v WHERE v.tanggal BETWEEN p_dari AND p_sampai
  ),
  rata AS (
    SELECT AVG(t.total) AS nilai
    FROM (SELECT SUM(total_harga) AS total FROM pesanan_periode GROUP BY buyer_id) t
  )
  SELECT
    RANK() OVER (ORDER BY SUM(v.total_harga) DESC),
    v.buyer_id,
    MAX(v.nama_buyer)::text,
    MAX(pb.no_hp)::text,
    COUNT(v.order_id),
    SUM(v.total_barang)::bigint,
    SUM(v.total_harga),
    COALESCE(SUM(v.total_harga) FILTER (WHERE v.status_payment <> 'PAID'), 0),
    MAX(v.tanggal),
    (SELECT i.nama_member || ' (' || i.nama_band || ')'
     FROM v_penjualan_item i
     WHERE i.buyer_id = v.buyer_id
       AND i.tanggal BETWEEN p_dari AND p_sampai
       AND i.member_id IS NOT NULL
     GROUP BY i.nama_member, i.nama_band
     ORDER BY SUM(i.jumlah_barang) DESC, i.nama_member
     LIMIT 1),
    ROUND((SELECT nilai FROM rata))
  FROM pesanan_periode v
  LEFT JOIN buyer pb ON pb.buyer_id = v.buyer_id
  GROUP BY v.buyer_id
  HAVING SUM(v.total_harga) >= (SELECT nilai FROM rata)
  ORDER BY SUM(v.total_harga) DESC, MAX(v.nama_buyer)
  LIMIT p_limit;
$$;


-- =============================================================================
-- CONTOH PEMAKAIAN
-- =============================================================================
-- Produk yang perlu ditindaklanjuti:
--   SELECT * FROM v_laporan_stok WHERE status_stok IN ('HABIS','MENIPIS') ORDER BY sisa_stok;
-- Rekap semua batch:
--   SELECT * FROM v_rekap_batch ORDER BY batch_id;
-- Ringkasan piutang per kelompok umur:
--   SELECT kelompok_umur, COUNT(*), SUM(total_harga) FROM v_piutang GROUP BY 1 ORDER BY 1;
-- Buyer teratas sepanjang 2026:
--   SELECT * FROM fn_laporan_buyer_teratas('2026-01-01', '2026-12-31');
