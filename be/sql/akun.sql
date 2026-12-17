-- ─────────────────────────────────────────────────────────────────────────────
-- Akun pembeli & admin website GO Closerz
--
-- Sebelumnya akun pembeli disimpan di localStorage browser dan password admin
-- tertulis di kode frontend. File ini memindahkannya ke database:
--   akun            : email (unik), nama, hash password (scrypt), peran pembeli/admin,
--                     dan buyer_id (data buyer yang dipakai saat checkout)
--   sesi_akun       : token login (yang disimpan hanya hash SHA-256-nya)
--   reset_password  : token link "lupa password" (sekali pakai, ada batas waktu)
--   pesanan.akun_id : pesanan dibuat oleh akun mana (riwayat pesanan pembeli)
--
-- Aman dijalankan berulang kali. Akun admin dibuat dengan: npm run buat-admin
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS akun (
  akun_id       SERIAL PRIMARY KEY,
  email         VARCHAR(120) NOT NULL,
  nama          VARCHAR(120) NOT NULL,
  password_hash TEXT NOT NULL,
  peran         VARCHAR(10) NOT NULL DEFAULT 'pembeli',
  buyer_id      INT REFERENCES buyer(buyer_id) ON DELETE SET NULL,
  dibuat_pada   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_akun_peran CHECK (peran IN ('pembeli', 'admin')),
  CONSTRAINT chk_akun_email CHECK (email = LOWER(email) AND email LIKE '%_@_%._%')
);

-- Satu email hanya untuk satu akun; satu buyer hanya milik satu akun
CREATE UNIQUE INDEX IF NOT EXISTS uq_akun_email ON akun (LOWER(email));
CREATE UNIQUE INDEX IF NOT EXISTS uq_akun_buyer ON akun (buyer_id) WHERE buyer_id IS NOT NULL;

COMMENT ON TABLE akun IS 'Akun login website (pembeli & admin)';
COMMENT ON COLUMN akun.password_hash IS 'Hash scrypt: scrypt$salt$hash (base64)';
COMMENT ON COLUMN akun.buyer_id IS 'Data buyer milik akun ini (diisi otomatis saat checkout pertama)';

CREATE TABLE IF NOT EXISTS sesi_akun (
  token_hash     CHAR(64) PRIMARY KEY,
  akun_id        INT NOT NULL REFERENCES akun(akun_id) ON DELETE CASCADE,
  dibuat_pada    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  berlaku_sampai TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sesi_akun_akun ON sesi_akun (akun_id);

COMMENT ON TABLE sesi_akun IS 'Sesi login; token asli hanya ada di browser, di sini hanya hash SHA-256';

CREATE TABLE IF NOT EXISTS reset_password (
  token_hash     CHAR(64) PRIMARY KEY,
  akun_id        INT NOT NULL REFERENCES akun(akun_id) ON DELETE CASCADE,
  dibuat_pada    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  berlaku_sampai TIMESTAMPTZ NOT NULL,
  dipakai_pada   TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_reset_password_akun ON reset_password (akun_id);

COMMENT ON TABLE reset_password IS 'Token link lupa password (sekali pakai, berlaku 30 menit)';

ALTER TABLE pesanan ADD COLUMN IF NOT EXISTS akun_id INT REFERENCES akun(akun_id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_pesanan_akun ON pesanan (akun_id) WHERE akun_id IS NOT NULL;

COMMENT ON COLUMN pesanan.akun_id IS 'Akun website yang membuat pesanan (NULL = pesanan manual admin / data lama)';
