# ERD Database GO Closerz

Database PostgreSQL di Supabase: **13 tabel, 14 foreign key, 6 view, 17 function, 3 trigger**.
Diagram ditulis dengan Mermaid, jadi tampil otomatis sebagai gambar di GitHub dan di VS Code (dengan ekstensi Markdown Preview Mermaid).

Versi gambar untuk laporan: [erd.png](erd.png).

Keterangan: `PK` primary key, `FK` foreign key, `UK` unik. Garis `||--o{` berarti satu ke banyak, `|o--o{` berarti FK boleh kosong.

```mermaid
erDiagram
    region          ||--o{ batch          : "asal batch"
    status_barang   ||--o{ batch          : "status kirim"
    band            ||--o{ member         : "punya"
    band            |o--o{ produk         : "kartu grup"
    member          |o--o{ produk         : "kartu member"
    batch           |o--o{ pesanan        : "masuk batch"
    buyer           |o--o{ pesanan        : "memesan"
    metode_payment  |o--o{ pesanan        : "dibayar dengan"
    akun            |o--o{ pesanan        : "dibuat lewat akun"
    pesanan         ||--o{ detail_pesanan : "berisi (CASCADE)"
    produk          |o--o{ detail_pesanan : "dibeli"
    buyer           |o--o| akun           : "data pembeli akun"
    akun            ||--o{ sesi_akun      : "login (CASCADE)"
    akun            ||--o{ reset_password : "lupa password (CASCADE)"

    region {
        int     region_id   PK
        varchar kode_region
        varchar nama_region
    }
    status_barang {
        int     status_id   PK
        varchar nama_status
    }
    metode_payment {
        int     metode_id   PK
        varchar nama_metode
    }
    band {
        int     band_id      PK
        varchar nama_band    UK
        varchar nama_lengkap
    }
    member {
        int     member_id   PK
        int     band_id     FK "UK bersama nama_member"
        varchar nama_member
    }
    batch {
        int         batch_id      PK
        varchar     no_batch
        date        tanggal_batch
        timestamptz deadline_po
        varchar     resi
        int         region_id     FK
        int         status_id     FK
        boolean     is_active     "batch yang dibuka di website"
    }
    produk {
        int     product_id        PK
        varchar nama_barang
        numeric harga
        text    gambar_url
        int     band_id           FK
        int     member_id         FK
        int     stok_awal         "CHECK >= 0"
        varchar jenis_stok        "CHECK PO / READY"
        boolean tampil_di_katalog
        int     urutan_katalog    "CHECK > 0"
    }
    buyer {
        int     buyer_id   PK
        varchar nama_buyer
        varchar no_hp
        varchar email
    }
    pesanan {
        int         order_id        PK
        varchar     kode_pesanan    UK "GCZ-0001, diisi trigger"
        int         buyer_id        FK
        int         batch_id        FK
        int         metode_id       FK
        int         akun_id         FK "ON DELETE SET NULL"
        timestamptz tanggal_pesanan
        numeric     total_harga
        int         total_barang
        varchar     status_payment  "PAID / UNPAID"
        varchar     no_hp_kirim
        text        alamat_kirim
        numeric     ongkir          "CHECK >= 0"
        varchar     skema_bayar     "CHECK DP50 / LUNAS"
        text        notes           "catatan bebas"
    }
    detail_pesanan {
        int     detail_id           PK
        int     order_id            FK
        int     product_id          FK
        int     jumlah_barang
        numeric harga_barang        "harga saat dibeli"
        boolean done_checkout_buyer
        varchar jenis_stok          "CHECK PO / READY"
    }
    akun {
        int         akun_id       PK
        varchar     email         UK "huruf kecil"
        varchar     nama
        text        password_hash "scrypt"
        varchar     peran         "CHECK pembeli / admin"
        int         buyer_id      FK "UK, ON DELETE SET NULL"
        timestamptz dibuat_pada
    }
    sesi_akun {
        char        token_hash     PK "SHA-256 token login"
        int         akun_id        FK
        timestamptz dibuat_pada
        timestamptz berlaku_sampai
    }
    reset_password {
        char        token_hash     PK "SHA-256 token link email"
        int         akun_id        FK
        timestamptz dibuat_pada
        timestamptz berlaku_sampai
        timestamptz dipakai_pada   "sekali pakai"
    }
```

## Kelompok tabel

| Kelompok | Tabel | Fungsi |
|---|---|---|
| Master data | `region`, `status_barang`, `metode_payment`, `band`, `member` | Data acuan yang jarang berubah |
| Katalog & stok | `produk`, `batch` | Photocard yang dijual dan batch pre-order |
| Transaksi | `buyer`, `pesanan`, `detail_pesanan` | Nota dan isinya. Satu pesanan punya banyak baris detail |
| Akun | `akun`, `sesi_akun`, `reset_password` | Login pembeli & admin, sesi, lupa password |

## Aturan hapus (ON DELETE)

| Foreign key | Bila baris induk dihapus |
|---|---|
| `detail_pesanan.order_id` → `pesanan` | **CASCADE**: detail ikut terhapus |
| `sesi_akun.akun_id`, `reset_password.akun_id` → `akun` | **CASCADE**: sesi & token ikut terhapus |
| `pesanan.akun_id`, `akun.buyer_id` | **SET NULL**: pesanan/akun tetap ada, hanya tautannya dilepas |
| Lainnya | **NO ACTION**: penghapusan ditolak selama masih dipakai (mis. band yang masih punya produk) |

## View (tabel virtual) dan sumbernya

| View | Dibangun dari | Dipakai untuk |
|---|---|---|
| `v_katalog` | `produk`, `band`, `member`, `detail_pesanan` | Katalog website dengan sisa stok |
| `v_penjualan` | `pesanan`, `buyer`, `batch`, `metode_payment` | Dasar semua laporan penjualan |
| `v_penjualan_item` | `v_penjualan` + `detail_pesanan`, `produk`, `member`, `band` | Laporan per produk / member |
| `v_laporan_stok` | `produk`, `band`, `member`, `detail_pesanan`, `pesanan` | Sisa stok Ready |
| `v_rekap_batch` | `batch`, `region`, `status_barang`, `pesanan` | Rekap per batch |
| `v_piutang` | `pesanan`, `buyer`, `batch` | Tagihan belum lunas |

Semua view memakai `security_invoker = true` (lihat `be/sql/keamanan_rls.sql`), jadi ikut aturan Row Level Security tabel asalnya.

## Keamanan

- Semua 13 tabel memakai **Row Level Security** tanpa policy. Role publik Supabase (`anon`, `authenticated`) tidak bisa membaca atau mengubah data lewat REST API Supabase.
- Website mengakses database hanya lewat backend Express (role pemilik `postgres`). Hak akses pembeli/admin dicek di backend (`be/auth.js`).
- Password disimpan sebagai hash scrypt. Token login dan token reset hanya disimpan sebagai hash SHA-256.
