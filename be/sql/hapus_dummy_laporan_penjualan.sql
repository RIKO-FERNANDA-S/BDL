-- =============================================================================
-- HAPUS DATA DUMMY LAPORAN PENJUALAN
-- =============================================================================
-- Menghapus semua pesanan yang notes-nya diawali '[DUMMY]' beserta detailnya.
-- Data asli, kolom tanggal_pesanan, VIEW, dan FUNCTION laporan tidak disentuh.
-- =============================================================================

BEGIN;

DELETE FROM detail_pesanan
WHERE order_id IN (SELECT order_id FROM pesanan WHERE notes LIKE '[DUMMY]%');

DELETE FROM pesanan WHERE notes LIKE '[DUMMY]%';

COMMIT;
