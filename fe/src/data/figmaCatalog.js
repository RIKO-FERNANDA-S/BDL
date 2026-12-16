// ─────────────────────────────────────────────────────────────────────────────
// Close Your Eyes (CYE) - Catalog Data & Dynamic Groups
// 7 Members with predefined Ready Stock and Pre-Order status
// Both statuses can be ordered, Ready Stock shows remaining slots, Pre-Order does not.
// ─────────────────────────────────────────────────────────────────────────────

import minwookImg from '../assets/members/minwook.jpg'
import jingxiangImg from '../assets/members/jingxiang.jpg'
import yeojunImg from '../assets/members/yeojun.jpg'
import sungminImg from '../assets/members/sungmin.jpg'
import seunghoImg from '../assets/members/seungho.jpg'
import kenshinImg from '../assets/members/kenshin.jpg'
import kyoungbaeImg from '../assets/members/kyoungbae.jpg'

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
const FOTO_KREDIT = {
  JISOO: 'Foto: 티비텐 TV10 · CC BY 4.0 · Wikimedia Commons',
  JENNIE: 'Foto: D4cgrapher · CC BY-SA 4.0 · Wikimedia Commons',
  'ROSÉ': 'Foto: TV10 · CC BY 3.0 · Wikimedia Commons',
  LISA: 'Foto: 티비텐 · CC BY 3.0 · Wikimedia Commons',
}

// Grup default
export const DEFAULT_GROUPS = [
  { id: 'cye', name: 'CYE', fullName: 'Close Your Eyes' },
  { id: 'blackpink', name: 'BLACKPINK', fullName: 'BLACKPINK' },
  { id: 'hearts2hearts', name: 'Hearts2Hearts', fullName: 'Hearts2Hearts' },
]

// Membuat kartu katalog. `edition` harus sama dengan nama produk di database
// ("NAMA - edition"), lihat be/sql/band_baru.sql.
const kartu = (id, name, group, edition, status, slots, price, image, gradient) => ({
  id,
  name,
  group,
  edition,
  status,
  slots: status === 'Pre-Order' ? 99 : slots,
  stock: status === 'Pre-Order' ? 99 : slots,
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
// Pilihan kartu Ready Stock (tampil sisa slot) & Pre-Order (tanpa tulisan sisa slot, bisa dipesan)
export const FIGMA_CATALOG_CARDS = [
  // 1. MINWOOK - Ready Stock (Tampil sisa slot, bisa dipesan)
  {
    id: 201,
    name: 'MINWOOK',
    group: 'CYE',
    edition: 'Photocard Album Ver. A (ETERNAL...)',
    status: 'Ready Stock',
    slots: 12,
    stock: 12,
    price: 18000,
    image: minwookImg,
    gradient: 'linear-gradient(180deg, #7dc8ff 0%, #d7b8ff 100%)',
  },
  // 2. JINGXIANG - Pre-Order (Tanpa tulisan sisa slot, BISA DIPESAN)
  {
    id: 202,
    name: 'JINGXIANG',
    group: 'CYE',
    edition: 'Photocard Album Ver. A (ETERNALT)',
    status: 'Pre-Order',
    slots: 15,
    stock: 15,
    price: 20000,
    image: jingxiangImg,
    gradient: 'linear-gradient(180deg, #7dc8ff 0%, #d7b8ff 100%)',
  },
  // 3. YEOJUN - Ready Stock (Tampil sisa slot, bisa dipesan)
  {
    id: 203,
    name: 'YEOJUN',
    group: 'CYE',
    edition: 'Photocard Album Ver. A (ETERNA...)',
    status: 'Ready Stock',
    slots: 10,
    stock: 10,
    price: 18000,
    image: yeojunImg,
    gradient: 'linear-gradient(180deg, #b8cde6 0%, #8ca9d3 100%)',
  },
  // 4. SUNGMIN - Pre-Order (Tanpa tulisan sisa slot, BISA DIPESAN)
  {
    id: 204,
    name: 'SUNGMIN',
    group: 'CYE',
    edition: 'Photocard Album Ver. B (DUSK)',
    status: 'Pre-Order',
    slots: 15,
    stock: 15,
    price: 18000,
    image: sungminImg,
    gradient: 'linear-gradient(180deg, #d1d5db 0%, #9ca3af 100%)',
  },
  // 5. SEUNGHO - Ready Stock (Tampil sisa slot, bisa dipesan)
  {
    id: 205,
    name: 'SEUNGHO',
    group: 'CYE',
    edition: 'Photocard Album Ver. B (DUSK)',
    status: 'Ready Stock',
    slots: 6,
    stock: 6,
    price: 18000,
    image: seunghoImg,
    gradient: 'linear-gradient(180deg, #3a3a52 0%, #14111c 100%)',
  },
  // 6. KENSHIN - Pre-Order (Tanpa tulisan sisa slot, BISA DIPESAN)
  {
    id: 206,
    name: 'KENSHIN',
    group: 'CYE',
    edition: 'Lucky Draw Hologram Silver',
    status: 'Pre-Order',
    slots: 15,
    stock: 15,
    price: 45000,
    image: kenshinImg,
    gradient: 'linear-gradient(180deg, #7d58d0 0%, #93acd7 100%)',
  },
  // 7. KYOUNGBAE - Ready Stock (Tampil sisa slot, bisa dipesan)
  {
    id: 207,
    name: 'KYOUNGBAE',
    group: 'CYE',
    edition: 'POB Weverse Special Pink',
    status: 'Ready Stock',
    slots: 5,
    stock: 5,
    price: 38000,
    image: kyoungbaeImg,
    gradient: 'linear-gradient(180deg, #7d58d0 0%, #93acd7 100%)',
  },
  // 8–19. BLACKPINK & Hearts2Hearts
  ...BAND_BARU_CARDS,
]
