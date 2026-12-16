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
    eyebrow: 'Ringkasan',
    title: 'Ringkasan Dashboard',
    desc: 'Pantau jumlah grup, photocard katalog, koneksi Supabase, dan buka aktivitas admin dengan cepat.',
  },
  catalog: {
    eyebrow: 'Manajemen Katalog',
    title: 'Daftar Photocard',
    desc: 'Geser baris atau gunakan panah untuk mengatur urutan katalog. Klik Edit untuk mengubah status dan jumlah stok.',
  },
  create: {
    eyebrow: 'Input Katalog',
    title: 'Tambah Grup & Photocard',
    desc: 'Tambahkan grup baru untuk filter katalog dan tambahkan kartu Ready Stock atau Pre-Order.',
  },
  'db-products': {
    eyebrow: 'Database Supabase',
    title: 'Kelola Produk (CRUD)',
    desc: 'Tambah, cari, dan perbarui produk di Supabase: nama, harga, stok awal (kuota slot), serta band & member-nya.',
  },
  'db-batches': {
    eyebrow: 'Database Supabase',
    title: 'Kelola Batch PO (CRUD)',
    desc: 'Atur batch pre-order, region asal, status pengiriman, nomor resi, dan tanggal hitung mundur landing page.',
  },
  'db-buyers': {
    eyebrow: 'Database Supabase',
    title: 'Kelola Buyer (CRUD)',
    desc: 'Tambah, cari, perbarui kontak, dan kelola data pembeli yang tersimpan di Supabase.',
  },
  'db-orders': {
    eyebrow: 'Database Supabase',
    title: 'Kelola Pesanan (CRUD)',
    desc: 'Pantau pesanan masuk, perbarui status pembayaran PAID/UNPAID, metode bayar, dan buat pesanan baru.',
  },
  'db-laporan-toko': {
    eyebrow: 'Database Supabase',
    title: 'Laporan Toko',
    desc: 'Pantau stok yang hampir habis, rekap uang per batch, daftar pembeli yang belum lunas, dan pembeli paling setia.',
  },
  'db-laporan': {
    eyebrow: 'Database Supabase',
    title: 'Laporan Penjualan',
    desc: 'Lihat hasil penjualan per hari, bulan, atau tahun. Pilih periodenya, saring per band atau member bila perlu, lalu cetak atau unduh sebagai file Excel.',
  },
}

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
    getCardSlot,
    updateCard,
    reorderCards,
    addGroup,
    deleteGroup,
    addCard,
    deleteCard,
    resetToDefault,
    ADMIN_CREDENTIALS,
    apiBaseUrl,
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
  useEffect(() => {
    fetchLaporanOpsi()
      .then((res) => setBandOptions(Array.isArray(res?.bands) ? res.bands : []))
      .catch(() => setBandOptions([]))
  }, [])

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
      showDbFeedback('success', `Produk #${prod.product_id} berhasil diperbarui.`)
    } catch (err) {
      showDbFeedback('error', err?.message || 'Gagal memperbarui produk')
    } finally {
      setBusyKey(null)
    }
  }

  const handleDeleteProduct = async (prod) => {
    if (!window.confirm(`Hapus produk "${prod.nama_barang}" (#${prod.product_id}) dari Supabase?`)) return
    setBusyKey(`prod-del-${prod.product_id}`)
    try {
      await deleteDbProduct(prod.product_id)
      showDbFeedback('success', `Produk #${prod.product_id} berhasil dihapus dari Supabase.`)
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
      showDbFeedback('success', `Buyer #${buyer.buyer_id} berhasil diperbarui.`)
    } catch (err) {
      showDbFeedback('error', err?.message || 'Gagal memperbarui buyer')
    } finally {
      setBusyKey(null)
    }
  }

  const handleDeleteBuyer = async (buyer) => {
    if (!window.confirm(`Hapus buyer "${buyer.nama_buyer}" (#${buyer.buyer_id})?`)) return
    setBusyKey(`buyer-del-${buyer.buyer_id}`)
    try {
      await deleteDbBuyer(buyer.buyer_id)
      showDbFeedback('success', `Buyer #${buyer.buyer_id} berhasil dihapus.`)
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
      showDbFeedback('success', `Pesanan #${order.order_id} berhasil diperbarui (${statusPayment}).`)
    } catch (err) {
      showDbFeedback('error', err?.message || 'Gagal memperbarui pesanan')
    } finally {
      setBusyKey(null)
    }
  }

  const handleDeleteOrder = async (order) => {
    if (!window.confirm(`Hapus pesanan #${order.order_id} (${order.nama_buyer}) dari Supabase?`)) return
    setBusyKey(`order-del-${order.order_id}`)
    try {
      await deleteDbOrder(order.order_id)
      showDbFeedback('success', `Pesanan #${order.order_id} berhasil dihapus dari Supabase.`)
    } catch (err) {
      showDbFeedback('error', err?.message || 'Gagal menghapus pesanan')
    } finally {
      setBusyKey(null)
    }
  }

  // Sesi Login Admin
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState(() => {
    return sessionStorage.getItem('closerz_admin_logged_in') === 'true' || user?.role === 'admin'
  })

  useEffect(() => {
    if (sessionStorage.getItem('closerz_admin_logged_in') === 'true' || user?.role === 'admin') {
      setIsAdminLoggedIn(true)
    }
  }, [user])

  const handleReturnToWebsite = () => {
    navigate('/landing')
  }

  const handleAdminLogout = () => {
    sessionStorage.removeItem('closerz_admin_logged_in')
    setIsAdminLoggedIn(false)
    logout()
    navigate('/login-figma')
  }

  // State Form Tambah Grup
  const [groupName, setGroupName] = useState('')
  const [groupFullName, setGroupFullName] = useState('')

  // State Form Tambah Photocard
  const [selectedGroup, setSelectedGroup] = useState('CYE')
  const [memberName, setMemberName] = useState('')
  const [edition, setEdition] = useState('')
  const [cardStatus, setCardStatus] = useState('Ready Stock')
  const [slots, setSlots] = useState('10')
  const [price, setPrice] = useState('18000')
  const [imageUrl, setImageUrl] = useState('')
  const [imagePreview, setImagePreview] = useState(null)

  // State Edit Modal
  const [editingCard, setEditingCard] = useState(null)
  const [editStatus, setEditStatus] = useState('Ready Stock')
  const [editSlots, setEditSlots] = useState(10)
  const [editPrice, setEditPrice] = useState(18000)
  const [editEdition, setEditEdition] = useState('')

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
    const currentSlots = getCardSlot(card.id)
    setEditingCard(card)
    setEditStatus(card.status || 'Ready Stock')
    setEditSlots(currentSlots)
    setEditPrice(card.price || 18000)
    setEditEdition(card.edition || '')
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

  const handleSaveEdit = (e) => {
    e.preventDefault()
    if (!editingCard) return
    updateCard(editingCard.id, {
      status: editStatus,
      slots: Math.max(0, parseInt(editSlots, 10) || 0),
      price: Math.max(1000, parseInt(editPrice, 10) || 1000),
      edition: editEdition.trim() || editingCard.edition,
    })
    setEditingCard(null)
  }

  const handleAdjustEditSlot = (delta) => {
    setEditSlots((prev) => Math.max(0, Number(prev) + delta))
  }

  const fileInputRef = useRef(null)

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0]
    if (file) {
      const reader = new FileReader()
      reader.onload = () => {
        setImagePreview(reader.result)
        setImageUrl(reader.result)
      }
      reader.readAsDataURL(file)
    }
  }

  const handleAddGroupSubmit = (e) => {
    e.preventDefault()
    if (!groupName.trim()) {
      alert('Nama grup tidak boleh kosong!')
      return
    }
    const success = addGroup({
      name: groupName.trim(),
      fullName: groupFullName.trim() || groupName.trim(),
    })
    if (success) {
      setGroupName('')
      setGroupFullName('')
    }
  }

  const handleAddCardSubmit = (e) => {
    e.preventDefault()
    if (!memberName.trim()) {
      alert('Nama member tidak boleh kosong!')
      return
    }
    if (!selectedGroup) {
      alert('Pilih grup terlebih dahulu!')
      return
    }
    const parsedSlots = parseInt(slots, 10) || 10
    const parsedPrice = parseInt(price, 10) || 18000
    const success = addCard({
      name: memberName.trim(),
      group: selectedGroup,
      edition: edition.trim() || 'Photocard Album Ver. A',
      status: cardStatus,
      slots: parsedSlots,
      stock: parsedSlots,
      price: parsedPrice,
      image: imageUrl || imagePreview || null,
    })
    if (success) {
      setMemberName('')
      setEdition('')
      setSlots('10')
      setPrice('18000')
      setImageUrl('')
      setImagePreview(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const sidebarGroups = [
    {
      label: 'Katalog Toko',
      items: [
        { id: 'overview', label: 'Ringkasan', count: null },
        { id: 'catalog', label: 'Daftar Photocard', count: catalogCards.length },
        { id: 'create', label: 'Tambah Grup & Kartu', count: groups.length },
      ],
    },
    {
      label: 'Database Supabase',
      items: [
        { id: 'db-products', label: 'Produk', count: dbInfo?.counts?.produk ?? backendProducts.length },
        { id: 'db-batches', label: 'Batch PO', count: dbInfo?.counts?.batch ?? batches.length },
        { id: 'db-buyers', label: 'Buyer', count: dbInfo?.counts?.buyer ?? backendBuyers.length },
        { id: 'db-orders', label: 'Pesanan', count: dbInfo?.counts?.pesanan ?? backendOrders.length },
        { id: 'db-laporan', label: 'Laporan Penjualan', count: null },
        { id: 'db-laporan-toko', label: 'Laporan Toko', count: null },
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
              Halaman ini hanya dapat diakses dengan akun email dan password khusus admin. Silakan login terlebih dahulu untuk melanjutkan.
            </p>

            <div className="admin-gate-credentials">
              <div className="cred-label">Akun Email Khusus Admin</div>
              <div className="cred-val">{ADMIN_CREDENTIALS?.email || 'admin@closerz.com'}</div>
            </div>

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
              Logout Admin
            </button>
          </div>
        </div>
      </header>

      {/* ── SHELL: SIDEBAR + WORKSPACE ── */}
      <div className="figma-admin-container">
        {/* Bilah Mobile untuk buka/tutup Sidebar Aktivitas */}
        <div className="admin-mobile-bar">
          <div className="admin-mobile-current">
            <span className="admin-mobile-eyebrow">{activeMeta.eyebrow}</span>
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
            <span>{isMobileSidebarOpen ? 'Tutup Menu' : 'Menu Aktivitas'}</span>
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
                        {item.count !== null && (
                          <span className="admin-sidebar-count">{item.count}</span>
                        )}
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
                  Supabase:{' '}
                  <strong>
                    {apiStatus === 'connected'
                      ? 'Terhubung'
                      : apiStatus === 'checking'
                      ? 'Memeriksa...'
                      : 'Offline'}
                  </strong>
                </span>
              </div>
              <div className="admin-sidebar-endpoint">{apiBaseUrl}</div>
              <button
                type="button"
                className="figma-admin-btn-secondary admin-sidebar-refresh-btn"
                onClick={handleRefreshBackend}
                disabled={isSyncingBackend}
              >
                {isSyncingBackend ? 'Menyegarkan...' : 'Refresh Data DB'}
              </button>
            </div>
          </aside>

          {/* ── AREA KERJA UTAMA ── */}
          <main className="admin-workspace">
            {/* Workspace Header */}
            <section className="admin-workspace-head">
              <div className="summary-text-block">
                <div className="summary-eyebrow">{activeMeta.eyebrow}</div>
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
                    <button
                      type="button"
                      className="figma-admin-reset-btn"
                      onClick={() => {
                        if (window.confirm('Reset semua grup dan photocard kembali ke katalog bawaan (CYE, BLACKPINK, Hearts2Hearts)?')) {
                          resetToDefault()
                        }
                      }}
                    >
                      Reset Katalog Bawaan
                    </button>
                  </>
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
                {activeActivity.startsWith('db-') && !activeActivity.startsWith('db-laporan') && (
                  <button
                    type="button"
                    className="figma-admin-btn-secondary"
                    onClick={handleRefreshBackend}
                    disabled={isSyncingBackend}
                  >
                    {isSyncingBackend ? 'Menyegarkan...' : 'Refresh Data DB'}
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
                    <span className="admin-kpi-label">Grup Aktif</span>
                    <strong className="admin-kpi-val">{groups.length}</strong>
                    <span className="admin-kpi-note">Filter grup katalog depan</span>
                  </div>
                  <div className="admin-kpi-card">
                    <span className="admin-kpi-label">Photocard Katalog</span>
                    <strong className="admin-kpi-val">{catalogCards.length}</strong>
                    <span className="admin-kpi-note">Siap tampil di landing page</span>
                  </div>
                  <div className="admin-kpi-card">
                    <span className="admin-kpi-label">Produk Supabase</span>
                    <strong className="admin-kpi-val">
                      {dbInfo?.counts?.produk ?? backendProducts.length}
                    </strong>
                    <span className="admin-kpi-note">Total baris tabel produk</span>
                  </div>
                  <div className="admin-kpi-card">
                    <span className="admin-kpi-label">Pesanan Supabase</span>
                    <strong className="admin-kpi-val">
                      {dbInfo?.counts?.pesanan ?? backendOrders.length}
                    </strong>
                    <span className="admin-kpi-note">
                      {apiStatus === 'connected' ? `Mode: ${dbInfo?.mode || 'postgres'}` : 'Menunggu backend'}
                    </span>
                  </div>
                </div>

                <div className="figma-admin-panel">
                  <div className="panel-heading">
                    <h2 className="panel-title">Pilih Aktivitas Admin</h2>
                    <p className="panel-desc">
                      Pilih salah satu aktivitas di bawah ini atau melalui sidebar di sebelah kiri.
                    </p>
                  </div>

                  <div className="admin-activity-cards-grid">
                    <div className="admin-activity-card">
                      <h3>Daftar Photocard</h3>
                      <p>Ubah urutan tampilan kartu, edit harga, status Ready Stock / Pre-Order, dan jumlah stok.</p>
                      <button type="button" className="figma-admin-btn-primary" onClick={() => selectActivity('catalog')}>
                        Buka Daftar Photocard
                      </button>
                    </div>
                    <div className="admin-activity-card">
                      <h3>Tambah Grup & Kartu</h3>
                      <p>Tambahkan grup K-Pop baru dan unggah kartu photocard baru ke dalam katalog toko.</p>
                      <button type="button" className="figma-admin-btn-secondary" onClick={() => selectActivity('create')}>
                        Buka Form Tambah
                      </button>
                    </div>
                    <div className="admin-activity-card">
                      <h3>Produk & Batch PO</h3>
                      <p>
                        Kelola master produk, status pengiriman, resi, serta atur batch aktif dan batas waktu hitung mundur landing page.
                      </p>
                      {activeBatch && (
                        <div className="admin-countdown-mini-info">
                          <span>Countdown aktif: <strong>{formatBatchLabel(activeBatch.no_batch)}</strong></span>
                          <span>Tutup PO: {formatDeadlineDisplay(activeBatch.deadline_po)}</span>
                        </div>
                      )}
                      <div className="admin-activity-card-btns">
                        <button type="button" className="figma-admin-btn-secondary" onClick={() => selectActivity('db-products')}>
                          Kelola Produk
                        </button>
                        <button type="button" className="figma-admin-btn-secondary" onClick={() => selectActivity('db-batches')}>
                          Atur Batch & Countdown
                        </button>
                      </div>
                    </div>
                    <div className="admin-activity-card">
                      <h3>Buyer & Pesanan</h3>
                      <p>Lihat data pembeli, konfirmasi pembayaran PAID/UNPAID, atau buat pesanan baru.</p>
                      <div className="admin-activity-card-btns">
                        <button type="button" className="figma-admin-btn-secondary" onClick={() => selectActivity('db-buyers')}>
                          Kelola Buyer
                        </button>
                        <button type="button" className="figma-admin-btn-secondary" onClick={() => selectActivity('db-orders')}>
                          Kelola Pesanan
                        </button>
                      </div>
                    </div>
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
                    <div className="th-cell th-slot">Stok</div>
                    <div className="th-cell th-actions">Aksi</div>
                  </div>

                  <div className="admin-cards-list">
                    {catalogCards.length === 0 ? (
                      <div className="admin-table-empty">
                        Belum ada photocard di katalog. Buka menu Tambah Grup & Kartu atau klik Reset Katalog Bawaan.
                      </div>
                    ) : (
                      catalogCards.map((card, index) => {
                        const currentSlots = getCardSlot(card.id)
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
                                  <span className={`mobile-meta-slot ${currentSlots === 0 ? 'is-empty' : ''}`}>
                                    Stok {currentSlots}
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

                            <div className="admin-cell-slot">
                              <span className={`slot-count-pill ${currentSlots === 0 ? 'is-empty' : ''}`}>
                                Stok {currentSlots}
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
                                  if (window.confirm(`Hapus photocard ${card.name} (${card.group})?`)) {
                                    deleteCard(card.id)
                                  }
                                }}
                                title="Hapus Photocard"
                              >
                                Hapus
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
                      Tambahkan grup baru (misal: RIIZE, TXT, SEVENTEEN). Tab filter akan otomatis bertambah di katalog depan.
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

                    <button type="submit" className="figma-admin-submit-btn">
                      Tambah Grup
                    </button>
                  </form>

                  <div className="current-groups-list">
                    <div className="current-groups-title">Daftar Grup Aktif ({groups.length})</div>
                    <div className="group-chips">
                      {groups.map((g) => (
                        <div key={g.name} className="group-chip-item">
                          <span className="chip-name">{g.name}</span>
                          {g.name !== 'CYE' ? (
                            <button
                              type="button"
                              className="chip-del-btn"
                              onClick={() => {
                                if (window.confirm(`Hapus grup ${g.name} beserta semua kartunya?`)) {
                                  deleteGroup(g.name)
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
                            <span className="chip-badge-default">Default</span>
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
                        value={selectedGroup}
                        onChange={(e) => setSelectedGroup(e.target.value)}
                        required
                      >
                        {groups.map((g) => (
                          <option key={g.name} value={g.name}>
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
                        <label htmlFor="cardSlots">
                          {cardStatus === 'Ready Stock' ? 'Sisa Stok Kartu' : 'Kuota Stok PO'}
                        </label>
                        <input
                          id="cardSlots"
                          type="number"
                          min="1"
                          value={slots}
                          onChange={(e) => setSlots(e.target.value)}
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
                      <label>Foto Member Photocard</label>
                      <div className="photo-input-options">
                        <input
                          type="file"
                          ref={fileInputRef}
                          accept="image/*"
                          onChange={handleFileUpload}
                          className="photo-file-input"
                        />
                        <input
                          type="url"
                          placeholder="Atau tempel link URL foto (https://...)"
                          value={imageUrl}
                          onChange={(e) => {
                            setImageUrl(e.target.value)
                            setImagePreview(e.target.value)
                          }}
                          className="photo-url-input"
                        />
                      </div>
                      {imagePreview && (
                        <div className="photo-preview-box">
                          <img src={imagePreview} alt="Preview" />
                          <div className="photo-preview-meta">
                            <span className="photo-preview-title">Preview Foto</span>
                            <span className="photo-preview-sub">Siap disimpan ke katalog</span>
                          </div>
                        </div>
                      )}
                    </div>

                    <button type="submit" className="figma-admin-submit-btn">
                      Simpan Photocard
                    </button>
                  </form>
                </div>
              </div>
            )}

            {/* ── AKTIVITAS 4: DATABASE PRODUK ── */}
            {activeActivity === 'db-products' && (
              <section className="figma-admin-panel">
                <div className="admin-db-toolbar admin-db-batch-toolbar">
                  <form onSubmit={handleCreateProduct} className="admin-db-box">
                    <input
                      type="text"
                      className="admin-db-input is-grow"
                      placeholder="Nama produk baru..."
                      aria-label="Nama produk baru"
                      value={newProdName}
                      onChange={(e) => setNewProdName(e.target.value)}
                      required
                    />
                    <input
                      type="number"
                      min="0"
                      className="admin-db-input is-md"
                      placeholder="Harga"
                      aria-label="Harga produk baru"
                      title="Harga (Rp)"
                      value={newProdPrice}
                      onChange={(e) => setNewProdPrice(e.target.value)}
                    />
                    <input
                      type="number"
                      min="0"
                      step="1"
                      className="admin-db-input is-sm"
                      placeholder="Stok"
                      aria-label="Stok awal produk baru"
                      title="Stok awal (kuota slot)"
                      value={newProdStok}
                      onChange={(e) => setNewProdStok(e.target.value)}
                    />
                    <ProdukIdolSelect
                      bands={bandOptions}
                      value={newProdIdol}
                      onChange={setNewProdIdol}
                      ariaLabel="Band dan member produk baru"
                    />
                    <button type="submit" className="figma-admin-btn-primary" disabled={busyKey === 'prod-create'}>
                      {busyKey === 'prod-create' ? 'Menyimpan...' : '+ Tambah Produk'}
                    </button>
                  </form>

                  <form onSubmit={handleSearchProducts} className="admin-db-box">
                    <input
                      type="text"
                      className="admin-db-input is-grow"
                      placeholder="Cari produk di Supabase..."
                      aria-label="Cari produk di Supabase"
                      value={prodSearch}
                      onChange={(e) => setProdSearch(e.target.value)}
                    />
                    <button type="submit" className="figma-admin-btn-secondary" disabled={busyKey === 'prod-search'}>
                      {busyKey === 'prod-search' ? 'Mencari...' : 'Cari'}
                    </button>
                    {prodSearch && (
                      <button
                        type="button"
                        className="figma-admin-btn-secondary"
                        onClick={() => {
                          setProdSearch('')
                          handleSearchProducts(null, '')
                        }}
                      >
                        Reset
                      </button>
                    )}
                  </form>
                </div>

                <div className="admin-db-list">
                  {backendProducts.length === 0 ? (
                    <div className="admin-db-empty">
                      {apiStatus === 'offline'
                        ? `Server backend offline${apiError ? ': ' + apiError : '.'}`
                        : 'Tidak ada data produk yang cocok.'}
                    </div>
                  ) : (
                    backendProducts.map((p) => {
                      const draft = prodDrafts[p.product_id] || {}
                      const nameVal = draft.nama_barang !== undefined ? draft.nama_barang : p.nama_barang
                      const priceVal = draft.harga !== undefined ? draft.harga : Number(p.harga || 0)
                      const stokVal = draft.stok_awal !== undefined ? draft.stok_awal : Number(p.stok_awal || 0)
                      const idolVal = draft.idol !== undefined ? draft.idol : idolValueOf(p)
                      const isSaving = busyKey === `prod-save-${p.product_id}`
                      const isDeleting = busyKey === `prod-del-${p.product_id}`
                      return (
                        <div key={p.product_id} className="admin-db-row">
                          <span className="admin-db-id">#{p.product_id}</span>
                          <span
                            className={`admin-idol-tag ${p.nama_band ? '' : 'is-missing'}`}
                            title="Band · member tersimpan di database"
                          >
                            {p.nama_band ? `${p.nama_band} · ${p.nama_member || 'Set grup'}` : 'Belum terhubung band'}
                          </span>
                          <input
                            type="text"
                            className="admin-db-input is-grow"
                            aria-label={`Nama produk ${p.product_id}`}
                            value={nameVal}
                            onChange={(e) =>
                              setProdDrafts((prev) => ({
                                ...prev,
                                [p.product_id]: { ...prev[p.product_id], nama_barang: e.target.value },
                              }))
                            }
                          />
                          <input
                            type="number"
                            min="0"
                            className="admin-db-input is-md"
                            aria-label={`Harga produk ${p.product_id}`}
                            value={priceVal}
                            onChange={(e) =>
                              setProdDrafts((prev) => ({
                                ...prev,
                                [p.product_id]: { ...prev[p.product_id], harga: e.target.value },
                              }))
                            }
                          />
                          <input
                            type="number"
                            min="0"
                            step="1"
                            className="admin-db-input is-sm"
                            aria-label={`Stok awal produk ${p.product_id}`}
                            title="Stok awal (kuota slot)"
                            value={stokVal}
                            onChange={(e) =>
                              setProdDrafts((prev) => ({
                                ...prev,
                                [p.product_id]: { ...prev[p.product_id], stok_awal: e.target.value },
                              }))
                            }
                          />
                          <ProdukIdolSelect
                            bands={bandOptions}
                            value={idolVal}
                            onChange={(v) =>
                              setProdDrafts((prev) => ({
                                ...prev,
                                [p.product_id]: { ...prev[p.product_id], idol: v },
                              }))
                            }
                            ariaLabel={`Band dan member produk ${p.product_id}`}
                          />
                          <button
                            type="button"
                            className="figma-admin-btn-primary"
                            onClick={() => handleSaveProduct(p)}
                            disabled={isSaving || isDeleting}
                          >
                            {isSaving ? 'Menyimpan...' : 'Simpan'}
                          </button>
                          <button
                            type="button"
                            className="admin-delete-btn"
                            onClick={() => handleDeleteProduct(p)}
                            disabled={isSaving || isDeleting}
                          >
                            {isDeleting ? 'Menghapus...' : 'Hapus'}
                          </button>
                        </div>
                      )
                    })
                  )}
                </div>
              </section>
            )}

            {/* ── AKTIVITAS 5: DATABASE BATCH PO ── */}
            {activeActivity === 'db-batches' && (
              <section className="figma-admin-panel">
                <div className="admin-countdown-banner">
                  <div className="admin-countdown-banner-info">
                    <span className="admin-countdown-banner-eyebrow">Countdown Landing Page Aktif</span>
                    <strong className="admin-countdown-banner-title">
                      {activeBatch
                        ? `${formatBatchLabel(activeBatch.no_batch)} (${activeBatch.kode_region || '-'})`
                        : 'Belum ada batch aktif'}
                    </strong>
                    <span className="admin-countdown-banner-meta">
                      Target hitung mundur:{' '}
                      <strong>
                        {activeBatch?.deadline_po
                          ? formatDeadlineDisplay(activeBatch.deadline_po)
                          : 'Belum diatur — pilih tanggal & jam tutup PO di bawah'}
                      </strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    className="figma-admin-btn-secondary"
                    onClick={handleReturnToWebsite}
                  >
                    Lihat di Landing Page
                  </button>
                </div>

                <div className="admin-db-toolbar admin-db-batch-toolbar">
                  <form onSubmit={handleCreateBatch} className="admin-db-box admin-db-batch-create-box">
                    <input
                      type="text"
                      className="admin-db-input is-md"
                      placeholder="No Batch (mis. Batch 05)"
                      aria-label="Nomor batch baru"
                      value={newBatchNo}
                      onChange={(e) => setNewBatchNo(e.target.value)}
                      required
                    />
                    <select
                      className="admin-db-select"
                      aria-label="Region batch baru"
                      value={newBatchRegion}
                      onChange={(e) => setNewBatchRegion(Number(e.target.value))}
                    >
                      {(regions.length > 0 ? regions : [{ region_id: 1, kode_region: 'CH', nama_region: 'China' }]).map((r) => (
                        <option key={r.region_id} value={r.region_id}>{r.kode_region} - {r.nama_region}</option>
                      ))}
                    </select>
                    <select
                      className="admin-db-select"
                      aria-label="Status batch baru"
                      value={newBatchStatus}
                      onChange={(e) => setNewBatchStatus(Number(e.target.value))}
                    >
                      {(batchStatuses.length > 0 ? batchStatuses : [{ status_id: 1, nama_status: 'ORDERED' }]).map((s) => (
                        <option key={s.status_id} value={s.status_id}>{s.nama_status}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      className="admin-db-input is-grow"
                      placeholder="Resi (opsional)"
                      aria-label="Nomor resi batch baru"
                      value={newBatchResi}
                      onChange={(e) => setNewBatchResi(e.target.value)}
                    />
                    <div className="admin-db-field-inline">
                      <label htmlFor="new-batch-deadline" className="admin-db-inline-label">
                        Tutup PO (Countdown)
                      </label>
                      <input
                        id="new-batch-deadline"
                        type="datetime-local"
                        className="admin-db-input admin-db-datetime"
                        aria-label="Deadline countdown batch baru"
                        value={newBatchDeadline}
                        onChange={(e) => setNewBatchDeadline(e.target.value)}
                      />
                    </div>
                    <label className="admin-db-checkbox-label">
                      <input
                        type="checkbox"
                        checked={newBatchIsActive}
                        onChange={(e) => setNewBatchIsActive(e.target.checked)}
                      />
                      <span>Aktifkan countdown di Landing</span>
                    </label>
                    <button type="submit" className="figma-admin-btn-primary" disabled={busyKey === 'batch-create'}>
                      {busyKey === 'batch-create' ? 'Menyimpan...' : '+ Tambah Batch'}
                    </button>
                  </form>

                  <form onSubmit={handleSearchBatches} className="admin-db-box">
                    <input
                      type="text"
                      className="admin-db-input is-grow"
                      placeholder="Cari nomor batch / resi..."
                      aria-label="Cari batch"
                      value={batchSearch}
                      onChange={(e) => setBatchSearch(e.target.value)}
                    />
                    <button type="submit" className="figma-admin-btn-secondary" disabled={busyKey === 'batch-search'}>
                      {busyKey === 'batch-search' ? 'Mencari...' : 'Cari'}
                    </button>
                    {batchSearch && (
                      <button
                        type="button"
                        className="figma-admin-btn-secondary"
                        onClick={() => {
                          setBatchSearch('')
                          handleSearchBatches(null, '')
                        }}
                      >
                        Reset
                      </button>
                    )}
                  </form>
                </div>

                <div className="admin-db-list">
                  {batches.length === 0 ? (
                    <div className="admin-db-empty">
                      {apiStatus === 'offline'
                        ? `Server backend offline${apiError ? ': ' + apiError : '.'}`
                        : 'Tidak ada data batch.'}
                    </div>
                  ) : (
                    batches.map((b) => {
                      const draft = batchDrafts[b.batch_id] || {}
                      const statusVal = draft.status_id ?? b.status_id
                      const resiVal = draft.resi !== undefined ? draft.resi : (b.resi || '')
                      const deadlineVal =
                        draft.deadline_po !== undefined
                          ? draft.deadline_po
                          : toDateTimeLocalValue(b.deadline_po)
                      const isBatchActive = Boolean(b.is_active)
                      const isSaving = busyKey === `batch-save-${b.batch_id}`
                      const isActivating = busyKey === `batch-activate-${b.batch_id}`
                      const isDeleting = busyKey === `batch-del-${b.batch_id}`
                      return (
                        <div
                          key={b.batch_id}
                          className={`admin-db-row admin-db-batch-row ${isBatchActive ? 'is-countdown-active' : ''}`}
                        >
                          <div className="admin-db-batch-head">
                            <span className="admin-db-batch-label">
                              #{b.batch_id} · {formatBatchLabel(b.no_batch)} ({b.kode_region || '-'})
                            </span>
                            {isBatchActive ? (
                              <span className="admin-batch-active-pill">Aktif di Landing</span>
                            ) : (
                              <button
                                type="button"
                                className="admin-batch-activate-btn"
                                onClick={() => handleActivateBatch(b)}
                                disabled={isSaving || isActivating || isDeleting}
                              >
                                {isActivating ? 'Mengaktifkan...' : 'Jadikan Countdown Aktif'}
                              </button>
                            )}
                          </div>

                          <div className="admin-db-batch-controls">
                            <select
                              className="admin-db-select is-grow"
                              aria-label={`Status batch ${b.batch_id}`}
                              value={statusVal}
                              onChange={(e) =>
                                setBatchDrafts((prev) => ({
                                  ...prev,
                                  [b.batch_id]: { ...prev[b.batch_id], status_id: Number(e.target.value) },
                                }))
                              }
                            >
                              {(batchStatuses.length > 0 ? batchStatuses : [{ status_id: 1, nama_status: 'ORDERED' }]).map((st) => (
                                <option key={st.status_id} value={st.status_id}>{st.nama_status}</option>
                              ))}
                            </select>
                            <input
                              type="text"
                              className="admin-db-input is-grow"
                              placeholder="Nomor Resi"
                              aria-label={`Resi batch ${b.batch_id}`}
                              value={resiVal}
                              onChange={(e) =>
                                setBatchDrafts((prev) => ({
                                  ...prev,
                                  [b.batch_id]: { ...prev[b.batch_id], resi: e.target.value },
                                }))
                              }
                            />
                            <div className="admin-db-field-inline">
                              <label htmlFor={`batch-deadline-${b.batch_id}`} className="admin-db-inline-label">
                                Batas PO (Countdown)
                              </label>
                              <input
                                id={`batch-deadline-${b.batch_id}`}
                                type="datetime-local"
                                className="admin-db-input admin-db-datetime"
                                aria-label={`Deadline countdown batch ${b.batch_id}`}
                                value={deadlineVal}
                                onChange={(e) =>
                                  setBatchDrafts((prev) => ({
                                    ...prev,
                                    [b.batch_id]: { ...prev[b.batch_id], deadline_po: e.target.value },
                                  }))
                                }
                              />
                            </div>
                            <button
                              type="button"
                              className="figma-admin-btn-primary"
                              onClick={() => handleSaveBatch(b)}
                              disabled={isSaving || isActivating || isDeleting}
                            >
                              {isSaving ? 'Menyimpan...' : 'Simpan'}
                            </button>
                            <button
                              type="button"
                              className="admin-delete-btn"
                              onClick={() => handleDeleteBatch(b)}
                              disabled={isSaving || isActivating || isDeleting}
                            >
                              {isDeleting ? 'Menghapus...' : 'Hapus'}
                            </button>
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>
              </section>
            )}

            {/* ── AKTIVITAS 6: DATABASE BUYER ── */}
            {activeActivity === 'db-buyers' && (
              <section className="figma-admin-panel">
                <div className="admin-db-toolbar admin-db-batch-toolbar">
                  <form onSubmit={handleCreateBuyer} className="admin-db-box">
                    <input
                      type="text"
                      className="admin-db-input is-grow"
                      placeholder="Nama buyer..."
                      aria-label="Nama buyer baru"
                      value={newBuyerName}
                      onChange={(e) => setNewBuyerName(e.target.value)}
                      required
                    />
                    <input
                      type="text"
                      className="admin-db-input is-md"
                      placeholder="No HP"
                      aria-label="Nomor HP buyer baru"
                      value={newBuyerHp}
                      onChange={(e) => setNewBuyerHp(e.target.value)}
                    />
                    <input
                      type="email"
                      className="admin-db-input is-grow"
                      placeholder="Email (opsional)"
                      aria-label="Email buyer baru"
                      value={newBuyerEmail}
                      onChange={(e) => setNewBuyerEmail(e.target.value)}
                    />
                    <button type="submit" className="figma-admin-btn-primary" disabled={busyKey === 'buyer-create'}>
                      {busyKey === 'buyer-create' ? 'Menyimpan...' : '+ Tambah Buyer'}
                    </button>
                  </form>

                  <form onSubmit={handleSearchBuyers} className="admin-db-box">
                    <input
                      type="text"
                      className="admin-db-input is-grow"
                      placeholder="Cari buyer di Supabase..."
                      aria-label="Cari buyer"
                      value={buyerSearch}
                      onChange={(e) => setBuyerSearch(e.target.value)}
                    />
                    <button type="submit" className="figma-admin-btn-secondary" disabled={busyKey === 'buyer-search'}>
                      {busyKey === 'buyer-search' ? 'Mencari...' : 'Cari'}
                    </button>
                    {buyerSearch && (
                      <button
                        type="button"
                        className="figma-admin-btn-secondary"
                        onClick={() => {
                          setBuyerSearch('')
                          handleSearchBuyers(null, '')
                        }}
                      >
                        Reset
                      </button>
                    )}
                  </form>
                </div>

                <div className="admin-db-list">
                  {backendBuyers.length === 0 ? (
                    <div className="admin-db-empty">
                      {apiStatus === 'offline'
                        ? `Server backend offline${apiError ? ': ' + apiError : '.'}`
                        : 'Tidak ada data buyer.'}
                    </div>
                  ) : (
                    backendBuyers.map((by) => {
                      const draft = buyerDrafts[by.buyer_id] || {}
                      const nameVal = draft.nama_buyer !== undefined ? draft.nama_buyer : by.nama_buyer
                      const hpVal = draft.no_hp !== undefined ? draft.no_hp : (by.no_hp || '')
                      const emailVal = draft.email !== undefined ? draft.email : (by.email || '')
                      const isSaving = busyKey === `buyer-save-${by.buyer_id}`
                      const isDeleting = busyKey === `buyer-del-${by.buyer_id}`
                      return (
                        <div key={by.buyer_id} className="admin-db-row">
                          <span className="admin-db-id">#{by.buyer_id}</span>
                          <input
                            type="text"
                            className="admin-db-input is-grow"
                            aria-label={`Nama buyer ${by.buyer_id}`}
                            value={nameVal}
                            onChange={(e) =>
                              setBuyerDrafts((prev) => ({
                                ...prev,
                                [by.buyer_id]: { ...prev[by.buyer_id], nama_buyer: e.target.value },
                              }))
                            }
                          />
                          <input
                            type="text"
                            className="admin-db-input is-md"
                            placeholder="No HP"
                            aria-label={`HP buyer ${by.buyer_id}`}
                            value={hpVal}
                            onChange={(e) =>
                              setBuyerDrafts((prev) => ({
                                ...prev,
                                [by.buyer_id]: { ...prev[by.buyer_id], no_hp: e.target.value },
                              }))
                            }
                          />
                          <input
                            type="email"
                            className="admin-db-input is-grow"
                            placeholder="Email"
                            aria-label={`Email buyer ${by.buyer_id}`}
                            value={emailVal}
                            onChange={(e) =>
                              setBuyerDrafts((prev) => ({
                                ...prev,
                                [by.buyer_id]: { ...prev[by.buyer_id], email: e.target.value },
                              }))
                            }
                          />
                          <button
                            type="button"
                            className="figma-admin-btn-primary"
                            onClick={() => handleSaveBuyer(by)}
                            disabled={isSaving || isDeleting}
                          >
                            {isSaving ? 'Menyimpan...' : 'Simpan'}
                          </button>
                          <button
                            type="button"
                            className="admin-delete-btn"
                            onClick={() => handleDeleteBuyer(by)}
                            disabled={isSaving || isDeleting}
                          >
                            {isDeleting ? 'Menghapus...' : 'Hapus'}
                          </button>
                        </div>
                      )
                    })
                  )}
                </div>
              </section>
            )}

            {/* ── AKTIVITAS 7: DATABASE PESANAN ── */}
            {activeActivity === 'db-laporan' && <FigmaLaporan />}
            {activeActivity === 'db-laporan-toko' && <FigmaLaporanToko />}

            {activeActivity === 'db-orders' && (
              <section className="figma-admin-panel">
                <div className="admin-db-toolbar admin-db-batch-toolbar">
                  <form onSubmit={handleCreateOrder} className="admin-db-box">
                    <input
                      type="text"
                      className="admin-db-input is-grow"
                      placeholder="Nama buyer..."
                      aria-label="Nama buyer pesanan"
                      value={newOrderBuyer}
                      onChange={(e) => setNewOrderBuyer(e.target.value)}
                      required
                    />
                    <input
                      type="text"
                      className="admin-db-input is-grow"
                      placeholder="Nama produk..."
                      aria-label="Nama produk pesanan"
                      value={newOrderProductName}
                      onChange={(e) => setNewOrderProductName(e.target.value)}
                      required
                    />
                    <input
                      type="number"
                      min="1"
                      className="admin-db-input is-sm"
                      aria-label="Jumlah item pesanan"
                      value={newOrderQty}
                      onChange={(e) => setNewOrderQty(e.target.value)}
                    />
                    <input
                      type="number"
                      min="0"
                      className="admin-db-input is-md"
                      aria-label="Harga satuan pesanan"
                      value={newOrderPrice}
                      onChange={(e) => setNewOrderPrice(e.target.value)}
                    />
                    <button type="submit" className="figma-admin-btn-primary" disabled={busyKey === 'order-create'}>
                      {busyKey === 'order-create' ? 'Menyimpan...' : '+ Buat Pesanan'}
                    </button>
                  </form>

                  <form onSubmit={handleSearchOrders} className="admin-db-box">
                    <input
                      type="text"
                      className="admin-db-input is-grow"
                      placeholder="Cari nama buyer / order ID / batch..."
                      aria-label="Cari pesanan"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                    />
                    <button type="submit" className="figma-admin-btn-secondary" disabled={busyKey === 'order-search'}>
                      {busyKey === 'order-search' ? 'Mencari...' : 'Cari'}
                    </button>
                    {orderSearch && (
                      <button
                        type="button"
                        className="figma-admin-btn-secondary"
                        onClick={() => {
                          setOrderSearch('')
                          handleSearchOrders(null, '')
                        }}
                      >
                        Reset
                      </button>
                    )}
                  </form>
                </div>

                <div className="admin-db-list">
                  {backendOrders.length === 0 ? (
                    <div className="admin-db-empty">
                      {apiStatus === 'offline'
                        ? `Server backend offline${apiError ? ': ' + apiError : '.'}`
                        : 'Tidak ada data pesanan.'}
                    </div>
                  ) : (
                    backendOrders.map((ord) => {
                      const draft = orderDrafts[ord.order_id] || {}
                      const statusVal = draft.status_payment ?? ord.status_payment ?? 'UNPAID'
                      const metodeVal = draft.metode_id ?? ord.metode_id ?? paymentMethods[0]?.metode_id ?? 1
                      const isPaid = String(statusVal).toUpperCase() === 'PAID'
                      const isSaving = busyKey === `order-save-${ord.order_id}`
                      const isDeleting = busyKey === `order-del-${ord.order_id}`
                      return (
                        <div key={ord.order_id} className="admin-db-row admin-db-order-row">
                          <div className="admin-db-order-top">
                            <strong>#{ord.order_id} · {ord.nama_buyer}</strong>
                            <span className="admin-db-order-summary">
                              Batch {ord.no_batch} · {ord.total_barang} pcs · Rp{Number(ord.total_harga || 0).toLocaleString('id-ID')}
                            </span>
                          </div>
                          <div className="admin-db-order-controls">
                            <select
                              className={`admin-db-select ${isPaid ? 'is-paid' : 'is-unpaid'}`}
                              aria-label={`Status pembayaran ${ord.order_id}`}
                              value={statusVal}
                              onChange={(e) =>
                                setOrderDrafts((prev) => ({
                                  ...prev,
                                  [ord.order_id]: { ...prev[ord.order_id], status_payment: e.target.value },
                                }))
                              }
                            >
                              <option value="UNPAID">UNPAID</option>
                              <option value="PAID">PAID</option>
                            </select>
                            <select
                              className="admin-db-select is-grow"
                              aria-label={`Metode pembayaran ${ord.order_id}`}
                              value={metodeVal}
                              onChange={(e) =>
                                setOrderDrafts((prev) => ({
                                  ...prev,
                                  [ord.order_id]: { ...prev[ord.order_id], metode_id: Number(e.target.value) },
                                }))
                              }
                            >
                              {(paymentMethods.length > 0 ? paymentMethods : [{ metode_id: 1, nama_metode: 'QRIS' }]).map((m) => (
                                <option key={m.metode_id} value={m.metode_id}>{m.nama_metode}</option>
                              ))}
                            </select>
                            <button
                              type="button"
                              className="figma-admin-btn-primary"
                              onClick={() => handleSaveOrder(ord)}
                              disabled={isSaving || isDeleting}
                            >
                              {isSaving ? 'Menyimpan...' : 'Simpan'}
                            </button>
                            <button
                              type="button"
                              className="admin-delete-btn"
                              onClick={() => handleDeleteOrder(ord)}
                              disabled={isSaving || isDeleting}
                            >
                              {isDeleting ? 'Menghapus...' : 'Hapus'}
                            </button>
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>
              </section>
            )}
          </main>
        </div>
      </div>

      {/* ── MODAL EDIT STATUS & SLOT PHOTOCARD ── */}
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
                  Jumlah Sisa Stok Kartu {editStatus === 'Pre-Order' ? '(Cadangan saat beralih Ready Stock)' : '*'}
                </label>
                <div className="edit-slot-stepper">
                  <button
                    type="button"
                    className="slot-stepper-btn btn-minus"
                    onClick={() => handleAdjustEditSlot(-1)}
                    title="Kurangi 1 stok"
                    aria-label="Kurangi 1 stok"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    min="0"
                    value={editSlots}
                    onChange={(e) => setEditSlots(Math.max(0, parseInt(e.target.value, 10) || 0))}
                    className="slot-stepper-input"
                  />
                  <button
                    type="button"
                    className="slot-stepper-btn btn-plus"
                    onClick={() => handleAdjustEditSlot(1)}
                    title="Tambah 1 stok"
                    aria-label="Tambah 1 stok"
                  >
                    +
                  </button>
                </div>

                <div className="edit-slot-shortcuts">
                  <span className="shortcuts-label">Ubah Cepat:</span>
                  <button type="button" onClick={() => handleAdjustEditSlot(-5)} className="slot-pill-btn">-5</button>
                  <button type="button" onClick={() => handleAdjustEditSlot(-1)} className="slot-pill-btn">-1</button>
                  <button type="button" onClick={() => handleAdjustEditSlot(1)} className="slot-pill-btn">+1</button>
                  <button type="button" onClick={() => handleAdjustEditSlot(5)} className="slot-pill-btn">+5</button>
                  <button type="button" onClick={() => handleAdjustEditSlot(10)} className="slot-pill-btn">+10</button>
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

              <div className="admin-edit-modal-actions">
                <button type="button" className="edit-btn-cancel" onClick={handleCloseEdit}>
                  Batal
                </button>
                <button type="submit" className="edit-btn-save">
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
