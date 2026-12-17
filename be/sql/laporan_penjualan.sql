-- =============================================================================
-- LAPORAN PENJUALAN — GO Closerz (Supabase PostgreSQL)
-- =============================================================================
-- PRASYARAT: band_member.sql dan skema_laporan_admin.sql sudah dijalankan
--            (tabel band, member, kolom produk.band_id / produk.member_id,
--            dan pesanan.kode_pesanan).
--
-- Isi file ini:
--   1. Kolom tanggal_pesanan pada tabel pesanan (+ isi data lama dari batch)
--   2. Index untuk mempercepat filter
--   3. VIEW v_penjualan       : satu baris per PESANAN (JOIN buyer, batch, metode)
--      VIEW v_penjualan_item  : satu baris per BARANG yang dibeli, lengkap dengan
--                               produk, band, dan member → dasar semua laporan
--   4. FUNCTION laporan:
--        fn_laporan_ringkasan      : total pesanan, barang, pendapatan, dll.
--        fn_laporan_harian         : penjualan per tanggal (untuk grafik)
--        fn_laporan_bulanan        : penjualan per bulan + sudah/belum dibayar,
--                                    buyer unik, rata-rata, pertumbuhan (LAG)
--        fn_laporan_mingguan       : penjualan per minggu (Senin–Minggu) + batch
--                                    yang sedang berjalan & pertumbuhan (LAG)
--        fn_laporan_per_hari       : penjualan per hari Senin..Minggu
--        fn_laporan_produk_terlaris: produk paling laku
--        fn_laporan_per_metode     : pendapatan & porsi per metode pembayaran
--                                    (metode yang belum dipakai tetap tampil)
--        fn_laporan_per_member     : penjualan per idol (band & member): peringkat
--                                    (RANK), varian, kartu lunas, buyer unik,
--                                    kontribusi %, produk terlaris
--        fn_laporan_detail         : daftar pesanan lengkap (untuk ekspor Excel)
--        fn_laporan_jenis_stok     : Pre-Order vs Ready Stock (barang & pendapatan)
--        fn_laporan_per_batch      : penjualan per batch (region, status kirim,
--                                    PO vs Ready, sudah/belum dibayar)
--
-- Aman dijalankan berulang (idempotent).
-- Jalankan lewat Supabase SQL Editor, atau: cd be && npm run sql:laporan
--
-- Parameter filter yang dipakai semua function laporan:
--   p_dari      DATE   : tanggal awal  (inklusif)
--   p_sampai    DATE   : tanggal akhir (inklusif)
--   p_status    TEXT   : 'PAID' | 'UNPAID' | 'SEMUA'
--   p_hari      INT[]  : hari ISO (1=Senin ... 7=Minggu). NULL / kosong = semua hari
--   p_band_id   INT    : band tertentu. NULL = semua band
--   p_member_id INT    : member tertentu. NULL = semua member,
--                        0 = hanya barang grup/set (tanpa member)
--   p_batch_id  INT    : batch tertentu. NULL = semua batch
--   p_jenis     TEXT   : 'PO' | 'READY' | NULL/'SEMUA' (jenis stok barang)
--
-- Karena filter band/member bekerja per BARANG, semua angka dihitung dari
-- detail_pesanan: pendapatan = SUM(jumlah_barang * harga_barang), dan
-- jumlah pesanan = COUNT(DISTINCT order_id). Satu pesanan berisi beberapa
-- member akan terhitung di laporan masing-masing member, dengan pendapatan
-- sebatas barang milik member tersebut.
--
-- Semua tanggal dihitung dalam zona waktu Asia/Jakarta (WIB).
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. KOLOM TANGGAL PESANAN
-- -----------------------------------------------------------------------------
-- Ditambah TANPA default dulu, supaya pesanan lama tidak otomatis terisi NOW().
ALTER TABLE pesanan ADD COLUMN IF NOT EXISTS tanggal_pesanan TIMESTAMPTZ;

-- Pesanan lama: tanggal diambil dari tanggal_batch milik pesanan tersebut.
-- Batch dengan tanggal kosong / tidak wajar (mis. salah ketik tahun 20255)
-- dilewati, sehingga tanggal_pesanan-nya tetap NULL dan tidak ikut laporan.
UPDATE pesanan p
SET    tanggal_pesanan = (b.tanggal_batch::timestamp AT TIME ZONE 'Asia/Jakarta')
FROM   batch b
WHERE  p.batch_id = b.batch_id
  AND  p.tanggal_pesanan IS NULL
  AND  b.tanggal_batch BETWEEN DATE '2000-01-01' AND CURRENT_DATE + 366;

-- Pesanan baru otomatis tercatat waktu saat dibuat.
ALTER TABLE pesanan ALTER COLUMN tanggal_pesanan SET DEFAULT NOW();


-- -----------------------------------------------------------------------------
-- 2. INDEX
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_pesanan_tanggal        ON pesanan (tanggal_pesanan);
CREATE INDEX IF NOT EXISTS idx_detail_pesanan_order   ON detail_pesanan (order_id);
CREATE INDEX IF NOT EXISTS idx_detail_pesanan_product ON detail_pesanan (product_id);


-- -----------------------------------------------------------------------------
-- 3. VIEW
-- -----------------------------------------------------------------------------
DROP VIEW IF EXISTS v_penjualan_item;
DROP VIEW IF EXISTS v_penjualan;

-- 3a. Satu baris = satu pesanan yang sudah punya tanggal
CREATE VIEW v_penjualan AS
SELECT
  p.order_id,
  p.tanggal_pesanan,
  (p.tanggal_pesanan AT TIME ZONE 'Asia/Jakarta')::date                     AS tanggal,
  EXTRACT(ISODOW FROM p.tanggal_pesanan AT TIME ZONE 'Asia/Jakarta')::int   AS hari_ke,
  (ARRAY['Senin','Selasa','Rabu','Kamis','Jumat','Sabtu','Minggu'])
    [EXTRACT(ISODOW FROM p.tanggal_pesanan AT TIME ZONE 'Asia/Jakarta')::int] AS nama_hari,
  p.buyer_id,
  COALESCE(b.nama_buyer, '-')                                                AS nama_buyer,
  p.batch_id,
  COALESCE(bt.no_batch, '-')                                                 AS no_batch,
  p.metode_id,
  COALESCE(mp.nama_metode, 'Belum dipilih')                                  AS nama_metode,
  UPPER(COALESCE(p.status_payment, 'UNPAID'))                                AS status_payment,
  COALESCE(p.total_barang, 0)                                                AS total_barang,
  COALESCE(p.total_harga, 0)                                                 AS total_harga,
  p.notes,
  COALESCE(p.notes, '') LIKE '[DUMMY]%'                                      AS is_dummy,
  p.kode_pesanan
FROM pesanan p
LEFT JOIN buyer          b  ON b.buyer_id  = p.buyer_id
LEFT JOIN batch          bt ON bt.batch_id = p.batch_id
LEFT JOIN metode_payment mp ON mp.metode_id = p.metode_id
WHERE p.tanggal_pesanan IS NOT NULL;

-- 3b. Satu baris = satu barang di dalam pesanan, lengkap dengan band & member
CREATE VIEW v_penjualan_item AS
SELECT
  d.detail_id,
  v.order_id,
  v.tanggal_pesanan,
  v.tanggal,
  v.hari_ke,
  v.nama_hari,
  v.buyer_id,
  v.nama_buyer,
  v.no_batch,
  v.nama_metode,
  v.status_payment,
  v.is_dummy,
  d.product_id,
  COALESCE(pr.nama_barang, 'Produk #' || d.product_id)                       AS nama_barang,
  pr.band_id,
  COALESCE(bd.nama_band, 'Tanpa band')                                       AS nama_band,
  pr.member_id,
  COALESCE(m.nama_member,
           CASE WHEN pr.band_id IS NOT NULL THEN 'Grup / set' ELSE 'Lainnya' END) AS nama_member,
  d.jumlah_barang,
  d.harga_barang,
  d.jumlah_barang * d.harga_barang                                           AS subtotal,
  v.metode_id,
  v.kode_pesanan,
  v.batch_id,
  d.jenis_stok                                                               -- 'PO' / 'READY'
FROM v_penjualan v
JOIN detail_pesanan d  ON d.order_id    = v.order_id
LEFT JOIN produk    pr ON pr.product_id = d.product_id
LEFT JOIN band      bd ON bd.band_id    = pr.band_id
LEFT JOIN member    m  ON m.member_id   = pr.member_id;


-- -----------------------------------------------------------------------------
-- 4. FUNCTION LAPORAN
-- -----------------------------------------------------------------------------
-- Hapus versi lama (tanpa parameter band/member) bila ada
DROP FUNCTION IF EXISTS fn_laporan_ringkasan(DATE, DATE, TEXT, INT[]);
DROP FUNCTION IF EXISTS fn_laporan_harian(DATE, DATE, TEXT, INT[]);
DROP FUNCTION IF EXISTS fn_laporan_bulanan(DATE, DATE, TEXT, INT[]);
DROP FUNCTION IF EXISTS fn_laporan_per_hari(DATE, DATE, TEXT, INT[]);
DROP FUNCTION IF EXISTS fn_laporan_produk_terlaris(DATE, DATE, TEXT, INT[], INT);
DROP FUNCTION IF EXISTS fn_laporan_per_metode(DATE, DATE, TEXT, INT[]);
DROP FUNCTION IF EXISTS fn_laporan_detail(DATE, DATE, TEXT, INT[]);
DROP FUNCTION IF EXISTS fn_lolos_filter(DATE, INT, TEXT, DATE, DATE, TEXT, INT[]);
-- Versi dengan kolom lebih sedikit (tipe RETURNS TABLE berubah → harus di-DROP)
DROP FUNCTION IF EXISTS fn_laporan_bulanan(DATE, DATE, TEXT, INT[], INT, INT);
DROP FUNCTION IF EXISTS fn_laporan_per_metode(DATE, DATE, TEXT, INT[], INT, INT);
DROP FUNCTION IF EXISTS fn_laporan_per_member(DATE, DATE, TEXT, INT[], INT, INT);
-- Versi dengan filter batch & jenis stok (dibuat ulang di bawah)
DROP FUNCTION IF EXISTS fn_laporan_ringkasan(DATE, DATE, TEXT, INT[], INT, INT, INT, TEXT);
DROP FUNCTION IF EXISTS fn_laporan_harian(DATE, DATE, TEXT, INT[], INT, INT, INT, TEXT);
DROP FUNCTION IF EXISTS fn_laporan_bulanan(DATE, DATE, TEXT, INT[], INT, INT, INT, TEXT);
DROP FUNCTION IF EXISTS fn_laporan_mingguan(DATE, DATE, TEXT, INT[], INT, INT, INT, TEXT);
DROP FUNCTION IF EXISTS fn_laporan_per_hari(DATE, DATE, TEXT, INT[], INT, INT, INT, TEXT);
DROP FUNCTION IF EXISTS fn_laporan_per_metode(DATE, DATE, TEXT, INT[], INT, INT, INT, TEXT);
DROP FUNCTION IF EXISTS fn_laporan_per_member(DATE, DATE, TEXT, INT[], INT, INT, INT, TEXT);
DROP FUNCTION IF EXISTS fn_laporan_detail(DATE, DATE, TEXT, INT[], INT, INT, INT, TEXT);
DROP FUNCTION IF EXISTS fn_laporan_produk_terlaris(DATE, DATE, TEXT, INT[], INT, INT, INT, TEXT, INT);
DROP FUNCTION IF EXISTS fn_laporan_jenis_stok(DATE, DATE, TEXT, INT[], INT, INT, INT, TEXT);
DROP FUNCTION IF EXISTS fn_laporan_per_batch(DATE, DATE, TEXT, INT[], INT, INT, INT, TEXT);
DROP FUNCTION IF EXISTS fn_laporan_mingguan(DATE, DATE, TEXT, INT[], INT, INT);

-- Helper: apakah satu baris v_penjualan_item lolos semua filter?
DROP FUNCTION IF EXISTS fn_lolos_filter(DATE, INT, TEXT, INT, INT, DATE, DATE, TEXT, INT[], INT, INT);
DROP FUNCTION IF EXISTS fn_lolos_filter(DATE, INT, TEXT, INT, INT, INT, TEXT, DATE, DATE, TEXT, INT[], INT, INT, INT, TEXT);
CREATE FUNCTION fn_lolos_filter(
  v_tanggal DATE, v_hari INT, v_status TEXT, v_band INT, v_member INT, v_batch INT, v_jenis TEXT,
  p_dari DATE, p_sampai DATE, p_status TEXT, p_hari INT[], p_band_id INT, p_member_id INT,
  p_batch_id INT, p_jenis TEXT
) RETURNS BOOLEAN
LANGUAGE sql IMMUTABLE AS $$
  SELECT v_tanggal BETWEEN p_dari AND p_sampai
     AND (p_status IS NULL OR UPPER(p_status) = 'SEMUA' OR v_status = UPPER(p_status))
     AND (p_hari IS NULL OR cardinality(p_hari) = 0 OR v_hari = ANY (p_hari))
     AND (p_band_id IS NULL OR v_band = p_band_id)
     AND (p_member_id IS NULL
          OR (p_member_id = 0 AND v_member IS NULL)
          OR v_member = p_member_id)
     AND (p_batch_id IS NULL OR v_batch = p_batch_id)
     AND (p_jenis IS NULL OR UPPER(p_jenis) = 'SEMUA' OR v_jenis = UPPER(p_jenis));
$$;


-- 4a. Ringkasan angka utama
DROP FUNCTION IF EXISTS fn_laporan_ringkasan(DATE, DATE, TEXT, INT[], INT, INT);
CREATE FUNCTION fn_laporan_ringkasan(
  p_dari DATE, p_sampai DATE, p_status TEXT DEFAULT 'PAID', p_hari INT[] DEFAULT NULL,
  p_band_id INT DEFAULT NULL, p_member_id INT DEFAULT NULL,
  p_batch_id INT DEFAULT NULL, p_jenis TEXT DEFAULT NULL
) RETURNS TABLE (
  jumlah_pesanan    BIGINT,
  total_barang      BIGINT,
  total_pendapatan  NUMERIC,
  rata_rata_pesanan NUMERIC,
  jumlah_buyer      BIGINT,
  jumlah_hari_aktif BIGINT
)
LANGUAGE sql STABLE AS $$
  SELECT
    COUNT(DISTINCT i.order_id),
    COALESCE(SUM(i.jumlah_barang), 0),
    COALESCE(SUM(i.subtotal), 0),
    COALESCE(ROUND(SUM(i.subtotal) / NULLIF(COUNT(DISTINCT i.order_id), 0), 0), 0),
    COUNT(DISTINCT i.buyer_id),
    COUNT(DISTINCT i.tanggal)
  FROM v_penjualan_item i
  WHERE fn_lolos_filter(i.tanggal, i.hari_ke, i.status_payment, i.band_id, i.member_id, i.batch_id, i.jenis_stok,
                        p_dari, p_sampai, p_status, p_hari, p_band_id, p_member_id, p_batch_id, p_jenis);
$$;


-- 4b. Per tanggal — tanggal tanpa penjualan tetap muncul dengan nilai 0
DROP FUNCTION IF EXISTS fn_laporan_harian(DATE, DATE, TEXT, INT[], INT, INT);
CREATE FUNCTION fn_laporan_harian(
  p_dari DATE, p_sampai DATE, p_status TEXT DEFAULT 'PAID', p_hari INT[] DEFAULT NULL,
  p_band_id INT DEFAULT NULL, p_member_id INT DEFAULT NULL,
  p_batch_id INT DEFAULT NULL, p_jenis TEXT DEFAULT NULL
) RETURNS TABLE (
  tanggal          DATE,
  nama_hari        TEXT,
  jumlah_pesanan   BIGINT,
  total_barang     BIGINT,
  total_pendapatan NUMERIC
)
LANGUAGE sql STABLE AS $$
  WITH kalender AS (
    SELECT d::date AS tanggal
    FROM generate_series(p_dari, p_sampai, INTERVAL '1 day') AS d
    WHERE p_hari IS NULL OR cardinality(p_hari) = 0
       OR EXTRACT(ISODOW FROM d)::int = ANY (p_hari)
  ),
  jual AS (
    SELECT i.tanggal,
           COUNT(DISTINCT i.order_id) AS jumlah_pesanan,
           SUM(i.jumlah_barang)       AS total_barang,
           SUM(i.subtotal)            AS total_pendapatan
    FROM v_penjualan_item i
    WHERE fn_lolos_filter(i.tanggal, i.hari_ke, i.status_payment, i.band_id, i.member_id, i.batch_id, i.jenis_stok,
                          p_dari, p_sampai, p_status, p_hari, p_band_id, p_member_id, p_batch_id, p_jenis)
    GROUP BY i.tanggal
  )
  SELECT k.tanggal,
         (ARRAY['Senin','Selasa','Rabu','Kamis','Jumat','Sabtu','Minggu'])[EXTRACT(ISODOW FROM k.tanggal)::int],
         COALESCE(j.jumlah_pesanan, 0),
         COALESCE(j.total_barang, 0),
         COALESCE(j.total_pendapatan, 0)
  FROM kalender k
  LEFT JOIN jual j ON j.tanggal = k.tanggal
  ORDER BY k.tanggal;
$$;


-- 4c. Per bulan (Laporan 2a)
--     CTE kalender  : semua bulan dalam rentang, termasuk bulan tanpa penjualan
--     CTE jual      : agregasi per bulan; FILTER memisahkan uang PAID dan UNPAID
--     LAG() OVER w  : omzet bulan sebelumnya pada baris yang sama → pertumbuhan %
CREATE FUNCTION fn_laporan_bulanan(
  p_dari DATE, p_sampai DATE, p_status TEXT DEFAULT 'PAID', p_hari INT[] DEFAULT NULL,
  p_band_id INT DEFAULT NULL, p_member_id INT DEFAULT NULL,
  p_batch_id INT DEFAULT NULL, p_jenis TEXT DEFAULT NULL
) RETURNS TABLE (
  bulan              DATE,
  nama_bulan         TEXT,
  jumlah_pesanan     BIGINT,
  total_barang       BIGINT,
  total_pendapatan   NUMERIC,
  sudah_dibayar      NUMERIC,
  belum_dibayar      NUMERIC,
  buyer_unik         BIGINT,
  rata_rata_pesanan  NUMERIC,
  pertumbuhan_persen NUMERIC
)
LANGUAGE sql STABLE AS $$
  WITH kalender AS (
    SELECT d::date AS bulan
    FROM generate_series(date_trunc('month', p_dari), date_trunc('month', p_sampai), INTERVAL '1 month') AS d
  ),
  jual AS (
    SELECT date_trunc('month', i.tanggal)::date                          AS bulan,
           COUNT(DISTINCT i.order_id)                                    AS jumlah_pesanan,
           SUM(i.jumlah_barang)                                          AS total_barang,
           SUM(i.subtotal)                                               AS total_pendapatan,
           COALESCE(SUM(i.subtotal) FILTER (WHERE i.status_payment = 'PAID'), 0) AS sudah_dibayar,
           COUNT(DISTINCT i.buyer_id)                                    AS buyer_unik
    FROM v_penjualan_item i
    WHERE fn_lolos_filter(i.tanggal, i.hari_ke, i.status_payment, i.band_id, i.member_id, i.batch_id, i.jenis_stok,
                          p_dari, p_sampai, p_status, p_hari, p_band_id, p_member_id, p_batch_id, p_jenis)
    GROUP BY 1
  ),
  gabung AS (
    SELECT k.bulan,
           COALESCE(j.jumlah_pesanan, 0)   AS jumlah_pesanan,
           COALESCE(j.total_barang, 0)     AS total_barang,
           COALESCE(j.total_pendapatan, 0) AS total_pendapatan,
           COALESCE(j.sudah_dibayar, 0)    AS sudah_dibayar,
           COALESCE(j.buyer_unik, 0)       AS buyer_unik
    FROM kalender k
    LEFT JOIN jual j ON j.bulan = k.bulan
  )
  SELECT g.bulan,
         (ARRAY['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus',
                'September','Oktober','November','Desember'])[EXTRACT(MONTH FROM g.bulan)::int]
           || ' ' || EXTRACT(YEAR FROM g.bulan)::int,
         g.jumlah_pesanan,
         g.total_barang,
         g.total_pendapatan,
         g.sudah_dibayar,
         g.total_pendapatan - g.sudah_dibayar,
         g.buyer_unik,
         COALESCE(ROUND(g.total_pendapatan / NULLIF(g.jumlah_pesanan, 0)), 0),
         ROUND(100.0 * (g.total_pendapatan - LAG(g.total_pendapatan) OVER w)
               / NULLIF(LAG(g.total_pendapatan) OVER w, 0), 1)
  FROM gabung g
  WINDOW w AS (ORDER BY g.bulan)
  ORDER BY g.bulan;
$$;


-- 4c-2. Per minggu (Laporan 2b) — minggu dimulai hari Senin (date_trunc 'week')
--     generate_series membuat semua minggu dalam rentang agar minggu tanpa
--     penjualan tetap muncul (bernilai 0). Subquery skalar batch_berjalan
--     mencari batch yang masa PO-nya beririsan dengan minggu tersebut.
DROP FUNCTION IF EXISTS fn_laporan_mingguan(DATE, DATE, TEXT, INT[], INT, INT);
CREATE FUNCTION fn_laporan_mingguan(
  p_dari DATE, p_sampai DATE, p_status TEXT DEFAULT 'PAID', p_hari INT[] DEFAULT NULL,
  p_band_id INT DEFAULT NULL, p_member_id INT DEFAULT NULL,
  p_batch_id INT DEFAULT NULL, p_jenis TEXT DEFAULT NULL
) RETURNS TABLE (
  awal_minggu        DATE,
  akhir_minggu       DATE,
  minggu_ke          INT,
  jumlah_pesanan     BIGINT,
  total_barang       BIGINT,
  total_pendapatan   NUMERIC,
  sudah_dibayar      NUMERIC,
  belum_dibayar      NUMERIC,
  buyer_unik         BIGINT,
  rata_rata_pesanan  NUMERIC,
  pertumbuhan_persen NUMERIC,
  batch_berjalan     TEXT
)
LANGUAGE sql STABLE AS $$
  WITH minggu AS (
    SELECT d::date AS awal_minggu
    FROM generate_series(date_trunc('week', p_dari), date_trunc('week', p_sampai), INTERVAL '1 week') AS d
  ),
  jual AS (
    SELECT date_trunc('week', i.tanggal)::date                           AS awal_minggu,
           COUNT(DISTINCT i.order_id)                                    AS jumlah_pesanan,
           SUM(i.jumlah_barang)                                          AS total_barang,
           SUM(i.subtotal)                                               AS total_pendapatan,
           COALESCE(SUM(i.subtotal) FILTER (WHERE i.status_payment = 'PAID'), 0) AS sudah_dibayar,
           COUNT(DISTINCT i.buyer_id)                                    AS buyer_unik
    FROM v_penjualan_item i
    WHERE fn_lolos_filter(i.tanggal, i.hari_ke, i.status_payment, i.band_id, i.member_id, i.batch_id, i.jenis_stok,
                          p_dari, p_sampai, p_status, p_hari, p_band_id, p_member_id, p_batch_id, p_jenis)
    GROUP BY 1
  ),
  gabung AS (
    SELECT m.awal_minggu,
           COALESCE(j.jumlah_pesanan, 0)   AS jumlah_pesanan,
           COALESCE(j.total_barang, 0)     AS total_barang,
           COALESCE(j.total_pendapatan, 0) AS total_pendapatan,
           COALESCE(j.sudah_dibayar, 0)    AS sudah_dibayar,
           COALESCE(j.buyer_unik, 0)       AS buyer_unik
    FROM minggu m
    LEFT JOIN jual j ON j.awal_minggu = m.awal_minggu
  )
  SELECT g.awal_minggu,
         g.awal_minggu + 6,
         EXTRACT(WEEK FROM g.awal_minggu)::int,
         g.jumlah_pesanan,
         g.total_barang,
         g.total_pendapatan,
         g.sudah_dibayar,
         g.total_pendapatan - g.sudah_dibayar,
         g.buyer_unik,
         COALESCE(ROUND(g.total_pendapatan / NULLIF(g.jumlah_pesanan, 0)), 0),
         ROUND(100.0 * (g.total_pendapatan - LAG(g.total_pendapatan) OVER w)
               / NULLIF(LAG(g.total_pendapatan) OVER w, 0), 1),
         (SELECT b.no_batch::text
          FROM batch b
          WHERE b.tanggal_batch <= g.awal_minggu + 6
            AND (b.deadline_po IS NULL
                 OR (b.deadline_po AT TIME ZONE 'Asia/Jakarta')::date >= g.awal_minggu)
          ORDER BY b.batch_id DESC
          LIMIT 1)
  FROM gabung g
  WINDOW w AS (ORDER BY g.awal_minggu)
  ORDER BY g.awal_minggu;
$$;


-- 4d. Per hari dalam minggu (Senin..Minggu)
DROP FUNCTION IF EXISTS fn_laporan_per_hari(DATE, DATE, TEXT, INT[], INT, INT);
CREATE FUNCTION fn_laporan_per_hari(
  p_dari DATE, p_sampai DATE, p_status TEXT DEFAULT 'PAID', p_hari INT[] DEFAULT NULL,
  p_band_id INT DEFAULT NULL, p_member_id INT DEFAULT NULL,
  p_batch_id INT DEFAULT NULL, p_jenis TEXT DEFAULT NULL
) RETURNS TABLE (
  hari_ke          INT,
  nama_hari        TEXT,
  jumlah_pesanan   BIGINT,
  total_pendapatan NUMERIC
)
LANGUAGE sql STABLE AS $$
  SELECT h.hari_ke,
         (ARRAY['Senin','Selasa','Rabu','Kamis','Jumat','Sabtu','Minggu'])[h.hari_ke],
         COUNT(DISTINCT i.order_id),
         COALESCE(SUM(i.subtotal), 0)
  FROM generate_series(1, 7) AS h(hari_ke)
  LEFT JOIN v_penjualan_item i
         ON i.hari_ke = h.hari_ke
        AND fn_lolos_filter(i.tanggal, i.hari_ke, i.status_payment, i.band_id, i.member_id, i.batch_id, i.jenis_stok,
                            p_dari, p_sampai, p_status, p_hari, p_band_id, p_member_id, p_batch_id, p_jenis)
  WHERE p_hari IS NULL OR cardinality(p_hari) = 0 OR h.hari_ke = ANY (p_hari)
  GROUP BY h.hari_ke
  ORDER BY h.hari_ke;
$$;


-- 4e. Produk terlaris (berdasarkan jumlah barang terjual)
DROP FUNCTION IF EXISTS fn_laporan_produk_terlaris(DATE, DATE, TEXT, INT[], INT, INT, INT);
CREATE FUNCTION fn_laporan_produk_terlaris(
  p_dari DATE, p_sampai DATE, p_status TEXT DEFAULT 'PAID', p_hari INT[] DEFAULT NULL,
  p_band_id INT DEFAULT NULL, p_member_id INT DEFAULT NULL,
  p_batch_id INT DEFAULT NULL, p_jenis TEXT DEFAULT NULL, p_limit INT DEFAULT 10
) RETURNS TABLE (
  product_id       INT,
  nama_barang      TEXT,
  jumlah_terjual   BIGINT,
  jumlah_pesanan   BIGINT,
  total_pendapatan NUMERIC
)
LANGUAGE sql STABLE AS $$
  SELECT i.product_id,
         i.nama_barang::text,
         SUM(i.jumlah_barang),
         COUNT(DISTINCT i.order_id),
         SUM(i.subtotal)
  FROM v_penjualan_item i
  WHERE fn_lolos_filter(i.tanggal, i.hari_ke, i.status_payment, i.band_id, i.member_id, i.batch_id, i.jenis_stok,
                        p_dari, p_sampai, p_status, p_hari, p_band_id, p_member_id, p_batch_id, p_jenis)
  GROUP BY i.product_id, i.nama_barang
  ORDER BY 3 DESC, 5 DESC
  LIMIT p_limit;
$$;


-- 4f. Per metode pembayaran (Laporan 7)
--     Dimulai dari tabel metode_payment (LEFT JOIN) agar metode yang belum
--     pernah dipakai tetap tampil dengan angka 0. Pesanan tanpa metode
--     (biasanya UNPAID) ditampilkan sebagai "Belum dipilih".
--     Subquery skalar total_pesanan dipakai sebagai pembagi persentase.
CREATE FUNCTION fn_laporan_per_metode(
  p_dari DATE, p_sampai DATE, p_status TEXT DEFAULT 'PAID', p_hari INT[] DEFAULT NULL,
  p_band_id INT DEFAULT NULL, p_member_id INT DEFAULT NULL,
  p_batch_id INT DEFAULT NULL, p_jenis TEXT DEFAULT NULL
) RETURNS TABLE (
  nama_metode      TEXT,
  jumlah_pesanan   BIGINT,
  total_pendapatan NUMERIC,
  persen_pesanan   NUMERIC
)
LANGUAGE sql STABLE AS $$
  WITH jual AS (
    SELECT i.order_id, i.metode_id, i.subtotal
    FROM v_penjualan_item i
    WHERE fn_lolos_filter(i.tanggal, i.hari_ke, i.status_payment, i.band_id, i.member_id, i.batch_id, i.jenis_stok,
                          p_dari, p_sampai, p_status, p_hari, p_band_id, p_member_id, p_batch_id, p_jenis)
  ),
  per_metode AS (
    SELECT metode_id, COUNT(DISTINCT order_id) AS jumlah_pesanan, SUM(subtotal) AS total_pendapatan
    FROM jual
    GROUP BY metode_id
  ),
  semua AS (
    SELECT m.nama_metode::text            AS nama_metode,
           COALESCE(p.jumlah_pesanan, 0)  AS jumlah_pesanan,
           COALESCE(p.total_pendapatan, 0) AS total_pendapatan
    FROM metode_payment m
    LEFT JOIN per_metode p ON p.metode_id = m.metode_id
    UNION ALL
    SELECT 'Belum dipilih', p.jumlah_pesanan, p.total_pendapatan
    FROM per_metode p
    WHERE p.metode_id IS NULL
  )
  SELECT s.nama_metode,
         s.jumlah_pesanan,
         s.total_pendapatan,
         COALESCE(ROUND(100.0 * s.jumlah_pesanan
                        / NULLIF((SELECT COUNT(DISTINCT order_id) FROM jual), 0), 1), 0)
  FROM semua s
  ORDER BY s.total_pendapatan DESC, s.jumlah_pesanan DESC, s.nama_metode;
$$;


-- 4g. Per idol: band & member (Laporan 3)
--     Dimulai dari daftar member (LEFT JOIN ke penjualan) agar member yang
--     belum laku tetap tampil dengan angka 0. Filter periode/status diterapkan
--     di CTE jual — BUKAN di WHERE query luar — supaya member tidak hilang.
--     Barang set grup (tanpa member) tampil sebagai baris "Grup / set" per band.
--     RANK()   : peringkat berdasarkan jumlah kartu (nilai sama → peringkat sama)
--     Subquery skalar   : total omzet seluruh hasil sebagai pembagi kontribusi %
--     Subquery berkorelasi: produk terlaris milik idol tersebut
CREATE FUNCTION fn_laporan_per_member(
  p_dari DATE, p_sampai DATE, p_status TEXT DEFAULT 'PAID', p_hari INT[] DEFAULT NULL,
  p_band_id INT DEFAULT NULL, p_member_id INT DEFAULT NULL,
  p_batch_id INT DEFAULT NULL, p_jenis TEXT DEFAULT NULL
) RETURNS TABLE (
  peringkat         BIGINT,
  band_id           INT,
  nama_band         TEXT,
  member_id         INT,
  nama_member       TEXT,
  jumlah_varian     BIGINT,
  jumlah_terjual    BIGINT,
  terjual_lunas     BIGINT,
  jumlah_pesanan    BIGINT,
  total_pendapatan  NUMERIC,
  pendapatan_lunas  NUMERIC,
  buyer_unik        BIGINT,
  kontribusi_persen NUMERIC,
  produk_terlaris   TEXT
)
LANGUAGE sql STABLE AS $$
  WITH jual AS (
    SELECT i.*
    FROM v_penjualan_item i
    WHERE fn_lolos_filter(i.tanggal, i.hari_ke, i.status_payment, i.band_id, i.member_id, i.batch_id, i.jenis_stok,
                          p_dari, p_sampai, p_status, p_hari, p_band_id, p_member_id, p_batch_id, p_jenis)
  ),
  idol AS (
    -- member sungguhan
    SELECT m.band_id, b.nama_band::text AS nama_band, m.member_id, m.nama_member::text AS nama_member
    FROM member m
    JOIN band b ON b.band_id = m.band_id
    WHERE (p_band_id IS NULL OR m.band_id = p_band_id)
      AND (p_member_id IS NULL OR m.member_id = p_member_id)
    UNION ALL
    -- barang set grup per band (bila band itu punya produk tanpa member)
    SELECT b.band_id, b.nama_band::text, NULL::int, 'Grup / set'
    FROM band b
    WHERE (p_band_id IS NULL OR b.band_id = p_band_id)
      AND (p_member_id IS NULL OR p_member_id = 0)
      AND EXISTS (SELECT 1 FROM produk p WHERE p.band_id = b.band_id AND p.member_id IS NULL)
    UNION ALL
    -- produk yang belum terhubung ke band mana pun
    SELECT NULL::int, 'Tanpa band', NULL::int, 'Lainnya'
    WHERE p_band_id IS NULL AND (p_member_id IS NULL OR p_member_id = 0)
      AND EXISTS (SELECT 1 FROM jual j WHERE j.band_id IS NULL)
  )
  SELECT
    RANK() OVER (ORDER BY COALESCE(SUM(j.jumlah_barang), 0) DESC),
    d.band_id, d.nama_band, d.member_id, d.nama_member,
    (SELECT COUNT(*) FROM produk p
      WHERE p.band_id IS NOT DISTINCT FROM d.band_id
        AND p.member_id IS NOT DISTINCT FROM d.member_id),
    COALESCE(SUM(j.jumlah_barang), 0),
    COALESCE(SUM(j.jumlah_barang) FILTER (WHERE j.status_payment = 'PAID'), 0),
    COUNT(DISTINCT j.order_id),
    COALESCE(SUM(j.subtotal), 0),
    COALESCE(SUM(j.subtotal) FILTER (WHERE j.status_payment = 'PAID'), 0),
    COUNT(DISTINCT j.buyer_id),
    COALESCE(ROUND(100.0 * SUM(j.subtotal) / NULLIF((SELECT SUM(subtotal) FROM jual), 0), 1), 0),
    (SELECT j2.nama_barang::text
     FROM jual j2
     WHERE j2.band_id IS NOT DISTINCT FROM d.band_id
       AND j2.member_id IS NOT DISTINCT FROM d.member_id
     GROUP BY j2.product_id, j2.nama_barang
     ORDER BY SUM(j2.jumlah_barang) DESC, j2.nama_barang
     LIMIT 1)
  FROM idol d
  LEFT JOIN jual j
         ON j.band_id IS NOT DISTINCT FROM d.band_id
        AND j.member_id IS NOT DISTINCT FROM d.member_id
  GROUP BY d.band_id, d.nama_band, d.member_id, d.nama_member
  ORDER BY 1, 10 DESC, d.nama_band, d.nama_member;
$$;


-- 4h. Detail pesanan (untuk tabel & ekspor Excel)
--     Kolom produk & total hanya berisi barang yang lolos filter band/member.
DROP FUNCTION IF EXISTS fn_laporan_detail(DATE, DATE, TEXT, INT[], INT, INT);
CREATE FUNCTION fn_laporan_detail(
  p_dari DATE, p_sampai DATE, p_status TEXT DEFAULT 'PAID', p_hari INT[] DEFAULT NULL,
  p_band_id INT DEFAULT NULL, p_member_id INT DEFAULT NULL,
  p_batch_id INT DEFAULT NULL, p_jenis TEXT DEFAULT NULL
) RETURNS TABLE (
  order_id       INT,
  tanggal        DATE,
  nama_hari      TEXT,
  nama_buyer     TEXT,
  no_batch       TEXT,
  daftar_produk  TEXT,
  total_barang   BIGINT,
  total_harga    NUMERIC,
  nama_metode    TEXT,
  status_payment TEXT,
  is_dummy       BOOLEAN,
  kode_pesanan   TEXT,
  batch_id       INT,
  barang_po      BIGINT,
  barang_ready   BIGINT
)
LANGUAGE sql STABLE AS $$
  SELECT i.order_id, i.tanggal, i.nama_hari, i.nama_buyer::text, i.no_batch::text,
         string_agg(i.nama_barang || ' x' || i.jumlah_barang, ', ' ORDER BY i.detail_id),
         SUM(i.jumlah_barang),
         SUM(i.subtotal),
         i.nama_metode::text, i.status_payment::text, i.is_dummy, i.kode_pesanan::text,
         i.batch_id,
         COALESCE(SUM(i.jumlah_barang) FILTER (WHERE i.jenis_stok = 'PO'), 0),
         COALESCE(SUM(i.jumlah_barang) FILTER (WHERE i.jenis_stok = 'READY'), 0)
  FROM v_penjualan_item i
  WHERE fn_lolos_filter(i.tanggal, i.hari_ke, i.status_payment, i.band_id, i.member_id, i.batch_id, i.jenis_stok,
                        p_dari, p_sampai, p_status, p_hari, p_band_id, p_member_id, p_batch_id, p_jenis)
  GROUP BY i.order_id, i.tanggal_pesanan, i.tanggal, i.nama_hari, i.nama_buyer, i.no_batch,
           i.nama_metode, i.status_payment, i.is_dummy, i.kode_pesanan, i.batch_id
  ORDER BY i.tanggal_pesanan DESC, i.order_id DESC;
$$;


-- 4i. Pre-Order vs Ready Stock
--     Jenis diambil dari detail_pesanan.jenis_stok (jenis saat barang dibeli).
--     CTE jenis (VALUES) menjaga kedua baris tetap muncul walau nilainya 0.
CREATE FUNCTION fn_laporan_jenis_stok(
  p_dari DATE, p_sampai DATE, p_status TEXT DEFAULT 'PAID', p_hari INT[] DEFAULT NULL,
  p_band_id INT DEFAULT NULL, p_member_id INT DEFAULT NULL,
  p_batch_id INT DEFAULT NULL, p_jenis TEXT DEFAULT NULL
) RETURNS TABLE (
  jenis_stok        TEXT,
  label             TEXT,
  jumlah_pesanan    BIGINT,
  total_barang      BIGINT,
  total_pendapatan  NUMERIC,
  sudah_dibayar     NUMERIC,
  persen_barang     NUMERIC,
  persen_pendapatan NUMERIC
)
LANGUAGE sql STABLE AS $$
  WITH jenis(kode, label, urut) AS (
    VALUES ('PO', 'Pre-Order', 1), ('READY', 'Ready Stock', 2)
  ),
  jual AS (
    SELECT i.*
    FROM v_penjualan_item i
    WHERE fn_lolos_filter(i.tanggal, i.hari_ke, i.status_payment, i.band_id, i.member_id, i.batch_id, i.jenis_stok,
                          p_dari, p_sampai, p_status, p_hari, p_band_id, p_member_id, p_batch_id, p_jenis)
  ),
  total AS (
    SELECT SUM(jumlah_barang) AS barang, SUM(subtotal) AS pendapatan FROM jual
  )
  SELECT k.kode,
         k.label,
         COUNT(DISTINCT j.order_id),
         COALESCE(SUM(j.jumlah_barang), 0),
         COALESCE(SUM(j.subtotal), 0),
         COALESCE(SUM(j.subtotal) FILTER (WHERE j.status_payment = 'PAID'), 0),
         COALESCE(ROUND(100.0 * SUM(j.jumlah_barang) / NULLIF((SELECT barang FROM total), 0), 1), 0),
         COALESCE(ROUND(100.0 * SUM(j.subtotal) / NULLIF((SELECT pendapatan FROM total), 0), 1), 0)
  FROM jenis k
  LEFT JOIN jual j ON j.jenis_stok = k.kode
  GROUP BY k.kode, k.label, k.urut
  ORDER BY k.urut;
$$;


-- 4j. Penjualan per batch
--     Satu baris per batch yang punya penjualan sesuai filter. Batch → region &
--     status pengiriman lewat JOIN; FILTER memisahkan Pre-Order/Ready Stock dan
--     uang yang sudah/belum dibayar dalam satu kali baca. Karena batch_id adalah
--     PRIMARY KEY, kolom batch lain boleh dipilih tanpa ikut GROUP BY.
CREATE FUNCTION fn_laporan_per_batch(
  p_dari DATE, p_sampai DATE, p_status TEXT DEFAULT 'PAID', p_hari INT[] DEFAULT NULL,
  p_band_id INT DEFAULT NULL, p_member_id INT DEFAULT NULL,
  p_batch_id INT DEFAULT NULL, p_jenis TEXT DEFAULT NULL
) RETURNS TABLE (
  batch_id          INT,
  no_batch          TEXT,
  nama_region       TEXT,
  status_pengiriman TEXT,
  is_active         BOOLEAN,
  mulai_po          DATE,
  tutup_po          DATE,
  pesanan_pertama   DATE,
  pesanan_terakhir  DATE,
  jumlah_pesanan    BIGINT,
  buyer_unik        BIGINT,
  total_barang      BIGINT,
  barang_po         BIGINT,
  barang_ready      BIGINT,
  total_pendapatan  NUMERIC,
  pendapatan_po     NUMERIC,
  pendapatan_ready  NUMERIC,
  sudah_dibayar     NUMERIC,
  belum_dibayar     NUMERIC,
  kontribusi_persen NUMERIC
)
LANGUAGE sql STABLE AS $$
  WITH jual AS (
    SELECT i.*
    FROM v_penjualan_item i
    WHERE fn_lolos_filter(i.tanggal, i.hari_ke, i.status_payment, i.band_id, i.member_id, i.batch_id, i.jenis_stok,
                          p_dari, p_sampai, p_status, p_hari, p_band_id, p_member_id, p_batch_id, p_jenis)
  )
  SELECT
    b.batch_id,
    b.no_batch::text,
    COALESCE(r.nama_region, '-')::text,
    COALESCE(s.nama_status, '-')::text,
    b.is_active,
    b.tanggal_batch,
    (b.deadline_po AT TIME ZONE 'Asia/Jakarta')::date,
    MIN(j.tanggal),
    MAX(j.tanggal),
    COUNT(DISTINCT j.order_id),
    COUNT(DISTINCT j.buyer_id),
    SUM(j.jumlah_barang),
    COALESCE(SUM(j.jumlah_barang) FILTER (WHERE j.jenis_stok = 'PO'), 0),
    COALESCE(SUM(j.jumlah_barang) FILTER (WHERE j.jenis_stok = 'READY'), 0),
    SUM(j.subtotal),
    COALESCE(SUM(j.subtotal) FILTER (WHERE j.jenis_stok = 'PO'), 0),
    COALESCE(SUM(j.subtotal) FILTER (WHERE j.jenis_stok = 'READY'), 0),
    COALESCE(SUM(j.subtotal) FILTER (WHERE j.status_payment = 'PAID'), 0),
    COALESCE(SUM(j.subtotal) FILTER (WHERE j.status_payment <> 'PAID'), 0),
    ROUND(100.0 * SUM(j.subtotal) / NULLIF((SELECT SUM(subtotal) FROM jual), 0), 1)
  FROM batch b
  JOIN jual j                 ON j.batch_id  = b.batch_id
  LEFT JOIN region        r   ON r.region_id = b.region_id
  LEFT JOIN status_barang s   ON s.status_id = b.status_id
  GROUP BY b.batch_id, r.nama_region, s.nama_status
  ORDER BY b.tanggal_batch DESC NULLS LAST, b.batch_id DESC;
$$;


-- =============================================================================
-- CONTOH PEMAKAIAN (bisa dicoba di Supabase SQL Editor)
-- =============================================================================
-- Ringkasan November 2026, hanya pesanan PAID:
--   SELECT * FROM fn_laporan_ringkasan('2026-11-01', '2026-11-30', 'PAID');
--
-- Grafik harian Okt–Des 2026, hanya Sabtu & Minggu, semua status:
--   SELECT * FROM fn_laporan_harian('2026-10-01', '2026-12-31', 'SEMUA', ARRAY[6,7]);
--
-- Penjualan band CYE per member sepanjang 2026:
--   SELECT * FROM fn_laporan_per_member('2026-01-01', '2026-12-31', 'PAID',
--          NULL, (SELECT band_id FROM band WHERE nama_band = 'CYE'));
--
-- Penjualan per bulan khusus member MINWOOK:
--   SELECT * FROM fn_laporan_bulanan('2026-01-01', '2026-12-31', 'PAID', NULL, NULL,
--          (SELECT member_id FROM member WHERE nama_member = 'MINWOOK'));
--
-- Hanya barang grup/set (tanpa member), 5 produk terlaris:
--   SELECT * FROM fn_laporan_produk_terlaris('2026-01-01', '2026-12-31', 'PAID',
--          p_member_id => 0, p_limit => 5);;
--
-- Pre-Order vs Ready Stock sepanjang 2026, semua status:
--   SELECT * FROM fn_laporan_jenis_stok('2026-01-01', '2026-12-31', 'SEMUA');
--
-- Penjualan per batch 2026, hanya barang Ready Stock:
--   SELECT * FROM fn_laporan_per_batch('2026-01-01', '2026-12-31', 'SEMUA', p_jenis => 'READY');
--
-- Seluruh laporan untuk satu batch saja (mis. batch_id 4):
--   SELECT * FROM fn_laporan_ringkasan('2026-01-01', '2026-12-31', 'SEMUA', p_batch_id => 4);
