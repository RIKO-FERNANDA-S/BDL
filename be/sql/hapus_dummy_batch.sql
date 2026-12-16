-- =============================================================================
-- HAPUS BATCH UJI (dummy_batch_2026.sql)
-- =============================================================================
-- Menghapus batch "… 2026 (uji)" yang sudah tidak dipakai pesanan mana pun.
-- Jalankan SETELAH pesanan dummy dihapus (hapus_dummy_laporan_penjualan.sql),
-- karena batch yang masih dipakai pesanan tidak boleh dihapus (foreign key).
-- =============================================================================

DELETE FROM batch b
WHERE b.no_batch LIKE 'Batch % 2026 (uji)'
  AND NOT EXISTS (SELECT 1 FROM pesanan p WHERE p.batch_id = b.batch_id);
