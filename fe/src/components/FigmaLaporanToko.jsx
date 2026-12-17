import { useCallback, useEffect, useState } from 'react'
import { fetchReportStok, fetchReportBatch, fetchReportPiutang, fetchReportBuyer } from '../services/api'
import { unduhPdf, unduhExcelTabel, namaFileAman } from '../utils/laporanExport'
import './FigmaLaporan.css'

// ─────────────────────────────────────────────────────────────
// Laporan Toko: stok, rekap batch, piutang, buyer teratas
// Sumber data: VIEW & FUNCTION di be/sql/laporan_admin.sql
// ─────────────────────────────────────────────────────────────
const TABS = [
  { id: 'stok', label: 'Stok barang' },
  { id: 'batch', label: 'Rekap batch' },
  { id: 'piutang', label: 'Belum lunas' },
  { id: 'buyer', label: 'Buyer teratas' },
]

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const rupiah = (n) => 'Rp' + Math.round(Number(n) || 0).toLocaleString('id-ID')
const angka = (n) => (Number(n) || 0).toLocaleString('id-ID')
const tgl = (iso) => {
  if (!iso) return '-'
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} ${BULAN[m - 1]} ${y}`
}
const pad = (n) => String(n).padStart(2, '0')
const isoHariIni = () => {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function Bar({ persen, tone = '' }) {
  const p = Math.max(0, Math.min(100, Number(persen) || 0))
  return (
    <div className="toko-bar" aria-hidden="true">
      <div className={`toko-bar-fill ${tone}`} style={{ width: `${p}%` }} />
    </div>
  )
}

const STOK_TONE = { HABIS: 'is-bad', MENIPIS: 'is-warn', AMAN: 'is-good', 'BELUM DIATUR': 'is-muted' }
// Label status stok dalam huruf biasa (bukan kapital semua)
const STOK_LABEL = { HABIS: 'Habis', MENIPIS: 'Menipis', AMAN: 'Aman', 'BELUM DIATUR': 'Belum diatur' }
const labelStok = (x) => (x.sisa_stok < 0 ? 'Melebihi kuota' : STOK_LABEL[x.status_stok] || x.status_stok)
const tanpaNomor = (k) => k.replace(/^\d\.\s*/, '')

// ── TAB: STOK ──────────────────────────────────────────────
function TabStok({ data }) {
  const [hanyaPerlu, setHanyaPerlu] = useState(true)
  const r = data.ringkasan || {}
  const rows = hanyaPerlu ? data.rows.filter((x) => x.status_stok !== 'AMAN') : data.rows
  return (
    <>
      <div className="laporan-kpis toko-kpis-4">
        <div className="laporan-kpi">
          <span>Habis</span>
          <strong className="toko-text-bad">{angka(r.HABIS)}</strong>
          <small>Produk tanpa sisa stok</small>
        </div>
        <div className="laporan-kpi">
          <span>Menipis</span>
          <strong className="toko-text-warn">{angka(r.MENIPIS)}</strong>
          <small>Sisa ≤ 20% dari stok awal</small>
        </div>
        <div className="laporan-kpi">
          <span>Aman</span>
          <strong>{angka(r.AMAN)}</strong>
          <small>Masih banyak stok</small>
        </div>
        <div className="laporan-kpi">
          <span>Belum diatur</span>
          <strong>{angka(r['BELUM DIATUR'])}</strong>
          <small>Stok awal masih 0</small>
        </div>
      </div>

      <div className="figma-admin-panel laporan-card">
        <div className="laporan-card-head">
          <div>
            <h3 className="laporan-card-title">Sisa stok per produk</h3>
            <p className="laporan-card-sub">
              Sisa = stok awal − semua kartu yang sudah dipesan (yang belum lunas juga dihitung karena stoknya sudah dipegang).
            </p>
          </div>
          <div className="laporan-seg laporan-noprint" role="group" aria-label="Tampilkan produk">
            <button type="button" className={hanyaPerlu ? 'is-active' : ''} onClick={() => setHanyaPerlu(true)}>
              Perlu tindakan
            </button>
            <button type="button" className={!hanyaPerlu ? 'is-active' : ''} onClick={() => setHanyaPerlu(false)}>
              Semua produk
            </button>
          </div>
        </div>
        {rows.length === 0 ? (
          <div className="laporan-empty-small">Semua produk masih aman.</div>
        ) : (
          <div className="laporan-table-wrap">
            <table className="laporan-table toko-stok-table">
              <thead>
                <tr>
                  <th>Produk</th>
                  <th className="is-num">Stok awal</th>
                  <th className="is-num toko-hide-hp">Lunas</th>
                  <th className="is-num toko-hide-hp">Belum lunas</th>
                  <th className="is-num">Sisa</th>
                  <th className="toko-hide-hp">Terpakai</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((x) => (
                  <tr key={x.product_id}>
                    <td className="laporan-td-produk">
                      {x.nama_barang}
                      <small className="toko-small toko-block">{x.nama_band}</small>
                    </td>
                    <td className="is-num">{angka(x.stok_awal)}</td>
                    <td className="is-num toko-hide-hp">{angka(x.terjual_lunas)}</td>
                    <td className="is-num toko-hide-hp">{angka(x.dipesan_belum_lunas)}</td>
                    <td className={`is-num ${x.sisa_stok < 0 ? 'toko-text-bad' : ''}`}>
                      <strong>{angka(x.sisa_stok)}</strong>
                    </td>
                    <td className="toko-hide-hp" style={{ minWidth: 110 }}>
                      <Bar persen={x.persen_terpakai} tone={STOK_TONE[x.status_stok]} />
                      <small className="toko-small">{x.persen_terpakai == null ? '-' : `${x.persen_terpakai}%`}</small>
                    </td>
                    <td>
                      <span className={`toko-status ${x.sisa_stok < 0 ? 'is-bad' : STOK_TONE[x.status_stok]}`}>
                        {labelStok(x)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="laporan-hint">Stok awal diubah di menu Produk. Sisa minus berarti kartu dipesan melebihi kuota.</p>
      </div>
    </>
  )
}

// ── TAB: REKAP BATCH ───────────────────────────────────────
function TabBatch({ data }) {
  const rows = data.rows
  const total = rows.reduce(
    (a, x) => ({ omzet: a.omzet + x.omzet, sudah: a.sudah + x.sudah_dibayar, piutang: a.piutang + x.piutang }),
    { omzet: 0, sudah: 0, piutang: 0 }
  )
  return (
    <>
      <div className="laporan-kpis toko-kpis-3">
        <div className="laporan-kpi is-main">
          <span>Omzet semua batch</span>
          <strong>{rupiah(total.omzet)}</strong>
          <small>{rows.length} batch</small>
        </div>
        <div className="laporan-kpi">
          <span>Sudah dibayar</span>
          <strong>{rupiah(total.sudah)}</strong>
          <small>Uang yang sudah masuk</small>
        </div>
        <div className="laporan-kpi">
          <span>Piutang</span>
          <strong className={total.piutang > 0 ? 'toko-text-warn' : ''}>{rupiah(total.piutang)}</strong>
          <small>Masih harus ditagih</small>
        </div>
      </div>

      <div className="figma-admin-panel laporan-card">
        <h3 className="laporan-card-title">Kondisi setiap batch</h3>
        <p className="laporan-card-sub">Dipakai sebelum membayar ke penjual luar negeri dan saat menagih buyer.</p>
        <div className="laporan-table-wrap">
          <table className="laporan-table">
            <thead>
              <tr>
                <th>Batch</th>
                <th>Region</th>
                <th>Status kirim</th>
                <th>Tutup PO</th>
                <th className="is-num">Pesanan</th>
                <th className="is-num">Kartu</th>
                <th className="is-num">Omzet</th>
                <th className="is-num">Sudah dibayar</th>
                <th className="is-num">Piutang</th>
                <th>Lunas</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((x) => (
                <tr key={x.batch_id}>
                  <td className="is-nowrap">
                    <strong>{x.no_batch}</strong>
                    {x.is_active && <small className="toko-small toko-block toko-text-good">Aktif di website</small>}
                  </td>
                  <td>{x.nama_region}</td>
                  <td>{x.status_pengiriman}</td>
                  <td className="is-nowrap">{tgl(x.tutup_po)}</td>
                  <td className="is-num">{angka(x.jumlah_pesanan)}</td>
                  <td className="is-num">{angka(x.jumlah_kartu)}</td>
                  <td className="is-num is-nowrap">{rupiah(x.omzet)}</td>
                  <td className="is-num is-nowrap">{rupiah(x.sudah_dibayar)}</td>
                  <td className={`is-num is-nowrap ${x.piutang > 0 ? 'toko-text-warn' : ''}`}>{rupiah(x.piutang)}</td>
                  <td style={{ minWidth: 110 }}>
                    {x.persen_lunas == null ? (
                      <small className="toko-small">Belum ada pesanan</small>
                    ) : (
                      <>
                        <Bar persen={x.persen_lunas} tone={x.persen_lunas >= 90 ? 'is-good' : 'is-warn'} />
                        <small className="toko-small">{x.persen_lunas}% pesanan</small>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}

// ── TAB: PIUTANG ───────────────────────────────────────────
function TabPiutang({ data }) {
  const rows = data.rows
  const ringkas = Object.fromEntries((data.ringkasan || []).map((r) => [r.kelompok_umur, r]))
  const kelompok = ['1. 0-3 hari', '2. 4-7 hari', '3. Lebih dari 7 hari']
  const total = rows.reduce((a, x) => a + x.total_harga, 0)
  // Satu baris per pembeli; urutan ikut nota tertua (rows sudah urut dari yang paling lama).
  const pembeli = []
  const byBuyer = new Map()
  for (const x of rows) {
    const key = x.buyer_id ?? `order-${x.order_id}`
    let p = byBuyer.get(key)
    if (!p) {
      p = { key, nama_buyer: x.nama_buyer, no_hp: x.no_hp, nota: [], total: 0 }
      byBuyer.set(key, p)
      pembeli.push(p)
    }
    p.nota.push(x)
    p.total += x.total_harga
  }
  return (
    <>
      <div className="laporan-kpis toko-kpis-4">
        <div className="laporan-kpi is-main">
          <span>Total belum lunas</span>
          <strong className={total > 0 ? 'toko-text-warn' : ''}>{rupiah(total)}</strong>
          <small>{angka(rows.length)} nota</small>
        </div>
        {kelompok.map((k) => (
          <div className="laporan-kpi" key={k}>
            <span>{tanpaNomor(k)}</span>
            <strong className={k.startsWith('3') && ringkas[k] ? 'toko-text-bad' : ''}>
              {rupiah(ringkas[k]?.total_piutang || 0)}
            </strong>
            <small>{angka(ringkas[k]?.jumlah_nota || 0)} nota</small>
          </div>
        ))}
      </div>

      <div className="figma-admin-panel laporan-card">
        <h3 className="laporan-card-title">Daftar tagihan</h3>
        <p className="laporan-card-sub">Satu baris per pembeli, diurutkan dari tagihan yang paling lama. Hubungi pembeli lewat nomor HP-nya.</p>
        {rows.length === 0 ? (
          <div className="laporan-empty-small">Tidak ada pesanan yang belum lunas.</div>
        ) : (
          <div className="laporan-table-wrap">
            <table className="laporan-table">
              <thead>
                <tr>
                  <th>Pembeli</th>
                  <th>No. HP</th>
                  <th>Nota belum dibayar</th>
                  <th className="is-num">Total tagihan</th>
                </tr>
              </thead>
              <tbody>
                {pembeli.map((p) => (
                  <tr key={p.key}>
                    <td>{p.nama_buyer}</td>
                    <td className="is-nowrap">{p.no_hp || '-'}</td>
                    <td>
                      <ul className="toko-nota-list">
                        {p.nota.map((x) => (
                          <li key={x.order_id}>
                            <span className="is-nowrap">
                              {x.kode_pesanan}
                            </span>
                            <span className="toko-small">
                              {x.no_batch} · {tgl(x.tanggal_pesanan)} · {rupiah(x.total_harga)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td className="is-num is-nowrap">
                      <strong>{rupiah(p.total)}</strong>
                      <small className="toko-small toko-block">{p.nota.length} nota</small>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}

// ── TAB: BUYER TERATAS ─────────────────────────────────────
function TabBuyer({ onData }) {
  const tahun = new Date().getFullYear()
  const [range, setRange] = useState({ dari: `${tahun}-01-01`, sampai: isoHariIni() })
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)

  // Data yang sedang tampil diteruskan ke halaman supaya bisa diunduh PDF/Excel
  useEffect(() => {
    onData?.(data && !loading ? { ...data, range } : null)
  }, [data, loading, range, onData])

  useEffect(() => {
    if (!range.dari || !range.sampai || range.dari > range.sampai) return
    let batal = false
    setLoading(true)
    setError(null)
    fetchReportBuyer(range)
      .then((res) => !batal && setData(res))
      .catch((err) => !batal && setError(err.message))
      .finally(() => !batal && setLoading(false))
    return () => {
      batal = true
    }
  }, [range])

  const rows = data?.rows || []
  return (
    <>
      <div className="figma-admin-panel laporan-card laporan-noprint">
        <div className="laporan-picker is-range">
          <label className="laporan-field">
            <span>Dari</span>
            <input
              type="date"
              className="admin-db-input"
              value={range.dari}
              max={range.sampai}
              onChange={(e) => e.target.value && setRange((r) => ({ ...r, dari: e.target.value }))}
            />
          </label>
          <span className="laporan-range-sep" aria-hidden="true">–</span>
          <label className="laporan-field">
            <span>Sampai</span>
            <input
              type="date"
              className="admin-db-input"
              value={range.sampai}
              min={range.dari}
              onChange={(e) => e.target.value && setRange((r) => ({ ...r, sampai: e.target.value }))}
            />
          </label>
          <div className="laporan-chips laporan-range-shortcuts">
            <button type="button" className="laporan-chip" onClick={() => setRange({ dari: `${tahun}-01-01`, sampai: `${tahun}-12-31` })}>
              Tahun {tahun}
            </button>
            <button type="button" className="laporan-chip" onClick={() => setRange({ dari: '2000-01-01', sampai: isoHariIni() })}>
              Sepanjang waktu
            </button>
          </div>
        </div>
      </div>

      {error && <div className="admin-db-feedback is-error">{error}</div>}

      <div className={`figma-admin-panel laporan-card ${loading ? 'is-loading' : ''}`}>
        <h3 className="laporan-card-title">Pembeli dengan belanja di atas rata-rata</h3>
        <p className="laporan-card-sub">
          {tgl(range.dari)} – {tgl(range.sampai)}
          {data?.rata_rata_buyer != null && ` · rata-rata belanja per pembeli ${rupiah(data.rata_rata_buyer)}`}
        </p>
        {rows.length === 0 ? (
          <div className="laporan-empty-small">{loading ? 'Memuat…' : 'Tidak ada pesanan pada periode ini.'}</div>
        ) : (
          <div className="laporan-table-wrap">
            <table className="laporan-table">
              <thead>
                <tr>
                  <th className="is-num">#</th>
                  <th>Pembeli</th>
                  <th className="is-num">Pesanan</th>
                  <th className="is-num">Kartu</th>
                  <th className="is-num">Total belanja</th>
                  <th className="is-num">Belum dibayar</th>
                  <th>Terakhir beli</th>
                  <th>Idol favorit</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((x) => (
                  <tr key={x.buyer_id}>
                    <td className="is-num">{x.peringkat}</td>
                    <td>
                      {x.nama_buyer}
                      {x.no_hp && <small className="toko-small toko-block">{x.no_hp}</small>}
                    </td>
                    <td className="is-num">{angka(x.jumlah_pesanan)}</td>
                    <td className="is-num">{angka(x.jumlah_kartu)}</td>
                    <td className="is-num is-nowrap">
                      <strong>{rupiah(x.total_belanja)}</strong>
                    </td>
                    <td className={`is-num is-nowrap ${x.belum_dibayar > 0 ? 'toko-text-warn' : ''}`}>
                      {rupiah(x.belum_dibayar)}
                    </td>
                    <td className="is-nowrap">{tgl(x.terakhir_beli)}</td>
                    <td>{x.idol_favorit || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}

// ── EXCEL: satu sheet per tab, kolom sama dengan tabel di layar ──
const sumBy = (rows, key) => rows.reduce((a, x) => a + (Number(x[key]) || 0), 0)
const dicetak = () => `Dibuat: ${new Date().toLocaleString('id-ID')}`

function buatExcel(tab, d) {
  if (!d) return null
  const rows = d.rows || []
  if (tab === 'stok') {
    return {
      keterangan: ['Sisa = stok awal − semua kartu yang sudah dipesan (lunas + belum lunas).', dicetak()],
      kolom: [
        { header: 'Produk', key: 'nama_barang', width: 34 },
        { header: 'Band', key: 'nama_band', width: 16 },
        { header: 'Member', key: 'nama_member', width: 16 },
        { header: 'Stok awal', key: 'stok_awal', tipe: 'angka' },
        { header: 'Lunas', key: 'terjual_lunas', tipe: 'angka' },
        { header: 'Belum lunas', key: 'dipesan_belum_lunas', tipe: 'angka', width: 13 },
        { header: 'Sisa', key: 'sisa_stok', tipe: 'angka' },
        { header: 'Terpakai', key: 'persen_terpakai', tipe: 'persen' },
        { header: 'Status', key: 'status', width: 16, nilai: labelStok },
      ],
      rows,
    }
  }
  if (tab === 'batch') {
    return {
      keterangan: [dicetak()],
      kolom: [
        { header: 'Batch', key: 'no_batch', width: 14 },
        { header: 'Region', key: 'nama_region', width: 16 },
        { header: 'Status kirim', key: 'status_pengiriman', width: 18 },
        { header: 'Tutup PO', key: 'tutup_po', width: 13, nilai: (x) => tgl(x.tutup_po) },
        { header: 'Pesanan', key: 'jumlah_pesanan', tipe: 'angka' },
        { header: 'Kartu', key: 'jumlah_kartu', tipe: 'angka' },
        { header: 'Omzet', key: 'omzet', tipe: 'rupiah', width: 15 },
        { header: 'Sudah dibayar', key: 'sudah_dibayar', tipe: 'rupiah', width: 15 },
        { header: 'Piutang', key: 'piutang', tipe: 'rupiah', width: 15 },
        { header: 'Lunas', key: 'persen_lunas', tipe: 'persen' },
      ],
      rows,
      total: {
        no_batch: 'TOTAL',
        jumlah_pesanan: sumBy(rows, 'jumlah_pesanan'),
        jumlah_kartu: sumBy(rows, 'jumlah_kartu'),
        omzet: sumBy(rows, 'omzet'),
        sudah_dibayar: sumBy(rows, 'sudah_dibayar'),
        piutang: sumBy(rows, 'piutang'),
      },
    }
  }
  if (tab === 'piutang') {
    // Satu baris per nota, dikelompokkan per pembeli (sama urutannya dengan layar)
    const urutan = []
    const grup = new Map()
    for (const x of rows) {
      const key = x.buyer_id ?? `order-${x.order_id}`
      if (!grup.has(key)) {
        grup.set(key, [])
        urutan.push(key)
      }
      grup.get(key).push(x)
    }
    return {
      keterangan: ['Daftar nota yang belum dibayar, dikelompokkan per pembeli.', dicetak()],
      kolom: [
        { header: 'Pembeli', key: 'nama_buyer', width: 22 },
        { header: 'No. HP', key: 'no_hp', width: 16 },
        { header: 'Kode nota', key: 'kode_pesanan', width: 16 },
        { header: 'Batch', key: 'no_batch', width: 12 },
        { header: 'Tanggal pesan', key: 'tanggal_pesanan', width: 14, nilai: (x) => tgl(x.tanggal_pesanan) },
        { header: 'Total', key: 'total_harga', tipe: 'rupiah', width: 14 },
      ],
      rows: urutan.flatMap((k) => grup.get(k)),
      total: { nama_buyer: `TOTAL (${grup.size} pembeli, ${rows.length} nota)`, total_harga: sumBy(rows, 'total_harga') },
    }
  }
  if (tab === 'buyer') {
    return {
      keterangan: [
        `Periode ${tgl(d.range.dari)} – ${tgl(d.range.sampai)}` +
          (d.rata_rata_buyer != null ? ` · rata-rata belanja per pembeli ${rupiah(d.rata_rata_buyer)}` : ''),
        dicetak(),
      ],
      kolom: [
        { header: '#', key: 'peringkat', tipe: 'angka', width: 6 },
        { header: 'Pembeli', key: 'nama_buyer', width: 22 },
        { header: 'No. HP', key: 'no_hp', width: 16 },
        { header: 'Pesanan', key: 'jumlah_pesanan', tipe: 'angka' },
        { header: 'Kartu', key: 'jumlah_kartu', tipe: 'angka' },
        { header: 'Total belanja', key: 'total_belanja', tipe: 'rupiah', width: 15 },
        { header: 'Belum dibayar', key: 'belum_dibayar', tipe: 'rupiah', width: 15 },
        { header: 'Terakhir beli', key: 'terakhir_beli', width: 14, nilai: (x) => tgl(x.terakhir_beli) },
        { header: 'Idol favorit', key: 'idol_favorit', width: 18 },
      ],
      rows,
    }
  }
  return null
}

// ── HALAMAN ────────────────────────────────────────────────
const LOADER = { stok: fetchReportStok, batch: fetchReportBatch, piutang: fetchReportPiutang }

export default function FigmaLaporanToko() {
  const [tab, setTab] = useState('stok')
  const [data, setData] = useState({})
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async (id) => {
    if (!LOADER[id]) return
    setLoading(true)
    setError(null)
    try {
      const res = await LOADER[id]()
      setData((d) => ({ ...d, [id]: res }))
    } catch (err) {
      setError(err.message || 'Gagal memuat laporan')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load(tab)
  }, [tab, load])

  const judul = TABS.find((t) => t.id === tab)?.label
  const [buyerData, setBuyerData] = useState(null)
  const [exporting, setExporting] = useState(false)
  const namaFile = `laporan-toko_${namaFileAman(judul)}_${isoHariIni()}`
  const dataTab = tab === 'buyer' ? buyerData : data[tab]

  const handleExcel = async () => {
    const spec = buatExcel(tab, dataTab)
    if (!spec) return
    setExporting(true)
    setError(null)
    try {
      await unduhExcelTabel({ namaFile, judul: `Laporan Toko — ${judul}`, ...spec })
    } catch (err) {
      setError('Gagal membuat file Excel: ' + (err.message || err))
    } finally {
      setExporting(false)
    }
  }

  return (
    <section className="laporan">
      {/* Satu baris: pilihan laporan di kiri, tombol di kanan */}
      <div className="figma-admin-panel toko-toolbar laporan-noprint">
        <div className="laporan-period-tabs toko-tabs" role="tablist" aria-label="Jenis laporan toko">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={tab === t.id ? 'is-active' : ''}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="toko-toolbar-btns">
          {loading && <span className="toko-small">Memuat…</span>}
          {LOADER[tab] && (
            <button type="button" className="figma-admin-btn-secondary" onClick={() => load(tab)} disabled={loading}>
              Muat ulang
            </button>
          )}
          <button
            type="button"
            className="figma-admin-btn-secondary"
            onClick={() => unduhPdf(namaFile)}
            disabled={!dataTab || loading}
            title="Buka dialog cetak, lalu pilih Simpan sebagai PDF"
          >
            PDF
          </button>
          <button
            type="button"
            className="figma-admin-btn-primary"
            onClick={handleExcel}
            disabled={!dataTab || loading || exporting}
          >
            {exporting ? 'Membuat file…' : 'Excel'}
          </button>
        </div>
      </div>

      <div className="laporan-print-head">
        <h1>Laporan Toko — {judul}</h1>
        <p>Dicetak: {new Date().toLocaleString('id-ID')}</p>
      </div>

      {error && (
        <div className="admin-db-feedback is-error laporan-noprint" role="alert">
          <span>{error}</span>
        </div>
      )}

      <div className={`laporan-body ${loading ? 'is-loading' : ''}`}>
        {tab === 'stok' && data.stok && <TabStok data={data.stok} />}
        {tab === 'batch' && data.batch && <TabBatch data={data.batch} />}
        {tab === 'piutang' && data.piutang && <TabPiutang data={data.piutang} />}
        {tab === 'buyer' && <TabBuyer onData={setBuyerData} />}
      </div>
    </section>
  )
}
