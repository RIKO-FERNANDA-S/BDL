-- =============================================================================
-- BAND & MEMBER — GO Closerz (Supabase PostgreSQL)
-- =============================================================================
-- Isi file ini:
--   1. Tabel band   : grup K-Pop (mis. CYE = Close Your Eyes)
--   2. Tabel member : anggota tiap band (FK ke band)
--   3. Kolom produk.band_id & produk.member_id (FK)
--   4. TRIGGER trg_produk_band_member : mengisi band/member otomatis dari
--      nama produk berpola "MEMBER - edisi" (atau nama band di dalam nama
--      produk untuk barang grup seperti "CYE Full Member Set")
--   5. Data awal band CYE + 7 member, lalu mengisi band/member produk lama
--
-- Aman dijalankan berulang (idempotent). Jalankan SEBELUM laporan_penjualan.sql.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1–2. TABEL BAND & MEMBER
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS band (
  band_id      SERIAL PRIMARY KEY,
  nama_band    VARCHAR(100) NOT NULL UNIQUE,
  nama_lengkap VARCHAR(150)
);

CREATE TABLE IF NOT EXISTS member (
  member_id   SERIAL PRIMARY KEY,
  band_id     INT NOT NULL REFERENCES band(band_id),
  nama_member VARCHAR(100) NOT NULL,
  UNIQUE (band_id, nama_member)
);


-- -----------------------------------------------------------------------------
-- 3. KOLOM BAND & MEMBER DI PRODUK
-- -----------------------------------------------------------------------------
-- band_id  : wajib diisi bila produk milik suatu band
-- member_id: NULL untuk barang grup/set (mis. full member set)
ALTER TABLE produk ADD COLUMN IF NOT EXISTS band_id   INT REFERENCES band(band_id);
ALTER TABLE produk ADD COLUMN IF NOT EXISTS member_id INT REFERENCES member(member_id);

CREATE INDEX IF NOT EXISTS idx_produk_band   ON produk (band_id);
CREATE INDEX IF NOT EXISTS idx_produk_member ON produk (member_id);
CREATE INDEX IF NOT EXISTS idx_member_band   ON member (band_id);


-- -----------------------------------------------------------------------------
-- 4. TRIGGER: isi band & member produk secara otomatis
-- -----------------------------------------------------------------------------
-- Aturan agar band/member produk tidak salah atau tumpang tindih:
--   1. Pilihan admin selalu menang: bila band_id/member_id diisi atau diubah
--      langsung, trigger tidak menebak dari nama.
--   2. Tebakan otomatis dari nama hanya dipakai bila keduanya kosong, atau bila
--      nama produk diganti tanpa mengubah band/member (mis. "MINWOOK - x"
--      diganti "JENNIE - x" → member ikut berganti ke JENNIE).
--   3. Band selalu mengikuti band milik member, sehingga tidak mungkin ada
--      produk dengan member BLACKPINK tetapi band CYE.
CREATE OR REPLACE FUNCTION fn_produk_isi_band_member()
RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE
  v_otomatis BOOLEAN;
  v_awalan   TEXT;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_otomatis := NEW.member_id IS NULL AND NEW.band_id IS NULL;
  ELSE
    v_otomatis := (NEW.member_id IS NULL AND NEW.band_id IS NULL)
               OR (NEW.nama_barang IS DISTINCT FROM OLD.nama_barang
                   AND NEW.member_id IS NOT DISTINCT FROM OLD.member_id
                   AND NEW.band_id   IS NOT DISTINCT FROM OLD.band_id);
  END IF;

  IF v_otomatis THEN
    NEW.member_id := NULL;
    NEW.band_id   := NULL;

    -- a) Member dari awalan nama: "MINWOOK - Photocard ..." → MINWOOK.
    --    Bila ada nama member kembar di band lain, utamakan band yang
    --    namanya juga tertulis di nama produk.
    IF position(' - ' IN NEW.nama_barang) > 0 THEN
      v_awalan := TRIM(split_part(NEW.nama_barang, ' - ', 1));
      SELECT m.member_id INTO NEW.member_id
      FROM member m
      JOIN band b ON b.band_id = m.band_id
      WHERE UPPER(m.nama_member) = UPPER(v_awalan)
      ORDER BY (NEW.nama_barang ILIKE '%' || b.nama_band || '%') DESC, m.member_id
      LIMIT 1;
    END IF;

    -- b) Barang grup/set: cari nama band sebagai kata utuh di nama produk
    IF NEW.member_id IS NULL THEN
      SELECT b.band_id INTO NEW.band_id
      FROM band b
      WHERE NEW.nama_barang ~* ('\m' || regexp_replace(b.nama_band, '([.^$*+?()\[\]{}|\\])', '\\\1', 'g') || '\M')
      ORDER BY length(b.nama_band) DESC
      LIMIT 1;
    END IF;
  END IF;

  -- c) Band selalu mengikuti band milik member
  IF NEW.member_id IS NOT NULL THEN
    SELECT m.band_id INTO NEW.band_id FROM member m WHERE m.member_id = NEW.member_id;
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_produk_band_member ON produk;
CREATE TRIGGER trg_produk_band_member
BEFORE INSERT OR UPDATE OF nama_barang, band_id, member_id ON produk
FOR EACH ROW
EXECUTE FUNCTION fn_produk_isi_band_member();


-- -----------------------------------------------------------------------------
-- 5. DATA AWAL: band CYE + 7 member
-- -----------------------------------------------------------------------------
INSERT INTO band (nama_band, nama_lengkap)
VALUES ('CYE', 'Close Your Eyes')
ON CONFLICT (nama_band) DO NOTHING;

INSERT INTO member (band_id, nama_member)
SELECT b.band_id, v.nama
FROM band b
CROSS JOIN (VALUES ('MINWOOK'), ('JINGXIANG'), ('YEOJUN'), ('SUNGMIN'),
                   ('SEUNGHO'), ('KENSHIN'), ('KYOUNGBAE')) AS v(nama)
WHERE b.nama_band = 'CYE'
ON CONFLICT (band_id, nama_member) DO NOTHING;

-- Produk lama yang belum punya band: picu trigger dengan "menyentuh" nama_barang
UPDATE produk SET nama_barang = nama_barang WHERE band_id IS NULL;


-- =============================================================================
-- CONTOH
-- =============================================================================
-- Daftar produk beserta band & member-nya:
--   SELECT p.product_id, p.nama_barang, b.nama_band, m.nama_member
--   FROM produk p
--   LEFT JOIN band b   ON b.band_id = p.band_id
--   LEFT JOIN member m ON m.member_id = p.member_id
--   ORDER BY p.product_id;
--
-- Menambah band & member baru, lalu produk otomatis terhubung:
--   INSERT INTO band (nama_band, nama_lengkap) VALUES ('ZB1', 'ZEROBASEONE');
--   INSERT INTO member (band_id, nama_member)
--     SELECT band_id, 'HANBIN' FROM band WHERE nama_band = 'ZB1';
--   INSERT INTO produk (nama_barang, harga) VALUES ('HANBIN - Photocard Album', 20000);
