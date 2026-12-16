import { useCallback, useEffect, useState } from 'react'
import { fetchReportStok, fetchReportBatch, fetchReportPiutang, fetchReportBuyer } from '../services/api'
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
const UMUR_TONE = { '1. 0-3 hari': 'is-good', '2. 4-7 hari': 'is-warn', '3. Lebih dari 7 hari': 'is-bad' }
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
          <small>Produk tanpa sisa slot</small>
        </div>
        <div className="laporan-kpi">
          <span>Menipis</span>
          <strong className="toko-text-warn">{angka(r.MENIPIS)}</strong>
          <small>Sisa ≤ 20% dari stok awal</small>
        </div>
        <div className="laporan-kpi">
          <span>Aman</span>
          <strong>{angka(r.AMAN)}</strong>
          <small>Masih banyak slot</small>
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
              Sisa = stok awal − semua kartu yang sudah dipesan (yang belum lunas juga dihitung karena slotnya sudah dipegang).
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
            <table className="laporan-table">
              <thead>
                <tr>
                  <th>Produk</th>
                  <th>Band · Member</th>
                  <th className="is-num">Stok awal</th>
                  <th className="is-num">Lunas</th>
                  <th className="is-num">Belum lunas</th>
                  <th className="is-num">Sisa</th>
                  <th>Terpakai</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((x) => (
                  <tr key={x.product_id}>
                    <td className="laporan-td-produk">{x.nama_barang}</td>
                    <td className="is-nowrap">
                      {x.nama_band} · {x.nama_member}
                    </td>
                    <td className="is-num">{angka(x.stok_awal)}</td>
                    <td className="is-num">{angka(x.terjual_lunas)}</td>
                    <td className="is-num">{angka(x.dipesan_belum_lunas)}</td>
                    <td className={`is-num ${x.sisa_stok < 0 ? 'toko-text-bad' : ''}`}>
                      <strong>{angka(x.sisa_stok)}</strong>
                    </td>
                    <td style={{ minWidth: 110 }}>
                      <Bar persen={x.persen_terpakai} tone={STOK_TONE[x.status_stok]} />
                      <small className="toko-small">{x.persen_terpakai == null ? '-' : `${x.persen_terpakai}%`}</small>
                    </td>
                    <td>
                      <span className={`toko-badge ${STOK_TONE[x.status_stok]}`}>
                        {x.sisa_stok < 0 ? 'OVERBOOKING' : x.status_stok}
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
                    {x.is_active && <span className="toko-badge is-good toko-badge-inline">aktif</span>}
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
        <p className="laporan-card-sub">Diurutkan dari yang paling lama belum dibayar. Hubungi pembeli lewat nomor HP-nya.</p>
        {rows.length === 0 ? (
          <div className="laporan-empty-small">Tidak ada pesanan yang belum lunas.</div>
        ) : (
          <div className="laporan-table-wrap">
            <table className="laporan-table">
              <thead>
                <tr>
                  <th>Kode</th>
                  <th>Pembeli</th>
                  <th>No. HP</th>
                  <th>Batch</th>
                  <th className="is-num">Total</th>
                  <th>Tanggal pesan</th>
                  <th>Umur</th>
                  <th className="is-num">Nota belum lunas pembeli ini</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((x) => (
                  <tr key={x.order_id}>
                    <td className="is-nowrap">
                      {x.kode_pesanan}
                      {x.is_dummy && <span className="laporan-dummy-tag">uji</span>}
                    </td>
                    <td>{x.nama_buyer}</td>
                    <td className="is-nowrap">{x.no_hp || '-'}</td>
                    <td className="is-nowrap">{x.no_batch}</td>
                    <td className="is-num is-nowrap">{rupiah(x.total_harga)}</td>
                    <td className="is-nowrap">{tgl(x.tanggal_pesanan)}</td>
                    <td className="is-nowrap">
                      <span className={`toko-badge ${UMUR_TONE[x.kelompok_umur] || 'is-muted'}`}>
                        {x.umur_hari == null ? 'tanpa tanggal' : `${x.umur_hari} hari`}
                      </span>
                    </td>
                    <td className={`is-num ${x.nota_belum_lunas_buyer > 1 ? 'toko-text-bad' : ''}`}>
                      {x.nota_belum_lunas_buyer}
                      {x.nota_belum_lunas_buyer > 1 && (
                        <small className="toko-small"> ({rupiah(x.total_piutang_buyer)})</small>
                      )}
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
function TabBuyer() {
  const tahun = new Date().getFullYear()
  const [range, setRange] = useState({ dari: `${tahun}-01-01`, sampai: isoHariIni() })
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)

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

  return (
    <section className="laporan">
      <div className="figma-admin-panel laporan-filter laporan-noprint">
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
        <div className="laporan-actions">
          <div className="laporan-summary">
            <span className="laporan-summary-eyebrow">{loading ? 'Memuat laporan…' : 'Laporan'}</span>
            <strong className="laporan-summary-title">{judul}</strong>
            <span className="laporan-summary-sub">Data langsung dari database Supabase</span>
          </div>
          <div className="laporan-actions-btns">
            {LOADER[tab] && (
              <button type="button" className="figma-admin-btn-secondary" onClick={() => load(tab)} disabled={loading}>
                Muat ulang
              </button>
            )}
            <button type="button" className="figma-admin-btn-secondary" onClick={() => window.print()}>
              Cetak
            </button>
          </div>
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
        {tab === 'buyer' && <TabBuyer />}
      </div>
    </section>
  )
}
