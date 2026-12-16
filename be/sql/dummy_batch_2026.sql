-- =============================================================================
-- DATA DUMMY: BATCH JANUARI–SEPTEMBER 2026 + PERBAIKAN BATCH PESANAN DUMMY
-- =============================================================================
-- Masalah: skrip dummy lama memasukkan semua pesanan dummy (bertanggal
-- Januari–Desember 2026) ke batch yang sedang aktif (Batch 04, PO 1–20 Des).
-- Akibatnya Rekap Batch tidak masuk akal.
--
-- Perbaikan:
--   1. Membuat 9 batch uji bulanan "Batch Jan 2026 (uji)" … "Batch Sep 2026 (uji)"
--      karena belum ada batch sungguhan di bulan-bulan tersebut. Masa PO =
--      tanggal 1 s/d akhir bulan, status DONE RILIS TAX (sudah selesai).
--   2. Memindahkan HANYA pesanan dummy (notes '[DUMMY]…') ke batch yang masa
--      PO-nya mencakup tanggal pesanan (fn_batch_untuk_tanggal). Pesanan asli
--      tidak diubah.
--
-- Batch uji dihapus dengan hapus_dummy_batch.sql (setelah pesanan dummy dihapus).
-- Prasyarat: skema_laporan_admin.sql. Aman dijalankan berulang.
-- =============================================================================

-- 1. Batch uji per bulan (region bergantian KR → CH → JP)
INSERT INTO batch (no_batch, tanggal_batch, deadline_po, resi, is_active, region_id, status_id)
SELECT
  'Batch ' || (ARRAY['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep'])[g.bulan] || ' 2026 (uji)',
  make_date(2026, g.bulan, 1),
  make_timestamptz(2026, g.bulan, 1, 23, 59, 59, 'Asia/Jakarta')
    + INTERVAL '1 month' - INTERVAL '1 day',
  r.kode_region || '-UJI' || LPAD(g.bulan::text, 2, '0'),
  FALSE,
  r.region_id,
  (SELECT status_id FROM status_barang WHERE nama_status = 'DONE RILIS TAX')
FROM generate_series(1, 9) AS g(bulan)
JOIN region r ON r.region_id = ((g.bulan - 1) % 3) + 1
WHERE NOT EXISTS (
  SELECT 1 FROM batch b
  WHERE b.no_batch = 'Batch ' || (ARRAY['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep'])[g.bulan] || ' 2026 (uji)'
);

-- 2. Pesanan dummy → batch yang sesuai tanggalnya
UPDATE pesanan p
SET batch_id = fn_batch_untuk_tanggal((p.tanggal_pesanan AT TIME ZONE 'Asia/Jakarta')::date)
WHERE p.notes LIKE '[DUMMY]%'
  AND p.tanggal_pesanan IS NOT NULL
  AND p.batch_id IS DISTINCT FROM fn_batch_untuk_tanggal((p.tanggal_pesanan AT TIME ZONE 'Asia/Jakarta')::date);

-- Cek hasil:
-- SELECT b.no_batch, b.tanggal_batch, (b.deadline_po AT TIME ZONE 'Asia/Jakarta')::date AS tutup_po,
--        COUNT(p.order_id) AS pesanan,
--        MIN((p.tanggal_pesanan AT TIME ZONE 'Asia/Jakarta')::date) AS pesanan_pertama,
--        MAX((p.tanggal_pesanan AT TIME ZONE 'Asia/Jakarta')::date) AS pesanan_terakhir
-- FROM batch b LEFT JOIN pesanan p ON p.batch_id = b.batch_id
-- GROUP BY b.batch_id ORDER BY b.tanggal_batch;
