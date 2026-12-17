// ─────────────────────────────────────────────────────────────────────────────
// Tampilan bawaan kartu katalog: foto member & warna latar.
//
// Isi katalog (kartu yang tampil, urutan, harga, status, sisa stok) dan daftar
// grup K-Pop sekarang dibaca dari DATABASE (lihat be/sql/katalog_website.sql dan
// GET /api/katalog). File ini hanya menyediakan foto bawaan untuk member yang
// produknya belum punya gambar_url. Angka harga/stok di bawah tidak dipakai
// katalog lagi; hanya sebagai contoh data untuk kartu pajangan (showcaseCards).
// ─────────────────────────────────────────────────────────────────────────────

// Foto CLOSE YOUR EYES (CYE) dari Wikimedia Commons: "Close Your Eyes 250328.jpg"
// oleh K-POPIT 케이팝잇 TV10, lisensi CC BY 3.0. cye-posisi-N.jpg adalah potongan
// foto itu untuk orang ke-N dari kiri. Atribusi lengkap: src/assets/members/CREDITS.md
import cyeGrupImg from '../assets/members/cye-grup.jpg'
import cyePosisi1 from '../assets/members/cye-posisi-1.jpg'
import cyePosisi2 from '../assets/members/cye-posisi-2.jpg'
import cyePosisi3 from '../assets/members/cye-posisi-3.jpg'
import cyePosisi4 from '../assets/members/cye-posisi-4.jpg'
import cyePosisi5 from '../assets/members/cye-posisi-5.jpg'
import cyePosisi6 from '../assets/members/cye-posisi-6.jpg'
import cyePosisi7 from '../assets/members/cye-posisi-7.jpg'

const CYE_POTRET = [null, cyePosisi1, cyePosisi2, cyePosisi3, cyePosisi4, cyePosisi5, cyePosisi6, cyePosisi7]

// Posisi tiap member di foto grup (1 = paling kiri ... 7 = paling kanan).
// Isi oleh tim yang mengenal member-nya. Selama masih null, kartu memakai foto grup.
const POSISI_CYE = {
  MINWOOK: null,
  JINGXIANG: null,
  YEOJUN: null,
  SUNGMIN: null,
  SEUNGHO: null,
  KENSHIN: null,
  KYOUNGBAE: null,
}

const fotoCye = (name) => CYE_POTRET[POSISI_CYE[name]] || cyeGrupImg

// Foto BLACKPINK & Hearts2Hearts dari Wikimedia Commons (lisensi Creative Commons).
// Atribusi lengkap (pembuat, lisensi, sumber): src/assets/members/CREDITS.md
import jisooImg from '../assets/members/jisoo.png'
import jennieImg from '../assets/members/jennie.jpg'
import roseImg from '../assets/members/rose.jpg'
import lisaImg from '../assets/members/lisa.jpg'
import jiwooImg from '../assets/members/jiwoo.jpg'
import carmenImg from '../assets/members/carmen.jpg'
import yuhaImg from '../assets/members/yuha.jpg'
import stellaImg from '../assets/members/stella.jpg'
import juunImg from '../assets/members/juun.jpg'
import anaImg from '../assets/members/ana.jpg'
import ianImg from '../assets/members/ian.jpg'
import yeonImg from '../assets/members/yeon.jpg'

// Teks atribusi singkat (ditampilkan sebagai tooltip foto di katalog)
const KPOPIT = 'Foto: K-POPIT 케이팝잇 TV10 · CC BY 3.0 · Wikimedia Commons'
const KPOPIT_CYE = 'Foto: K-POPIT 케이팝잇 TV10 · CC BY 3.0 · Wikimedia Commons · dipotong'
const FOTO_KREDIT = {
  JISOO: 'Foto: 티비텐 TV10 · CC BY 4.0 · Wikimedia Commons',
  JENNIE: 'Foto: D4cgrapher · CC BY-SA 4.0 · Wikimedia Commons',
  'ROSÉ': 'Foto: TV10 · CC BY 3.0 · Wikimedia Commons',
  LISA: 'Foto: 티비텐 · CC BY 3.0 · Wikimedia Commons',
}

// Membuat kartu katalog. `edition` harus sama dengan nama produk di database
// ("NAMA - edition"), lihat be/sql/band_baru.sql.
const kartu = (id, name, group, edition, status, stok, price, image, gradient) => ({
  id,
  name,
  group,
  edition,
  status,
  stok: status === 'Pre-Order' ? 99 : stok,
  stock: status === 'Pre-Order' ? 99 : stok,
  price,
  image,
  gradient,
  // Foto potret: fokuskan ke bagian atas supaya wajah tidak terpotong di kotak kartu
  imagePosition: 'center 15%',
  imageCredit: FOTO_KREDIT[name] || KPOPIT,
})

const BP_GRADIENT = 'linear-gradient(180deg, #0d0d0f 0%, #f7a7c1 100%)'
const H2H_GRADIENT = 'linear-gradient(180deg, #1b1440 0%, #c9b6ff 100%)'

// 4 member BLACKPINK & 8 member Hearts2Hearts
const BAND_BARU_CARDS = [
  kartu(301, 'JISOO', 'BLACKPINK', 'Photocard Album Ver. A (BORN PINK)', 'Ready Stock', 8, 25000, jisooImg, BP_GRADIENT),
  kartu(302, 'JENNIE', 'BLACKPINK', 'Photocard Album Ver. A (BORN PINK)', 'Ready Stock', 6, 25000, jennieImg, BP_GRADIENT),
  kartu(303, 'ROSÉ', 'BLACKPINK', 'Photocard Album Ver. B (BORN PINK)', 'Pre-Order', 0, 25000, roseImg, BP_GRADIENT),
  kartu(304, 'LISA', 'BLACKPINK', 'Photocard Album Ver. B (BORN PINK)', 'Ready Stock', 5, 25000, lisaImg, BP_GRADIENT),
  kartu(401, 'JIWOO', 'Hearts2Hearts', 'Photocard Album Ver. A (The Chase)', 'Ready Stock', 10, 22000, jiwooImg, H2H_GRADIENT),
  kartu(402, 'CARMEN', 'Hearts2Hearts', 'Photocard Album Ver. A (The Chase)', 'Pre-Order', 0, 22000, carmenImg, H2H_GRADIENT),
  kartu(403, 'YUHA', 'Hearts2Hearts', 'Photocard Album Ver. A (The Chase)', 'Ready Stock', 7, 22000, yuhaImg, H2H_GRADIENT),
  kartu(404, 'STELLA', 'Hearts2Hearts', 'Photocard Album Ver. A (The Chase)', 'Ready Stock', 9, 22000, stellaImg, H2H_GRADIENT),
  kartu(405, 'JUUN', 'Hearts2Hearts', 'Photocard Album Ver. B (The Chase)', 'Pre-Order', 0, 22000, juunImg, H2H_GRADIENT),
  kartu(406, 'A-NA', 'Hearts2Hearts', 'Photocard Album Ver. B (The Chase)', 'Ready Stock', 6, 22000, anaImg, H2H_GRADIENT),
  kartu(407, 'IAN', 'Hearts2Hearts', 'Photocard Album Ver. B (The Chase)', 'Ready Stock', 8, 22000, ianImg, H2H_GRADIENT),
  kartu(408, 'YE-ON', 'Hearts2Hearts', 'Photocard Album Ver. B (The Chase)', 'Pre-Order', 0, 22000, yeonImg, H2H_GRADIENT),
]

// 7 Photocard Close Your Eyes (CYE)
// Pilihan kartu Ready Stock (tampil sisa stok) & Pre-Order (tanpa tulisan sisa stok, bisa dipesan)
export const FIGMA_CATALOG_CARDS = [
  // 1. MINWOOK - Ready Stock (Tampil sisa stok, bisa dipesan)
  {
    id: 201,
    name: 'MINWOOK',
    group: 'CYE',
    edition: 'Photocard Album Ver. A (ETERNAL...)',
    status: 'Ready Stock',
    stok: 12,
    stock: 12,
    price: 18000,
    image: fotoCye('MINWOOK'),
    imagePosition: POSISI_CYE['MINWOOK'] ? 'center 15%' : 'center 30%',
    imageCredit: KPOPIT_CYE,
    gradient: 'linear-gradient(180deg, #7dc8ff 0%, #d7b8ff 100%)',
  },
  // 2. JINGXIANG - Pre-Order (Tanpa tulisan sisa stok, BISA DIPESAN)
  {
    id: 202,
    name: 'JINGXIANG',
    group: 'CYE',
    edition: 'Photocard Album Ver. A (ETERNALT)',
    status: 'Pre-Order',
    stok: 15,
    stock: 15,
    price: 20000,
    image: fotoCye('JINGXIANG'),
    imagePosition: POSISI_CYE['JINGXIANG'] ? 'center 15%' : 'center 30%',
    imageCredit: KPOPIT_CYE,
    gradient: 'linear-gradient(180deg, #7dc8ff 0%, #d7b8ff 100%)',
  },
  // 3. YEOJUN - Ready Stock (Tampil sisa stok, bisa dipesan)
  {
    id: 203,
    name: 'YEOJUN',
    group: 'CYE',
    edition: 'Photocard Album Ver. A (ETERNA...)',
    status: 'Ready Stock',
    stok: 10,
    stock: 10,
    price: 18000,
    image: fotoCye('YEOJUN'),
    imagePosition: POSISI_CYE['YEOJUN'] ? 'center 15%' : 'center 30%',
    imageCredit: KPOPIT_CYE,
    gradient: 'linear-gradient(180deg, #b8cde6 0%, #8ca9d3 100%)',
  },
  // 4. SUNGMIN - Pre-Order (Tanpa tulisan sisa stok, BISA DIPESAN)
  {
    id: 204,
    name: 'SUNGMIN',
    group: 'CYE',
    edition: 'Photocard Album Ver. B (DUSK)',
    status: 'Pre-Order',
    stok: 15,
    stock: 15,
    price: 18000,
    image: fotoCye('SUNGMIN'),
    imagePosition: POSISI_CYE['SUNGMIN'] ? 'center 15%' : 'center 30%',
    imageCredit: KPOPIT_CYE,
    gradient: 'linear-gradient(180deg, #d1d5db 0%, #9ca3af 100%)',
  },
  // 5. SEUNGHO - Ready Stock (Tampil sisa stok, bisa dipesan)
  {
    id: 205,
    name: 'SEUNGHO',
    group: 'CYE',
    edition: 'Photocard Album Ver. B (DUSK)',
    status: 'Ready Stock',
    stok: 6,
    stock: 6,
    price: 18000,
    image: fotoCye('SEUNGHO'),
    imagePosition: POSISI_CYE['SEUNGHO'] ? 'center 15%' : 'center 30%',
    imageCredit: KPOPIT_CYE,
    gradient: 'linear-gradient(180deg, #3a3a52 0%, #14111c 100%)',
  },
  // 6. KENSHIN - Pre-Order (Tanpa tulisan sisa stok, BISA DIPESAN)
  {
    id: 206,
    name: 'KENSHIN',
    group: 'CYE',
    edition: 'Lucky Draw Hologram Silver',
    status: 'Pre-Order',
    stok: 15,
    stock: 15,
    price: 45000,
    image: fotoCye('KENSHIN'),
    imagePosition: POSISI_CYE['KENSHIN'] ? 'center 15%' : 'center 30%',
    imageCredit: KPOPIT_CYE,
    gradient: 'linear-gradient(180deg, #7d58d0 0%, #93acd7 100%)',
  },
  // 7. KYOUNGBAE - Ready Stock (Tampil sisa stok, bisa dipesan)
  {
    id: 207,
    name: 'KYOUNGBAE',
    group: 'CYE',
    edition: 'POB Weverse Special Pink',
    status: 'Ready Stock',
    stok: 5,
    stock: 5,
    price: 38000,
    image: fotoCye('KYOUNGBAE'),
    imagePosition: POSISI_CYE['KYOUNGBAE'] ? 'center 15%' : 'center 30%',
    imageCredit: KPOPIT_CYE,
    gradient: 'linear-gradient(180deg, #7d58d0 0%, #93acd7 100%)',
  },
  // 8–19. BLACKPINK & Hearts2Hearts
  ...BAND_BARU_CARDS,
]

// Warna latar kartu per grup (untuk kartu yang tidak punya warna bawaan sendiri)
export const GRADIENT_DEFAULT = 'linear-gradient(180deg, #7dc8ff 0%, #d7b8ff 100%)'
const GRADIENT_GRUP = {
  CYE: GRADIENT_DEFAULT,
  BLACKPINK: BP_GRADIENT,
  HEARTS2HEARTS: H2H_GRADIENT,
}

// Foto, warna, dan kredit foto bawaan untuk satu member di satu grup.
export function tampilanBawaan(group, name) {
  const g = String(group || '').toUpperCase()
  const n = String(name || '').toUpperCase()
  const c = FIGMA_CATALOG_CARDS.find((x) => x.name.toUpperCase() === n && x.group.toUpperCase() === g)
  return {
    image: c?.image || null,
    gradient: c?.gradient || GRADIENT_GRUP[g] || GRADIENT_DEFAULT,
    imagePosition: c?.imagePosition,
    imageCredit: c?.imageCredit || '',
  }
}
