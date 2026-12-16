// ─────────────────────────────────────────────────────────────────────────────
// 3 photocard pajangan (flipcard) dari 3 band berbeda.
// Dipakai di: halaman utama & keranjang kosong (FigmaCardFan) serta
// dekorasi halaman Login & Sign Up (FigmaAuthDecorCards).
// Foto, kredit, dan fokus gambar diambil dari katalog agar selalu konsisten.
// ─────────────────────────────────────────────────────────────────────────────
import { FIGMA_CATALOG_CARDS } from './figmaCatalog'

import cardBackYuna from '../assets/figma/card-bg-yuna.png'
import cardBackKair from '../assets/figma/card-bg-kair.png'
import cardBackMira from '../assets/figma/card-bg-mira.png'

const PILIHAN = [
  { key: 'jennie', name: 'JENNIE', num: '01', backImg: cardBackYuna },
  { key: 'minwook', name: 'MINWOOK', num: '02', backImg: cardBackKair },
  { key: 'jiwoo', name: 'JIWOO', num: '03', backImg: cardBackMira },
]

export const SHOWCASE_CARDS = PILIHAN.map((p) => {
  const c = FIGMA_CATALOG_CARDS.find((x) => x.name === p.name)
  return {
    ...p,
    group: c?.group || '',
    photo: c?.image,
    photoPosition: c?.imagePosition || 'center 20%',
    credit: c?.imageCredit || '',
  }
})
