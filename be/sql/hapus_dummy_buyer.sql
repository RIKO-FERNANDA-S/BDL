-- =============================================================================
-- HAPUS DATA DUMMY BUYER
-- =============================================================================
-- Menghapus buyer contoh dari dummy_buyer.sql yang TIDAK punya pesanan.
-- Dicocokkan lewat no_hp '0812-0000-00xx' / '0813-0000-00xx' DAN email '@example.com' — buyer
-- lama tim yang kebetulan juga memakai '@example.com' tidak ikut terhapus.
-- Buyer dummy yang sudah dipakai pesanan tetap disimpan agar relasi
-- pesanan.buyer_id tidak rusak — hapus pesanannya dulu (mis. dengan
-- hapus_dummy_laporan_penjualan.sql), lalu jalankan file ini lagi.
-- =============================================================================

DELETE FROM buyer b
WHERE b.email LIKE '%@example.com'
  AND b.no_hp LIKE '081_-0000-00%'
  AND NOT EXISTS (SELECT 1 FROM pesanan p WHERE p.buyer_id = b.buyer_id);
