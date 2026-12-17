// ─────────────────────────────────────────────────────────────────────────────
// Kredit & lisensi pihak ketiga yang ditampilkan di halaman /kredit.
// Detail foto yang sama juga dicatat di src/assets/members/CREDITS.md.
// ─────────────────────────────────────────────────────────────────────────────

const LISENSI = {
  'CC BY 3.0': 'https://creativecommons.org/licenses/by/3.0',
  'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0',
  'CC BY-SA 4.0': 'https://creativecommons.org/licenses/by-sa/4.0',
  'SIL OFL 1.1': 'https://openfontlicense.org',
  MIT: 'https://opensource.org/license/mit',
}

const commons = (judul) => 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(judul.replace(/ /g, '_'))

const foto = (isi, judul, pembuat, lisensi, perubahan = 'Diperkecil') => ({
  isi,
  judul,
  pembuat,
  lisensi,
  lisensiUrl: LISENSI[lisensi],
  sumber: commons(judul),
  perubahan,
})

export const KREDIT_FOTO = [
  foto('CLOSE YOUR EYES (foto grup & potongan per member)', 'Close Your Eyes 250328.jpg', 'K-POPIT 케이팝잇 TV10', 'CC BY 3.0', 'Dipotong per orang & diperbesar'),
  foto('JISOO (BLACKPINK)', 'Jisoo at Boyfriend on Demand press conference on 26022026 (12).png', '티비텐 TV10', 'CC BY 4.0'),
  foto('JENNIE (BLACKPINK)', '170517 Jennie Kim Blackpink 05.jpg', 'D4cgrapher', 'CC BY-SA 4.0'),
  foto('ROSÉ (BLACKPINK)', 'Blackpink Rosé Rimowa 2.jpg', 'TV10', 'CC BY 3.0'),
  foto('LISA (BLACKPINK)', '20240314 Lisa Manoban 07.jpg', '티비텐', 'CC BY 3.0'),
  foto('JIWOO (Hearts2Hearts)', 'Jiwoo di Musinsa Beauty Festa Pop-Up Store 2025.jpg', 'K-POPIT 케이팝잇 TV10', 'CC BY 3.0'),
  foto('CARMEN (Hearts2Hearts)', 'Carmen di Musinsa Beauty Festa Pop-Up Store 2025.jpg', 'K-POPIT 케이팝잇 TV10', 'CC BY 3.0'),
  foto('YUHA (Hearts2Hearts)', 'Yuha di Musinsa Beauty Festa Pop-Up Store 2025.jpg', 'K-POPIT 케이팝잇 TV10', 'CC BY 3.0'),
  foto('STELLA (Hearts2Hearts)', 'Stella di Musinsa Beauty Festa Pop-Up Store 2025.jpg', 'K-POPIT 케이팝잇 TV10', 'CC BY 3.0'),
  foto('JUUN (Hearts2Hearts)', 'Juun di Musinsa Beauty Festa Pop-Up Store 2025.jpg', 'K-POPIT 케이팝잇 TV10', 'CC BY 3.0'),
  foto('A-NA (Hearts2Hearts)', 'A-na di Musinsa Beauty Festa Pop-Up Store 2025.jpg', 'K-POPIT 케이팝잇 TV10', 'CC BY 3.0'),
  foto('IAN (Hearts2Hearts)', 'Ian di Musinsa Beauty Festa Pop-Up Store 2025.jpg', 'K-POPIT 케이팝잇 TV10', 'CC BY 3.0'),
  foto('YE-ON (Hearts2Hearts)', 'Ye-on di Musinsa Beauty Festa Pop-Up Store 2025.jpg', 'K-POPIT 케이팝잇 TV10', 'CC BY 3.0'),
]

export const KREDIT_FONT = [
  { nama: 'Figtree', pembuat: 'The Figtree Project Authors (Erik Kennedy)', lisensi: 'SIL OFL 1.1', lisensiUrl: LISENSI['SIL OFL 1.1'], sumber: 'https://github.com/erikdkennedy/figtree' },
  { nama: 'Unbounded', pembuat: 'The Unbounded Project Authors', lisensi: 'SIL OFL 1.1', lisensiUrl: LISENSI['SIL OFL 1.1'], sumber: 'https://github.com/googlefonts/unbounded' },
  { nama: 'Cormorant Garamond, DM Sans, Plus Jakarta Sans, Syne (dimuat dari Google Fonts)', pembuat: 'para pembuat masing-masing font', lisensi: 'SIL OFL 1.1', lisensiUrl: LISENSI['SIL OFL 1.1'], sumber: 'https://fonts.google.com' },
]

export const KREDIT_LIBRARY = [
  ['React, React DOM', 'MIT'],
  ['React Router', 'MIT'],
  ['Vite', 'MIT'],
  ['ExcelJS', 'MIT'],
  ['JSZip', 'MIT (lisensi ganda MIT / GPLv3, dipakai di bawah MIT)'],
  ['Express, cors, dotenv, node-postgres (pg), Nodemailer', 'MIT / MIT-0'],
]
