import { useState, useRef, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import ThemeToggle from './ThemeToggle'
import FigmaLaporan from './FigmaLaporan'
import FigmaLaporanToko from './FigmaLaporanToko'
import { fetchLaporanOpsi } from '../services/api'
import './FigmaAdmin.css'

const ACTIVITY_META = {
  overview: {
    title: 'Ringkasan',
    desc: 'Gambaran singkat toko. Pilih pekerjaan di bawah atau dari menu kiri.',
  },
  catalog: {
    title: 'Daftar Photocard',
    desc: 'Kartu yang tampil di website, langsung dari database. Atur urutan dengan tombol panah, lalu klik Edit untuk mengubah harga, status, atau sisa stok.',
  },
  create: {
    title: 'Tambah Grup & Kartu',
    desc: 'Tambahkan grup K-Pop baru atau kartu baru ke katalog website.',
  },
  'db-products': {
    title: 'Kelola Produk (CRUD)',
    desc: 'Ubah nama, harga, stok awal, atau idol produk. Tombol Simpan aktif setelah ada yang diubah. Centang "Tampil di katalog website" untuk menampilkan produk di halaman utama.',
  },
  'db-batches': {
    title: 'Kelola Batch PO (CRUD)',
    desc: 'Atur status pengiriman, nomor resi, dan tanggal tutup PO setiap batch.',
  },
  'db-buyers': {
    title: 'Kelola Buyer (CRUD)',
    desc: 'Data kontak pembeli. Ubah lalu klik Simpan.',
  },
  'db-orders': {
    title: 'Kelola Pesanan (CRUD)',
    desc: 'Tandai pesanan yang sudah dibayar dan pilih metode bayarnya, lalu klik Simpan.',
  },
  'db-laporan-toko': {
    title: 'Laporan Toko',
    desc: 'Stok yang hampir habis, uang per batch, pembeli yang belum lunas, dan pembeli teratas.',
  },
  'db-laporan': {
    title: 'Laporan Penjualan',
    desc: 'Pilih periode, saring per band atau member bila perlu, lalu unduh sebagai PDF atau Excel.',
  },
}

// ── Komponen kecil untuk form & daftar data ───────────────────
// Label selalu terlihat di form tambah. Di daftar, label tiap sel hanya
// muncul di layar kecil (di layar lebar judul kolom sudah ada di atas).
function Field({ label, children, className = '' }) {
  return (
    <label className={`admin-field ${className}`}>
      <span className="admin-field-label">{label}</span>
      {children}
    </label>
  )
}

function SearchBar({ value, onChange, onSubmit, onReset, busy, placeholder }) {
  return (
    <form onSubmit={onSubmit} className="admin-search" role="search">
      <input
        type="search"
        className="admin-db-input"
        placeholder={placeholder}
        aria-label={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <button type="submit" className="figma-admin-btn-secondary" disabled={busy}>
        {busy ? 'Mencari…' : 'Cari'}
      </button>
      {value && (
        <button type="button" className="admin-link-btn" onClick={onReset}>
          Hapus pencarian
        </button>
      )}
    </form>
  )
}

// Jumlah baris yang tampil dibanding total di database
function ListCount({ shown, total, unit }) {
  const semua = total == null || shown >= total
  return (
    <p className="admin-list-count">
      {semua
        ? `${shown} ${unit}`
        : `Menampilkan ${shown} dari ${total} ${unit} (hasil pencarian)`}
    </p>
  )
}

function RowActions({ dirty, saving, deleting, disabled, onSave, onDelete }) {
  return (
    <div className="admin-row-actions">
      <button
        type="button"
        className={`admin-btn-save ${dirty ? 'is-dirty' : ''}`}
        onClick={onSave}
        disabled={!dirty || saving || deleting || disabled}
        title={dirty ? 'Simpan perubahan' : 'Belum ada perubahan'}
      >
        {saving ? 'Menyimpan…' : 'Simpan'}
      </button>
      <button type="button" className="admin-btn-delete" onClick={onDelete} disabled={saving || deleting || disabled}>
        {deleting ? 'Menghapus…' : 'Hapus'}
      </button>
    </div>
  )
}

const rupiahAdmin = (n) => 'Rp' + Number(n || 0).toLocaleString('id-ID')

function SidebarIcon({ id }) {
  switch (id) {
    case 'overview':
      return (
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="3" width="7" height="9" rx="1.5" />
          <rect x="14" y="3" width="7" height="5" rx="1.5" />
          <rect x="14" y="12" width="7" height="9" rx="1.5" />
          <rect x="3" y="16" width="7" height="5" rx="1.5" />
        </svg>
      )
    case 'catalog':
      return (
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M3 10h18" />
          <path d="M9 10v10" />
        </svg>
      )
    case 'create':
      return (
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 8v8" />
          <path d="M8 12h8" />
        </svg>
      )
    case 'db-products':
      return (
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
          <path d="m3.3 7 8.7 5 8.7-5" />
          <path d="M12 22V12" />
        </svg>
      )
    case 'db-batches':
      return (
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M10 17h4V5H2v12h3" />
          <path d="M20 17h2v-3.34a4 4 0 0 0-1.17-2.83L19 9h-5" />
          <circle cx="7.5" cy="17.5" r="2.5" />
          <circle cx="17.5" cy="17.5" r="2.5" />
        </svg>
      )
    case 'db-buyers':
      return (
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      )
    case 'db-laporan-toko':
      return (
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="4" width="18" height="17" rx="2" />
          <path d="M8 2v4" />
          <path d="M16 2v4" />
          <path d="m8 14 3 3 5-6" />
        </svg>
      )
    case 'db-laporan':
      return (
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 3v18h18" />
          <rect x="7" y="12" width="3" height="5" rx="0.5" />
          <rect x="12" y="8" width="3" height="9" rx="0.5" />
          <rect x="17" y="5" width="3" height="12" rx="0.5" />
        </svg>
      )
    default:
      return (
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
          <path d="M14 2v6h6" />
          <path d="M16 13H8" />
          <path d="M16 17H8" />
        </svg>
      )
  }
}

// ── Pilihan band/member produk ──
// ''      → otomatis: database menebak dari nama produk ("MINWOOK - ..." → CYE · MINWOOK)
// 'm:ID'  → member tertentu (band otomatis mengikuti member)
// 'b:ID'  → barang grup/set milik band tertentu (tanpa member)
function idolValueOf(prod) {
  if (prod?.member_id) return `m:${prod.member_id}`
  if (prod?.band_id) return `b:${prod.band_id}`
  return ''
}

function idolPayload(value) {
  if (value?.startsWith('m:')) return { member_id: Number(value.slice(2)), band_id: null }
  if (value?.startsWith('b:')) return { band_id: Number(value.slice(2)), member_id: null }
  return { band_id: null, member_id: null }
}

function ProdukIdolSelect({ bands, value, onChange, ariaLabel }) {
  return (
    <select className="admin-db-select admin-idol-select" value={value} onChange={(e) => onChange(e.target.value)} aria-label={ariaLabel}>
      <option value="">Otomatis dari nama</option>
      {bands.map((b) => (
        <optgroup key={b.band_id} label={b.nama_band}>
          {b.members.map((m) => (
            <option key={m.member_id} value={`m:${m.member_id}`}>
              {m.nama_member} · {b.nama_band}
            </option>
          ))}
          <option value={`b:${b.band_id}`}>Set grup · {b.nama_band}</option>
        </optgroup>
      ))}
    </select>
  )
}

function formatBatchLabel(noBatch) {
  const raw = String(noBatch || '').trim()
  if (!raw) return 'Batch'
  return /^batch\b/i.test(raw) ? raw : `Batch ${raw}`
}

function toDateTimeLocalValue(isoVal) {
  if (!isoVal) return ''
  const d = new Date(isoVal)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function fromDateTimeLocalValue(localStr) {
  if (!localStr || !String(localStr).trim()) return null
  const d = new Date(localStr)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

function formatDeadlineDisplay(isoVal) {
  if (!isoVal) return 'Belum diatur'
  const d = new Date(isoVal)
  if (Number.isNaN(d.getTime())) return 'Tidak valid'
  return d.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function FigmaAdmin() {
  const navigate = useNavigate()
  const {
    user,
    logout,
    groups,
    catalogCards,
    getCardStok,
    updateCard,
    reorderCards,
    addGroup,
    deleteGroup,
    addCard,
    deleteCard,
    katalogStatus,
    refreshKatalog,
    setProdukTampil,
    apiStatus,
    apiError,
    dbInfo,
    batches = [],
    activeBatch = null,
    backendProducts = [],
    backendOrders = [],
    backendBuyers = [],
    paymentMethods = [],
    batchStatuses = [],
    regions = [],
    refreshBackendData,
    searchDbProducts,
    createDbProduct,
    updateDbProduct,
    deleteDbProduct,
    searchDbBatches,
    createDbBatch,
    updateBatchInfo,
    deleteDbBatch,
    searchDbBuyers,
    createDbBuyer,
    updateDbBuyer,
    deleteDbBuyer,
    searchDbOrders,
    createDbOrder,
    updateDbOrder,
    deleteDbOrder,
  } = useApp()

  // Aktivitas sidebar aktif & toggle sidebar mobile
  const [activeActivity, setActiveActivity] = useState('overview')
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)

  // State interaksi Backend Supabase (CRUD Produk, Batch, Buyer, Pesanan)
  const [isSyncingBackend, setIsSyncingBackend] = useState(false)
  const [busyKey, setBusyKey] = useState(null)
  const [dbFeedback, setDbFeedback] = useState(null)

  // Produk CRUD state
  const [prodSearch, setProdSearch] = useState('')
  const [newProdName, setNewProdName] = useState('')
  const [newProdPrice, setNewProdPrice] = useState('15000')
  const [newProdStok, setNewProdStok] = useState('10')
  const [newProdIdol, setNewProdIdol] = useState('')
  const [prodDrafts, setProdDrafts] = useState({})

  // Daftar band & member untuk pilihan di form produk
  const [bandOptions, setBandOptions] = useState([])
  // Hanya dimuat setelah login sebagai admin (endpoint ini khusus admin)
  const sudahAdmin = user?.role === 'admin'
  useEffect(() => {
    if (!sudahAdmin) return
    fetchLaporanOpsi()
      .then((res) => setBandOptions(Array.isArray(res?.bands) ? res.bands : []))
      .catch(() => setBandOptions([]))
  }, [sudahAdmin])

  // Batch CRUD state
  const [batchSearch, setBatchSearch] = useState('')
  const [newBatchNo, setNewBatchNo] = useState('')
  const [newBatchRegion, setNewBatchRegion] = useState(1)
  const [newBatchStatus, setNewBatchStatus] = useState(1)
  const [newBatchResi, setNewBatchResi] = useState('')
  const [newBatchDeadline, setNewBatchDeadline] = useState('')
  const [newBatchIsActive, setNewBatchIsActive] = useState(false)
  const [batchDrafts, setBatchDrafts] = useState({})

  // Buyer CRUD state
  const [buyerSearch, setBuyerSearch] = useState('')
  const [newBuyerName, setNewBuyerName] = useState('')
  const [newBuyerHp, setNewBuyerHp] = useState('')
  const [newBuyerEmail, setNewBuyerEmail] = useState('')
  const [buyerDrafts, setBuyerDrafts] = useState({})

  // Order CRUD state
  const [orderSearch, setOrderSearch] = useState('')
  const [newOrderBuyer, setNewOrderBuyer] = useState('')
  const [newOrderProductName, setNewOrderProductName] = useState('')
  const [newOrderQty, setNewOrderQty] = useState('1')
  const [newOrderPrice, setNewOrderPrice] = useState('15000')
  const [orderDrafts, setOrderDrafts] = useState({})

  const selectActivity = (activityId) => {
    setActiveActivity(activityId)
    setIsMobileSidebarOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const showDbFeedback = (type, text) => {
    setDbFeedback({ type, text })
  }

  const handleRefreshBackend = async () => {
    if (!refreshBackendData) return
    setIsSyncingBackend(true)
    const ok = await refreshBackendData()
    setIsSyncingBackend(false)
    showDbFeedback(
      ok ? 'success' : 'error',
      ok
        ? 'Data dari Supabase PostgreSQL berhasil disegarkan.'
        : 'Gagal menghubungi server backend. Pastikan server backend berjalan.'
    )
  }

  // Handlers Produk CRUD
  const handleSearchProducts = async (e, overrideQuery) => {
    if (e) e.preventDefault()
    const queryText = overrideQuery !== undefined ? overrideQuery : prodSearch
    setBusyKey('prod-search')
    try {
      await searchDbProducts(queryText, 30, 0)
    } catch (err) {
      showDbFeedback('error', err?.message || 'Gagal mencari produk')
    } finally {
      setBusyKey(null)
    }
  }

  const handleCreateProduct = async (e) => {
    e.preventDefault()
    if (!newProdName.trim()) return
    setBusyKey('prod-create')
    try {
      const res = await createDbProduct({
        nama_barang: newProdName.trim(),
        harga: Number(newProdPrice) || 0,
        stok_awal: Math.max(0, parseInt(newProdStok, 10) || 0),
        ...idolPayload(newProdIdol),
      })
      const p = res?.product || res || {}
      const idolInfo = p.nama_band ? ` (${p.nama_band} · ${p.nama_member || 'Set grup'})` : ' (belum terhubung ke band)'
      showDbFeedback('success', `Produk "${newProdName.trim()}" berhasil ditambahkan ke Supabase${idolInfo}.`)
      setNewProdName('')
      setNewProdPrice('15000')
      setNewProdStok('10')
      setNewProdIdol('')
    } catch (err) {
      showDbFeedback('error', err?.message || 'Gagal menambah produk')
    } finally {
      setBusyKey(null)
    }
  }

  const handleSaveProduct = async (prod) => {
    const draft = prodDrafts[prod.product_id] || {}
    setBusyKey(`prod-save-${prod.product_id}`)
    try {
      await updateDbProduct(prod.product_id, {
        nama_barang: draft.nama_barang !== undefined ? draft.nama_barang : prod.nama_barang,
        harga: draft.harga !== undefined ? Number(draft.harga) : Number(prod.harga),
        stok_awal:
          draft.stok_awal !== undefined ? Math.max(0, parseInt(draft.stok_awal, 10) || 0) : Number(prod.stok_awal || 0),
        // Band/member hanya dikirim bila admin mengubah pilihannya
        ...(draft.idol !== undefined ? idolPayload(draft.idol) : {}),
      })
      setProdDrafts((prev) => {
        const next = { ...prev }
        delete next[prod.product_id]
        return next
      })
      showDbFeedback('success', `Produk "${prod.nama_barang}" berhasil diperbarui.`)
    } catch (err) {
      showDbFeedback('error', err?.message || 'Gagal memperbarui produk')
    } finally {
      setBusyKey(null)
    }
  }

  // Tampilkan / sembunyikan produk di katalog website (langsung tersimpan)
  const handleToggleTampil = async (prod, tampil) => {
    setBusyKey(`prod-tampil-${prod.product_id}`)
    try {
      await setProdukTampil(prod.product_id, tampil)
    } finally {
      setBusyKey(null)
    }
  }

  const handleDeleteProduct = async (prod) => {
    if (!window.confirm(`Hapus produk "${prod.nama_barang}" dari database?`)) return
    setBusyKey(`prod-del-${prod.product_id}`)
    try {
      await deleteDbProduct(prod.product_id)
      showDbFeedback('success', `Produk "${prod.nama_barang}" berhasil dihapus.`)
    } catch (err) {
      showDbFeedback('error', err?.message || 'Gagal menghapus produk')
    } finally {
      setBusyKey(null)
    }
  }

  // Handlers Batch CRUD
  const handleSearchBatches = async (e, overrideQuery) => {
    if (e) e.preventDefault()
    const queryText = overrideQuery !== undefined ? overrideQuery : batchSearch
    setBusyKey('batch-search')
    try {
      await searchDbBatches(queryText, 30, 0)
    } catch (err) {
      showDbFeedback('error', err?.message || 'Gagal mencari batch')
    } finally {
      setBusyKey(null)
    }
  }

  const handleCreateBatch = async (e) => {
    e.preventDefault()
    if (!newBatchNo.trim()) return
    setBusyKey('batch-create')
    try {
      await createDbBatch({
        no_batch: newBatchNo.trim(),
        region_id: Number(newBatchRegion) || regions[0]?.region_id || 1,
        status_id: Number(newBatchStatus) || batchStatuses[0]?.status_id || 1,
        resi: newBatchResi.trim() || null,
        deadline_po: fromDateTimeLocalValue(newBatchDeadline),
        is_active: newBatchIsActive,
      })
      showDbFeedback('success', `Batch "${newBatchNo.trim()}" berhasil dibuat.`)
      setNewBatchNo('')
      setNewBatchResi('')
      setNewBatchDeadline('')
      setNewBatchIsActive(false)
    } catch (err) {
      showDbFeedback('error', err?.message || 'Gagal membuat batch')
    } finally {
      setBusyKey(null)
    }
  }

  const handleSaveBatch = async (batch) => {
    const draft = batchDrafts[batch.batch_id] || {}
    const statusId = draft.status_id ?? batch.status_id
    const resi = draft.resi !== undefined ? draft.resi : (batch.resi || '')
    const deadlinePo =
      draft.deadline_po !== undefined
        ? fromDateTimeLocalValue(draft.deadline_po)
        : batch.deadline_po || null
    setBusyKey(`batch-save-${batch.batch_id}`)
    try {
      await updateBatchInfo(batch.batch_id, statusId, resi, {
        deadline_po: deadlinePo,
      })
      setBatchDrafts((prev) => {
        const next = { ...prev }
        delete next[batch.batch_id]
        return next
      })
      showDbFeedback('success', `Batch #${batch.batch_id} & jadwal countdown berhasil diperbarui.`)
    } catch (err) {
      showDbFeedback('error', err?.message || 'Gagal memperbarui batch')
    } finally {
      setBusyKey(null)
    }
  }

  const handleActivateBatch = async (batch) => {
    const draft = batchDrafts[batch.batch_id] || {}
    const statusId = draft.status_id ?? batch.status_id
    const resi = draft.resi !== undefined ? draft.resi : (batch.resi || '')
    const deadlinePo =
      draft.deadline_po !== undefined
        ? fromDateTimeLocalValue(draft.deadline_po)
        : batch.deadline_po || null
    setBusyKey(`batch-activate-${batch.batch_id}`)
    try {
      await updateBatchInfo(batch.batch_id, statusId, resi, {
        deadline_po: deadlinePo,
        is_active: true,
      })
      setBatchDrafts((prev) => {
        const next = { ...prev }
        delete next[batch.batch_id]
        return next
      })
      showDbFeedback(
        'success',
        `${formatBatchLabel(batch.no_batch)} dijadikan batch aktif untuk hitung mundur landing page.`
      )
    } catch (err) {
      showDbFeedback('error', err?.message || 'Gagal mengaktifkan batch')
    } finally {
      setBusyKey(null)
    }
  }

  const handleDeleteBatch = async (batch) => {
    if (!window.confirm(`Hapus batch "${batch.no_batch}" (#${batch.batch_id}) dari Supabase?`)) return
    setBusyKey(`batch-del-${batch.batch_id}`)
    try {
      await deleteDbBatch(batch.batch_id)
      showDbFeedback('success', `Batch #${batch.batch_id} berhasil dihapus.`)
    } catch (err) {
      showDbFeedback('error', err?.message || 'Gagal menghapus batch')
    } finally {
      setBusyKey(null)
    }
  }

  // Handlers Buyer CRUD
  const handleSearchBuyers = async (e, overrideQuery) => {
    if (e) e.preventDefault()
    const queryText = overrideQuery !== undefined ? overrideQuery : buyerSearch
    setBusyKey('buyer-search')
    try {
      await searchDbBuyers(queryText, 30, 0)
    } catch (err) {
      showDbFeedback('error', err?.message || 'Gagal mencari buyer')
    } finally {
      setBusyKey(null)
    }
  }

  const handleCreateBuyer = async (e) => {
    e.preventDefault()
    if (!newBuyerName.trim()) return
    setBusyKey('buyer-create')
    try {
      await createDbBuyer({
        nama_buyer: newBuyerName.trim(),
        no_hp: newBuyerHp.trim() || null,
        email: newBuyerEmail.trim() || null,
      })
      showDbFeedback('success', `Buyer "${newBuyerName.trim()}" berhasil ditambahkan.`)
      setNewBuyerName('')
      setNewBuyerHp('')
      setNewBuyerEmail('')
    } catch (err) {
      showDbFeedback('error', err?.message || 'Gagal menambah buyer')
    } finally {
      setBusyKey(null)
    }
  }

  const handleSaveBuyer = async (buyer) => {
    const draft = buyerDrafts[buyer.buyer_id] || {}
    setBusyKey(`buyer-save-${buyer.buyer_id}`)
    try {
      await updateDbBuyer(buyer.buyer_id, {
        nama_buyer: draft.nama_buyer !== undefined ? draft.nama_buyer : buyer.nama_buyer,
        no_hp: draft.no_hp !== undefined ? draft.no_hp : buyer.no_hp,
        email: draft.email !== undefined ? draft.email : buyer.email,
      })
      setBuyerDrafts((prev) => {
        const next = { ...prev }
        delete next[buyer.buyer_id]
        return next
      })
      showDbFeedback('success', `Buyer "${buyer.nama_buyer}" berhasil diperbarui.`)
    } catch (err) {
      showDbFeedback('error', err?.message || 'Gagal memperbarui buyer')
    } finally {
      setBusyKey(null)
    }
  }

  const handleDeleteBuyer = async (buyer) => {
    if (!window.confirm(`Hapus buyer "${buyer.nama_buyer}"?`)) return
    setBusyKey(`buyer-del-${buyer.buyer_id}`)
    try {
      await deleteDbBuyer(buyer.buyer_id)
      showDbFeedback('success', `Buyer "${buyer.nama_buyer}" berhasil dihapus.`)
    } catch (err) {
      showDbFeedback('error', err?.message || 'Gagal menghapus buyer')
    } finally {
      setBusyKey(null)
    }
  }

  // Handlers Orders CRUD
  const handleSearchOrders = async (e, overrideQuery) => {
    if (e) e.preventDefault()
    const queryText = overrideQuery !== undefined ? overrideQuery : orderSearch
    setBusyKey('order-search')
    try {
      await searchDbOrders(queryText, '', 30, 0)
    } catch (err) {
      showDbFeedback('error', err?.message || 'Gagal mencari pesanan')
    } finally {
      setBusyKey(null)
    }
  }

  const handleCreateOrder = async (e) => {
    e.preventDefault()
    if (!newOrderBuyer.trim() || !newOrderProductName.trim()) return
    setBusyKey('order-create')
    try {
      await createDbOrder({
        nama_buyer: newOrderBuyer.trim(),
        ...(activeBatch?.batch_id ? { batch_id: activeBatch.batch_id } : {}),
        items: [
          {
            nama_barang: newOrderProductName.trim(),
            jumlah_barang: Math.max(1, Number(newOrderQty) || 1),
            harga_barang: Math.max(0, Number(newOrderPrice) || 0),
          },
        ],
      })
      showDbFeedback('success', `Pesanan baru untuk "${newOrderBuyer.trim()}" berhasil dibuat di Supabase.`)
      setNewOrderBuyer('')
      setNewOrderProductName('')
      setNewOrderQty('1')
      setNewOrderPrice('15000')
    } catch (err) {
      showDbFeedback('error', err?.message || 'Gagal membuat pesanan')
    } finally {
      setBusyKey(null)
    }
  }

  const handleSaveOrder = async (order) => {
    const draft = orderDrafts[order.order_id] || {}
    const metodeId = draft.metode_id ?? order.metode_id ?? paymentMethods[0]?.metode_id ?? 1
    const statusPayment = draft.status_payment ?? order.status_payment ?? 'PAID'
    setBusyKey(`order-save-${order.order_id}`)
    try {
      await updateDbOrder(order.order_id, {
        metode_id: Number(metodeId),
        status_payment: statusPayment,
      })
      setOrderDrafts((prev) => {
        const next = { ...prev }
        delete next[order.order_id]
        return next
      })
      showDbFeedback('success', `Pesanan ${order.kode_pesanan || ''} (${order.nama_buyer}) disimpan: ${statusPayment === 'PAID' ? 'lunas' : 'belum lunas'}.`)
    } catch (err) {
      showDbFeedback('error', err?.message || 'Gagal memperbarui pesanan')
    } finally {
      setBusyKey(null)
    }
  }

  const handleDeleteOrder = async (order) => {
    if (!window.confirm(`Hapus pesanan ${order.kode_pesanan || ''} (${order.nama_buyer}) dari database?`)) return
    setBusyKey(`order-del-${order.order_id}`)
    try {
      await deleteDbOrder(order.order_id)
      showDbFeedback('success', `Pesanan ${order.kode_pesanan || ''} (${order.nama_buyer}) berhasil dihapus.`)
    } catch (err) {
      showDbFeedback('error', err?.message || 'Gagal menghapus pesanan')
    } finally {
      setBusyKey(null)
    }
  }

  // Sesi login admin: hanya akun berperan admin di database (dicek ulang server di setiap permintaan)
  const isAdminLoggedIn = user?.role === 'admin'

  const handleReturnToWebsite = () => {
    navigate('/landing')
  }

  const handleAdminLogout = async () => {
    await logout()
    navigate('/login-figma')
  }

  // State Form Tambah Grup
  const [groupName, setGroupName] = useState('')
  const [groupFullName, setGroupFullName] = useState('')

  // State Form Tambah Photocard (selectedGroup = band_id)
  const [selectedGroup, setSelectedGroup] = useState('')
  const [memberName, setMemberName] = useState('')
  const [edition, setEdition] = useState('')
  const [cardStatus, setCardStatus] = useState('Ready Stock')
  const [stok, setStok] = useState('10')
  const [price, setPrice] = useState('18000')
  const [imageUrl, setImageUrl] = useState('')
  const [katalogBusy, setKatalogBusy] = useState(false)

  // State Edit Modal
  const [editingCard, setEditingCard] = useState(null)
  const [editStatus, setEditStatus] = useState('Ready Stock')
  const [editStok, setEditStok] = useState(10)
  const [editPrice, setEditPrice] = useState(18000)
  const [editEdition, setEditEdition] = useState('')
  const [editGambar, setEditGambar] = useState('')

  // Reordering (Drag & Drop) State
  const dragItem = useRef(null)
  const dragOverItem = useRef(null)
  const [isDraggingIdx, setIsDraggingIdx] = useState(null)
  const [dragOverIdx, setDragOverIdx] = useState(null)

  const handleDragStart = (e, index) => {
    dragItem.current = index
    setIsDraggingIdx(index)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', String(index))
  }

  const handleDragEnter = (e, index) => {
    dragOverItem.current = index
    setDragOverIdx(index)
  }

  const handleDragOver = (e) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
  }

  const handleDrop = (e, targetIndex) => {
    e.preventDefault()
    const sourceIndex = dragItem.current
    if (sourceIndex === null || sourceIndex === undefined || sourceIndex === targetIndex) {
      setIsDraggingIdx(null)
      setDragOverIdx(null)
      return
    }
    const nextCards = [...catalogCards]
    const [movedCard] = nextCards.splice(sourceIndex, 1)
    nextCards.splice(targetIndex, 0, movedCard)
    reorderCards(nextCards)
    setIsDraggingIdx(null)
    setDragOverIdx(null)
    dragItem.current = null
    dragOverItem.current = null
  }

  const handleDragEnd = () => {
    setIsDraggingIdx(null)
    setDragOverIdx(null)
    dragItem.current = null
    dragOverItem.current = null
  }

  const handleMoveUp = (index) => {
    if (index <= 0) return
    const nextCards = [...catalogCards]
    const [moved] = nextCards.splice(index, 1)
    nextCards.splice(index - 1, 0, moved)
    reorderCards(nextCards)
  }

  const handleMoveDown = (index) => {
    if (index >= catalogCards.length - 1) return
    const nextCards = [...catalogCards]
    const [moved] = nextCards.splice(index, 1)
    nextCards.splice(index + 1, 0, moved)
    reorderCards(nextCards)
  }

  const handleOpenEdit = (card) => {
    setEditingCard(card)
    setEditStatus(card.status || 'Ready Stock')
    // Sisa stok asli dari database (Pre-Order juga punya angka stok, hanya tidak ditampilkan di website)
    setEditStok(card.sisaStok ?? getCardStok(card.id))
    setEditPrice(card.price || 18000)
    setEditEdition(card.edition || '')
    setEditGambar(card.gambarUrl || '')
  }

  const handleCloseEdit = () => {
    setEditingCard(null)
  }

  // Tutup modal edit atau mobile sidebar saat menekan Escape (R-32)
  useEffect(() => {
    if (!editingCard && !isMobileSidebarOpen) return
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (editingCard) setEditingCard(null)
        if (isMobileSidebarOpen) setIsMobileSidebarOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [editingCard, isMobileSidebarOpen])

  const handleSaveEdit = async (e) => {
    e.preventDefault()
    if (!editingCard || katalogBusy) return
    setKatalogBusy(true)
    const ok = await updateCard(editingCard.id, {
      status: editStatus,
      stok: Math.max(0, parseInt(editStok, 10) || 0),
      price: Math.max(1000, parseInt(editPrice, 10) || 1000),
      edition: editEdition.trim() || editingCard.edition,
      gambarUrl: editGambar.trim(),
    })
    setKatalogBusy(false)
    if (ok) setEditingCard(null)
  }

  const handleAdjustEditStok = (delta) => {
    setEditStok((prev) => Math.max(0, Number(prev) + delta))
  }

  const handleAddGroupSubmit = async (e) => {
    e.preventDefault()
    if (!groupName.trim()) {
      alert('Nama grup tidak boleh kosong!')
      return
    }
    if (katalogBusy) return
    setKatalogBusy(true)
    const success = await addGroup({
      name: groupName.trim(),
      fullName: groupFullName.trim() || groupName.trim(),
    })
    setKatalogBusy(false)
    if (success) {
      setGroupName('')
      setGroupFullName('')
    }
  }

  const handleAddCardSubmit = async (e) => {
    e.preventDefault()
    if (!memberName.trim()) {
      alert('Nama member tidak boleh kosong!')
      return
    }
    const bandId = Number(selectedGroup || groups[0]?.bandId)
    if (!bandId) {
      alert('Pilih grup terlebih dahulu!')
      return
    }
    if (katalogBusy) return
    setKatalogBusy(true)
    const success = await addCard({
      bandId,
      name: memberName.trim(),
      edition: edition.trim() || 'Photocard Album Ver. A',
      status: cardStatus,
      stok: Math.max(0, parseInt(stok, 10) || 0),
      price: parseInt(price, 10) || 18000,
      gambarUrl: imageUrl.trim(),
    })
    setKatalogBusy(false)
    if (success) {
      setMemberName('')
      setEdition('')
      setStok('10')
      setPrice('18000')
      setImageUrl('')
    }
  }

  const sidebarGroups = [
    {
      label: 'Website',
      items: [
        { id: 'overview', label: 'Ringkasan' },
        { id: 'catalog', label: 'Daftar Photocard' },
        { id: 'create', label: 'Tambah Grup & Kartu' },
      ],
    },
    {
      label: 'Data toko',
      items: [
        { id: 'db-orders', label: 'Pesanan' },
        { id: 'db-buyers', label: 'Buyer' },
        { id: 'db-products', label: 'Produk' },
        { id: 'db-batches', label: 'Batch PO' },
      ],
    },
    {
      label: 'Laporan',
      items: [
        { id: 'db-laporan', label: 'Laporan Penjualan' },
        { id: 'db-laporan-toko', label: 'Laporan Toko' },
      ],
    },
  ]

  const activeMeta = ACTIVITY_META[activeActivity] || ACTIVITY_META.overview

  // ── GATE AUTENTIKASI ADMIN ──
  if (!isAdminLoggedIn) {
    return (
      <div className="figma-admin-page">
        <header className="figma-admin-header">
          <div className="figma-admin-header-inner">
            <div className="figma-admin-brand">
              <Link to="/landing" className="figma-admin-logo">
                <span className="logo-g">G</span>
                <span className="logo-star">★</span>
                <span className="logo-brand">Closerz</span>
                <span className="logo-panel-tag">Admin</span>
              </Link>
            </div>
            <div className="figma-admin-nav-actions">
              <ThemeToggle variant="admin" />
              <button
                type="button"
                className="figma-admin-btn-back"
                onClick={handleReturnToWebsite}
              >
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M19 12H5" />
                  <path d="m12 19-7-7 7-7" />
                </svg>
                <span className="btn-text-full">Kembali ke Website</span>
                <span className="btn-text-short">Ke Website</span>
              </button>
            </div>
          </div>
        </header>

        <main className="figma-admin-container figma-admin-gate-wrap">
          <div className="figma-admin-card admin-gate-card">
            <div className="admin-gate-icon">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
            </div>

            <h2 className="admin-gate-title">Akses Khusus Admin</h2>
            <p className="admin-gate-desc">
              Halaman ini hanya dapat diakses dengan akun admin. Silakan login dengan email dan password admin terlebih dahulu.
            </p>

            <div className="admin-gate-actions">
              <button
                type="button"
                className="figma-admin-btn-secondary"
                onClick={handleReturnToWebsite}
              >
                Kembali
              </button>
              <button
                type="button"
                className="figma-admin-btn-primary"
                onClick={() => navigate('/login-figma')}
              >
                Ke Halaman Login
              </button>
            </div>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="figma-admin-page">
      {/* ── TOP HEADER ── */}
      <header className="figma-admin-header">
        <div className="figma-admin-header-inner">
          <div className="figma-admin-brand">
            <Link to="/landing" className="figma-admin-logo">
              <span className="logo-g">G</span>
              <span className="logo-star">★</span>
              <span className="logo-brand">Closerz</span>
              <span className="logo-panel-tag">Admin</span>
            </Link>
          </div>

          <div className="figma-admin-nav-actions">
            <ThemeToggle variant="admin" />
            <button
              type="button"
              className="figma-admin-btn-back"
              onClick={handleReturnToWebsite}
              title="Kembali melihat tampilan katalog website"
            >
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M19 12H5" />
                <path d="m12 19-7-7 7-7" />
              </svg>
              <span className="btn-text-full">Kembali ke Website</span>
              <span className="btn-text-short">Ke Website</span>
            </button>
            <button
              type="button"
              className="figma-admin-btn-logout"
              onClick={handleAdminLogout}
              title="Logout dari akun admin"
            >
              Keluar
            </button>
          </div>
        </div>
      </header>

      {/* ── SHELL: SIDEBAR + WORKSPACE ── */}
      <div className="figma-admin-container">
        {/* Bilah Mobile untuk buka/tutup Sidebar Aktivitas */}
        <div className="admin-mobile-bar">
          <div className="admin-mobile-current">
            <strong className="admin-mobile-title">{activeMeta.title}</strong>
          </div>
          <button
            type="button"
            className="admin-mobile-menu-btn"
            onClick={() => setIsMobileSidebarOpen((prev) => !prev)}
            aria-expanded={isMobileSidebarOpen}
            aria-controls="admin-sidebar-nav"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {isMobileSidebarOpen ? (
                <>
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </>
              ) : (
                <>
                  <line x1="3" y1="6" x2="21" y2="6" />
                  <line x1="3" y1="12" x2="21" y2="12" />
                  <line x1="3" y1="18" x2="21" y2="18" />
                </>
              )}
            </svg>
            <span>{isMobileSidebarOpen ? 'Tutup' : 'Menu'}</span>
          </button>
        </div>

        <div className="admin-shell">
          {/* ── SIDEBAR NAVIGASI AKTIVITAS ── */}
          <aside
            id="admin-sidebar-nav"
            className={`admin-sidebar ${isMobileSidebarOpen ? 'is-open' : ''}`}
            aria-label="Sidebar Aktivitas Admin"
          >
            {sidebarGroups.map((group) => (
              <div key={group.label} className="admin-sidebar-group">
                <div className="admin-sidebar-group-label">{group.label}</div>
                <div className="admin-sidebar-items">
                  {group.items.map((item) => {
                    const isActive = activeActivity === item.id
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`admin-sidebar-item ${isActive ? 'is-active' : ''}`}
                        onClick={() => selectActivity(item.id)}
                        aria-current={isActive ? 'page' : undefined}
                      >
                        <span className="admin-sidebar-item-left">
                          <SidebarIcon id={item.id} />
                          <span>{item.label}</span>
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}

            {/* Status Koneksi Supabase di Sidebar */}
            <div className="admin-sidebar-status-box">
              <div className="admin-sidebar-status-row">
                <span
                  className={`admin-conn-dot ${apiStatus === 'connected' ? 'is-online' : 'is-offline'}`}
                  aria-hidden="true"
                />
                <span className="admin-sidebar-status-label">
                  {apiStatus === 'connected'
                    ? 'Database terhubung'
                    : apiStatus === 'checking'
                    ? 'Memeriksa database…'
                    : 'Database tidak terhubung'}
                </span>
              </div>
            </div>
          </aside>

          {/* ── AREA KERJA UTAMA ── */}
          <main className="admin-workspace">
            {/* Workspace Header */}
            <section className="admin-workspace-head">
              <div className="summary-text-block">
                <h1 className="figma-admin-title">{activeMeta.title}</h1>
                <p className="figma-admin-subtitle">{activeMeta.desc}</p>
              </div>

              <div className="admin-workspace-head-actions">
                {activeActivity === 'catalog' && (
                  <>
                    <button
                      type="button"
                      className="figma-admin-btn-primary"
                      onClick={() => selectActivity('create')}
                    >
                      + Tambah Photocard
                    </button>
                  </>
                )}
                {(activeActivity === 'catalog' || activeActivity === 'create') && (
                  <button
                    type="button"
                    className="figma-admin-btn-secondary"
                    onClick={() => refreshKatalog()}
                  >
                    Muat ulang
                  </button>
                )}
                {activeActivity === 'create' && (
                  <button
                    type="button"
                    className="figma-admin-btn-secondary"
                    onClick={() => selectActivity('catalog')}
                  >
                    Lihat Daftar Photocard
                  </button>
                )}
                {(activeActivity === 'overview' ||
                  (activeActivity.startsWith('db-') && !activeActivity.startsWith('db-laporan'))) && (
                  <button
                    type="button"
                    className="figma-admin-btn-secondary"
                    onClick={handleRefreshBackend}
                    disabled={isSyncingBackend}
                  >
                    {isSyncingBackend ? 'Memuat…' : 'Muat ulang data'}
                  </button>
                )}
              </div>
            </section>

            {/* Feedback Banner untuk operasi DB */}
            {dbFeedback && (
              <div
                className={`admin-db-feedback ${dbFeedback.type === 'error' ? 'is-error' : 'is-success'}`}
                role="status"
              >
                <span>{dbFeedback.text}</span>
                <button
                  type="button"
                  className="admin-db-feedback-close"
                  onClick={() => setDbFeedback(null)}
                  aria-label="Tutup notifikasi"
                >
                  Tutup
                </button>
              </div>
            )}

            {/* ── AKTIVITAS 1: RINGKASAN (OVERVIEW) ── */}
            {activeActivity === 'overview' && (
              <div className="admin-overview-wrap">
                <div className="admin-kpi-grid">
                  <div className="admin-kpi-card">
                    <span className="admin-kpi-label">Kartu di website</span>
                    <strong className="admin-kpi-val">{catalogCards.length}</strong>
                    <span className="admin-kpi-note">dari {groups.length} grup</span>
                  </div>
                  <div className="admin-kpi-card">
                    <span className="admin-kpi-label">Pesanan</span>
                    <strong className="admin-kpi-val">{dbInfo?.counts?.pesanan ?? backendOrders.length}</strong>
                    <span className="admin-kpi-note">tersimpan di database</span>
                  </div>
                  <div className="admin-kpi-card">
                    <span className="admin-kpi-label">Produk</span>
                    <strong className="admin-kpi-val">{dbInfo?.counts?.produk ?? backendProducts.length}</strong>
                    <span className="admin-kpi-note">tersimpan di database</span>
                  </div>
                  <div className="admin-kpi-card">
                    <span className="admin-kpi-label">Batch aktif</span>
                    <strong className="admin-kpi-val is-text">
                      {activeBatch ? formatBatchLabel(activeBatch.no_batch) : '–'}
                    </strong>
                    <span className="admin-kpi-note">
                      {activeBatch?.deadline_po ? `tutup PO ${formatDeadlineDisplay(activeBatch.deadline_po)}` : 'belum dipilih'}
                    </span>
                  </div>
                </div>

                <div className="figma-admin-panel">
                  <h2 className="panel-title">Mau melakukan apa?</h2>
                  <div className="admin-shortcuts">
                    {[
                      { id: 'db-orders', title: 'Konfirmasi pembayaran', desc: 'Tandai pesanan yang sudah dibayar.' },
                      { id: 'catalog', title: 'Ubah harga, status, atau stok kartu', desc: 'Kartu yang tampil di website.' },
                      { id: 'create', title: 'Tambah kartu atau grup baru', desc: 'Masukkan photocard baru ke katalog.' },
                      { id: 'db-batches', title: 'Atur batch & tanggal tutup PO', desc: 'Termasuk hitung mundur di website.' },
                      { id: 'db-laporan', title: 'Lihat laporan penjualan', desc: 'Unduh sebagai PDF atau Excel.' },
                    ].map((sc) => (
                      <button key={sc.id} type="button" className="admin-shortcut" onClick={() => selectActivity(sc.id)}>
                        <span className="admin-shortcut-text">
                          <strong>{sc.title}</strong>
                          <span>{sc.desc}</span>
                        </span>
                        <span className="admin-shortcut-arrow" aria-hidden="true">›</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ── AKTIVITAS 2: DAFTAR PHOTOCARD ── */}
            {activeActivity === 'catalog' && (
              <div className="figma-admin-panel figma-admin-table-panel">
                <div className="admin-table-wrap">
                  <div className="admin-table-head" aria-hidden="true">
                    <div className="th-cell th-order">Urutan</div>
                    <div className="th-cell th-card">Photocard</div>
                    <div className="th-cell th-status">Status</div>
                    <div className="th-cell th-price">Harga</div>
                    <div className="th-cell th-stok">Stok</div>
                    <div className="th-cell th-actions">Aksi</div>
                  </div>

                  <div className="admin-cards-list">
                    {catalogCards.length === 0 ? (
                      <div className="admin-table-empty">
                        {katalogStatus === 'loading'
                          ? 'Memuat katalog dari database…'
                          : katalogStatus === 'error'
                          ? 'Katalog tidak bisa dimuat karena database tidak terhubung.'
                          : 'Belum ada photocard di katalog. Tambahkan lewat menu Tambah Grup & Kartu, atau centang "Tampil di katalog" di Kelola Produk.'}
                      </div>
                    ) : (
                      catalogCards.map((card, index) => {
                        const currentStok = getCardStok(card.id)
                        const isReady = card.status === 'Ready Stock'
                        const isDragging = isDraggingIdx === index
                        const isDragOver = dragOverIdx === index

                        return (
                          <div
                            key={card.id}
                            className={`admin-card-row ${isDragging ? 'is-dragging' : ''} ${isDragOver ? 'is-drag-over' : ''}`}
                            draggable={true}
                            onDragStart={(e) => handleDragStart(e, index)}
                            onDragEnter={(e) => handleDragEnter(e, index)}
                            onDragOver={handleDragOver}
                            onDrop={(e) => handleDrop(e, index)}
                            onDragEnd={handleDragEnd}
                          >
                            <div className="admin-reorder-col">
                              <div
                                className="admin-drag-handle"
                                title="Hold dan geser ke atas/bawah untuk memindahkan urutan posisi kartu"
                                aria-label="Hold dan geser urutan kartu"
                              >
                                <span className="reorder-badge-pos">{index + 1}</span>
                              </div>

                              <div className="admin-reorder-steppers">
                                <button
                                  type="button"
                                  className="admin-step-btn"
                                  disabled={index === 0}
                                  onClick={() => handleMoveUp(index)}
                                  title="Geser posisi 1 tingkat ke atas"
                                  aria-label="Geser ke atas"
                                >
                                  <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <path d="m18 15-6-6-6 6" />
                                  </svg>
                                </button>
                                <button
                                  type="button"
                                  className="admin-step-btn"
                                  disabled={index === catalogCards.length - 1}
                                  onClick={() => handleMoveDown(index)}
                                  title="Geser posisi 1 tingkat ke bawah"
                                  aria-label="Geser ke bawah"
                                >
                                  <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <path d="m6 9 6 6 6-6" />
                                  </svg>
                                </button>
                              </div>
                            </div>

                            <div className="admin-card-primary">
                              <div className="admin-card-thumb">
                                {card.image ? (
                                  <img src={card.image} alt={card.name} />
                                ) : (
                                  <div className="admin-card-placeholder">{card.name.slice(0, 2)}</div>
                                )}
                              </div>

                              <div className="admin-card-info">
                                <div className="admin-card-title">
                                  <span className="name">{card.name}</span>
                                  <span className="group-badge">{card.group}</span>
                                </div>
                                <div className="admin-card-edition">{card.edition}</div>

                                <div className="admin-card-mobile-meta">
                                  <span className={`admin-status-badge ${isReady ? 'is-ready' : 'is-po'}`}>
                                    <span className="status-badge-dot" aria-hidden="true" />
                                    {card.status || 'Ready Stock'}
                                  </span>
                                  <span className="mobile-meta-sep">·</span>
                                  <span className="mobile-meta-price">Rp{(card.price || 0).toLocaleString('id-ID')}</span>
                                  <span className="mobile-meta-sep">·</span>
                                  <span className={`mobile-meta-stok ${isReady && currentStok === 0 ? 'is-empty' : ''}`}>
                                    {isReady ? `Stok ${currentStok}` : 'Tanpa batas'}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="admin-cell-status">
                              <span className={`admin-status-badge ${isReady ? 'is-ready' : 'is-po'}`}>
                                <span className="status-badge-dot" aria-hidden="true" />
                                {card.status || 'Ready Stock'}
                              </span>
                            </div>

                            <div className="admin-cell-price">
                              Rp{(card.price || 0).toLocaleString('id-ID')}
                            </div>

                            <div className="admin-cell-stok">
                              <span className={`stok-count-pill ${isReady && currentStok === 0 ? 'is-empty' : ''}`}>
                                {isReady ? `Stok ${currentStok}` : 'Tanpa batas'}
                              </span>
                            </div>

                            <div className="admin-card-actions">
                              <button
                                type="button"
                                className="admin-edit-btn"
                                onClick={() => handleOpenEdit(card)}
                                title="Edit status kartu dan tambah/kurangi stok"
                              >
                                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                                </svg>
                                <span>Edit</span>
                              </button>

                              <button
                                type="button"
                                className="admin-delete-btn"
                                onClick={() => {
                                  if (window.confirm(`Sembunyikan ${card.name} (${card.group}) dari katalog website?\n\nProduk dan riwayat penjualannya tetap tersimpan di database. Bisa ditampilkan lagi lewat Kelola Produk.`)) {
                                    deleteCard(card.id)
                                  }
                                }}
                                title="Sembunyikan dari katalog website"
                              >
                                Sembunyikan
                              </button>
                            </div>
                          </div>
                        )
                      })
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* ── AKTIVITAS 3: TAMBAH GRUP & PHOTOCARD ── */}
            {activeActivity === 'create' && (
              <div className="admin-create-grid">
                {/* Panel Tambah Grup */}
                <div className="figma-admin-panel">
                  <div className="panel-heading">
                    <h2 className="panel-title">Tambah Grup</h2>
                    <p className="panel-desc">
                      Tambahkan grup baru (misal: RIIZE, TXT, SEVENTEEN). Grup disimpan di database dan langsung muncul sebagai tab filter di katalog.
                    </p>
                  </div>

                  <form onSubmit={handleAddGroupSubmit} className="figma-admin-form">
                    <div className="form-group">
                      <label htmlFor="groupName">Kode / Nama Singkat Grup *</label>
                      <input
                        id="groupName"
                        type="text"
                        placeholder="Contoh: RIIZE"
                        value={groupName}
                        onChange={(e) => setGroupName(e.target.value)}
                        required
                      />
                    </div>

                    <div className="form-group">
                      <label htmlFor="groupFullName">Nama Lengkap Grup (Opsional)</label>
                      <input
                        id="groupFullName"
                        type="text"
                        placeholder="Contoh: RIIZE SM Entertainment"
                        value={groupFullName}
                        onChange={(e) => setGroupFullName(e.target.value)}
                      />
                    </div>

                    <button type="submit" className="figma-admin-submit-btn" disabled={katalogBusy}>
                      {katalogBusy ? 'Menyimpan…' : 'Tambah Grup'}
                    </button>
                  </form>

                  <div className="current-groups-list">
                    <div className="current-groups-title">Daftar Grup Aktif ({groups.length})</div>
                    <div className="group-chips">
                      {groups.map((g) => (
                        <div key={g.bandId} className="group-chip-item">
                          <span className="chip-name">{g.name}</span>
                          {g.jumlahProduk === 0 ? (
                            <button
                              type="button"
                              className="chip-del-btn"
                              onClick={() => {
                                if (window.confirm(`Hapus grup ${g.name}?`)) {
                                  deleteGroup(g)
                                }
                              }}
                              title={`Hapus grup ${g.name}`}
                              aria-label={`Hapus grup ${g.name}`}
                            >
                              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M18 6 6 18" />
                                <path d="m6 6 12 12" />
                              </svg>
                            </button>
                          ) : (
                            <span
                              className="chip-badge-default"
                              title="Grup yang sudah punya produk tidak bisa dihapus"
                            >
                              {g.jumlahKartu} kartu
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Panel Tambah Photocard */}
                <div className="figma-admin-panel">
                  <div className="panel-heading">
                    <h2 className="panel-title">Tambah Photocard</h2>
                    <p className="panel-desc">
                      Pilih grup dan tentukan status kartu: <strong>Ready Stock</strong> atau <strong>Pre-Order</strong>.
                    </p>
                  </div>

                  <form onSubmit={handleAddCardSubmit} className="figma-admin-form">
                    <div className="form-group">
                      <label>Status Pembelian Kartu *</label>
                      <div className="status-selector-row">
                        <label
                          className={`status-option ${cardStatus === 'Ready Stock' ? 'is-selected is-ready' : ''}`}
                        >
                          <input
                            type="radio"
                            name="cardStatus"
                            value="Ready Stock"
                            checked={cardStatus === 'Ready Stock'}
                            onChange={(e) => setCardStatus(e.target.value)}
                          />
                          <span className="status-dot is-ready" aria-hidden="true" />
                          <span>Ready Stock</span>
                        </label>

                        <label
                          className={`status-option ${cardStatus === 'Pre-Order' ? 'is-selected is-po' : ''}`}
                        >
                          <input
                            type="radio"
                            name="cardStatus"
                            value="Pre-Order"
                            checked={cardStatus === 'Pre-Order'}
                            onChange={(e) => setCardStatus(e.target.value)}
                          />
                          <span className="status-dot is-po" aria-hidden="true" />
                          <span>Pre-Order</span>
                        </label>
                      </div>
                      <div className="status-helper-text">
                        {cardStatus === 'Ready Stock'
                          ? 'Di katalog akan tampil teks "Sisa stok X".'
                          : 'Di katalog hanya akan tampil "Pre-Order" tanpa teks "sisa stok".'}
                      </div>
                    </div>

                    <div className="form-group">
                      <label htmlFor="cardGroup">Pilih Grup *</label>
                      <select
                        id="cardGroup"
                        value={selectedGroup || groups[0]?.bandId || ''}
                        onChange={(e) => setSelectedGroup(e.target.value)}
                        required
                      >
                        {groups.map((g) => (
                          <option key={g.bandId} value={g.bandId}>
                            {g.name} {g.fullName && g.fullName !== g.name ? `(${g.fullName})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="form-group">
                      <label htmlFor="memberName">Nama Member *</label>
                      <input
                        id="memberName"
                        type="text"
                        placeholder="Contoh: SUNGMIN"
                        value={memberName}
                        onChange={(e) => setMemberName(e.target.value)}
                        required
                      />
                    </div>

                    <div className="form-group">
                      <label htmlFor="cardEdition">Nama Edisi / Versi Album</label>
                      <input
                        id="cardEdition"
                        type="text"
                        placeholder="Contoh: Photocard Album Ver. A"
                        value={edition}
                        onChange={(e) => setEdition(e.target.value)}
                      />
                    </div>

                    <div className="form-row-2">
                      <div className="form-group">
                        <label htmlFor="cardStok">
                          {cardStatus === 'Ready Stock' ? 'Sisa Stok Kartu' : 'Kuota Stok PO'}
                        </label>
                        <input
                          id="cardStok"
                          type="number"
                          min="0"
                          value={stok}
                          onChange={(e) => setStok(e.target.value)}
                          required
                        />
                      </div>
                      <div className="form-group">
                        <label htmlFor="cardPrice">Harga (Rp) *</label>
                        <input
                          id="cardPrice"
                          type="number"
                          step="1000"
                          min="1000"
                          value={price}
                          onChange={(e) => setPrice(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    <div className="form-group">
                      <label htmlFor="cardImage">Link foto (opsional)</label>
                      <input
                        id="cardImage"
                        type="url"
                        placeholder="https://…"
                        value={imageUrl}
                        onChange={(e) => setImageUrl(e.target.value)}
                        className="photo-url-input"
                      />
                      <div className="status-helper-text">
                        Kosongkan untuk memakai foto bawaan member (bila ada).
                      </div>
                      {/^https?:\/\//i.test(imageUrl.trim()) && (
                        <div className="photo-preview-box">
                          <img src={imageUrl.trim()} alt="Preview" />
                          <div className="photo-preview-meta">
                            <span className="photo-preview-title">Preview Foto</span>
                          </div>
                        </div>
                      )}
                    </div>

                    <button type="submit" className="figma-admin-submit-btn" disabled={katalogBusy}>
                      {katalogBusy ? 'Menyimpan…' : 'Simpan Photocard'}
                    </button>
                  </form>
                </div>
              </div>
            )}

            {/* ── AKTIVITAS 4: DATABASE PRODUK ── */}
            {activeActivity === 'db-products' && (
              <section className="figma-admin-panel admin-data-panel">
                <div className="admin-create">
                  <h2 className="admin-create-title">Tambah produk</h2>
                  <form onSubmit={handleCreateProduct} className="admin-create-form">
                    <Field label="Nama produk" className="is-wide">
                      <input
                        type="text"
                        className="admin-db-input"
                        placeholder="Contoh: JENNIE - Photocard Album Ver. A"
                        value={newProdName}
                        onChange={(e) => setNewProdName(e.target.value)}
                        required
                      />
                    </Field>
                    <Field label="Harga (Rp)">
                      <input type="number" min="0" className="admin-db-input" value={newProdPrice} onChange={(e) => setNewProdPrice(e.target.value)} />
                    </Field>
                    <Field label="Stok awal">
                      <input type="number" min="0" step="1" className="admin-db-input" value={newProdStok} onChange={(e) => setNewProdStok(e.target.value)} />
                    </Field>
                    <Field label="Band · member" className="is-wide">
                      <ProdukIdolSelect bands={bandOptions} value={newProdIdol} onChange={setNewProdIdol} ariaLabel="Band dan member produk baru" />
                    </Field>
                    <button type="submit" className="figma-admin-btn-primary" disabled={busyKey === 'prod-create'}>
                      {busyKey === 'prod-create' ? 'Menyimpan…' : 'Tambah'}
                    </button>
                  </form>
                </div>

                <SearchBar
                  value={prodSearch}
                  onChange={setProdSearch}
                  onSubmit={handleSearchProducts}
                  onReset={() => {
                    setProdSearch('')
                    handleSearchProducts(null, '')
                  }}
                  busy={busyKey === 'prod-search'}
                  placeholder="Cari nama produk…"
                />
                <ListCount shown={backendProducts.length} total={dbInfo?.counts?.produk} unit="produk" />

                <div className="admin-list">
                  {backendProducts.length === 0 ? (
                    <div className="admin-db-empty">
                      {apiStatus === 'offline'
                        ? `Database tidak terhubung${apiError ? ': ' + apiError : '.'}`
                        : 'Tidak ada produk yang cocok.'}
                    </div>
                  ) : (
                    <>
                      <div className="admin-list-head admin-cols-produk" aria-hidden="true">
                        <span>No.</span>
                        <span>Nama produk</span>
                        <span>Harga (Rp)</span>
                        <span>Stok awal</span>
                        <span>Band · member</span>
                        <span />
                      </div>
                      {backendProducts.map((p, i) => {
                        const draft = prodDrafts[p.product_id] || {}
                        const nameVal = draft.nama_barang !== undefined ? draft.nama_barang : p.nama_barang
                        const priceVal = draft.harga !== undefined ? draft.harga : Number(p.harga || 0)
                        const stokVal = draft.stok_awal !== undefined ? draft.stok_awal : Number(p.stok_awal || 0)
                        const idolVal = draft.idol !== undefined ? draft.idol : idolValueOf(p)
                        const ubah = (field, v) =>
                          setProdDrafts((prev) => ({ ...prev, [p.product_id]: { ...prev[p.product_id], [field]: v } }))
                        return (
                          <div key={p.product_id} className="admin-row admin-cols-produk">
                            <span className="admin-row-id" title={`ID produk di database: ${p.product_id}`}>{i + 1}</span>
                            <div className="admin-produk-nama">
                              <Field label="Nama produk">
                                <input type="text" className="admin-db-input" value={nameVal} onChange={(e) => ubah('nama_barang', e.target.value)} />
                              </Field>
                              <label className="admin-check admin-tampil-check">
                                <input
                                  type="checkbox"
                                  checked={Boolean(p.tampil_di_katalog)}
                                  disabled={busyKey === `prod-tampil-${p.product_id}`}
                                  onChange={(e) => handleToggleTampil(p, e.target.checked)}
                                />
                                Tampil di katalog website
                              </label>
                            </div>
                            <Field label="Harga (Rp)">
                              <input type="number" min="0" className="admin-db-input" value={priceVal} onChange={(e) => ubah('harga', e.target.value)} />
                            </Field>
                            <Field label="Stok awal">
                              <input type="number" min="0" step="1" className="admin-db-input" value={stokVal} onChange={(e) => ubah('stok_awal', e.target.value)} />
                            </Field>
                            <Field label="Band · member">
                              <ProdukIdolSelect
                                bands={bandOptions}
                                value={idolVal}
                                onChange={(v) => ubah('idol', v)}
                                ariaLabel={`Band dan member produk ${p.product_id}`}
                              />
                            </Field>
                            <RowActions
                              dirty={Object.keys(draft).length > 0}
                              saving={busyKey === `prod-save-${p.product_id}`}
                              deleting={busyKey === `prod-del-${p.product_id}`}
                              onSave={() => handleSaveProduct(p)}
                              onDelete={() => handleDeleteProduct(p)}
                            />
                          </div>
                        )
                      })}
                    </>
                  )}
                </div>
              </section>
            )}

            {/* ── AKTIVITAS 5: DATABASE BATCH PO ── */}
            {activeActivity === 'db-batches' && (
              <section className="figma-admin-panel admin-data-panel">
                <p className="admin-note">
                  {activeBatch ? (
                    <>
                      Hitung mundur di website memakai <strong>{formatBatchLabel(activeBatch.no_batch)}</strong>
                      {activeBatch.deadline_po ? <> (tutup PO {formatDeadlineDisplay(activeBatch.deadline_po)})</> : ' (tanggal tutup PO belum diisi)'}.
                      Untuk mengganti, klik <em>Jadikan aktif</em> pada batch lain.
                    </>
                  ) : (
                    'Belum ada batch yang tampil di website. Klik Jadikan aktif pada salah satu batch.'
                  )}
                </p>

                <div className="admin-create">
                  <h2 className="admin-create-title">Tambah batch</h2>
                  <form onSubmit={handleCreateBatch} className="admin-create-form">
                    <Field label="Nama batch">
                      <input
                        type="text"
                        className="admin-db-input"
                        placeholder="Contoh: Batch 05"
                        value={newBatchNo}
                        onChange={(e) => setNewBatchNo(e.target.value)}
                        required
                      />
                    </Field>
                    <Field label="Asal (region)">
                      <select className="admin-db-select" value={newBatchRegion} onChange={(e) => setNewBatchRegion(Number(e.target.value))}>
                        {(regions.length > 0 ? regions : [{ region_id: 1, kode_region: 'CH', nama_region: 'China' }]).map((r) => (
                          <option key={r.region_id} value={r.region_id}>{r.nama_region}</option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Status kirim">
                      <select className="admin-db-select" value={newBatchStatus} onChange={(e) => setNewBatchStatus(Number(e.target.value))}>
                        {(batchStatuses.length > 0 ? batchStatuses : [{ status_id: 1, nama_status: 'ORDERED' }]).map((st) => (
                          <option key={st.status_id} value={st.status_id}>{st.nama_status}</option>
                        ))}
                      </select>
                    </Field>
                    <Field label="No. resi (boleh kosong)">
                      <input type="text" className="admin-db-input" value={newBatchResi} onChange={(e) => setNewBatchResi(e.target.value)} />
                    </Field>
                    <Field label="Tutup PO">
                      <input
                        type="datetime-local"
                        className="admin-db-input admin-db-datetime"
                        value={newBatchDeadline}
                        onChange={(e) => setNewBatchDeadline(e.target.value)}
                      />
                    </Field>
                    <label className="admin-check">
                      <input type="checkbox" checked={newBatchIsActive} onChange={(e) => setNewBatchIsActive(e.target.checked)} />
                      <span>Tampilkan hitung mundurnya di website</span>
                    </label>
                    <button type="submit" className="figma-admin-btn-primary" disabled={busyKey === 'batch-create'}>
                      {busyKey === 'batch-create' ? 'Menyimpan…' : 'Tambah'}
                    </button>
                  </form>
                </div>

                <SearchBar
                  value={batchSearch}
                  onChange={setBatchSearch}
                  onSubmit={handleSearchBatches}
                  onReset={() => {
                    setBatchSearch('')
                    handleSearchBatches(null, '')
                  }}
                  busy={busyKey === 'batch-search'}
                  placeholder="Cari nama batch atau resi…"
                />

                <div className="admin-list">
                  {batches.length === 0 ? (
                    <div className="admin-db-empty">
                      {apiStatus === 'offline'
                        ? `Database tidak terhubung${apiError ? ': ' + apiError : '.'}`
                        : 'Tidak ada batch.'}
                    </div>
                  ) : (
                    <>
                      <div className="admin-list-head admin-cols-batch" aria-hidden="true">
                        <span>Batch</span>
                        <span>Status kirim</span>
                        <span>No. resi</span>
                        <span>Tutup PO</span>
                        <span />
                      </div>
                      {batches.map((b) => {
                        const draft = batchDrafts[b.batch_id] || {}
                        const statusVal = draft.status_id ?? b.status_id
                        const resiVal = draft.resi !== undefined ? draft.resi : (b.resi || '')
                        const deadlineVal = draft.deadline_po !== undefined ? draft.deadline_po : toDateTimeLocalValue(b.deadline_po)
                        const isBatchActive = Boolean(b.is_active)
                        const isSaving = busyKey === `batch-save-${b.batch_id}`
                        const isActivating = busyKey === `batch-activate-${b.batch_id}`
                        const isDeleting = busyKey === `batch-del-${b.batch_id}`
                        const ubah = (field, v) =>
                          setBatchDrafts((prev) => ({ ...prev, [b.batch_id]: { ...prev[b.batch_id], [field]: v } }))
                        return (
                          <div key={b.batch_id} className={`admin-row admin-cols-batch ${isBatchActive ? 'is-highlight' : ''}`}>
                            <div className="admin-row-title">
                              <strong>{formatBatchLabel(b.no_batch)}</strong>
                              <span className="admin-row-sub">{b.nama_region || b.kode_region || '-'}</span>
                              {isBatchActive ? (
                                <span className="admin-row-status is-good">Tampil di website</span>
                              ) : (
                                <button
                                  type="button"
                                  className="admin-link-btn"
                                  onClick={() => handleActivateBatch(b)}
                                  disabled={isSaving || isActivating || isDeleting}
                                >
                                  {isActivating ? 'Mengaktifkan…' : 'Jadikan aktif'}
                                </button>
                              )}
                            </div>
                            <Field label="Status kirim">
                              <select className="admin-db-select" value={statusVal} onChange={(e) => ubah('status_id', Number(e.target.value))}>
                                {(batchStatuses.length > 0 ? batchStatuses : [{ status_id: 1, nama_status: 'ORDERED' }]).map((st) => (
                                  <option key={st.status_id} value={st.status_id}>{st.nama_status}</option>
                                ))}
                              </select>
                            </Field>
                            <Field label="No. resi">
                              <input type="text" className="admin-db-input" placeholder="Belum ada" value={resiVal} onChange={(e) => ubah('resi', e.target.value)} />
                            </Field>
                            <Field label="Tutup PO">
                              <input
                                type="datetime-local"
                                className="admin-db-input admin-db-datetime"
                                value={deadlineVal}
                                onChange={(e) => ubah('deadline_po', e.target.value)}
                              />
                            </Field>
                            <RowActions
                              dirty={Object.keys(draft).length > 0}
                              saving={isSaving}
                              deleting={isDeleting}
                              disabled={isActivating}
                              onSave={() => handleSaveBatch(b)}
                              onDelete={() => handleDeleteBatch(b)}
                            />
                          </div>
                        )
                      })}
                    </>
                  )}
                </div>
              </section>
            )}

            {/* ── AKTIVITAS 6: DATABASE BUYER ── */}
            {activeActivity === 'db-buyers' && (
              <section className="figma-admin-panel admin-data-panel">
                <div className="admin-create">
                  <h2 className="admin-create-title">Tambah buyer</h2>
                  <form onSubmit={handleCreateBuyer} className="admin-create-form">
                    <Field label="Nama" className="is-wide">
                      <input type="text" className="admin-db-input" value={newBuyerName} onChange={(e) => setNewBuyerName(e.target.value)} required />
                    </Field>
                    <Field label="No. HP">
                      <input type="text" className="admin-db-input" placeholder="08…" value={newBuyerHp} onChange={(e) => setNewBuyerHp(e.target.value)} />
                    </Field>
                    <Field label="Email (boleh kosong)" className="is-wide">
                      <input type="email" className="admin-db-input" value={newBuyerEmail} onChange={(e) => setNewBuyerEmail(e.target.value)} />
                    </Field>
                    <button type="submit" className="figma-admin-btn-primary" disabled={busyKey === 'buyer-create'}>
                      {busyKey === 'buyer-create' ? 'Menyimpan…' : 'Tambah'}
                    </button>
                  </form>
                </div>

                <SearchBar
                  value={buyerSearch}
                  onChange={setBuyerSearch}
                  onSubmit={handleSearchBuyers}
                  onReset={() => {
                    setBuyerSearch('')
                    handleSearchBuyers(null, '')
                  }}
                  busy={busyKey === 'buyer-search'}
                  placeholder="Cari nama, HP, atau email…"
                />
                <ListCount shown={backendBuyers.length} total={dbInfo?.counts?.buyer} unit="buyer" />

                <div className="admin-list">
                  {backendBuyers.length === 0 ? (
                    <div className="admin-db-empty">
                      {apiStatus === 'offline'
                        ? `Database tidak terhubung${apiError ? ': ' + apiError : '.'}`
                        : 'Tidak ada buyer.'}
                    </div>
                  ) : (
                    <>
                      <div className="admin-list-head admin-cols-buyer" aria-hidden="true">
                        <span>No.</span>
                        <span>Nama</span>
                        <span>No. HP</span>
                        <span>Email</span>
                        <span />
                      </div>
                      {backendBuyers.map((by, i) => {
                        const draft = buyerDrafts[by.buyer_id] || {}
                        const nameVal = draft.nama_buyer !== undefined ? draft.nama_buyer : by.nama_buyer
                        const hpVal = draft.no_hp !== undefined ? draft.no_hp : (by.no_hp || '')
                        const emailVal = draft.email !== undefined ? draft.email : (by.email || '')
                        const ubah = (field, v) =>
                          setBuyerDrafts((prev) => ({ ...prev, [by.buyer_id]: { ...prev[by.buyer_id], [field]: v } }))
                        return (
                          <div key={by.buyer_id} className="admin-row admin-cols-buyer">
                            <span className="admin-row-id" title={`ID buyer di database: ${by.buyer_id}`}>{i + 1}</span>
                            <Field label="Nama">
                              <input type="text" className="admin-db-input" value={nameVal} onChange={(e) => ubah('nama_buyer', e.target.value)} />
                            </Field>
                            <Field label="No. HP">
                              <input type="text" className="admin-db-input" placeholder="Belum ada" value={hpVal} onChange={(e) => ubah('no_hp', e.target.value)} />
                            </Field>
                            <Field label="Email">
                              <input type="email" className="admin-db-input" placeholder="Belum ada" value={emailVal} onChange={(e) => ubah('email', e.target.value)} />
                            </Field>
                            <RowActions
                              dirty={Object.keys(draft).length > 0}
                              saving={busyKey === `buyer-save-${by.buyer_id}`}
                              deleting={busyKey === `buyer-del-${by.buyer_id}`}
                              onSave={() => handleSaveBuyer(by)}
                              onDelete={() => handleDeleteBuyer(by)}
                            />
                          </div>
                        )
                      })}
                    </>
                  )}
                </div>
              </section>
            )}

            {activeActivity === 'db-laporan' && <FigmaLaporan />}
            {activeActivity === 'db-laporan-toko' && <FigmaLaporanToko />}

            {/* ── AKTIVITAS 7: DATABASE PESANAN ── */}
            {activeActivity === 'db-orders' && (
              <section className="figma-admin-panel admin-data-panel">
                <details className="admin-create admin-create-collapsible">
                  <summary className="admin-create-title">Catat pesanan manual</summary>
                  <p className="admin-create-hint">Untuk pesanan yang masuk lewat chat, bukan dari website. Masuk ke batch yang sedang aktif.</p>
                  <form onSubmit={handleCreateOrder} className="admin-create-form">
                    <Field label="Nama pembeli" className="is-wide">
                      <input type="text" className="admin-db-input" value={newOrderBuyer} onChange={(e) => setNewOrderBuyer(e.target.value)} required />
                    </Field>
                    <Field label="Nama produk" className="is-wide">
                      <input type="text" className="admin-db-input" value={newOrderProductName} onChange={(e) => setNewOrderProductName(e.target.value)} required />
                    </Field>
                    <Field label="Jumlah">
                      <input type="number" min="1" className="admin-db-input" value={newOrderQty} onChange={(e) => setNewOrderQty(e.target.value)} />
                    </Field>
                    <Field label="Harga satuan (Rp)">
                      <input type="number" min="0" className="admin-db-input" value={newOrderPrice} onChange={(e) => setNewOrderPrice(e.target.value)} />
                    </Field>
                    <button type="submit" className="figma-admin-btn-primary" disabled={busyKey === 'order-create'}>
                      {busyKey === 'order-create' ? 'Menyimpan…' : 'Simpan pesanan'}
                    </button>
                  </form>
                </details>

                <SearchBar
                  value={orderSearch}
                  onChange={setOrderSearch}
                  onSubmit={handleSearchOrders}
                  onReset={() => {
                    setOrderSearch('')
                    handleSearchOrders(null, '')
                  }}
                  busy={busyKey === 'order-search'}
                  placeholder="Cari nama pembeli, nomor pesanan, atau batch…"
                />
                <ListCount shown={backendOrders.length} total={dbInfo?.counts?.pesanan} unit="pesanan" />

                <div className="admin-list">
                  {backendOrders.length === 0 ? (
                    <div className="admin-db-empty">
                      {apiStatus === 'offline'
                        ? `Database tidak terhubung${apiError ? ': ' + apiError : '.'}`
                        : 'Tidak ada pesanan.'}
                    </div>
                  ) : (
                    <>
                      <div className="admin-list-head admin-cols-order" aria-hidden="true">
                        <span>No.</span>
                        <span>Pembeli</span>
                        <span>Isi pesanan</span>
                        <span>Pembayaran</span>
                        <span>Metode bayar</span>
                        <span />
                      </div>
                      {backendOrders.map((ord, i) => {
                        const draft = orderDrafts[ord.order_id] || {}
                        const statusVal = draft.status_payment ?? ord.status_payment ?? 'UNPAID'
                        const metodeVal = draft.metode_id ?? ord.metode_id ?? paymentMethods[0]?.metode_id ?? 1
                        const isPaid = String(statusVal).toUpperCase() === 'PAID'
                        const ubah = (field, v) =>
                          setOrderDrafts((prev) => ({ ...prev, [ord.order_id]: { ...prev[ord.order_id], [field]: v } }))
                        return (
                          <div key={ord.order_id} className="admin-row admin-cols-order">
                            <span className="admin-row-id" title={`ID pesanan di database: ${ord.order_id}`}>{i + 1}</span>
                            <div className="admin-row-title">
                              <strong>{ord.nama_buyer}</strong>
                              <span className="admin-row-sub">{formatBatchLabel(ord.no_batch)}</span>
                              {ord.alamat_kirim && (
                                <span className="admin-row-sub" title={ord.alamat_kirim}>
                                  Kirim ke: {ord.alamat_kirim.length > 40 ? ord.alamat_kirim.slice(0, 40) + '…' : ord.alamat_kirim}
                                </span>
                              )}
                            </div>
                            <div className="admin-row-title">
                              <strong>{rupiahAdmin(ord.total_harga)}</strong>
                              <span className="admin-row-sub">
                                {ord.total_barang} kartu
                                {Number(ord.ongkir) > 0 ? ` · ongkir ${rupiahAdmin(ord.ongkir)}` : ''}
                                {ord.skema_bayar ? ` · ${ord.skema_bayar === 'DP50' ? 'DP 50%' : 'Lunas'}` : ''}
                              </span>
                            </div>
                            <Field label="Pembayaran">
                              <select
                                className={`admin-db-select ${isPaid ? 'is-paid' : 'is-unpaid'}`}
                                value={statusVal}
                                onChange={(e) => ubah('status_payment', e.target.value)}
                              >
                                <option value="UNPAID">Belum lunas</option>
                                <option value="PAID">Lunas</option>
                              </select>
                            </Field>
                            <Field label="Metode bayar">
                              <select className="admin-db-select" value={metodeVal} onChange={(e) => ubah('metode_id', Number(e.target.value))}>
                                {(paymentMethods.length > 0 ? paymentMethods : [{ metode_id: 1, nama_metode: 'QRIS' }]).map((m) => (
                                  <option key={m.metode_id} value={m.metode_id}>{m.nama_metode}</option>
                                ))}
                              </select>
                            </Field>
                            <RowActions
                              dirty={Object.keys(draft).length > 0}
                              saving={busyKey === `order-save-${ord.order_id}`}
                              deleting={busyKey === `order-del-${ord.order_id}`}
                              onSave={() => handleSaveOrder(ord)}
                              onDelete={() => handleDeleteOrder(ord)}
                            />
                          </div>
                        )
                      })}
                    </>
                  )}
                </div>
              </section>
            )}
          </main>
        </div>
      </div>

      {/* ── MODAL EDIT STATUS & STOK PHOTOCARD ── */}
      {editingCard && (
        <div className="admin-modal-overlay" onClick={handleCloseEdit} role="dialog" aria-modal="true" aria-labelledby="admin-edit-modal-title">
          <div className="admin-edit-modal" onClick={(e) => e.stopPropagation()}>
            <div className="admin-edit-modal-header">
              <div>
                <span className="admin-modal-badge">{editingCard.group}</span>
                <h3 id="admin-edit-modal-title" className="admin-modal-title">Edit Photocard: {editingCard.name}</h3>
              </div>
              <button
                type="button"
                className="admin-modal-close"
                onClick={handleCloseEdit}
                aria-label="Tutup modal"
              >
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="admin-edit-form">
              <div className="edit-form-group">
                <label className="edit-form-label">Status Pembelian Kartu *</label>
                <div className="edit-status-toggle-row">
                  <button
                    type="button"
                    className={`edit-status-btn ${editStatus === 'Ready Stock' ? 'is-active is-ready' : ''}`}
                    onClick={() => setEditStatus('Ready Stock')}
                  >
                    <span className="status-dot is-ready" aria-hidden="true" />
                    <span>Ready Stock (Stok Terbatas)</span>
                  </button>
                  <button
                    type="button"
                    className={`edit-status-btn ${editStatus === 'Pre-Order' ? 'is-active is-po' : ''}`}
                    onClick={() => setEditStatus('Pre-Order')}
                  >
                    <span className="status-dot is-po" aria-hidden="true" />
                    <span>Pre-Order (Stok Fleksibel)</span>
                  </button>
                </div>
                <div className="edit-status-desc">
                  {editStatus === 'Ready Stock'
                    ? 'Pengunjung dapat melihat jumlah "Sisa stok X" dan berkurang otomatis saat di-checkout.'
                    : 'Pengunjung melihat label "Pre-Order" tanpa batas stok.'}
                </div>
              </div>

              <div className="edit-form-group">
                <label className="edit-form-label">
                  Sisa Stok Kartu {editStatus === 'Pre-Order' ? '(dipakai saat beralih ke Ready Stock)' : '*'}
                </label>
                <div className="edit-stok-stepper">
                  <button
                    type="button"
                    className="stok-stepper-btn btn-minus"
                    onClick={() => handleAdjustEditStok(-1)}
                    title="Kurangi 1 stok"
                    aria-label="Kurangi 1 stok"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    min="0"
                    value={editStok}
                    onChange={(e) => setEditStok(Math.max(0, parseInt(e.target.value, 10) || 0))}
                    className="stok-stepper-input"
                  />
                  <button
                    type="button"
                    className="stok-stepper-btn btn-plus"
                    onClick={() => handleAdjustEditStok(1)}
                    title="Tambah 1 stok"
                    aria-label="Tambah 1 stok"
                  >
                    +
                  </button>
                </div>

                <div className="edit-stok-shortcuts">
                  <span className="shortcuts-label">Ubah Cepat:</span>
                  <button type="button" onClick={() => handleAdjustEditStok(-5)} className="stok-pill-btn">-5</button>
                  <button type="button" onClick={() => handleAdjustEditStok(-1)} className="stok-pill-btn">-1</button>
                  <button type="button" onClick={() => handleAdjustEditStok(1)} className="stok-pill-btn">+1</button>
                  <button type="button" onClick={() => handleAdjustEditStok(5)} className="stok-pill-btn">+5</button>
                  <button type="button" onClick={() => handleAdjustEditStok(10)} className="stok-pill-btn">+10</button>
                </div>
              </div>

              <div className="edit-form-row-2">
                <div className="edit-form-group">
                  <label className="edit-form-label">Harga (Rp) *</label>
                  <input
                    type="number"
                    step="1000"
                    min="1000"
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className="edit-text-input"
                    required
                  />
                </div>
                <div className="edit-form-group">
                  <label className="edit-form-label">Edisi / Versi Album</label>
                  <input
                    type="text"
                    value={editEdition}
                    onChange={(e) => setEditEdition(e.target.value)}
                    placeholder="Contoh: Photocard Album Ver. A"
                    className="edit-text-input"
                  />
                </div>
              </div>

              <div className="edit-form-group">
                <label className="edit-form-label">Link foto</label>
                <input
                  type="url"
                  value={editGambar}
                  onChange={(e) => setEditGambar(e.target.value)}
                  placeholder="Kosongkan untuk memakai foto bawaan"
                  className="edit-text-input"
                />
              </div>

              <div className="admin-edit-modal-actions">
                <button type="button" className="edit-btn-cancel" onClick={handleCloseEdit}>
                  Batal
                </button>
                <button type="submit" className="edit-btn-save" disabled={katalogBusy}>
                  {katalogBusy ? 'Menyimpan…' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
