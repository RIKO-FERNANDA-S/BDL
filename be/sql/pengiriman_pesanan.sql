-- ─────────────────────────────────────────────────────────────────────────────
-- Data pengiriman & skema bayar pesanan di kolom sendiri (normalisasi)
--
-- Sebelumnya checkout website menggabungkan semuanya ke satu teks di pesanan.notes:
--   "Kode: GCZ-XXXX | HP: 08xx | Alamat: … | Skema: DP 50% | Ongkir: 10000 | Catatan: …"
-- Satu kolom berisi banyak nilai melanggar bentuk normal pertama (1NF) dan membuat
-- data sulit dicari, dihitung, atau divalidasi. File ini memecahnya menjadi:
--   no_hp_kirim  : nomor HP yang bisa dihubungi untuk pesanan ini
--   alamat_kirim : alamat pengiriman pesanan ini
--   ongkir       : ongkos kirim (rupiah, ≥ 0), di luar total_harga barang
--   skema_bayar  : 'DP50' (DP 50%) atau 'LUNAS' (bayar penuh)
--   notes        : sekarang hanya catatan bebas dari pembeli / admin
-- Kode pesanan sudah punya kolom sendiri (kode_pesanan), jadi tidak disalin lagi.
--
-- Aman dijalankan berulang kali.
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE pesanan ADD COLUMN IF NOT EXISTS no_hp_kirim  VARCHAR(40);
ALTER TABLE pesanan ADD COLUMN IF NOT EXISTS alamat_kirim TEXT;
ALTER TABLE pesanan ADD COLUMN IF NOT EXISTS ongkir       NUMERIC(12, 2) NOT NULL DEFAULT 0;
ALTER TABLE pesanan ADD COLUMN IF NOT EXISTS skema_bayar  VARCHAR(10);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_pesanan_ongkir') THEN
    ALTER TABLE pesanan ADD CONSTRAINT chk_pesanan_ongkir CHECK (ongkir >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_pesanan_skema_bayar') THEN
    ALTER TABLE pesanan ADD CONSTRAINT chk_pesanan_skema_bayar
      CHECK (skema_bayar IS NULL OR skema_bayar IN ('DP50', 'LUNAS'));
  END IF;
END $$;

COMMENT ON COLUMN pesanan.no_hp_kirim  IS 'Nomor HP penerima untuk pesanan ini';
COMMENT ON COLUMN pesanan.alamat_kirim IS 'Alamat pengiriman pesanan ini';
COMMENT ON COLUMN pesanan.ongkir       IS 'Ongkos kirim (di luar total_harga barang)';
COMMENT ON COLUMN pesanan.skema_bayar  IS 'DP50 = DP 50%, LUNAS = bayar penuh';
COMMENT ON COLUMN pesanan.notes        IS 'Catatan bebas pembeli / admin. Pesanan contoh diawali [DUMMY]';

-- Pindahkan isi teks lama ke kolom baru, lalu notes hanya menyimpan bagian "Catatan"
UPDATE pesanan
SET no_hp_kirim  = COALESCE(no_hp_kirim, NULLIF(TRIM(SUBSTRING(notes FROM 'HP:\s*([^|]+)')), '')),
    alamat_kirim = COALESCE(alamat_kirim, NULLIF(TRIM(SUBSTRING(notes FROM 'Alamat:\s*([^|]+)')), '')),
    ongkir       = COALESCE(NULLIF(SUBSTRING(notes FROM 'Ongkir:\s*(\d+)'), '')::NUMERIC, ongkir),
    skema_bayar  = COALESCE(skema_bayar,
                     CASE WHEN notes ~ 'Skema:\s*DP 50%' THEN 'DP50'
                          WHEN notes ~ 'Skema:\s*Full'   THEN 'LUNAS' END),
    notes        = NULLIF(TRIM(SUBSTRING(notes FROM 'Catatan:\s*(.*)$')), '')
WHERE notes ~ '^Kode: GCZ-';
