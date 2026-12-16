-- =============================================================================
-- DATA DUMMY: STOK AWAL PRODUK
-- =============================================================================
-- Mengisi produk.stok_awal yang masih 0 (belum diatur) dengan angka contoh,
-- supaya Laporan Stok menampilkan campuran status HABIS / MENIPIS / AMAN:
--   * produk yang sudah dipesan : stok = jumlah dipesan + 0..11 (dari product_id)
--   * produk yang belum dipesan : stok 10..20
-- Angka ini BUKAN kuota sebenarnya. Admin sebaiknya mengisi stok asli lewat menu
-- Produk. Produk yang stok_awal-nya sudah diisi (> 0) tidak diubah.
-- =============================================================================

UPDATE produk p
SET stok_awal = s.dipesan
              + CASE WHEN s.dipesan = 0 THEN 10 + (p.product_id * 7) % 11
                     ELSE (p.product_id * 7) % 12 END
FROM (
  SELECT pr.product_id,
         COALESCE((SELECT SUM(d.jumlah_barang) FROM detail_pesanan d
                   WHERE d.product_id = pr.product_id), 0) AS dipesan
  FROM produk pr
) s
WHERE s.product_id = p.product_id
  AND p.stok_awal = 0;
