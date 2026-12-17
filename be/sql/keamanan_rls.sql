-- =============================================================================
-- keamanan_rls.sql — Row Level Security (RLS) & hak akses Supabase
-- =============================================================================
-- Supabase otomatis membuka REST API (PostgREST) untuk schema public. Siapa pun
-- yang tahu URL proyek + "anon key" (key ini memang publik) bisa membaca tabel
-- lewat role anon / authenticated, termasuk akun.password_hash, kecuali akses
-- itu ditutup.
--
-- Website GO Closerz TIDAK memakai REST API Supabase. Semua query lewat backend
-- Express (be/server.js, be/auth.js) yang tersambung sebagai role pemilik
-- "postgres" (BYPASSRLS), dan hak akses per pengguna diatur di backend.
-- Jadi di sini:
--   1. RLS diaktifkan di semua tabel TANPA policy → anon/authenticated tidak
--      melihat satu baris pun (deny by default). Backend tetap jalan normal.
--   2. View dibuat security_invoker → view ikut aturan RLS tabel asalnya
--      (tanpa ini view berjalan dengan hak pemiliknya dan membocorkan data).
--   3. Hak SELECT/INSERT/UPDATE/DELETE dan EXECUTE function dicabut dari
--      anon & authenticated, juga untuk objek yang dibuat nanti.
--
-- Aman dijalankan berulang (idempoten).
-- Jalankan: npm run sql:rls   (atau node run_sql.js sql/keamanan_rls.sql)
-- =============================================================================

-- 1. RLS di 13 tabel ----------------------------------------------------------
ALTER TABLE region          ENABLE ROW LEVEL SECURITY;
ALTER TABLE status_barang   ENABLE ROW LEVEL SECURITY;
ALTER TABLE metode_payment  ENABLE ROW LEVEL SECURITY;
ALTER TABLE band            ENABLE ROW LEVEL SECURITY;
ALTER TABLE member          ENABLE ROW LEVEL SECURITY;
ALTER TABLE batch           ENABLE ROW LEVEL SECURITY;
ALTER TABLE produk          ENABLE ROW LEVEL SECURITY;
ALTER TABLE buyer           ENABLE ROW LEVEL SECURITY;
ALTER TABLE pesanan         ENABLE ROW LEVEL SECURITY;
ALTER TABLE detail_pesanan  ENABLE ROW LEVEL SECURITY;
ALTER TABLE akun            ENABLE ROW LEVEL SECURITY;
ALTER TABLE sesi_akun       ENABLE ROW LEVEL SECURITY;
ALTER TABLE reset_password  ENABLE ROW LEVEL SECURITY;

-- Tabel yang dibuat tanpa skrip ini (mis. lewat dashboard) ikut diamankan
DO $$
DECLARE t RECORD;
BEGIN
  FOR t IN
    SELECT c.relname
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.relname);
  END LOOP;
END $$;

-- 2. View mengikuti RLS tabel asal (PostgreSQL 15+) ---------------------------
DO $$
DECLARE v RECORD;
BEGIN
  FOR v IN
    SELECT c.relname
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'v'
  LOOP
    EXECUTE format('ALTER VIEW public.%I SET (security_invoker = true)', v.relname);
  END LOOP;
END $$;

-- 3. Cabut hak role API Supabase ---------------------------------------------
-- (DO block supaya skrip tetap jalan di PostgreSQL lokal yang tidak punya role ini)
DO $$
DECLARE r TEXT;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM %I', r);
      -- objek baru yang dibuat role postgres juga tidak otomatis dibuka
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES    FROM %I', r);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I', r);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM %I', r);
    END IF;
  END LOOP;
END $$;
-- Function di PostgreSQL bisa dijalankan semua role lewat PUBLIC → cabut juga
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

-- Cek hasil:
-- SELECT relname, relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
-- WHERE nspname = 'public' AND relkind = 'r' ORDER BY 1;                 -- semua true
-- SELECT has_table_privilege('anon', 'public.akun', 'SELECT');           -- false
