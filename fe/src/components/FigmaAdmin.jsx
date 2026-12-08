import { useState, useRef, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import './FigmaAdmin.css'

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
    confirmOrderPayment,
    updateDbOrder,
    deleteDbOrder,
  } = useApp()

  // State interaksi Backend Supabase (CRUD Produk, Batch, Buyer, Pesanan)
  const [dbTab, setDbTab] = useState('products') // 'products' | 'batches' | 'buyers' | 'orders'
  const [isSyncingBackend, setIsSyncingBackend] = useState(false)

  // Produk CRUD state
  const [prodSearch, setProdSearch] = useState('')
  const [newProdName, setNewProdName] = useState('')
  const [newProdPrice, setNewProdPrice] = useState('15000')
  const [prodDrafts, setProdDrafts] = useState({})

  // Batch CRUD state
  const [batchSearch, setBatchSearch] = useState('')
  const [newBatchNo, setNewBatchNo] = useState('')
  const [newBatchRegion, setNewBatchRegion] = useState(1)
  const [newBatchStatus, setNewBatchStatus] = useState(1)
  const [newBatchResi, setNewBatchResi] = useState('')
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

  const handleRefreshBackend = async () => {
    if (!refreshBackendData) return
    setIsSyncingBackend(true)
    await refreshBackendData()
    setIsSyncingBackend(false)
  }

  // Handlers Produk CRUD
  const handleSearchProducts = async (e) => {
    e.preventDefault()
    try {
      await searchDbProducts(prodSearch, 30, 0)
    } catch (err) {
      alert(err?.message || 'Gagal mencari produk')
    }
  }

  const handleCreateProduct = async (e) => {
    e.preventDefault()
    if (!newProdName.trim()) return
    try {
      await createDbProduct({
        nama_barang: newProdName.trim(),
        harga: Number(newProdPrice) || 0,
      })
      setNewProdName('')
      setNewProdPrice('15000')
    } catch (err) {
      alert(err?.message || 'Gagal menambah produk')
    }
  }

  const handleSaveProduct = async (prod) => {
    const draft = prodDrafts[prod.product_id] || {}
    try {
      await updateDbProduct(prod.product_id, {
        nama_barang: draft.nama_barang !== undefined ? draft.nama_barang : prod.nama_barang,
        harga: draft.harga !== undefined ? Number(draft.harga) : Number(prod.harga),
      })
    } catch (err) {
      alert(err?.message || 'Gagal memperbarui produk')
    }
  }

  const handleDeleteProduct = async (prod) => {
    if (!window.confirm(`Hapus produk "${prod.nama_barang}" (#${prod.product_id}) dari Supabase?`)) return
    try {
      await deleteDbProduct(prod.product_id)
    } catch (err) {
      alert(err?.message || 'Gagal menghapus produk')
    }
  }

  // Handlers Batch CRUD
  const handleSearchBatches = async (e) => {
    e.preventDefault()
    try {
      await searchDbBatches(batchSearch, 30, 0)
    } catch (err) {
      alert(err?.message || 'Gagal mencari batch')
    }
  }

  const handleCreateBatch = async (e) => {
    e.preventDefault()
    if (!newBatchNo.trim()) return
    try {
      await createDbBatch({
        no_batch: newBatchNo.trim(),
        region_id: Number(newBatchRegion) || regions[0]?.region_id || 1,
        status_id: Number(newBatchStatus) || batchStatuses[0]?.status_id || 1,
        resi: newBatchResi.trim() || null,
      })
      setNewBatchNo('')
      setNewBatchResi('')
    } catch (err) {
      alert(err?.message || 'Gagal membuat batch')
    }
  }

  const handleSaveBatch = async (batch) => {
    const draft = batchDrafts[batch.batch_id] || {}
    const statusId = draft.status_id ?? batch.status_id
    const resi = draft.resi !== undefined ? draft.resi : (batch.resi || '')
    try {
      await updateBatchInfo(batch.batch_id, statusId, resi)
    } catch (err) {
      alert(err?.message || 'Gagal memperbarui batch')
    }
  }

  const handleDeleteBatch = async (batch) => {
    if (!window.confirm(`Hapus batch "${batch.no_batch}" (#${batch.batch_id}) dari Supabase?`)) return
    try {
      await deleteDbBatch(batch.batch_id)
    } catch (err) {
      alert(err?.message || 'Gagal menghapus batch')
    }
  }

  // Handlers Buyer CRUD
  const handleSearchBuyers = async (e) => {
    e.preventDefault()
    try {
      await searchDbBuyers(buyerSearch, 30, 0)
    } catch (err) {
      alert(err?.message || 'Gagal mencari buyer')
    }
  }

  const handleCreateBuyer = async (e) => {
    e.preventDefault()
    if (!newBuyerName.trim()) return
    try {
      await createDbBuyer({
        nama_buyer: newBuyerName.trim(),
        no_hp: newBuyerHp.trim() || null,
        email: newBuyerEmail.trim() || null,
      })
      setNewBuyerName('')
      setNewBuyerHp('')
      setNewBuyerEmail('')
    } catch (err) {
      alert(err?.message || 'Gagal menambah buyer')
    }
  }

  const handleSaveBuyer = async (buyer) => {
    const draft = buyerDrafts[buyer.buyer_id] || {}
    try {
      await updateDbBuyer(buyer.buyer_id, {
        nama_buyer: draft.nama_buyer !== undefined ? draft.nama_buyer : buyer.nama_buyer,
        no_hp: draft.no_hp !== undefined ? draft.no_hp : buyer.no_hp,
        email: draft.email !== undefined ? draft.email : buyer.email,
      })
    } catch (err) {
      alert(err?.message || 'Gagal memperbarui buyer')
    }
  }

  const handleDeleteBuyer = async (buyer) => {
    if (!window.confirm(`Hapus buyer "${buyer.nama_buyer}" (#${buyer.buyer_id})?`)) return
    try {
      await deleteDbBuyer(buyer.buyer_id)
    } catch (err) {
      alert(err?.message || 'Gagal menghapus buyer')
    }
  }

  // Handlers Orders CRUD
  const handleSearchOrders = async (e) => {
    e.preventDefault()
    try {
      await searchDbOrders(orderSearch, '', 30, 0)
    } catch (err) {
      alert(err?.message || 'Gagal mencari pesanan')
    }
  }

  const handleCreateOrder = async (e) => {
    e.preventDefault()
    if (!newOrderBuyer.trim() || !newOrderProductName.trim()) return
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
      setNewOrderBuyer('')
      setNewOrderProductName('')
      setNewOrderQty('1')
      setNewOrderPrice('15000')
    } catch (err) {
      alert(err?.message || 'Gagal membuat pesanan')
    }
  }

  const handleSaveOrder = async (order) => {
    const draft = orderDrafts[order.order_id] || {}
    const metodeId = draft.metode_id ?? order.metode_id ?? paymentMethods[0]?.metode_id ?? 1
    const statusPayment = draft.status_payment ?? order.status_payment ?? 'PAID'
    try {
      await updateDbOrder(order.order_id, {
        metode_id: Number(metodeId),
        status_payment: statusPayment,
      })
    } catch (err) {
      alert(err?.message || 'Gagal memperbarui pesanan')
    }
  }

  const handleDeleteOrder = async (order) => {
    if (!window.confirm(`Hapus pesanan #${order.order_id} (${order.nama_buyer}) dari Supabase?`)) return
    try {
      await deleteDbOrder(order.order_id)
    } catch (err) {
      alert(err?.message || 'Gagal menghapus pesanan')
    }
  }

  // Sesi Login Admin (Autentikasi Email & Password Khusus)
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
  const [cardStatus, setCardStatus] = useState('Ready Stock') // 'Ready Stock' | 'Pre-Order'
  const [slots, setSlots] = useState('10')
  const [price, setPrice] = useState('18000')
  const [imageUrl, setImageUrl] = useState('')
  const [imagePreview, setImagePreview] = useState(null)

  // State Edit Modal Khusus
  const [editingCard, setEditingCard] = useState(null)
  const [editStatus, setEditStatus] = useState('Ready Stock')
  const [editSlots, setEditSlots] = useState(10)
  const [editPrice, setEditPrice] = useState(18000)
  const [editEdition, setEditEdition] = useState('')

  // Reordering (Hold & Geser / Drag & Drop) State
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

  // Open & Close Edit Modal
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

  // Handle upload file foto lokal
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

  // Submit Tambah Grup Baru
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

  // Submit Tambah Photocard Baru dengan panel status Ready Stock / Pre-Order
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

  // ── GATE AUTENTIKASI ADMIN ──
  if (!isAdminLoggedIn) {
    return (
      <div className="figma-admin-page">
        <header className="figma-admin-header">
          <div className="figma-admin-header-inner">
            <div className="figma-admin-brand">
              <Link to="/landing" className="figma-admin-logo">
                <span className="logo-brand">Closerz</span>
                <span className="logo-panel-tag">Admin</span>
              </Link>
            </div>
            <div className="figma-admin-nav-actions">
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

            <h2 className="admin-gate-title">
              Akses Khusus Admin
            </h2>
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
              <span className="logo-brand">Closerz</span>
              <span className="logo-panel-tag">Admin</span>
            </Link>
          </div>

          <div className="figma-admin-nav-actions">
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

      {/* ── MAIN CONTENT ── */}
      <main className="figma-admin-container">
        {/* Header Ringkasan Halaman */}
        <section className="figma-admin-summary">
          <div className="summary-text-block">
            <div className="summary-eyebrow">Manajemen Katalog</div>
            <h1 className="figma-admin-title">Katalog & Manajemen Photocard</h1>
            <p className="figma-admin-subtitle">
              Kelola grup, urutan posisi kartu, status ketersediaan, serta jumlah kuota slot photocard.
            </p>
          </div>
          <div className="figma-admin-stats">
            <div className="stat-pill">
              <span className="stat-label">Grup Aktif</span>
              <span className="stat-val">{groups.length}</span>
            </div>
            <div className="stat-divider" aria-hidden="true" />
            <div className="stat-pill">
              <span className="stat-label">Total Photocard</span>
              <span className="stat-val">{catalogCards.length}</span>
            </div>
          </div>
        </section>

        <div className="figma-admin-grid">
          {/* ── KOLOM KIRI: FORM INPUT ── */}
          <div className="figma-admin-forms-col">
            {/* 1. Form Tambah Grup Baru */}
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

              {/* Daftar Grup Saat Ini */}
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

            {/* 2. Form Tambah Photocard Baru dengan Panel Penentuan Status */}
            <div className="figma-admin-panel">
              <div className="panel-heading">
                <h2 className="panel-title">Tambah Photocard</h2>
                <p className="panel-desc">
                  Pilih grup dan tentukan status kartu: <strong>Ready Stock</strong> (dengan sisa slot) atau <strong>Pre-Order</strong>.
                </p>
              </div>

              <form onSubmit={handleAddCardSubmit} className="figma-admin-form">
                {/* Panel Penentuan Status: Ready Stock vs Pre-Order */}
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
                      ? 'Di katalog akan tampil teks "Sisa X slot".'
                      : 'Di katalog hanya akan tampil "Pre-Order" tanpa teks "sisa slot".'}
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
                    placeholder="Contoh: Photocard Album Ver. A (ETERNAL...)"
                    value={edition}
                    onChange={(e) => setEdition(e.target.value)}
                  />
                </div>

                <div className="form-row-2">
                  <div className="form-group">
                    <label htmlFor="cardSlots">
                      {cardStatus === 'Ready Stock' ? 'Sisa Slot Kartu' : 'Kuota Slot PO'}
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

          {/* ── KOLOM KANAN: DAFTAR KARTU, REORDER & EDIT SLOT/STATUS ── */}
          <div className="figma-admin-list-col">
            <div className="figma-admin-panel figma-admin-table-panel">
              <div className="panel-header-actions">
                <div>
                  <h2 className="panel-title">Daftar Photocard ({catalogCards.length})</h2>
                  <p className="panel-desc">
                    Geser baris atau gunakan panah untuk mengatur urutan katalog. Klik <strong>Edit</strong> untuk mengubah status dan kuota slot.
                  </p>
                </div>
                <button
                  type="button"
                  className="figma-admin-reset-btn"
                  onClick={() => {
                    if (window.confirm('Reset semua grup dan photocard kembali ke 7 member default Close Your Eyes (CYE)?')) {
                      resetToDefault()
                    }
                  }}
                  title="Kembalikan data ke awal default CYE"
                >
                  Reset Default CYE
                </button>
              </div>

              {/* Header Tabel Desktop */}
              <div className="admin-table-wrap">
                <div className="admin-table-head" aria-hidden="true">
                  <div className="th-cell th-order">Urutan</div>
                  <div className="th-cell th-card">Photocard</div>
                  <div className="th-cell th-status">Status</div>
                  <div className="th-cell th-price">Harga</div>
                  <div className="th-cell th-slot">Slot</div>
                  <div className="th-cell th-actions">Aksi</div>
                </div>

                {/* Daftar Baris Tabel Kartu dengan Reordering */}
                <div className="admin-cards-list">
                  {catalogCards.length === 0 ? (
                    <div className="admin-table-empty">
                      Belum ada photocard di katalog. Tambahkan melalui form di samping atau klik Reset Default CYE.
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
                          {/* Kolom 1: Nomor Urutan serta Tombol Geser Naik/Turun */}
                          <div className="admin-reorder-col">
                            <div
                              className="admin-drag-handle"
                              title="Hold dan geser ke atas/bawah untuk memindahkan urutan posisi kartu"
                              aria-label="Hold dan geser urutan kartu"
                            >
                              <span className="reorder-badge-pos">{index + 1}</span>
                            </div>

                            {/* Tombol Cepat Geser Naik / Turun */}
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

                          {/* Kolom 2: Thumbnail + Info Photocard */}
                          <div className="admin-card-primary">
                            <div className="admin-card-thumb">
                              {card.image ? (
                                <img src={card.image} alt={card.name} />
                              ) : (
                                <div className="admin-card-placeholder">
                                  {card.name.slice(0, 2)}
                                </div>
                              )}
                            </div>

                            <div className="admin-card-info">
                              <div className="admin-card-title">
                                <span className="name">{card.name}</span>
                                <span className="group-badge">{card.group}</span>
                              </div>
                              <div className="admin-card-edition">{card.edition}</div>

                              {/* Meta ringkas khusus tampilan mobile */}
                              <div className="admin-card-mobile-meta">
                                <span className={`admin-status-badge ${isReady ? 'is-ready' : 'is-po'}`}>
                                  <span className="status-badge-dot" aria-hidden="true" />
                                  {card.status || 'Ready Stock'}
                                </span>
                                <span className="mobile-meta-sep">·</span>
                                <span className="mobile-meta-price">Rp{(card.price || 0).toLocaleString('id-ID')}</span>
                                <span className="mobile-meta-sep">·</span>
                                <span className={`mobile-meta-slot ${currentSlots === 0 ? 'is-empty' : ''}`}>
                                  {currentSlots} slot
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Kolom 3: Status (Desktop) */}
                          <div className="admin-cell-status">
                            <span className={`admin-status-badge ${isReady ? 'is-ready' : 'is-po'}`}>
                              <span className="status-badge-dot" aria-hidden="true" />
                              {card.status || 'Ready Stock'}
                            </span>
                          </div>

                          {/* Kolom 4: Harga (Desktop) */}
                          <div className="admin-cell-price">
                            Rp{(card.price || 0).toLocaleString('id-ID')}
                          </div>

                          {/* Kolom 5: Slot (Desktop) */}
                          <div className="admin-cell-slot">
                            <span className={`slot-count-pill ${currentSlots === 0 ? 'is-empty' : ''}`}>
                              {currentSlots} slot
                            </span>
                          </div>

                          {/* Kolom 6: Aksi Edit & Hapus Kartu */}
                          <div className="admin-card-actions">
                            <button
                              type="button"
                              className="admin-edit-btn"
                              onClick={() => handleOpenEdit(card)}
                              title="Edit status kartu dan tambah/kurangkan slot"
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
          </div>
        </div>

        {/* ── SECTION BACKEND DATABASE: SUPABASE POSTGRESQL CRUD ── */}
        <section className="figma-admin-panel" style={{ marginTop: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
            <div>
              <h2 className="panel-title" style={{ marginBottom: 4 }}>
                Database Supabase PostgreSQL (CRUD)
              </h2>
              <p style={{ fontSize: 13, color: '#64748b', margin: 0 }}>
                API: <code>{apiBaseUrl}</code> · Status:{' '}
                <strong style={{ color: apiStatus === 'connected' ? '#15803d' : '#b45309' }}>
                  {apiStatus === 'connected'
                    ? `Terhubung (${dbInfo?.mode || 'postgres'})`
                    : apiStatus === 'checking'
                    ? 'Memeriksa...'
                    : 'Offline'}
                </strong>
                {apiStatus === 'connected' && dbInfo?.counts
                  ? ` · Produk: ${dbInfo.counts.produk} | Batch: ${dbInfo.counts.batch} | Buyer: ${dbInfo.counts.buyer} | Pesanan: ${dbInfo.counts.pesanan}`
                  : ''}
                {apiStatus === 'offline' && apiError ? ` (${apiError})` : ''}
              </p>
            </div>
            <button
              type="button"
              className="figma-admin-btn-secondary"
              onClick={handleRefreshBackend}
              disabled={isSyncingBackend}
            >
              {isSyncingBackend ? 'Menyegarkan...' : 'Refresh Data DB'}
            </button>
          </div>

          {/* Tab Selector */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
            {[
              { id: 'products', label: `Produk (${dbInfo?.counts?.produk ?? backendProducts.length})` },
              { id: 'batches', label: `Batch PO (${dbInfo?.counts?.batch ?? batches.length})` },
              { id: 'buyers', label: `Buyer (${dbInfo?.counts?.buyer ?? backendBuyers.length})` },
              { id: 'orders', label: `Pesanan (${dbInfo?.counts?.pesanan ?? backendOrders.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={dbTab === tab.id ? 'figma-admin-btn-primary' : 'figma-admin-btn-secondary'}
                onClick={() => setDbTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* TAB 1: PRODUK CRUD */}
          {dbTab === 'products' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
                <form onSubmit={handleCreateProduct} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', border: '1px solid #e2e8f0', borderRadius: 10, padding: 12 }}>
                  <input
                    type="text"
                    className="edit-text-input"
                    style={{ flex: 2, minWidth: 160 }}
                    placeholder="Nama produk baru..."
                    value={newProdName}
                    onChange={(e) => setNewProdName(e.target.value)}
                    required
                  />
                  <input
                    type="number"
                    min="0"
                    className="edit-text-input"
                    style={{ width: 110 }}
                    placeholder="Harga"
                    value={newProdPrice}
                    onChange={(e) => setNewProdPrice(e.target.value)}
                  />
                  <button type="submit" className="figma-admin-btn-primary">
                    + Tambah Produk
                  </button>
                </form>

                <form onSubmit={handleSearchProducts} style={{ display: 'flex', gap: 8, border: '1px solid #e2e8f0', borderRadius: 10, padding: 12 }}>
                  <input
                    type="text"
                    className="edit-text-input"
                    style={{ flex: 1 }}
                    placeholder="Cari produk di Supabase..."
                    value={prodSearch}
                    onChange={(e) => setProdSearch(e.target.value)}
                  />
                  <button type="submit" className="figma-admin-btn-secondary">
                    Cari
                  </button>
                </form>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 380, overflowY: 'auto' }}>
                {backendProducts.length === 0 ? (
                  <p style={{ fontSize: 13, color: '#64748b', margin: 0 }}>Tidak ada data produk.</p>
                ) : (
                  backendProducts.map((p) => {
                    const draft = prodDrafts[p.product_id] || {}
                    const nameVal = draft.nama_barang !== undefined ? draft.nama_barang : p.nama_barang
                    const priceVal = draft.harga !== undefined ? draft.harga : Number(p.harga || 0)
                    return (
                      <div key={p.product_id} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', border: '1px solid #e2e8f0', borderRadius: 10, padding: 10 }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: '#64748b', minWidth: 46 }}>#{p.product_id}</span>
                        <input
                          type="text"
                          className="edit-text-input"
                          style={{ flex: 2, minWidth: 180 }}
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
                          className="edit-text-input"
                          style={{ width: 120 }}
                          value={priceVal}
                          onChange={(e) =>
                            setProdDrafts((prev) => ({
                              ...prev,
                              [p.product_id]: { ...prev[p.product_id], harga: e.target.value },
                            }))
                          }
                        />
                        <button type="button" className="figma-admin-btn-primary" onClick={() => handleSaveProduct(p)}>
                          Simpan
                        </button>
                        <button type="button" className="admin-delete-btn" onClick={() => handleDeleteProduct(p)}>
                          Hapus
                        </button>
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB 2: BATCH PO CRUD */}
          {dbTab === 'batches' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
                <form onSubmit={handleCreateBatch} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', border: '1px solid #e2e8f0', borderRadius: 10, padding: 12 }}>
                  <input
                    type="text"
                    className="edit-text-input"
                    style={{ width: 110 }}
                    placeholder="No Batch"
                    value={newBatchNo}
                    onChange={(e) => setNewBatchNo(e.target.value)}
                    required
                  />
                  <select
                    className="edit-text-input"
                    value={newBatchRegion}
                    onChange={(e) => setNewBatchRegion(Number(e.target.value))}
                  >
                    {(regions.length > 0 ? regions : [{ region_id: 1, nama_region: 'China' }]).map((r) => (
                      <option key={r.region_id} value={r.region_id}>{r.kode_region} - {r.nama_region}</option>
                    ))}
                  </select>
                  <select
                    className="edit-text-input"
                    value={newBatchStatus}
                    onChange={(e) => setNewBatchStatus(Number(e.target.value))}
                  >
                    {(batchStatuses.length > 0 ? batchStatuses : [{ status_id: 1, nama_status: 'ORDERED' }]).map((s) => (
                      <option key={s.status_id} value={s.status_id}>{s.nama_status}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    className="edit-text-input"
                    style={{ flex: 1, minWidth: 110 }}
                    placeholder="Resi (opsional)"
                    value={newBatchResi}
                    onChange={(e) => setNewBatchResi(e.target.value)}
                  />
                  <button type="submit" className="figma-admin-btn-primary">
                    + Tambah Batch
                  </button>
                </form>

                <form onSubmit={handleSearchBatches} style={{ display: 'flex', gap: 8, border: '1px solid #e2e8f0', borderRadius: 10, padding: 12 }}>
                  <input
                    type="text"
                    className="edit-text-input"
                    style={{ flex: 1 }}
                    placeholder="Cari nomor batch / resi..."
                    value={batchSearch}
                    onChange={(e) => setBatchSearch(e.target.value)}
                  />
                  <button type="submit" className="figma-admin-btn-secondary">
                    Cari
                  </button>
                </form>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 380, overflowY: 'auto' }}>
                {batches.length === 0 ? (
                  <p style={{ fontSize: 13, color: '#64748b', margin: 0 }}>Tidak ada data batch.</p>
                ) : (
                  batches.map((b) => {
                    const draft = batchDrafts[b.batch_id] || {}
                    const statusVal = draft.status_id ?? b.status_id
                    const resiVal = draft.resi !== undefined ? draft.resi : (b.resi || '')
                    return (
                      <div key={b.batch_id} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', border: '1px solid #e2e8f0', borderRadius: 10, padding: 10 }}>
                        <span style={{ fontSize: 12, fontWeight: 700, minWidth: 110 }}>
                          #{b.batch_id} · Batch {b.no_batch} ({b.kode_region || '-'})
                        </span>
                        <select
                          className="edit-text-input"
                          style={{ flex: 1, minWidth: 150 }}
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
                          className="edit-text-input"
                          style={{ flex: 1, minWidth: 140 }}
                          placeholder="Nomor Resi"
                          value={resiVal}
                          onChange={(e) =>
                            setBatchDrafts((prev) => ({
                              ...prev,
                              [b.batch_id]: { ...prev[b.batch_id], resi: e.target.value },
                            }))
                          }
                        />
                        <button type="button" className="figma-admin-btn-primary" onClick={() => handleSaveBatch(b)}>
                          Simpan
                        </button>
                        <button type="button" className="admin-delete-btn" onClick={() => handleDeleteBatch(b)}>
                          Hapus
                        </button>
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB 3: BUYER CRUD */}
          {dbTab === 'buyers' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
                <form onSubmit={handleCreateBuyer} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', border: '1px solid #e2e8f0', borderRadius: 10, padding: 12 }}>
                  <input
                    type="text"
                    className="edit-text-input"
                    style={{ flex: 1, minWidth: 140 }}
                    placeholder="Nama buyer..."
                    value={newBuyerName}
                    onChange={(e) => setNewBuyerName(e.target.value)}
                    required
                  />
                  <input
                    type="text"
                    className="edit-text-input"
                    style={{ width: 130 }}
                    placeholder="No HP"
                    value={newBuyerHp}
                    onChange={(e) => setNewBuyerHp(e.target.value)}
                  />
                  <input
                    type="email"
                    className="edit-text-input"
                    style={{ flex: 1, minWidth: 150 }}
                    placeholder="Email (opsional)"
                    value={newBuyerEmail}
                    onChange={(e) => setNewBuyerEmail(e.target.value)}
                  />
                  <button type="submit" className="figma-admin-btn-primary">
                    + Tambah Buyer
                  </button>
                </form>

                <form onSubmit={handleSearchBuyers} style={{ display: 'flex', gap: 8, border: '1px solid #e2e8f0', borderRadius: 10, padding: 12 }}>
                  <input
                    type="text"
                    className="edit-text-input"
                    style={{ flex: 1 }}
                    placeholder="Cari buyer di Supabase..."
                    value={buyerSearch}
                    onChange={(e) => setBuyerSearch(e.target.value)}
                  />
                  <button type="submit" className="figma-admin-btn-secondary">
                    Cari
                  </button>
                </form>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 380, overflowY: 'auto' }}>
                {backendBuyers.length === 0 ? (
                  <p style={{ fontSize: 13, color: '#64748b', margin: 0 }}>Tidak ada data buyer.</p>
                ) : (
                  backendBuyers.map((by) => {
                    const draft = buyerDrafts[by.buyer_id] || {}
                    const nameVal = draft.nama_buyer !== undefined ? draft.nama_buyer : by.nama_buyer
                    const hpVal = draft.no_hp !== undefined ? draft.no_hp : (by.no_hp || '')
                    const emailVal = draft.email !== undefined ? draft.email : (by.email || '')
                    return (
                      <div key={by.buyer_id} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', border: '1px solid #e2e8f0', borderRadius: 10, padding: 10 }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: '#64748b', minWidth: 46 }}>#{by.buyer_id}</span>
                        <input
                          type="text"
                          className="edit-text-input"
                          style={{ flex: 1, minWidth: 150 }}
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
                          className="edit-text-input"
                          style={{ width: 130 }}
                          placeholder="No HP"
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
                          className="edit-text-input"
                          style={{ flex: 1, minWidth: 160 }}
                          placeholder="Email"
                          value={emailVal}
                          onChange={(e) =>
                            setBuyerDrafts((prev) => ({
                              ...prev,
                              [by.buyer_id]: { ...prev[by.buyer_id], email: e.target.value },
                            }))
                          }
                        />
                        <button type="button" className="figma-admin-btn-primary" onClick={() => handleSaveBuyer(by)}>
                          Simpan
                        </button>
                        <button type="button" className="admin-delete-btn" onClick={() => handleDeleteBuyer(by)}>
                          Hapus
                        </button>
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB 4: ORDERS CRUD */}
          {dbTab === 'orders' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
                <form onSubmit={handleCreateOrder} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', border: '1px solid #e2e8f0', borderRadius: 10, padding: 12 }}>
                  <input
                    type="text"
                    className="edit-text-input"
                    style={{ flex: 1, minWidth: 130 }}
                    placeholder="Nama buyer..."
                    value={newOrderBuyer}
                    onChange={(e) => setNewOrderBuyer(e.target.value)}
                    required
                  />
                  <input
                    type="text"
                    className="edit-text-input"
                    style={{ flex: 1, minWidth: 150 }}
                    placeholder="Nama produk..."
                    value={newOrderProductName}
                    onChange={(e) => setNewOrderProductName(e.target.value)}
                    required
                  />
                  <input
                    type="number"
                    min="1"
                    className="edit-text-input"
                    style={{ width: 70 }}
                    value={newOrderQty}
                    onChange={(e) => setNewOrderQty(e.target.value)}
                  />
                  <input
                    type="number"
                    min="0"
                    className="edit-text-input"
                    style={{ width: 100 }}
                    value={newOrderPrice}
                    onChange={(e) => setNewOrderPrice(e.target.value)}
                  />
                  <button type="submit" className="figma-admin-btn-primary">
                    + Buat Pesanan
                  </button>
                </form>

                <form onSubmit={handleSearchOrders} style={{ display: 'flex', gap: 8, border: '1px solid #e2e8f0', borderRadius: 10, padding: 12 }}>
                  <input
                    type="text"
                    className="edit-text-input"
                    style={{ flex: 1 }}
                    placeholder="Cari nama buyer / order ID / batch..."
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                  />
                  <button type="submit" className="figma-admin-btn-secondary">
                    Cari
                  </button>
                </form>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 380, overflowY: 'auto' }}>
                {backendOrders.length === 0 ? (
                  <p style={{ fontSize: 13, color: '#64748b', margin: 0 }}>Tidak ada data pesanan.</p>
                ) : (
                  backendOrders.map((ord) => {
                    const draft = orderDrafts[ord.order_id] || {}
                    const statusVal = draft.status_payment ?? ord.status_payment ?? 'UNPAID'
                    const metodeVal = draft.metode_id ?? ord.metode_id ?? paymentMethods[0]?.metode_id ?? 1
                    const isPaid = String(statusVal).toUpperCase() === 'PAID'
                    return (
                      <div key={ord.order_id} style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 10, fontSize: 13 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                          <strong>#{ord.order_id} · {ord.nama_buyer}</strong>
                          <span style={{ color: '#475569' }}>
                            Batch {ord.no_batch} · {ord.total_barang} pcs · Rp{Number(ord.total_harga || 0).toLocaleString('id-ID')}
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                          <select
                            className="edit-text-input"
                            style={{ width: 120, fontWeight: 700, color: isPaid ? '#15803d' : '#b45309' }}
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
                            className="edit-text-input"
                            style={{ flex: 1, minWidth: 140 }}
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
                          <button type="button" className="figma-admin-btn-primary" onClick={() => handleSaveOrder(ord)}>
                            Simpan
                          </button>
                          <button type="button" className="admin-delete-btn" onClick={() => handleDeleteOrder(ord)}>
                            Hapus
                          </button>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          )}
        </section>
      </main>

      {/* ── MODAL EDIT STATUS & SLOT PHOTOCARD ── */}
      {editingCard && (
        <div className="admin-modal-overlay" onClick={handleCloseEdit}>
          <div className="admin-edit-modal" onClick={(e) => e.stopPropagation()}>
            <div className="admin-edit-modal-header">
              <div>
                <span className="admin-modal-badge">{editingCard.group}</span>
                <h3 className="admin-modal-title">Edit Photocard: {editingCard.name}</h3>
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
              {/* 1. Status Kartu: Ready Stock vs Pre-Order */}
              <div className="edit-form-group">
                <label className="edit-form-label">Status Pembelian Kartu *</label>
                <div className="edit-status-toggle-row">
                  <button
                    type="button"
                    className={`edit-status-btn ${editStatus === 'Ready Stock' ? 'is-active is-ready' : ''}`}
                    onClick={() => setEditStatus('Ready Stock')}
                  >
                    <span className="status-dot is-ready" aria-hidden="true" />
                    <span>Ready Stock (Slot Terbatas)</span>
                  </button>
                  <button
                    type="button"
                    className={`edit-status-btn ${editStatus === 'Pre-Order' ? 'is-active is-po' : ''}`}
                    onClick={() => setEditStatus('Pre-Order')}
                  >
                    <span className="status-dot is-po" aria-hidden="true" />
                    <span>Pre-Order (Slot Fleksibel)</span>
                  </button>
                </div>
                <div className="edit-status-desc">
                  {editStatus === 'Ready Stock'
                    ? 'Pengunjung dapat melihat jumlah "Sisa X slot" dan berkurang otomatis saat di-checkout.'
                    : 'Pengunjung melihat label "Pre-Order" tanpa batas kuota slot.'}
                </div>
              </div>

              {/* 2. Pengaturan Slot Kartu (Tambah / Kurangkan) */}
              <div className="edit-form-group">
                <label className="edit-form-label">
                  Jumlah Sisa Slot Kartu {editStatus === 'Pre-Order' ? '(Cadangan saat beralih Ready Stock)' : '*'}
                </label>
                <div className="edit-slot-stepper">
                  <button
                    type="button"
                    className="slot-stepper-btn btn-minus"
                    onClick={() => handleAdjustEditSlot(-1)}
                    title="Kurangi 1 slot"
                    aria-label="Kurangi 1 slot"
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
                    title="Tambah 1 slot"
                    aria-label="Tambah 1 slot"
                  >
                    +
                  </button>
                </div>

                {/* Shortcut Cepat Tambah/Kurang Slot */}
                <div className="edit-slot-shortcuts">
                  <span className="shortcuts-label">Ubah Cepat:</span>
                  <button type="button" onClick={() => handleAdjustEditSlot(-5)} className="slot-pill-btn">-5</button>
                  <button type="button" onClick={() => handleAdjustEditSlot(-1)} className="slot-pill-btn">-1</button>
                  <button type="button" onClick={() => handleAdjustEditSlot(1)} className="slot-pill-btn">+1</button>
                  <button type="button" onClick={() => handleAdjustEditSlot(5)} className="slot-pill-btn">+5</button>
                  <button type="button" onClick={() => handleAdjustEditSlot(10)} className="slot-pill-btn">+10</button>
                </div>
              </div>

              {/* 3. Harga & Edisi Album */}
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

              {/* Actions Modal */}
              <div className="admin-edit-modal-actions">
                <button
                  type="button"
                  className="edit-btn-cancel"
                  onClick={handleCloseEdit}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="edit-btn-save"
                >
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
