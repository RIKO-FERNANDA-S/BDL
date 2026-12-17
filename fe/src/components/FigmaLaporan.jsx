import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fetchLaporan, fetchLaporanDetail, fetchLaporanOpsi } from '../services/api'
import { unduhPdf, namaFileAman } from '../utils/laporanExport'
import './FigmaLaporan.css'

// ─────────────────────────────────────────────────────────────
// Helper tanggal & format
// ─────────────────────────────────────────────────────────────
const HARI = [
  { id: 1, short: 'Sen', long: 'Senin' },
  { id: 2, short: 'Sel', long: 'Selasa' },
  { id: 3, short: 'Rab', long: 'Rabu' },
  { id: 4, short: 'Kam', long: 'Kamis' },
  { id: 5, short: 'Jum', long: 'Jumat' },
  { id: 6, short: 'Sab', long: 'Sabtu' },
  { id: 7, short: 'Min', long: 'Minggu' },
]
const BULAN_PENDEK = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const BULAN_PANJANG = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]

const pad = (n) => String(n).padStart(2, '0')
const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const parseISO = (s) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)

const formatTanggal = (iso) => {
  const d = parseISO(iso)
  return `${d.getDate()} ${BULAN_PANJANG[d.getMonth()]} ${d.getFullYear()}`
}
const formatTanggalPendek = (iso) => {
  const d = parseISO(iso)
  return `${d.getDate()} ${BULAN_PENDEK[d.getMonth()]}`
}
const formatBulanPendek = (iso) => {
  const d = parseISO(iso)
  return `${BULAN_PENDEK[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`
}
// Minggu Senin–Minggu, mis. "16 Nov – 22 November 2026"
const labelMinggu = (r) =>
  r.awal_minggu === r.akhir_minggu
    ? formatTanggal(r.awal_minggu)
    : `${formatTanggalPendek(r.awal_minggu)} – ${formatTanggal(r.akhir_minggu)}`

// Minggu & bulan dari server memakai kalender penuh (mis. minggu 26 Okt – 1 Nov).
// Labelnya dipotong ke periode yang dipilih supaya laporan (layar, PDF, Excel)
// tidak menyebut tanggal di luar periode. Angkanya sudah hanya dari dalam periode.
function rapikanKePeriode(lap, dari, sampai) {
  if (!lap) return lap
  const potong = (a, b) => [a < dari ? dari : a, b > sampai ? sampai : b]
  const mingguan = (lap.mingguan || []).map((r) => {
    const [a, b] = potong(String(r.awal_minggu).slice(0, 10), String(r.akhir_minggu).slice(0, 10))
    return { ...r, awal_minggu: a, akhir_minggu: b }
  })
  const bulanan = (lap.bulanan || []).map((r) => {
    const awal = String(r.bulan).slice(0, 10)
    const d = parseISO(awal)
    const akhir = toISO(new Date(d.getFullYear(), d.getMonth() + 1, 0))
    const [a, b] = potong(awal, akhir)
    if (a === awal && b === akhir) return r
    return { ...r, nama_bulan: a === b ? formatTanggal(a) : `${formatTanggalPendek(a)} – ${formatTanggal(b)}` }
  })
  return { ...lap, mingguan, bulanan }
}

// Rentang tanggal pesanan sebuah batch di dalam periode laporan
const tanggalPesananBatch = (b) =>
  !b?.pesanan_pertama
    ? '-'
    : b.pesanan_pertama.slice(0, 10) === String(b.pesanan_terakhir).slice(0, 10)
    ? formatTanggal(b.pesanan_pertama.slice(0, 10))
    : `${formatTanggalPendek(b.pesanan_pertama.slice(0, 10))} – ${formatTanggal(String(b.pesanan_terakhir).slice(0, 10))}`
const pertumbuhanLabel = (v) => (v == null ? '–' : `${v > 0 ? '+' : ''}${Number(v).toLocaleString('id-ID')}%`)
const rupiah = (n) => 'Rp' + Math.round(Number(n) || 0).toLocaleString('id-ID')
const angka = (n) => (Number(n) || 0).toLocaleString('id-ID')
const rupiahRingkas = (n) => {
  const v = Number(n) || 0
  if (v >= 1e9) return `Rp${(v / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 1 })} M`
  if (v >= 1e6) return `Rp${(v / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`
  if (v >= 1e3) return `Rp${(v / 1e3).toLocaleString('id-ID', { maximumFractionDigits: 0 })} rb`
  return rupiah(v)
}

// ─────────────────────────────────────────────────────────────
// Jenis periode laporan: admin memilih jenisnya dulu, lalu isinya
// ─────────────────────────────────────────────────────────────
const PERIOD_TYPES = [
  { id: 'hari', label: 'Per hari' },
  { id: 'bulan', label: 'Per bulan' },
  { id: 'tahun', label: 'Per tahun' },
  { id: 'rentang', label: 'Rentang bebas' },
  { id: 'batch', label: 'Per batch' },
]

const todayDate = () => {
  const n = new Date()
  return new Date(n.getFullYear(), n.getMonth(), n.getDate())
}

// Rentang [dari, sampai] untuk satu periode yang memuat tanggal `d`
function rangeFor(type, d) {
  if (type === 'hari') return [d, d]
  if (type === 'bulan') return [new Date(d.getFullYear(), d.getMonth(), 1), new Date(d.getFullYear(), d.getMonth() + 1, 0)]
  if (type === 'tahun') return [new Date(d.getFullYear(), 0, 1), new Date(d.getFullYear(), 11, 31)]
  return null
}

// Geser periode satu langkah ke belakang (-1) atau ke depan (+1)
function shiftAnchor(type, d, delta) {
  if (type === 'hari') return addDays(d, delta)
  if (type === 'bulan') return new Date(d.getFullYear(), d.getMonth() + delta, 1)
  return new Date(d.getFullYear() + delta, 0, 1)
}

const RENTANG_SHORTCUTS = [
  { days: 7, label: '7 hari terakhir' },
  { days: 30, label: '30 hari terakhir' },
  { days: 90, label: '90 hari terakhir' },
]

const jumlahHari = (dari, sampai) => Math.round((parseISO(sampai) - parseISO(dari)) / 86400000) + 1

const STATUS_LABEL = { PAID: 'Sudah dibayar', UNPAID: 'Belum dibayar', SEMUA: 'Semua pesanan' }
// Jenis stok barang saat dibeli (detail_pesanan.jenis_stok)
const JENIS_LABEL = { PO: 'Pre-Order', READY: 'Ready Stock' }

// Label singkat batch, mis. "Batch 04 · Korea Selatan"
const labelBatch = (b) => (b ? `${b.no_batch}${b.nama_region && b.nama_region !== '-' ? ' · ' + b.nama_region : ''}` : '')
const masaPO = (b) =>
  b?.mulai_po
    ? `${formatTanggalPendek(b.mulai_po)} – ${b.tutup_po ? formatTanggal(b.tutup_po) : '?'}`
    : 'Tanggal belum diatur'

// Pil kecil "PO 2 · Ready 1" untuk satu pesanan
function JenisPills({ po, ready }) {
  return (
    <span className="laporan-jenis-pills">
      {po > 0 && <span className="laporan-jenis-pill is-po">PO {po}</span>}
      {ready > 0 && <span className="laporan-jenis-pill is-ready">Ready {ready}</span>}
      {!po && !ready && <span className="toko-small">-</span>}
    </span>
  )
}

// ─────────────────────────────────────────────────────────────
// Grafik batang SVG (tanpa library)
// ─────────────────────────────────────────────────────────────
function useElementWidth() {
  const ref = useRef(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    if (!ref.current) return undefined
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, width]
}

// Langkah sumbu Y yang "bulat" (1, 2, 5 × 10^n) supaya label mudah dibaca
const TICK_COUNT = 4
function niceStep(maxValue) {
  const raw = maxValue / TICK_COUNT
  if (raw <= 0) return 1
  const exp = Math.pow(10, Math.floor(Math.log10(raw)))
  const f = raw / exp
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10
  return Math.max(1, nice * exp)
}

function BarChart({ data, valueKey, labelFor, tooltipFor, formatAxis, height = 280 }) {
  const [wrapRef, width] = useElementWidth()
  const [hover, setHover] = useState(null)

  const margin = { top: 16, right: 12, bottom: 34, left: 64 }
  const innerW = Math.max(0, width - margin.left - margin.right)
  const innerH = height - margin.top - margin.bottom
  const dataMax = Math.max(0, ...data.map((d) => Number(d[valueKey]) || 0))
  const tickStep = niceStep(dataMax)
  const tickCount = Math.max(1, Math.ceil(dataMax / tickStep))
  const maxVal = tickStep * tickCount
  const ticks = Array.from({ length: tickCount + 1 }, (_, i) => i * tickStep)
  const step = data.length > 0 ? innerW / data.length : 0
  // Batang makin tebal saat jumlah batang yang tampil makin sedikit (grafik diperbesar)
  const barW = Math.max(1, Math.min(72, step * 0.72))
  const maxLabels = Math.max(1, Math.floor(innerW / 58))
  const labelEvery = Math.max(1, Math.ceil(data.length / maxLabels))

  return (
    <div className="laporan-chart" ref={wrapRef}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label="Grafik penjualan">
          <g transform={`translate(${margin.left},${margin.top})`}>
            {ticks.map((t) => {
              const y = innerH - (t / maxVal) * innerH
              return (
                <g key={t}>
                  <line x1={0} x2={innerW} y1={y} y2={y} className="laporan-grid" />
                  <text x={-10} y={y} dy="0.32em" textAnchor="end" className="laporan-axis-text">
                    {formatAxis(t)}
                  </text>
                </g>
              )
            })}
            {data.map((d, i) => {
              const v = Number(d[valueKey]) || 0
              const h = (v / maxVal) * innerH
              const x = i * step + (step - barW) / 2
              return (
                <g key={i}>
                  <rect
                    x={i * step}
                    y={0}
                    width={step}
                    height={innerH}
                    fill="transparent"
                    onMouseEnter={() => setHover(i)}
                    onMouseLeave={() => setHover(null)}
                  />
                  <rect
                    x={x}
                    y={innerH - h}
                    width={barW}
                    height={Math.max(0, h)}
                    rx={Math.min(3, barW / 3)}
                    className={`laporan-bar ${hover === i ? 'is-hover' : ''}`}
                    pointerEvents="none"
                  />
                  {i % labelEvery === 0 && (
                    <text x={i * step + step / 2} y={innerH + 20} textAnchor="middle" className="laporan-axis-text">
                      {labelFor(d)}
                    </text>
                  )}
                </g>
              )
            })}
            <line x1={0} x2={innerW} y1={innerH} y2={innerH} className="laporan-baseline" />
          </g>
        </svg>
      )}
      {hover !== null && data[hover] && (
        <div
          className="laporan-tooltip"
          style={{
            left: Math.min(Math.max(margin.left + hover * step + step / 2, 90), width - 90),
          }}
        >
          {tooltipFor(data[hover])}
        </div>
      )}
    </div>
  )
}

// Daftar batang horizontal untuk per hari / per metode
function HBarList({ rows, labelKey, valueKey, format, subFor }) {
  const max = Math.max(1, ...rows.map((r) => Number(r[valueKey]) || 0))
  if (rows.length === 0) return <div className="laporan-empty-small">Tidak ada data</div>
  return (
    <ul className="laporan-hbar-list">
      {rows.map((r) => (
        <li key={r[labelKey]}>
          <div className="laporan-hbar-head">
            <span>{r[labelKey]}</span>
            <strong>{format(r[valueKey])}</strong>
          </div>
          <div className="laporan-hbar-track">
            <div className="laporan-hbar-fill" style={{ width: `${((Number(r[valueKey]) || 0) / max) * 100}%` }} />
          </div>
          {subFor && <div className="laporan-hbar-sub">{subFor(r)}</div>}
        </li>
      ))}
    </ul>
  )
}

// ─────────────────────────────────────────────────────────────
// Ekspor Excel (.xlsx) — exceljs dimuat hanya saat tombol diklik
// ─────────────────────────────────────────────────────────────
async function exportExcel({ laporan, detail, filter, periodeLabel, jenisPeriode, produkLabel, batchLabel, mode, namaFile }) {
  const [{ default: ExcelJS }, { addNativeCharts, rangeRef }] = await Promise.all([
    import('exceljs'),
    import('../utils/xlsxCharts'),
  ])
  const wb = new ExcelJS.Workbook()
  wb.creator = 'GO Closerz Admin'
  wb.created = new Date()

  const RP = '"Rp"#,##0'
  const headerStyle = (row) => {
    row.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2B1E79' } }
    row.alignment = { vertical: 'middle' }
  }
  const addTable = (ws, startRow, columns, rows) => {
    const head = ws.getRow(startRow)
    columns.forEach((c, i) => {
      head.getCell(i + 1).value = c.header
    })
    headerStyle(head)
    rows.forEach((r, ri) => {
      const row = ws.getRow(startRow + 1 + ri)
      columns.forEach((c, i) => {
        const cell = row.getCell(i + 1)
        cell.value = c.value(r)
        if (c.numFmt) cell.numFmt = c.numFmt
      })
    })
    columns.forEach((c, i) => {
      ws.getColumn(i + 1).width = Math.max(ws.getColumn(i + 1).width || 0, c.width || 14)
    })
    return startRow + rows.length + 1
  }
  const addTotalRow = (ws, rowIdx, cells) => {
    const row = ws.getRow(rowIdx)
    Object.entries(cells).forEach(([col, v]) => {
      const cell = row.getCell(Number(col))
      cell.value = v.value
      if (v.numFmt) cell.numFmt = v.numFmt
    })
    row.font = { bold: true }
    row.border = { top: { style: 'thin' } }
  }

  // Sheet 1: Ringkasan
  const s1 = wb.addWorksheet('Ringkasan')
  s1.getCell('A1').value = 'LAPORAN PENJUALAN — GO CLOSERZ'
  s1.getCell('A1').font = { bold: true, size: 14 }
  const info = [
    ['Jenis periode', jenisPeriode],
    ['Periode', periodeLabel],
    ['Status pembayaran', STATUS_LABEL[filter.status]],
    ['Band & member', produkLabel],
    ['Batch', batchLabel || 'Semua batch'],
    ['Jenis stok', filter.jenis ? JENIS_LABEL[filter.jenis] : 'Pre-Order & Ready Stock'],
    ['Dicetak', new Date().toLocaleString('id-ID')],
  ]
  info.forEach(([k, v], i) => {
    s1.getCell(`A${3 + i}`).value = k
    s1.getCell(`B${3 + i}`).value = v
    s1.getCell(`A${3 + i}`).font = { bold: true }
  })
  const rk = laporan.ringkasan
  addTable(
    s1,
    10,
    [
      { header: 'Indikator', value: () => null, width: 28 },
      { header: 'Nilai', value: () => null, width: 22 },
    ],
    []
  )
  const kpis = [
    ['Total pendapatan', rk.total_pendapatan, RP],
    ['Jumlah pesanan', rk.jumlah_pesanan, '#,##0'],
    ['Barang terjual (pcs)', rk.total_barang, '#,##0'],
    ['Rata-rata per pesanan', rk.rata_rata_pesanan, RP],
    ['Jumlah buyer', rk.jumlah_buyer, '#,##0'],
    ['Hari dengan penjualan', rk.jumlah_hari_aktif, '#,##0'],
  ]
  ;(laporan.jenis_stok || []).forEach((j) => {
    kpis.push([`Kartu ${j.label} (pcs)`, j.total_barang, '#,##0'])
    kpis.push([`Pendapatan ${j.label}`, j.total_pendapatan, RP])
  })
  kpis.forEach(([k, v, fmt], i) => {
    s1.getCell(`A${11 + i}`).value = k
    const c = s1.getCell(`B${11 + i}`)
    c.value = v
    c.numFmt = fmt
  })

  // Sheet 2: Harian
  const s2 = wb.addWorksheet('Penjualan Harian')
  const endHarian = addTable(
    s2,
    1,
    [
      { header: 'Tanggal', value: (r) => formatTanggal(r.tanggal), width: 20 },
      { header: 'Hari', value: (r) => r.nama_hari, width: 10 },
      { header: 'Jumlah Pesanan', value: (r) => r.jumlah_pesanan, width: 16, numFmt: '#,##0' },
      { header: 'Barang Terjual', value: (r) => r.total_barang, width: 16, numFmt: '#,##0' },
      { header: 'Pendapatan', value: (r) => r.total_pendapatan, width: 18, numFmt: RP },
    ],
    laporan.harian
  )
  addTotalRow(s2, endHarian, {
    1: { value: 'TOTAL' },
    3: { value: rk.jumlah_pesanan, numFmt: '#,##0' },
    4: { value: rk.total_barang, numFmt: '#,##0' },
    5: { value: rk.total_pendapatan, numFmt: RP },
  })

  // Sheet 3 & 4: Bulanan dan Mingguan (kolom 4 = Pendapatan, dirujuk grafik)
  const PCT = '0.0"%";-0.0"%"'
  const kolomPeriode = (labelHeader, labelFn) => [
    { header: labelHeader, value: labelFn, width: 24 },
    { header: 'Jumlah Pesanan', value: (r) => r.jumlah_pesanan, width: 16, numFmt: '#,##0' },
    { header: 'Barang Terjual', value: (r) => r.total_barang, width: 16, numFmt: '#,##0' },
    { header: 'Pendapatan', value: (r) => r.total_pendapatan, width: 18, numFmt: RP },
    { header: 'Sudah Dibayar', value: (r) => r.sudah_dibayar, width: 18, numFmt: RP },
    { header: 'Belum Dibayar', value: (r) => r.belum_dibayar, width: 18, numFmt: RP },
    { header: 'Buyer Unik', value: (r) => r.buyer_unik, width: 12, numFmt: '#,##0' },
    { header: 'Rata-rata / Pesanan', value: (r) => r.rata_rata_pesanan, width: 20, numFmt: RP },
    { header: 'Pertumbuhan', value: (r) => (r.pertumbuhan_persen == null ? '-' : r.pertumbuhan_persen), width: 14, numFmt: PCT },
  ]
  const s3 = wb.addWorksheet('Penjualan Bulanan')
  addTable(s3, 1, kolomPeriode('Bulan', (r) => r.nama_bulan), laporan.bulanan)
  const s3b = wb.addWorksheet('Penjualan Mingguan')
  addTable(
    s3b,
    1,
    [
      ...kolomPeriode('Minggu', (r) => labelMinggu(r)),
      { header: 'Batch Berjalan', value: (r) => r.batch_berjalan || '-', width: 16 },
    ],
    laporan.mingguan || []
  )

  // Sheet 4: Per hari, produk, metode
  const s4 = wb.addWorksheet('Analisis')
  let r = addTable(
    s4,
    1,
    [
      { header: 'Hari', value: (x) => x.nama_hari, width: 34 },
      { header: 'Jumlah Pesanan', value: (x) => x.jumlah_pesanan, width: 16, numFmt: '#,##0' },
      { header: 'Pendapatan', value: (x) => x.total_pendapatan, width: 18, numFmt: RP },
    ],
    laporan.per_hari
  )
  const metodeHeaderRow = r + 2
  r = addTable(
    s4,
    metodeHeaderRow,
    [
      { header: 'Metode Pembayaran', value: (x) => x.nama_metode },
      { header: 'Jumlah Pesanan', value: (x) => x.jumlah_pesanan, numFmt: '#,##0' },
      { header: 'Pendapatan', value: (x) => x.total_pendapatan, numFmt: RP },
      { header: 'Porsi Pesanan', value: (x) => x.persen_pesanan, numFmt: PCT },
    ],
    laporan.per_metode
  )
  r = addTable(
    s4,
    r + 2,
    [
      { header: 'Produk Terlaris', value: (x) => x.nama_barang },
      { header: 'Terjual (pcs)', value: (x) => x.jumlah_terjual, numFmt: '#,##0' },
      { header: 'Pendapatan', value: (x) => x.total_pendapatan, numFmt: RP },
    ],
    laporan.produk_terlaris
  )
  const perMember = laporan.per_member || []
  const memberHeaderRow = r + 2
  addTable(
    s4,
    memberHeaderRow,
    [
      { header: 'Band · Member', value: (x) => `${x.nama_band} · ${x.nama_member}` },
      { header: 'Terjual (pcs)', value: (x) => x.jumlah_terjual, numFmt: '#,##0' },
      { header: 'Pendapatan', value: (x) => x.total_pendapatan, numFmt: RP },
      { header: 'Jumlah Pesanan', value: (x) => x.jumlah_pesanan, width: 16, numFmt: '#,##0' },
      { header: 'Peringkat', value: (x) => x.peringkat, width: 11 },
      { header: 'Kartu Lunas', value: (x) => x.terjual_lunas, width: 12, numFmt: '#,##0' },
      { header: 'Uang Masuk', value: (x) => x.pendapatan_lunas, width: 16, numFmt: RP },
      { header: 'Buyer Unik', value: (x) => x.buyer_unik, width: 12, numFmt: '#,##0' },
      { header: 'Kontribusi', value: (x) => x.kontribusi_persen, width: 12, numFmt: PCT },
      { header: 'Produk Terlaris', value: (x) => x.produk_terlaris || '-', width: 44 },
    ],
    perMember
  )

  // Sheet: Per batch (+ tabel Pre-Order vs Ready Stock di bawahnya)
  const perBatch = laporan.per_batch || []
  const sB = wb.addWorksheet('Per Batch')
  const endBatch = addTable(
    sB,
    1,
    [
      { header: 'Batch', value: (x) => x.no_batch, width: 22 },
      { header: 'Region', value: (x) => x.nama_region, width: 15 },
      { header: 'Status Kirim', value: (x) => x.status_pengiriman, width: 16 },
      // Laporan per batch: tampilkan masa PO batch. Periode lain: tanggal pesanan di dalam periode.
      ...(batchLabel
        ? [
            { header: 'Mulai PO', value: (x) => (x.mulai_po ? formatTanggal(x.mulai_po) : '-'), width: 18 },
            { header: 'Tutup PO', value: (x) => (x.tutup_po ? formatTanggal(x.tutup_po) : '-'), width: 18 },
          ]
        : [
            { header: 'Pesanan Pertama', value: (x) => (x.pesanan_pertama ? formatTanggal(x.pesanan_pertama.slice(0, 10)) : '-'), width: 18 },
            { header: 'Pesanan Terakhir', value: (x) => (x.pesanan_terakhir ? formatTanggal(String(x.pesanan_terakhir).slice(0, 10)) : '-'), width: 18 },
          ]),
      { header: 'Pesanan', value: (x) => x.jumlah_pesanan, width: 10, numFmt: '#,##0' },
      { header: 'Pembeli', value: (x) => x.buyer_unik, width: 10, numFmt: '#,##0' },
      { header: 'Kartu PO', value: (x) => x.barang_po, width: 10, numFmt: '#,##0' },
      { header: 'Kartu Ready', value: (x) => x.barang_ready, width: 12, numFmt: '#,##0' },
      { header: 'Total Kartu', value: (x) => x.total_barang, width: 12, numFmt: '#,##0' },
      { header: 'Pendapatan PO', value: (x) => x.pendapatan_po, width: 16, numFmt: RP },
      { header: 'Pendapatan Ready', value: (x) => x.pendapatan_ready, width: 17, numFmt: RP },
      { header: 'Omzet', value: (x) => x.total_pendapatan, width: 16, numFmt: RP },
      { header: 'Sudah Dibayar', value: (x) => x.sudah_dibayar, width: 16, numFmt: RP },
      { header: 'Belum Dibayar', value: (x) => x.belum_dibayar, width: 16, numFmt: RP },
      { header: 'Kontribusi', value: (x) => x.kontribusi_persen, width: 12, numFmt: PCT },
    ],
    perBatch
  )
  if (perBatch.length > 1) {
    const sum = (k) => perBatch.reduce((a, x) => a + (Number(x[k]) || 0), 0)
    addTotalRow(sB, endBatch, {
      1: { value: 'TOTAL' },
      6: { value: sum('jumlah_pesanan'), numFmt: '#,##0' },
      8: { value: sum('barang_po'), numFmt: '#,##0' },
      9: { value: sum('barang_ready'), numFmt: '#,##0' },
      10: { value: sum('total_barang'), numFmt: '#,##0' },
      11: { value: sum('pendapatan_po'), numFmt: RP },
      12: { value: sum('pendapatan_ready'), numFmt: RP },
      13: { value: sum('total_pendapatan'), numFmt: RP },
      14: { value: sum('sudah_dibayar'), numFmt: RP },
      15: { value: sum('belum_dibayar'), numFmt: RP },
    })
  }
  const jenisRows = laporan.jenis_stok || []
  const jenisHeaderRow = endBatch + 3
  addTable(
    sB,
    jenisHeaderRow,
    [
      { header: 'Jenis Stok', value: (x) => x.label },
      { header: 'Pesanan', value: (x) => x.jumlah_pesanan, numFmt: '#,##0' },
      { header: 'Kartu (pcs)', value: (x) => x.total_barang, numFmt: '#,##0' },
      { header: 'Pendapatan', value: (x) => x.total_pendapatan, numFmt: RP },
      { header: 'Porsi Kartu', value: (x) => x.persen_barang, numFmt: PCT },
      { header: 'Porsi Pendapatan', value: (x) => x.persen_pendapatan, numFmt: PCT },
    ],
    jenisRows
  )
  sB.views = [{ state: 'frozen', ySplit: 1 }]

  // Sheet 5: Detail pesanan
  const s5 = wb.addWorksheet('Detail Pesanan')
  const endDetail = addTable(
    s5,
    1,
    [
      { header: 'Kode Pesanan', value: (x) => x.kode_pesanan || '#' + x.order_id, width: 16 },
      { header: 'Tanggal', value: (x) => formatTanggal(x.tanggal), width: 18 },
      { header: 'Hari', value: (x) => x.nama_hari, width: 9 },
      { header: 'Buyer', value: (x) => x.nama_buyer, width: 26 },
      { header: 'Batch', value: (x) => x.no_batch, width: 14 },
      { header: 'Produk', value: (x) => x.daftar_produk, width: 60 },
      { header: 'Jumlah', value: (x) => x.total_barang, width: 9, numFmt: '#,##0' },
      { header: 'Total', value: (x) => x.total_harga, width: 14, numFmt: RP },
      { header: 'Metode', value: (x) => x.nama_metode, width: 14 },
      { header: 'Status', value: (x) => x.status_payment, width: 10 },
      { header: 'Data', value: (x) => (x.is_dummy ? 'Dummy' : 'Asli'), width: 8 },
      { header: 'Kartu PO', value: (x) => x.barang_po, width: 10, numFmt: '#,##0' },
      { header: 'Kartu Ready', value: (x) => x.barang_ready, width: 12, numFmt: '#,##0' },
    ],
    detail
  )
  addTotalRow(s5, endDetail, {
    1: { value: 'TOTAL' },
    7: { value: detail.reduce((a, x) => a + (Number(x.total_barang) || 0), 0), numFmt: '#,##0' },
    8: { value: detail.reduce((a, x) => a + (Number(x.total_harga) || 0), 0), numFmt: RP },
    12: { value: detail.reduce((a, x) => a + (Number(x.barang_po) || 0), 0), numFmt: '#,##0' },
    13: { value: detail.reduce((a, x) => a + (Number(x.barang_ready) || 0), 0), numFmt: '#,##0' },
  })
  s5.views = [{ state: 'frozen', ySplit: 1 }]
  s5.autoFilter = { from: 'A1', to: 'M1' }

  // ── Grafik Excel asli di sheet Ringkasan, merujuk ke sel data sheet lain ──
  const charts = []
  const trendRows = mode === 'bulanan' ? laporan.bulanan : mode === 'mingguan' ? laporan.mingguan || [] : laporan.harian
  if (trendRows.length > 0) {
    const sheet = mode === 'bulanan' ? 'Penjualan Bulanan' : mode === 'mingguan' ? 'Penjualan Mingguan' : 'Penjualan Harian'
    const valCol = mode === 'harian' ? 5 : 4
    const last = 1 + trendRows.length
    charts.push({
      sheetName: 'Ringkasan',
      type: 'bar',
      title: `Pendapatan ${mode === 'bulanan' ? 'per bulan' : mode === 'mingguan' ? 'per minggu' : 'per hari'} (${periodeLabel})`,
      anchor: { fromCol: 3, fromRow: 1, toCol: 15, toRow: 21 },
      valueFormat: RP,
      color: '4D3DB8',
      series: {
        name: 'Pendapatan',
        nameRef: rangeRef(sheet, valCol, 1),
        catRef: rangeRef(sheet, 1, 2, last),
        valRef: rangeRef(sheet, valCol, 2, last),
        categories: trendRows.map((x) =>
          mode === 'bulanan' ? x.nama_bulan : mode === 'mingguan' ? labelMinggu(x) : formatTanggal(x.tanggal)
        ),
        values: trendRows.map((x) => x.total_pendapatan),
      },
    })
  }
  if (laporan.per_hari.length > 0) {
    const last = 1 + laporan.per_hari.length
    charts.push({
      sheetName: 'Ringkasan',
      type: 'bar',
      title: 'Pendapatan per hari dalam minggu',
      anchor: { fromCol: 3, fromRow: 22, toCol: 9, toRow: 40 },
      valueFormat: RP,
      color: '2B1E79',
      series: {
        name: 'Pendapatan',
        nameRef: rangeRef('Analisis', 3, 1),
        catRef: rangeRef('Analisis', 1, 2, last),
        valRef: rangeRef('Analisis', 3, 2, last),
        categories: laporan.per_hari.map((x) => x.nama_hari),
        values: laporan.per_hari.map((x) => x.total_pendapatan),
      },
    })
  }
  if (laporan.per_metode.length > 0) {
    const first = metodeHeaderRow + 1
    const last = metodeHeaderRow + laporan.per_metode.length
    charts.push({
      sheetName: 'Ringkasan',
      type: 'pie',
      title: 'Pendapatan per metode pembayaran',
      anchor: { fromCol: 9, fromRow: 22, toCol: 15, toRow: 40 },
      series: {
        name: 'Pendapatan',
        nameRef: rangeRef('Analisis', 3, metodeHeaderRow),
        catRef: rangeRef('Analisis', 1, first, last),
        valRef: rangeRef('Analisis', 3, first, last),
        categories: laporan.per_metode.map((x) => x.nama_metode),
        values: laporan.per_metode.map((x) => x.total_pendapatan),
      },
    })
  }

  if (perMember.length > 0) {
    const first = memberHeaderRow + 1
    const last = memberHeaderRow + perMember.length
    charts.push({
      sheetName: 'Ringkasan',
      type: 'bar',
      title: `Pendapatan per member (${produkLabel})`,
      anchor: { fromCol: 3, fromRow: 41, toCol: 15, toRow: 60 },
      valueFormat: RP,
      color: '7C3AED',
      series: {
        name: 'Pendapatan',
        nameRef: rangeRef('Analisis', 3, memberHeaderRow),
        catRef: rangeRef('Analisis', 1, first, last),
        valRef: rangeRef('Analisis', 3, first, last),
        categories: perMember.map((x) => `${x.nama_band} · ${x.nama_member}`),
        values: perMember.map((x) => x.total_pendapatan),
      },
    })
  }

  if (perBatch.length > 0) {
    const last = 1 + perBatch.length
    charts.push({
      sheetName: 'Ringkasan',
      type: 'bar',
      title: 'Omzet per batch',
      anchor: { fromCol: 3, fromRow: 61, toCol: 10, toRow: 80 },
      valueFormat: RP,
      color: '0EA5E9',
      series: {
        name: 'Omzet',
        nameRef: rangeRef('Per Batch', 13, 1),
        catRef: rangeRef('Per Batch', 1, 2, last),
        valRef: rangeRef('Per Batch', 13, 2, last),
        categories: perBatch.map((x) => x.no_batch),
        values: perBatch.map((x) => x.total_pendapatan),
      },
    })
  }
  if (jenisRows.some((j) => j.total_barang > 0)) {
    const first = jenisHeaderRow + 1
    const last = jenisHeaderRow + jenisRows.length
    charts.push({
      sheetName: 'Ringkasan',
      type: 'pie',
      title: 'Kartu terjual: Pre-Order vs Ready Stock',
      anchor: { fromCol: 10, fromRow: 61, toCol: 15, toRow: 80 },
      series: {
        name: 'Kartu',
        nameRef: rangeRef('Per Batch', 3, jenisHeaderRow),
        catRef: rangeRef('Per Batch', 1, first, last),
        valRef: rangeRef('Per Batch', 3, first, last),
        categories: jenisRows.map((x) => x.label),
        values: jenisRows.map((x) => x.total_barang),
      },
    })
  }

  const buffer = await wb.xlsx.writeBuffer()
  const blob =
    charts.length > 0
      ? await addNativeCharts(buffer, charts)
      : new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${namaFile}.xlsx`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// ─────────────────────────────────────────────────────────────
// Halaman Laporan Penjualan
// ─────────────────────────────────────────────────────────────
const DETAIL_PAGE_SIZE = 20
const ZOOM_MIN = 7 // grafik paling sempit menampilkan 7 batang

export default function FigmaLaporan() {
  const [initDari, initSampai] = rangeFor('bulan', todayDate())
  const [filter, setFilter] = useState({
    dari: toISO(initDari),
    sampai: toISO(initSampai),
    status: 'PAID',
    band: null, // band_id, null = semua band
    member: null, // member_id, 0 = barang grup/set, null = semua member
    batch: null, // batch_id, hanya terisi saat jenis periode "Per batch"
    jenis: null, // 'PO' | 'READY' | null = semua jenis stok
  })
  const [periodType, setPeriodType] = useState('bulan') // 'hari' | 'bulan' | 'tahun' | 'rentang'
  const [bands, setBands] = useState([]) // [{ band_id, nama_band, nama_lengkap, members: [...] }]
  const [batches, setBatches] = useState([]) // terbaru di depan: [{ batch_id, no_batch, dari, sampai, ... }]

  useEffect(() => {
    fetchLaporanOpsi()
      .then((res) => {
        setBands(Array.isArray(res?.bands) ? res.bands : [])
        setBatches(Array.isArray(res?.batches) ? res.batches : [])
      })
      .catch(() => {
        setBands([])
        setBatches([])
      })
  }, [])
  const [mode, setMode] = useState('harian') // 'harian' | 'bulanan'
  const [metric, setMetric] = useState('total_pendapatan') // atau 'jumlah_pesanan'
  const [zoom, setZoom] = useState({ size: null, start: 0 }) // size null = tampilkan semua
  const [laporan, setLaporan] = useState(null)
  const [detail, setDetail] = useState([])
  const [detailPage, setDetailPage] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [exporting, setExporting] = useState(false)
  const reqIdRef = useRef(0)

  const load = useCallback(async (f) => {
    const id = ++reqIdRef.current
    setLoading(true)
    setError(null)
    try {
      const [lap, det] = await Promise.all([fetchLaporan(f), fetchLaporanDetail(f)])
      if (id !== reqIdRef.current) return
      setLaporan(rapikanKePeriode(lap, f.dari, f.sampai))
      setDetail(Array.isArray(det?.rows) ? det.rows : [])
      setDetailPage(0)
    } catch (err) {
      if (id !== reqIdRef.current) return
      setError(err.message || 'Gagal memuat laporan')
    } finally {
      if (id === reqIdRef.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (filter.dari && filter.sampai && filter.dari <= filter.sampai) {
      load(filter)
    }
  }, [filter, load])

  // Rentang panjang (> 62 hari) otomatis ditampilkan per bulan
  useEffect(() => {
    if (!filter.dari || !filter.sampai) return
    const days = (parseISO(filter.sampai) - parseISO(filter.dari)) / 86400000 + 1
    setMode(days > 62 ? 'bulanan' : 'harian')
  }, [filter.dari, filter.sampai])

  // Filter atau mode grafik berganti → zoom kembali ke tampilan penuh
  useEffect(() => {
    setZoom({ size: null, start: 0 })
  }, [filter, mode])

  const setRange = (dari, sampai) => setFilter((f) => ({ ...f, dari: toISO(dari), sampai: toISO(sampai) }))

  // Tanggal acuan periode: hari ini bila termasuk rentang aktif, selain itu tanggal awal
  const anchorDate = () => {
    const t = todayDate()
    const iso = toISO(t)
    return iso >= filter.dari && iso <= filter.sampai ? t : parseISO(filter.dari)
  }

  // ── Per batch: rentang tanggal mengikuti masa PO + semua pesanan batch tersebut ──
  const selectedBatch = batches.find((b) => b.batch_id === filter.batch) || null
  const applyBatch = (b) => {
    if (!b) return
    const fallback = toISO(todayDate())
    const dari = b.dari || fallback
    const sampai = b.sampai && b.sampai >= dari ? b.sampai : dari
    setFilter((f) => ({ ...f, batch: b.batch_id, dari, sampai }))
  }
  const pickBatch = (value) => applyBatch(batches.find((b) => b.batch_id === Number(value)))
  const batchIndex = selectedBatch ? batches.indexOf(selectedBatch) : -1
  // daftar diurutkan terbaru dulu → "sebelumnya" (lebih lama) = indeks berikutnya
  const shiftBatch = (delta) => applyBatch(batches[batchIndex - delta])

  const changePeriodType = (type) => {
    setPeriodType(type)
    if (type === 'batch') {
      const pick =
        selectedBatch ||
        batches.find((b) => b.is_active && b.jumlah_pesanan > 0) ||
        batches.find((b) => b.jumlah_pesanan > 0) ||
        batches[0]
      applyBatch(pick)
      return
    }
    if (filter.batch !== null) setFilter((f) => ({ ...f, batch: null }))
    if (type === 'rentang') return // rentang bebas memakai tanggal yang sedang aktif
    const [d1, d2] = rangeFor(type, anchorDate())
    setRange(d1, d2)
  }

  // Dari tabel "Penjualan per batch": buka laporan lengkap satu batch
  const openBatch = (batchId) => {
    const b = batches.find((x) => x.batch_id === batchId)
    if (!b) return
    setPeriodType('batch')
    applyBatch(b)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const goTo = (date) => {
    const [d1, d2] = rangeFor(periodType, date)
    setRange(d1, d2)
  }

  const shiftPeriod = (delta) => goTo(shiftAnchor(periodType, parseISO(filter.dari), delta))

  const pickMonth = (year, monthIdx) => goTo(new Date(year, monthIdx, 1))

  // ── Filter band & member ──
  const allMembers = useMemo(
    () => bands.flatMap((b) => b.members.map((m) => ({ ...m, band_id: b.band_id, nama_band: b.nama_band }))),
    [bands]
  )
  const selectedBand = bands.find((b) => b.band_id === filter.band) || null
  const selectedMember = allMembers.find((m) => m.member_id === filter.member) || null
  const memberChoices = selectedBand ? allMembers.filter((m) => m.band_id === selectedBand.band_id) : allMembers

  const pickBand = (value) => {
    const band = value === '' ? null : Number(value)
    setFilter((f) => {
      // member dari band lain otomatis dilepas
      const keepMember =
        f.member === 0 || f.member === null || band === null
          ? f.member
          : allMembers.some((m) => m.member_id === f.member && m.band_id === band)
          ? f.member
          : null
      return { ...f, band, member: keepMember }
    })
  }

  const pickMember = (value) => {
    const member = value === '' ? null : Number(value)
    const owner = allMembers.find((m) => m.member_id === member)
    // memilih member otomatis memilih band-nya juga
    setFilter((f) => ({ ...f, member, band: owner ? owner.band_id : f.band }))
  }

  const produkLabel = (() => {
    const bandPart = selectedBand ? selectedBand.nama_band : 'Semua band'
    if (filter.member === 0) return `${bandPart} · Barang grup / set`
    if (selectedMember) return `${selectedMember.nama_band} · ${selectedMember.nama_member}`
    return selectedBand ? `${bandPart} · Semua member` : 'Semua band & member'
  })()
  const produkFiltered = filter.band !== null || filter.member !== null
  const filterLabel = `${STATUS_LABEL[filter.status]} · ${produkLabel}${filter.jenis ? ' · Hanya ' + JENIS_LABEL[filter.jenis] : ''}`

  const rangeInvalid = filter.dari > filter.sampai
  const periodeLabel =
    filter.dari === filter.sampai
      ? formatTanggal(filter.dari)
      : `${formatTanggal(filter.dari)} – ${formatTanggal(filter.sampai)}`
  const dariDate = parseISO(filter.dari)
  const thisYear = todayDate().getFullYear()
  const yearOptions = useMemo(() => {
    const from = Math.min(2024, dariDate.getFullYear())
    const to = Math.max(thisYear + 1, dariDate.getFullYear())
    return Array.from({ length: to - from + 1 }, (_, i) => from + i)
  }, [dariDate.getFullYear(), thisYear]) // eslint-disable-line react-hooks/exhaustive-deps

  // Judul periode yang mudah dibaca admin
  const periodeJudul = rangeInvalid
    ? 'Rentang tanggal tidak valid'
    : periodType === 'batch'
    ? selectedBatch
      ? labelBatch(selectedBatch)
      : 'Belum ada batch'
    : periodType === 'hari'
    ? `${HARI[(dariDate.getDay() + 6) % 7].long}, ${formatTanggal(filter.dari)}`
    : periodType === 'bulan'
    ? `${BULAN_PANJANG[dariDate.getMonth()]} ${dariDate.getFullYear()}`
    : periodType === 'tahun'
    ? `Tahun ${dariDate.getFullYear()}`
    : periodeLabel
  const periodeSub = rangeInvalid
    ? 'Tanggal awal tidak boleh melebihi tanggal akhir.'
    : periodType === 'batch'
    ? selectedBatch
      ? `Masa PO ${masaPO(selectedBatch)} · Status kirim: ${selectedBatch.status_pengiriman}`
      : 'Tambahkan batch di menu Batch terlebih dahulu.'
    : periodType === 'hari'
    ? '1 hari'
    : periodType === 'rentang'
    ? `${jumlahHari(filter.dari, filter.sampai)} hari`
    : `${formatTanggal(filter.dari)} – ${formatTanggal(filter.sampai)} · ${jumlahHari(filter.dari, filter.sampai)} hari`
  const isCurrentPeriod =
    periodType !== 'rentang' && periodType !== 'batch' && toISO(todayDate()) >= filter.dari && toISO(todayDate()) <= filter.sampai
  const currentLabel = { hari: 'Hari ini', bulan: 'Bulan ini', tahun: 'Tahun ini' }[periodType]
  const prevLabel = { hari: 'Hari sebelumnya', bulan: 'Bulan sebelumnya', tahun: 'Tahun sebelumnya' }[periodType]
  const nextLabel = { hari: 'Hari berikutnya', bulan: 'Bulan berikutnya', tahun: 'Tahun berikutnya' }[periodType]
  const activeShortcut =
    periodType === 'rentang' && filter.sampai === toISO(todayDate())
      ? RENTANG_SHORTCUTS.find((s) => jumlahHari(filter.dari, filter.sampai) === s.days)?.days
      : null

  const chartData = laporan
    ? mode === 'harian'
      ? laporan.harian
      : mode === 'mingguan'
      ? laporan.mingguan || []
      : laporan.bulanan
    : []
  const modeLabel = { harian: 'per hari', mingguan: 'per minggu', bulanan: 'per bulan' }[mode]

  // ── Zoom grafik: atur berapa batang yang tampil & geser jendelanya ──
  const chartTotal = chartData.length
  const zoomMin = Math.min(ZOOM_MIN, chartTotal)
  const zoomSize = zoom.size ? Math.min(Math.max(zoom.size, zoomMin), chartTotal) : chartTotal
  const zoomStart = Math.min(Math.max(zoom.start, 0), Math.max(0, chartTotal - zoomSize))
  const chartVisible = chartData.slice(zoomStart, zoomStart + zoomSize)
  const canZoom = chartTotal > ZOOM_MIN
  const isZoomed = zoomSize < chartTotal
  const satuanZoom = { harian: 'hari', mingguan: 'minggu', bulanan: 'bulan' }[mode]

  // Ubah lebar tampilan sambil menjaga titik tengah tetap di tempat
  const setZoomSize = (size) => {
    const next = Math.min(Math.max(Math.round(size), zoomMin), chartTotal)
    const center = zoomStart + zoomSize / 2
    setZoom({ size: next >= chartTotal ? null : next, start: Math.round(center - next / 2) })
  }
  const panZoom = (delta) => setZoom((z) => ({ ...z, size: zoomSize, start: zoomStart + delta }))
  const zoomLabel = (d) =>
    mode === 'harian' ? formatTanggalPendek(d.tanggal) : mode === 'mingguan' ? formatTanggalPendek(d.awal_minggu) : formatBulanPendek(d.bulan)
  const metricIsMoney = metric === 'total_pendapatan'
  const rk = laporan?.ringkasan
  const detailPages = Math.max(1, Math.ceil(detail.length / DETAIL_PAGE_SIZE))
  const dummyCount = detail.filter((d) => d.is_dummy).length
  const jenisRows = laporan?.jenis_stok || []
  const jenisPO = jenisRows.find((j) => j.jenis_stok === 'PO')
  const jenisReady = jenisRows.find((j) => j.jenis_stok === 'READY')
  const perBatch = laporan?.per_batch || []

  // Nama file mengikuti periode yang dipilih, mis. laporan-penjualan_November-2026
  const namaFileLaporan = (() => {
    if (periodType === 'batch' && selectedBatch) {
      return `laporan-penjualan_${namaFileAman(labelBatch(selectedBatch).split(' · ')[0])}`
    }
    if (periodType === 'hari') return `laporan-penjualan_${filter.dari}`
    if (periodType === 'bulan') {
      const bulan = dariDate.toLocaleDateString('id-ID', { month: 'long' })
      return `laporan-penjualan_${namaFileAman(`${bulan} ${dariDate.getFullYear()}`)}`
    }
    if (periodType === 'tahun') return `laporan-penjualan_${dariDate.getFullYear()}`
    return `laporan-penjualan_${filter.dari}_sd_${filter.sampai}`
  })()
  const jenisPeriodeLabel = PERIOD_TYPES.find((p) => p.id === periodType)?.label || 'Rentang bebas'

  const handleExport = async () => {
    if (!laporan) return
    setExporting(true)
    try {
      await exportExcel({
        laporan,
        detail,
        filter,
        periodeLabel,
        jenisPeriode: jenisPeriodeLabel,
        produkLabel,
        batchLabel: periodType === 'batch' && selectedBatch ? labelBatch(selectedBatch) : null,
        mode,
        namaFile: namaFileLaporan,
      })
    } catch (err) {
      setError('Gagal membuat file Excel: ' + (err.message || err))
    } finally {
      setExporting(false)
    }
  }

  return (
    <section className="laporan">
      {/* ── FILTER ── */}
      <div className="figma-admin-panel laporan-filter laporan-noprint">
        {/* LANGKAH 1: jenis periode */}
        <div className="laporan-step">
          <div className="laporan-step-label">
            <span className="laporan-step-no">1</span>
            Pilih jenis periode
          </div>
          <div className="laporan-period-tabs" role="tablist" aria-label="Jenis periode laporan">
            {PERIOD_TYPES.map((p) => (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={periodType === p.id}
                className={periodType === p.id ? 'is-active' : ''}
                onClick={() => changePeriodType(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* LANGKAH 2: isi periode */}
        <div className="laporan-step">
          <div className="laporan-step-label">
            <span className="laporan-step-no">2</span>
            {periodType === 'hari' && 'Pilih tanggal'}
            {periodType === 'bulan' && 'Pilih bulan & tahun'}
            {periodType === 'tahun' && 'Pilih tahun'}
            {periodType === 'rentang' && 'Tentukan tanggal awal & akhir'}
            {periodType === 'batch' && 'Pilih batch'}
          </div>

          {periodType === 'batch' ? (
            batches.length === 0 ? (
              <p className="laporan-hint">Belum ada batch di database. Tambahkan dulu lewat menu Batch.</p>
            ) : (
              <div className="laporan-picker">
                <button
                  type="button"
                  className="laporan-nav-btn"
                  onClick={() => shiftBatch(-1)}
                  disabled={batchIndex < 0 || batchIndex >= batches.length - 1}
                  aria-label="Batch sebelumnya"
                  title="Batch sebelumnya"
                >
                  ‹
                </button>
                <select
                  className="admin-db-select laporan-picker-input laporan-batch-select"
                  aria-label="Batch"
                  value={filter.batch ?? ''}
                  onChange={(e) => pickBatch(e.target.value)}
                >
                  {batches.map((b) => (
                    <option key={b.batch_id} value={b.batch_id}>
                      {labelBatch(b)}
                      {b.is_active ? ' (aktif)' : ''} — {b.jumlah_pesanan} pesanan
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="laporan-nav-btn"
                  onClick={() => shiftBatch(1)}
                  disabled={batchIndex <= 0}
                  aria-label="Batch berikutnya"
                  title="Batch berikutnya"
                >
                  ›
                </button>
              </div>
            )
          ) : periodType !== 'rentang' ? (
            <div className="laporan-picker">
              <button
                type="button"
                className="laporan-nav-btn"
                onClick={() => shiftPeriod(-1)}
                aria-label={prevLabel}
                title={prevLabel}
              >
                ‹
              </button>

              {periodType === 'hari' && (
                <input
                  type="date"
                  className="admin-db-input laporan-picker-input"
                  aria-label="Tanggal laporan"
                  value={filter.dari}
                  onChange={(e) => e.target.value && goTo(parseISO(e.target.value))}
                />
              )}
              {periodType === 'bulan' && (
                <>
                  <select
                    className="admin-db-select laporan-picker-input"
                    aria-label="Bulan"
                    value={dariDate.getMonth()}
                    onChange={(e) => pickMonth(dariDate.getFullYear(), Number(e.target.value))}
                  >
                    {BULAN_PANJANG.map((b, i) => (
                      <option key={b} value={i}>
                        {b}
                      </option>
                    ))}
                  </select>
                  <select
                    className="admin-db-select laporan-picker-input is-year"
                    aria-label="Tahun"
                    value={dariDate.getFullYear()}
                    onChange={(e) => pickMonth(Number(e.target.value), dariDate.getMonth())}
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </>
              )}
              {periodType === 'tahun' && (
                <select
                  className="admin-db-select laporan-picker-input is-year"
                  aria-label="Tahun"
                  value={dariDate.getFullYear()}
                  onChange={(e) => goTo(new Date(Number(e.target.value), 0, 1))}
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                className="laporan-nav-btn"
                onClick={() => shiftPeriod(1)}
                aria-label={nextLabel}
                title={nextLabel}
              >
                ›
              </button>
              <button
                type="button"
                className="laporan-chip"
                onClick={() => goTo(todayDate())}
                disabled={isCurrentPeriod}
              >
                {currentLabel}
              </button>
            </div>
          ) : (
            <div className="laporan-picker is-range">
              <label className="laporan-field">
                <span>Dari</span>
                <input
                  type="date"
                  className="admin-db-input"
                  value={filter.dari}
                  max={filter.sampai}
                  onChange={(e) => e.target.value && setFilter((f) => ({ ...f, dari: e.target.value }))}
                />
              </label>
              <span className="laporan-range-sep" aria-hidden="true">
                –
              </span>
              <label className="laporan-field">
                <span>Sampai</span>
                <input
                  type="date"
                  className="admin-db-input"
                  value={filter.sampai}
                  min={filter.dari}
                  onChange={(e) => e.target.value && setFilter((f) => ({ ...f, sampai: e.target.value }))}
                />
              </label>
              <div className="laporan-chips laporan-range-shortcuts">
                {RENTANG_SHORTCUTS.map((s) => (
                  <button
                    key={s.days}
                    type="button"
                    className={`laporan-chip ${activeShortcut === s.days ? 'is-active' : ''}`}
                    onClick={() => setRange(addDays(todayDate(), -(s.days - 1)), todayDate())}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* LANGKAH 3: saring data (band, member, status bayar) */}
        <div className="laporan-step">
          <div className="laporan-step-label">
            <span className="laporan-step-no">3</span>
            Saring data
            <span className="laporan-step-optional">opsional</span>
          </div>
          <div className="laporan-picker laporan-band-picker">
            <label className="laporan-field">
              <span>Status pembayaran</span>
              <select
                className="admin-db-select"
                value={filter.status}
                onChange={(e) => setFilter((f) => ({ ...f, status: e.target.value }))}
              >
                <option value="PAID">Sudah dibayar (PAID)</option>
                <option value="UNPAID">Belum dibayar (UNPAID)</option>
                <option value="SEMUA">Semua pesanan</option>
              </select>
            </label>
            <label className="laporan-field">
              <span>Band</span>
              <select
                className="admin-db-select"
                value={filter.band ?? ''}
                onChange={(e) => pickBand(e.target.value)}
              >
                <option value="">Semua band</option>
                {bands.map((b) => (
                  <option key={b.band_id} value={b.band_id}>
                    {b.nama_band}
                    {b.nama_lengkap && b.nama_lengkap !== b.nama_band ? ` (${b.nama_lengkap})` : ''}
                  </option>
                ))}
              </select>
            </label>
            <label className="laporan-field">
              <span>Member</span>
              <select
                className="admin-db-select"
                value={filter.member ?? ''}
                onChange={(e) => pickMember(e.target.value)}
              >
                <option value="">{selectedBand ? `Semua member ${selectedBand.nama_band}` : 'Semua member'}</option>
                {selectedBand
                  ? memberChoices.map((m) => (
                      <option key={m.member_id} value={m.member_id}>
                        {m.nama_member}
                      </option>
                    ))
                  : bands.map((b) => (
                      <optgroup key={b.band_id} label={b.nama_band}>
                        {b.members.map((m) => (
                          <option key={m.member_id} value={m.member_id}>
                            {m.nama_member}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                <option value="0">Barang grup / set (tanpa member)</option>
              </select>
            </label>
            <label className="laporan-field">
              <span>Jenis stok</span>
              <select
                className="admin-db-select"
                value={filter.jenis ?? ''}
                onChange={(e) => setFilter((f) => ({ ...f, jenis: e.target.value || null }))}
              >
                <option value="">Pre-Order &amp; Ready Stock</option>
                <option value="PO">Hanya Pre-Order</option>
                <option value="READY">Hanya Ready Stock</option>
              </select>
            </label>
            {produkFiltered && (
              <button
                type="button"
                className="laporan-chip laporan-reset-produk"
                onClick={() => setFilter((f) => ({ ...f, band: null, member: null }))}
              >
                Reset band &amp; member
              </button>
            )}
          </div>
          {bands.length === 0 && (
            <p className="laporan-hint">
              Belum ada data band di database. Jalankan <code>npm run sql:laporan</code> di folder <code>be</code>.
            </p>
          )}
        </div>

        <div className="laporan-actions">
          <div className={`laporan-summary ${rangeInvalid ? 'is-error' : ''}`} aria-live="polite">
            <span className="laporan-summary-eyebrow">{loading ? 'Memuat laporan…' : 'Laporan untuk'}</span>
            <strong className="laporan-summary-title">{periodeJudul}</strong>
            <span className="laporan-summary-sub">{periodeSub}</span>
            <span
              className={`laporan-summary-produk ${produkFiltered || filter.jenis || filter.status !== 'PAID' ? 'is-filtered' : ''}`}
            >
              {filterLabel}
            </span>
          </div>
          <div className="laporan-actions-btns">
            <button
              type="button"
              className="figma-admin-btn-secondary"
              onClick={() => unduhPdf(namaFileLaporan)}
              disabled={!laporan || loading}
              title="Buka dialog cetak, lalu pilih Simpan sebagai PDF"
            >
              PDF
            </button>
            <button
              type="button"
              className="figma-admin-btn-primary"
              onClick={handleExport}
              disabled={!laporan || loading || exporting}
            >
              {exporting ? 'Membuat file…' : 'Excel'}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="admin-db-feedback is-error laporan-noprint" role="alert">
          <span>{error}</span>
        </div>
      )}

      {/* ── KOP CETAK (hanya tampil saat print) ── */}
      <div className="laporan-print-head">
        <h1>Laporan Penjualan — GO Closerz</h1>
        <p>
          {selectedBatch && periodType === 'batch' ? `Batch: ${labelBatch(selectedBatch)} · ` : ''}Periode: {periodeLabel} ·{' '}
          {filterLabel}
        </p>
        <p>Dicetak: {new Date().toLocaleString('id-ID')}</p>
      </div>

      {laporan && (
        <div className={`laporan-body ${loading ? 'is-loading' : ''}`}>
          {/* ── KPI ── */}
          <div className="laporan-kpis">
            <div className="laporan-kpi is-main">
              <span>Total pendapatan</span>
              <strong>{rupiah(rk.total_pendapatan)}</strong>
              <small>Uang masuk dari barang yang terjual</small>
            </div>
            <div className="laporan-kpi">
              <span>Pesanan</span>
              <strong>{angka(rk.jumlah_pesanan)}</strong>
              <small>Jumlah transaksi</small>
            </div>
            <div className="laporan-kpi">
              <span>Barang terjual</span>
              <strong>{angka(rk.total_barang)} pcs</strong>
              <small>Total photocard</small>
            </div>
            <div className="laporan-kpi">
              <span>Rata-rata</span>
              <strong>{rupiah(rk.rata_rata_pesanan)}</strong>
              <small>Belanja per pesanan</small>
            </div>
            <div className="laporan-kpi">
              <span>Pembeli</span>
              <strong>{angka(rk.jumlah_buyer)}</strong>
              <small>Orang berbeda</small>
            </div>
          </div>

          {/* ── PRE-ORDER vs READY STOCK ── */}
          <div className="figma-admin-panel laporan-card">
            <div>
              <h3 className="laporan-card-title">Pre-Order vs Ready Stock</h3>
              <p className="laporan-card-sub">
                Dihitung dari jenis kartu saat dibeli. Satu pesanan bisa berisi keduanya.
              </p>
            </div>
            <div className="laporan-jenis">
              {[jenisPO, jenisReady].filter(Boolean).map((j) => (
                <div key={j.jenis_stok} className={`laporan-jenis-item ${j.jenis_stok === 'PO' ? 'is-po' : 'is-ready'}`}>
                  <span className="laporan-jenis-label">
                    <i className="laporan-jenis-dot" aria-hidden="true" />
                    {j.label}
                  </span>
                  <strong>{angka(j.total_barang)} kartu</strong>
                  <small>
                    {rupiah(j.total_pendapatan)} · {angka(j.jumlah_pesanan)} pesanan
                  </small>
                  <small>
                    {(j.persen_barang || 0).toLocaleString('id-ID')}% dari kartu terjual ·{' '}
                    {(j.persen_pendapatan || 0).toLocaleString('id-ID')}% dari pendapatan
                  </small>
                </div>
              ))}
            </div>
            {(jenisPO?.total_barang || 0) + (jenisReady?.total_barang || 0) > 0 && (
              <div
                className="laporan-jenis-bar"
                role="img"
                aria-label={`Pre-Order ${jenisPO?.persen_barang || 0}%, Ready Stock ${jenisReady?.persen_barang || 0}% dari kartu terjual`}
              >
                <div className="is-po" style={{ width: `${jenisPO?.persen_barang || 0}%` }} />
                <div className="is-ready" style={{ width: `${jenisReady?.persen_barang || 0}%` }} />
              </div>
            )}
          </div>

          {/* ── GRAFIK ── */}
          <div className="figma-admin-panel laporan-card">
            <div className="laporan-card-head">
              <div>
                <h3 className="laporan-card-title">
                  Grafik {metricIsMoney ? 'pendapatan' : 'jumlah pesanan'} {modeLabel}
                </h3>
                <p className="laporan-card-sub laporan-noprint">Arahkan kursor ke batang untuk melihat angkanya.</p>
              </div>
              <div className="laporan-toggles laporan-noprint">
                <div className="laporan-seg" role="group" aria-label="Satuan waktu grafik">
                  <button type="button" className={mode === 'harian' ? 'is-active' : ''} onClick={() => setMode('harian')}>
                    Harian
                  </button>
                  <button type="button" className={mode === 'mingguan' ? 'is-active' : ''} onClick={() => setMode('mingguan')}>
                    Mingguan
                  </button>
                  <button type="button" className={mode === 'bulanan' ? 'is-active' : ''} onClick={() => setMode('bulanan')}>
                    Bulanan
                  </button>
                </div>
                <div className="laporan-seg" role="group" aria-label="Nilai grafik">
                  <button
                    type="button"
                    className={metric === 'total_pendapatan' ? 'is-active' : ''}
                    onClick={() => setMetric('total_pendapatan')}
                  >
                    Pendapatan
                  </button>
                  <button
                    type="button"
                    className={metric === 'jumlah_pesanan' ? 'is-active' : ''}
                    onClick={() => setMetric('jumlah_pesanan')}
                  >
                    Pesanan
                  </button>
                </div>
              </div>
            </div>
            {chartData.length === 0 ? (
              <div className="laporan-empty-small">Tidak ada tanggal yang cocok dengan filter.</div>
            ) : (
              <BarChart
                data={chartVisible}
                valueKey={metric}
                labelFor={zoomLabel}
                formatAxis={(v) => (metricIsMoney ? rupiahRingkas(v) : angka(Math.round(v)))}
                tooltipFor={(d) => (
                  <>
                    <div className="laporan-tooltip-title">
                      {mode === 'harian'
                        ? `${d.nama_hari}, ${formatTanggal(d.tanggal)}`
                        : mode === 'mingguan'
                        ? `${labelMinggu(d)}${d.batch_berjalan ? ' · ' + d.batch_berjalan : ''}`
                        : d.nama_bulan}
                    </div>
                    <div>
                      Pendapatan <strong>{rupiah(d.total_pendapatan)}</strong>
                    </div>
                    <div>
                      Pesanan <strong>{angka(d.jumlah_pesanan)}</strong> · Barang <strong>{angka(d.total_barang)}</strong>
                    </div>
                  </>
                )}
              />
            )}

            {/* Kontrol zoom: perpendek / perpanjang rentang grafik */}
            {canZoom && (
              <div className="laporan-zoom laporan-noprint">
                <div className="laporan-zoom-row">
                  <span className="laporan-zoom-label">Lebar tampilan</span>
                  <button
                    type="button"
                    className="laporan-zoom-btn"
                    onClick={() => setZoomSize(zoomSize / 0.6)}
                    disabled={!isZoomed}
                    aria-label="Perkecil grafik (tampilkan lebih banyak)"
                    title="Tampilkan lebih banyak (batang lebih tipis)"
                  >
                    −
                  </button>
                  <input
                    type="range"
                    className="laporan-zoom-range is-size"
                    min={zoomMin}
                    max={chartTotal}
                    step={1}
                    // slider dibalik: geser ke kanan = lebih sedikit batang = lebih tebal
                    value={chartTotal + zoomMin - zoomSize}
                    onChange={(e) => setZoomSize(chartTotal + zoomMin - Number(e.target.value))}
                    aria-label={`Jumlah ${satuanZoom} yang ditampilkan`}
                    aria-valuetext={`${zoomSize} ${satuanZoom}`}
                  />
                  <button
                    type="button"
                    className="laporan-zoom-btn"
                    onClick={() => setZoomSize(zoomSize * 0.6)}
                    disabled={zoomSize <= zoomMin}
                    aria-label="Perbesar grafik (tampilkan lebih sedikit)"
                    title="Tampilkan lebih sedikit (batang lebih tebal)"
                  >
                    +
                  </button>
                  <span className="laporan-zoom-count">
                    {zoomSize} dari {chartTotal} {satuanZoom}
                  </span>
                  {isZoomed && (
                    <button type="button" className="laporan-chip" onClick={() => setZoom({ size: null, start: 0 })}>
                      Tampilkan semua
                    </button>
                  )}
                </div>

                {isZoomed && (
                  <div className="laporan-zoom-row">
                    <span className="laporan-zoom-label">Geser</span>
                    <button
                      type="button"
                      className="laporan-zoom-btn"
                      onClick={() => panZoom(-Math.max(1, Math.round(zoomSize / 2)))}
                      disabled={zoomStart <= 0}
                      aria-label="Geser ke periode sebelumnya"
                    >
                      ‹
                    </button>
                    <input
                      type="range"
                      className="laporan-zoom-range"
                      min={0}
                      max={chartTotal - zoomSize}
                      step={1}
                      value={zoomStart}
                      onChange={(e) => setZoom({ size: zoomSize, start: Number(e.target.value) })}
                      aria-label="Geser rentang grafik"
                    />
                    <button
                      type="button"
                      className="laporan-zoom-btn"
                      onClick={() => panZoom(Math.max(1, Math.round(zoomSize / 2)))}
                      disabled={zoomStart >= chartTotal - zoomSize}
                      aria-label="Geser ke periode berikutnya"
                    >
                      ›
                    </button>
                    <span className="laporan-zoom-count">
                      {zoomLabel(chartVisible[0])} – {zoomLabel(chartVisible[chartVisible.length - 1])}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ── RINCIAN PER BULAN / MINGGU (Laporan 2a & 2b) ── */}
          {mode !== 'harian' && (
            <div className="figma-admin-panel laporan-card">
              <h3 className="laporan-card-title">Rincian {modeLabel}</h3>
              <p className="laporan-card-sub">
                Pertumbuhan dibandingkan dengan {mode === 'mingguan' ? 'minggu' : 'bulan'} sebelumnya.
                {mode === 'mingguan' && ' Minggu dihitung Senin–Minggu.'}
              </p>
              <div className="laporan-table-wrap">
                <table className="laporan-table">
                  <thead>
                    <tr>
                      <th>{mode === 'mingguan' ? 'Minggu' : 'Bulan'}</th>
                      {mode === 'mingguan' && <th>Batch berjalan</th>}
                      <th className="is-num">Pesanan</th>
                      <th className="is-num">Kartu</th>
                      <th className="is-num">Omzet</th>
                      <th className="is-num">Sudah dibayar</th>
                      <th className="is-num">Belum dibayar</th>
                      <th className="is-num">Pembeli</th>
                      <th className="is-num">Rata-rata</th>
                      <th className="is-num">Pertumbuhan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {chartData.map((r) => (
                      <tr key={r.bulan || r.awal_minggu}>
                        <td className="is-nowrap">{mode === 'mingguan' ? labelMinggu(r) : r.nama_bulan}</td>
                        {mode === 'mingguan' && <td className="is-nowrap">{r.batch_berjalan || '-'}</td>}
                        <td className="is-num">{angka(r.jumlah_pesanan)}</td>
                        <td className="is-num">{angka(r.total_barang)}</td>
                        <td className="is-num is-nowrap">
                          <strong>{rupiah(r.total_pendapatan)}</strong>
                        </td>
                        <td className="is-num is-nowrap">{rupiah(r.sudah_dibayar)}</td>
                        <td className="is-num is-nowrap">{rupiah(r.belum_dibayar)}</td>
                        <td className="is-num">{angka(r.buyer_unik)}</td>
                        <td className="is-num is-nowrap">{rupiah(r.rata_rata_pesanan)}</td>
                        <td
                          className={`is-num is-nowrap laporan-growth ${
                            r.pertumbuhan_persen > 0 ? 'is-up' : r.pertumbuhan_persen < 0 ? 'is-down' : ''
                          }`}
                        >
                          {pertumbuhanLabel(r.pertumbuhan_persen)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── PENJUALAN PER BATCH ── */}
          <div className="figma-admin-panel laporan-card">
            <h3 className="laporan-card-title">Penjualan per batch</h3>
            <p className="laporan-card-sub">
              {periodType === 'batch'
                ? 'Rekap batch yang sedang dilihat.'
                : 'Batch yang punya penjualan pada laporan ini, terbaru di atas. Klik "Lihat" untuk laporan lengkap satu batch.'}
            </p>
            {perBatch.length === 0 ? (
              <div className="laporan-empty-small">Tidak ada data</div>
            ) : (
              <div className="laporan-table-wrap">
                <table className="laporan-table">
                  <thead>
                    <tr>
                      <th>Batch</th>
                      <th>{periodType === 'batch' ? 'Masa PO' : 'Tanggal pesanan'}</th>
                      <th>Status kirim</th>
                      <th className="is-num">Pesanan</th>
                      <th className="is-num">Kartu PO</th>
                      <th className="is-num">Kartu Ready</th>
                      <th className="is-num">Omzet</th>
                      <th className="is-num">Sudah dibayar</th>
                      <th className="is-num">Belum dibayar</th>
                      <th>Kontribusi</th>
                      {periodType !== 'batch' && <th className="laporan-noprint" aria-label="Aksi" />}
                    </tr>
                  </thead>
                  <tbody>
                    {perBatch.map((b) => (
                      <tr key={b.batch_id}>
                        <td className="is-nowrap">
                          <strong>{b.no_batch}</strong>
                          {b.is_active && <span className="laporan-jenis-pill is-ready laporan-batch-aktif">aktif</span>}
                          <small className="toko-small toko-block">{b.nama_region}</small>
                        </td>
                        <td className="is-nowrap">{periodType === 'batch' ? masaPO(b) : tanggalPesananBatch(b)}</td>
                        <td className="is-nowrap">{b.status_pengiriman}</td>
                        <td className="is-num">
                          {angka(b.jumlah_pesanan)}
                          <small className="toko-small toko-block">{angka(b.buyer_unik)} pembeli</small>
                        </td>
                        <td className="is-num is-nowrap">
                          {angka(b.barang_po)}
                          <small className="toko-small toko-block">{rupiah(b.pendapatan_po)}</small>
                        </td>
                        <td className="is-num is-nowrap">
                          {angka(b.barang_ready)}
                          <small className="toko-small toko-block">{rupiah(b.pendapatan_ready)}</small>
                        </td>
                        <td className="is-num is-nowrap">
                          <strong>{rupiah(b.total_pendapatan)}</strong>
                        </td>
                        <td className="is-num is-nowrap">{rupiah(b.sudah_dibayar)}</td>
                        <td className="is-num is-nowrap">{rupiah(b.belum_dibayar)}</td>
                        <td style={{ minWidth: 110 }}>
                          <div className="toko-bar">
                            <div className="toko-bar-fill" style={{ width: `${Math.min(100, b.kontribusi_persen || 0)}%` }} />
                          </div>
                          <small className="toko-small">{(b.kontribusi_persen || 0).toLocaleString('id-ID')}%</small>
                        </td>
                        {periodType !== 'batch' && (
                          <td className="laporan-noprint">
                            <button type="button" className="laporan-chip" onClick={() => openBatch(b.batch_id)}>
                              Lihat
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                  {perBatch.length > 1 && (
                    <tfoot>
                      <tr>
                        <td colSpan={3}>Total</td>
                        <td className="is-num">{angka(perBatch.reduce((a, b) => a + b.jumlah_pesanan, 0))}</td>
                        <td className="is-num">{angka(perBatch.reduce((a, b) => a + b.barang_po, 0))}</td>
                        <td className="is-num">{angka(perBatch.reduce((a, b) => a + b.barang_ready, 0))}</td>
                        <td className="is-num is-nowrap">{rupiah(perBatch.reduce((a, b) => a + b.total_pendapatan, 0))}</td>
                        <td className="is-num is-nowrap">{rupiah(perBatch.reduce((a, b) => a + b.sudah_dibayar, 0))}</td>
                        <td className="is-num is-nowrap">{rupiah(perBatch.reduce((a, b) => a + b.belum_dibayar, 0))}</td>
                        <td colSpan={periodType !== 'batch' ? 2 : 1} />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            )}
          </div>

          {/* ── PENJUALAN PER IDOL (Laporan 3) ── */}
          <div className="figma-admin-panel laporan-card">
            <h3 className="laporan-card-title">Penjualan per idol</h3>
            <p className="laporan-card-sub">
              Peringkat berdasarkan jumlah kartu. Kontribusi = porsi omzet idol terhadap seluruh omzet pada laporan ini.
            </p>
            {(laporan.per_member || []).length === 0 ? (
              <div className="laporan-empty-small">Tidak ada data</div>
            ) : (
              <div className="laporan-table-wrap">
                <table className="laporan-table">
                  <thead>
                    <tr>
                      <th className="is-num">#</th>
                      <th>Idol</th>
                      <th className="is-num">Varian</th>
                      <th className="is-num">Kartu (lunas)</th>
                      <th className="is-num">Omzet</th>
                      <th className="is-num">Uang masuk</th>
                      <th className="is-num">Pembeli</th>
                      <th>Kontribusi</th>
                      <th>Produk terlaris</th>
                    </tr>
                  </thead>
                  <tbody>
                    {laporan.per_member.map((r) => (
                      <tr key={`${r.band_id}-${r.member_id}`}>
                        <td className="is-num">
                          <span className="laporan-rank">{r.peringkat}</span>
                        </td>
                        <td className="is-nowrap">
                          <strong>{r.nama_member}</strong>
                          <small className="toko-small toko-block">{r.nama_band}</small>
                        </td>
                        <td className="is-num">{angka(r.jumlah_varian)}</td>
                        <td className="is-num is-nowrap">
                          {angka(r.jumlah_terjual)} <small className="toko-small">({angka(r.terjual_lunas)})</small>
                        </td>
                        <td className="is-num is-nowrap">
                          <strong>{rupiah(r.total_pendapatan)}</strong>
                        </td>
                        <td className="is-num is-nowrap">{rupiah(r.pendapatan_lunas)}</td>
                        <td className="is-num">{angka(r.buyer_unik)}</td>
                        <td style={{ minWidth: 120 }}>
                          <div className="toko-bar">
                            <div className="toko-bar-fill" style={{ width: `${Math.min(100, r.kontribusi_persen || 0)}%` }} />
                          </div>
                          <small className="toko-small">{(r.kontribusi_persen || 0).toLocaleString('id-ID')}%</small>
                        </td>
                        <td className="laporan-td-produk">{r.produk_terlaris || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* ── ANALISIS ── */}
          <div className="laporan-grid-3">
            <div className="figma-admin-panel laporan-card">
              <h3 className="laporan-card-title">Hari paling ramai</h3>
              <p className="laporan-card-sub">Pendapatan berdasarkan hari dalam seminggu</p>
              <HBarList
                rows={laporan.per_hari}
                labelKey="nama_hari"
                valueKey="total_pendapatan"
                format={rupiah}
                subFor={(r) => `${angka(r.jumlah_pesanan)} pesanan`}
              />
            </div>
            <div className="figma-admin-panel laporan-card">
              <h3 className="laporan-card-title">Metode pembayaran</h3>
              <p className="laporan-card-sub">Cara bayar yang paling sering dipakai pembeli, termasuk yang belum dipakai</p>
              <HBarList
                rows={laporan.per_metode}
                labelKey="nama_metode"
                valueKey="total_pendapatan"
                format={rupiah}
                subFor={(r) =>
                  `${angka(r.jumlah_pesanan)} pesanan${r.persen_pesanan != null ? ` · ${r.persen_pesanan.toLocaleString('id-ID')}% dari semua pesanan` : ''}`
                }
              />
            </div>
            <div className="figma-admin-panel laporan-card">
              <h3 className="laporan-card-title">Produk terlaris</h3>
              <p className="laporan-card-sub">10 produk dengan jumlah terjual terbanyak</p>
              {laporan.produk_terlaris.length === 0 ? (
                <div className="laporan-empty-small">Tidak ada data</div>
              ) : (
                <ol className="laporan-top-list">
                  {laporan.produk_terlaris.map((p) => (
                    <li key={p.product_id}>
                      <span className="laporan-top-name">{p.nama_barang}</span>
                      <span className="laporan-top-val">{angka(p.jumlah_terjual)} pcs</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>

          {/* ── DETAIL PESANAN ── */}
          <div className="figma-admin-panel laporan-card">
            <div className="laporan-card-head">
              <div>
                <h3 className="laporan-card-title">Daftar pesanan</h3>
                <p className="laporan-card-sub">
                  {angka(detail.length)} pesanan pada periode ini, terbaru di atas
                  {dummyCount > 0 && ` · ${angka(dummyCount)} di antaranya data uji (dummy)`}
                </p>
              </div>
            </div>
            {detail.length === 0 ? (
              <div className="laporan-empty-small">Tidak ada pesanan pada periode ini.</div>
            ) : (
              <>
                <div className="laporan-table-wrap">
                  <table className="laporan-table">
                    <thead>
                      <tr>
                        <th>No. pesanan</th>
                        <th>Tanggal</th>
                        <th>Pembeli</th>
                        <th>Produk</th>
                        <th>Jenis</th>
                        <th className="is-num">Jumlah</th>
                        <th className="is-num">Total</th>
                        <th>Bayar via</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {/* Saat dicetak, semua baris tampil; di layar dipaginasi */}
                      {detail.map((d, i) => {
                        const onPage = i >= detailPage * DETAIL_PAGE_SIZE && i < (detailPage + 1) * DETAIL_PAGE_SIZE
                        return (
                          <tr key={d.order_id} className={onPage ? '' : 'laporan-print-only-row'}>
                            <td className="is-nowrap">
                              {d.kode_pesanan || '#' + d.order_id}
                              {d.is_dummy && (
                                <span className="laporan-dummy-tag" title="Data uji, bukan pesanan asli">
                                  uji
                                </span>
                              )}
                            </td>
                            <td className="is-nowrap">
                              {d.nama_hari.slice(0, 3)}, {formatTanggalPendek(d.tanggal)}
                              <small className="toko-small toko-block">{d.no_batch}</small>
                            </td>
                            <td>{d.nama_buyer}</td>
                            <td className="laporan-td-produk">{d.daftar_produk}</td>
                            <td>
                              <JenisPills po={d.barang_po} ready={d.barang_ready} />
                            </td>
                            <td className="is-num">{d.total_barang}</td>
                            <td className="is-num is-nowrap">{rupiah(d.total_harga)}</td>
                            <td>{d.nama_metode}</td>
                            <td>
                              <span className={`laporan-status ${d.status_payment === 'PAID' ? 'is-paid' : 'is-unpaid'}`}>
                                {d.status_payment === 'PAID' ? 'Lunas' : 'Belum bayar'}
                              </span>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colSpan={5}>Total</td>
                        <td className="is-num">{angka(detail.reduce((a, d) => a + (Number(d.total_barang) || 0), 0))}</td>
                        <td className="is-num is-nowrap">
                          {rupiah(detail.reduce((a, d) => a + (Number(d.total_harga) || 0), 0))}
                        </td>
                        <td colSpan={2} />
                      </tr>
                    </tfoot>
                  </table>
                </div>
                {detailPages > 1 && (
                  <div className="laporan-pager laporan-noprint">
                    <button
                      type="button"
                      className="figma-admin-btn-secondary"
                      onClick={() => setDetailPage((p) => Math.max(0, p - 1))}
                      disabled={detailPage === 0}
                    >
                      ‹ Sebelumnya
                    </button>
                    <span>
                      Halaman {detailPage + 1} dari {detailPages}
                    </span>
                    <button
                      type="button"
                      className="figma-admin-btn-secondary"
                      onClick={() => setDetailPage((p) => Math.min(detailPages - 1, p + 1))}
                      disabled={detailPage >= detailPages - 1}
                    >
                      Berikutnya ›
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {!laporan && loading && <div className="figma-admin-panel laporan-empty-small">Memuat laporan…</div>}
    </section>
  )
}
