import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { tampilanBawaan } from '../data/figmaCatalog'
import {
  API_BASE_URL,
  checkHealth,
  fetchProdukAndBatches,
  fetchProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  fetchBatches,
  createBatch,
  updateBatch,
  deleteBatch,
  fetchBuyers,
  createBuyer,
  updateBuyer,
  deleteBuyer,
  fetchOrders,
  createOrder,
  payOrder,
  updateOrder,
  deleteOrder,
  fetchKatalog,
  createKatalogCard,
  updateKatalogCard,
  saveKatalogUrutan,
  createBand,
  deleteBand,
} from '../services/api'

const SESSION_KEY = 'closerz_user_session'
const REGISTERED_USERS_KEY = 'closerz_registered_users'
const ORDERS_STORAGE_KEY = 'closerz_user_orders'
const THEME_STORAGE_KEY = 'closerz_theme'
const ACTIVE_BATCH_STORAGE_KEY = 'closerz_active_batch'

export const ADMIN_CREDENTIALS = {
  email: 'admin@closerz.com',
  password: 'admin412504',
  role: 'admin',
  name: 'Admin Closerz',
}

const getInitialRegisteredUsers = () => {
  try {
    const saved = localStorage.getItem(REGISTERED_USERS_KEY)
    if (saved) {
      const parsed = JSON.parse(saved)
      if (Array.isArray(parsed)) return parsed
    }
  } catch { }
  return []
}

const getInitialOrders = () => {
  try {
    const saved = localStorage.getItem(ORDERS_STORAGE_KEY)
    if (saved) {
      const parsed = JSON.parse(saved)
      if (Array.isArray(parsed)) return parsed
    }
  } catch { }
  return []
}

const getInitialActiveBatch = () => {
  try {
    const saved = localStorage.getItem(ACTIVE_BATCH_STORAGE_KEY)
    if (saved) {
      const parsed = JSON.parse(saved)
      if (parsed && typeof parsed === 'object') return parsed
    }
  } catch { }
  return null
}

// Dulu katalog, sisa stok, dan grup disimpan di browser. Sekarang semuanya ada
// di database, jadi sisa data lama di browser dibersihkan sekali saat aplikasi dibuka.
const KEY_KATALOG_LAMA = [
  'closerz_admin_cards',
  'closerz_card_stok',
  'closerz_card_slots',
  'closerz_admin_groups',
  'closerz_seen_defaults',
]
const bersihkanKatalogLama = () => {
  try {
    KEY_KATALOG_LAMA.forEach((k) => localStorage.removeItem(k))
  } catch { }
}

// Baris v_katalog dari database → bentuk kartu yang dipakai halaman website & admin.
// nama_barang berformat "MEMBER - edisi".
const kartuDariDb = (row) => {
  const nama = String(row.nama_barang || '')
  const pisah = nama.indexOf(' - ')
  const name = row.nama_member || (pisah > 0 ? nama.slice(0, pisah) : nama)
  const edition = pisah > 0 ? nama.slice(pisah + 3) : nama
  const group = row.nama_band || '-'
  const status = row.jenis_stok === 'READY' ? 'Ready Stock' : 'Pre-Order'
  const sisa = Number(row.sisa_stok) || 0
  const bawaan = tampilanBawaan(group, name)
  return {
    id: row.product_id,
    backendProductId: row.product_id,
    bandId: row.band_id,
    memberId: row.member_id,
    name,
    group,
    edition,
    status,
    sisaStok: sisa,
    // Pre-Order tidak dibatasi stok
    stok: status === 'Pre-Order' ? 99 : sisa,
    stock: status === 'Pre-Order' ? 99 : sisa,
    price: Number(row.harga) || 0,
    gambarUrl: row.gambar_url || '',
    image: row.gambar_url || bawaan.image,
    gradient: bawaan.gradient,
    imagePosition: bawaan.imagePosition,
    imageCredit: row.gambar_url ? '' : bawaan.imageCredit,
  }
}

// Ambil SEMUA baris dari endpoint daftar. Server membatasi 200 baris per
// permintaan, jadi diambil bertahap sampai jumlahnya sama dengan total di database.
const BARIS_PER_HALAMAN = 200
const ambilSemua = async (fetchFn, key, params = {}) => {
  const rows = []
  for (let offset = 0; ; offset += BARIS_PER_HALAMAN) {
    const res = await fetchFn({ ...params, limit: BARIS_PER_HALAMAN, offset })
    const page = Array.isArray(res?.[key]) ? res[key] : []
    rows.push(...page)
    const total = Number(res?.total ?? rows.length)
    if (page.length < BARIS_PER_HALAMAN || rows.length >= total) break
  }
  return rows
}

const grupDariDb = (row) => ({
  id: row.band_id,
  bandId: row.band_id,
  name: row.nama_band,
  fullName: row.nama_lengkap || row.nama_band,
  jumlahKartu: row.jumlah_kartu ?? 0,
  jumlahProduk: row.jumlah_produk ?? 0,
})

const AppCtx = createContext(null)

export function AppProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem(SESSION_KEY)
      if (saved) return JSON.parse(saved)
    } catch {
      const raw = localStorage.getItem(SESSION_KEY)
      return raw ? { email: raw, name: raw.split('@')[0] } : null
    }
    return null
  })

  // Daftar akun yang sudah pernah sign up
  const [registeredUsers, setRegisteredUsers] = useState(getInitialRegisteredUsers)

  const register = (userData) => {
    const email = (typeof userData === 'string' ? userData : userData.email || '').trim().toLowerCase()
    if (!email) return false
    const name = (userData && userData.name) || email.split('@')[0]
    const password = (userData && userData.password) || ''
    const newUser = { email, name, password, registeredAt: new Date().toISOString() }

    setRegisteredUsers((prev) => {
      const filtered = prev.filter((u) => u.email.toLowerCase() !== email)
      const updated = [...filtered, newUser]
      try {
        localStorage.setItem(REGISTERED_USERS_KEY, JSON.stringify(updated))
      } catch { }
      return updated
    })
    return newUser
  }

  const isEmailRegistered = (email) => {
    if (!email) return false
    const cleanEmail = email.trim().toLowerCase()
    if (cleanEmail === ADMIN_CREDENTIALS.email) return true
    return registeredUsers.some((u) => u.email.toLowerCase() === cleanEmail)
  }

  // Katalog website & grup K-Pop: dibaca dari database (GET /api/katalog)
  const [groups, setGroups] = useState([])
  const [catalogCards, setCatalogCards] = useState([])
  const [katalogStatus, setKatalogStatus] = useState('loading') // 'loading' | 'ok' | 'error'

  const refreshKatalog = useCallback(async () => {
    try {
      const res = await fetchKatalog()
      setCatalogCards(Array.isArray(res?.cards) ? res.cards.map(kartuDariDb) : [])
      setGroups(Array.isArray(res?.groups) ? res.groups.map(grupDariDb) : [])
      setKatalogStatus('ok')
      return true
    } catch {
      setKatalogStatus('error')
      return false
    }
  }, [])

  useEffect(() => {
    bersihkanKatalogLama()
    refreshKatalog()
  }, [refreshKatalog])

  // Cart & Orders
  const [cart, setCart] = useState([])
  const [orders, setOrders] = useState(getInitialOrders)
  const [toast, setToast] = useState(null)

  // Theme State ('dark' | 'light')
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY)
      return saved === 'light' || saved === 'dark' ? saved : 'dark'
    } catch {
      return 'dark'
    }
  })

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme)
    } catch { }
  }, [theme])

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
  }

  // Backend API State (Node Express + Supabase PostgreSQL)
  const [apiStatus, setApiStatus] = useState('checking') // 'checking' | 'connected' | 'offline'
  const [apiError, setApiError] = useState(null)
  const [dbInfo, setDbInfo] = useState({ mode: null, host: null, counts: null })
  const [batches, setBatches] = useState([])
  const [cachedActiveBatch, setCachedActiveBatch] = useState(getInitialActiveBatch)
  const [backendProducts, setBackendProducts] = useState([])
  const [backendOrders, setBackendOrders] = useState([])
  const [backendBuyers, setBackendBuyers] = useState([])
  const [paymentMethods, setPaymentMethods] = useState([])
  const [batchStatuses, setBatchStatuses] = useState([])
  const [regions, setRegions] = useState([])

  const refreshBackendData = useCallback(async () => {
    try {
      const [healthRes, produkRes, semuaProduk, semuaPesanan, semuaBuyer] = await Promise.all([
        checkHealth(),
        fetchProdukAndBatches(),
        ambilSemua(fetchProducts, 'products'),
        ambilSemua(fetchOrders, 'orders'),
        ambilSemua(fetchBuyers, 'buyers'),
      ])
      setDbInfo({
        mode: healthRes?.mode || null,
        host: healthRes?.host || null,
        counts: healthRes?.counts || null,
      })
      const nextBatches = Array.isArray(produkRes?.batches) ? produkRes.batches : []
      const nextActive =
        produkRes?.active_batch ||
        nextBatches.find((b) => Boolean(b.is_active)) ||
        nextBatches.find((b) => b.deadline_po && new Date(b.deadline_po).getTime() > Date.now()) ||
        nextBatches[0] ||
        null
      setBatches(nextBatches)
      setCachedActiveBatch(nextActive)
      try {
        if (nextActive) {
          localStorage.setItem(ACTIVE_BATCH_STORAGE_KEY, JSON.stringify(nextActive))
        } else {
          localStorage.removeItem(ACTIVE_BATCH_STORAGE_KEY)
        }
      } catch { }
      setBackendProducts(semuaProduk)
      setPaymentMethods(Array.isArray(produkRes?.payment_methods) ? produkRes.payment_methods : [])
      setBatchStatuses(Array.isArray(produkRes?.statuses) ? produkRes.statuses : [])
      setRegions(Array.isArray(produkRes?.regions) ? produkRes.regions : [])
      setBackendOrders(semuaPesanan)
      setBackendBuyers(semuaBuyer)
      setApiStatus('connected')
      setApiError(null)
      return true
    } catch (err) {
      setApiStatus('offline')
      setApiError(err?.message || 'Backend tidak dapat dijangkau')
      return false
    }
  }, [])

  const activeBatch =
    batches.find((b) => Boolean(b.is_active)) ||
    cachedActiveBatch ||
    batches.find((b) => b.deadline_po && new Date(b.deadline_po).getTime() > Date.now()) ||
    batches[0] ||
    null

  useEffect(() => {
    refreshBackendData()
  }, [refreshBackendData])

  // Sync orders to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders))
    } catch { }
  }, [orders])

  const addOrder = async (orderData) => {
    const newOrder = {
      id: orderData.code || 'GCZ-' + Date.now().toString(36).toUpperCase(),
      createdAt: new Date().toISOString(),
      userEmail: user?.email ? user.email.toLowerCase() : (orderData.email || 'guest').toLowerCase(),
      items: orderData.items || [],
      grandTotal: orderData.grandTotal || 0,
      toPayNow: orderData.toPayNow || 0,
      paymentOption: orderData.paymentOption || 'dp50',
      shippingFee: orderData.shippingFee || 0,
      checkoutTypeLabel: orderData.checkoutTypeLabel || 'Ready Stock',
      checkoutSummary: orderData.checkoutSummary || '',
      recipientName: orderData.recipientName || '',
      phone: orderData.phone || '',
      address: orderData.address || '',
      notes: orderData.notes || '',
      backendOrderId: null,
      backendSynced: false,
      statusPayment: 'UNPAID',
    }

    // Kirim pesanan ke backend (Express + Supabase PostgreSQL)
    try {
      // Pesanan masuk ke batch yang sedang aktif di website (0 → server memilih batch aktif)
      const activeBatchId = Number(orderData.batchId || activeBatch?.batch_id || 0)
      const noteParts = [
        `Kode: ${newOrder.id}`,
        newOrder.phone ? `HP: ${newOrder.phone}` : '',
        newOrder.address ? `Alamat: ${newOrder.address}` : '',
        `Skema: ${newOrder.paymentOption === 'dp50' ? 'DP 50%' : 'Full'}`,
        newOrder.notes ? `Catatan: ${newOrder.notes}` : '',
      ].filter(Boolean)

      const res = await createOrder({
        kode_pesanan: newOrder.id, // kode GCZ yang dipegang buyer, disimpan di pesanan.kode_pesanan
        nama_buyer: newOrder.recipientName || user?.name || user?.email || 'Guest',
        // Kontak buyer disimpan di tabel buyer supaya tampil di panel admin
        no_hp: newOrder.phone || null,
        email: user?.email || orderData.email || null,
        batch_id: activeBatchId,
        metode_id: orderData.metodeId ?? null,
        notes: noteParts.join(' | '),
        items: (orderData.items || []).map((item) => ({
          // product_id → server memakai harga & cek sisa stok dari database
          product_id: Number(item.backendProductId || item.id) || 0,
          nama_barang: `${item.name}${item.edition ? ' - ' + item.edition : ''}`,
          jumlah_barang: item.qty || 1,
          harga_barang: item.price || 0,
          // status kartu saat dibeli → detail_pesanan.jenis_stok (laporan PO vs Ready)
          jenis_stok: item.status === 'Pre-Order' ? 'PO' : 'READY',
        })),
      })

      newOrder.backendOrderId = res?.order_id ?? null
      newOrder.backendSynced = true
      newOrder.statusPayment = res?.status_payment || 'UNPAID'
      setApiStatus('connected')
      setApiError(null)
      refreshBackendData()
    } catch (err) {
      // Ditolak server (mis. stok Ready sudah habis) → pesanan tidak dibuat
      if (err?.status >= 400 && err?.status < 500) {
        refreshKatalog()
        return { rejected: true, message: err.message }
      }
      newOrder.backendSynced = false
      newOrder.backendSyncError = err?.message || 'Backend offline'
    }
    // Sisa stok terbaru dari database
    refreshKatalog()

    setOrders((prev) => [newOrder, ...prev])
    return newOrder
  }

  // Riwayat pesanan khusus untuk user yang sedang aktif login
  const userOrders = user?.email
    ? orders.filter((o) => (o.userEmail || '').toLowerCase() === user.email.toLowerCase())
    : []

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(null), 3000)
  }

  const login = (userData) => {
    const u = typeof userData === 'string' ? { email: userData, name: userData.split('@')[0] } : userData
    localStorage.setItem(SESSION_KEY, JSON.stringify(u))
    setUser(u)
  }

  const logout = () => {
    localStorage.removeItem(SESSION_KEY)
    sessionStorage.removeItem('closerz_admin_logged_in')
    setUser(null)
    setCart([])
  }

  // Sisa stok dari database. Pre-Order selalu bisa dipesan (tidak dibatasi stok).
  const getCardStok = (cardId) => {
    const found = catalogCards.find((c) => c.id === cardId)
    if (!found) return 0
    return found.status === 'Pre-Order' ? 99 : found.sisaStok
  }

  // Tambah photocard ke keranjang
  const add = (card, qty = 1) => {
    // Validasi: hanya pengguna yang sudah login yang boleh mengisi keranjang
    if (!user) {
      showToast('Silakan login atau buat akun dulu untuk menambahkan kartu ke keranjang.')
      return false
    }

    const catalogRef = catalogCards.find((c) => c.id === card.id)

    const trueStatus = card.status || (catalogRef ? catalogRef.status : 'Ready Stock')
    const isPO = trueStatus === 'Pre-Order'
    const availableStok = getCardStok(card.id)

    // Untuk Ready Stock, cek ketersediaan stok. Untuk Pre-Order, selalu bisa dipesan!
    if (!isPO && availableStok <= 0) {
      showToast(`Stok ${card.name} sudah habis!`)
      return false
    }

    const validImage = card.image || (catalogRef ? catalogRef.image : null)

    setCart((prev) => {
      const existingIndex = prev.findIndex((item) => item.id === card.id)
      if (existingIndex > -1) {
        const next = [...prev]
        const currentQty = next[existingIndex].qty || 1
        const newQty = isPO
          ? currentQty + qty
          : Math.min(availableStok, currentQty + qty)
        next[existingIndex] = {
          ...next[existingIndex],
          status: trueStatus,
          image: validImage,
          qty: newQty,
        }
        return next
      } else {
        return [
          ...prev,
          {
            ...card,
            status: trueStatus,
            image: validImage,
            type: card.type || card.edition || 'Photocard',
            edition: card.edition || card.type || 'Photocard',
            qty: isPO ? qty : Math.min(availableStok, qty),
            stock: availableStok,
          },
        ]
      }
    })

    showToast(`${card.name} (${qty} kartu [${trueStatus}]) berhasil ditambahkan ke keranjang!`)
    return true
  }

  const updateQty = (id, newQty) => {
    if (newQty <= 0) {
      remove(id)
      return
    }
    setCart((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          const isPO = item.status === 'Pre-Order'
          const maxAvailable = getCardStok(id)
          const limit = isPO ? newQty : Math.min(maxAvailable, newQty)
          return { ...item, qty: limit }
        }
        return item
      })
    )
  }

  const remove = (id) => {
    setCart((prev) => prev.filter((item) => item.id !== id))
  }

  const clear = () => setCart([])

  // ── ADMIN: KATALOG & GRUP (disimpan ke database) ──
  // Semua fungsi mengembalikan true/false dan menampilkan pesan lewat toast.
  const jalankan = async (aksi, pesanBerhasil) => {
    try {
      await aksi()
      await refreshKatalog()
      if (pesanBerhasil) showToast(pesanBerhasil)
      return true
    } catch (err) {
      showToast(err?.message || 'Gagal menyimpan ke database')
      return false
    }
  }

  const addGroup = (groupData) => {
    const nama = (groupData.name || '').trim().toUpperCase()
    if (!nama) return Promise.resolve(false)
    return jalankan(
      () => createBand({ nama_band: nama, nama_lengkap: (groupData.fullName || '').trim() || nama }),
      `Grup ${nama} berhasil ditambahkan!`
    )
  }

  const deleteGroup = (group) =>
    jalankan(() => deleteBand(group.bandId), `Grup ${group.name} berhasil dihapus.`)

  // cardData: { bandId, name, edition, status, stok, price, gambarUrl }
  const addCard = (cardData) => {
    const name = (cardData.name || '').trim().toUpperCase()
    return jalankan(
      () =>
        createKatalogCard({
          band_id: cardData.bandId,
          nama_member: name,
          edisi: (cardData.edition || '').trim() || 'Photocard Album Ver. A',
          harga: Number(cardData.price) || 0,
          jenis_stok: cardData.status === 'Pre-Order' ? 'PO' : 'READY',
          sisa_stok: Math.max(0, Number(cardData.stok) || 0),
          gambar_url: (cardData.gambarUrl || '').trim() || null,
        }),
      `Photocard ${name} (${cardData.status}) berhasil ditambahkan ke katalog!`
    )
  }

  // ── SUPABASE CRUD ACTIONS ──
  // Pencarian di halaman admin: semua hasil yang cocok ditampilkan (tidak dipotong)
  const searchDbProducts = async (search = '') => {
    const rows = await ambilSemua(fetchProducts, 'products', { search })
    setBackendProducts(rows)
    return rows
  }

  const createDbProduct = async (payload) => {
    const res = await createProduct(payload)
    await refreshBackendData()
    showToast(`Produk "${payload.nama_barang}" berhasil ditambahkan ke Supabase!`)
    return res
  }

  const updateDbProduct = async (productId, payload) => {
    const res = await updateProduct(productId, payload)
    await Promise.all([refreshBackendData(), refreshKatalog()])
    showToast('Produk berhasil diperbarui!')
    return res
  }

  const deleteDbProduct = async (productId) => {
    const res = await deleteProduct(productId)
    await Promise.all([refreshBackendData(), refreshKatalog()])
    showToast('Produk berhasil dihapus!')
    return res
  }

  const searchDbBatches = async (search = '', limit = 30, offset = 0) => {
    const res = await fetchBatches({ search, limit, offset })
    if (Array.isArray(res?.batches)) setBatches(res.batches)
    return res
  }

  const createDbBatch = async (payload) => {
    const res = await createBatch(payload)
    await refreshBackendData()
    showToast(`Batch "${payload.no_batch}" berhasil dibuat!`)
    return res
  }

  const updateBatchInfo = async (batchId, statusId, resi = null, extra = {}) => {
    const res = await updateBatch({
      batch_id: Number(batchId),
      status_id: Number(statusId),
      resi: resi && resi.trim() !== '' ? resi.trim() : null,
      ...extra,
    })
    await refreshBackendData()
    showToast(`Data batch #${batchId} berhasil diperbarui!`)
    return res
  }

  const deleteDbBatch = async (batchId) => {
    const res = await deleteBatch(batchId)
    await refreshBackendData()
    showToast(`Batch #${batchId} berhasil dihapus!`)
    return res
  }

  const searchDbBuyers = async (search = '') => {
    const rows = await ambilSemua(fetchBuyers, 'buyers', { search })
    setBackendBuyers(rows)
    return rows
  }

  const createDbBuyer = async (payload) => {
    const res = await createBuyer(payload)
    await refreshBackendData()
    showToast(`Buyer "${payload.nama_buyer}" berhasil ditambahkan!`)
    return res
  }

  const updateDbBuyer = async (buyerId, payload) => {
    const res = await updateBuyer(buyerId, payload)
    await refreshBackendData()
    showToast('Buyer berhasil diperbarui!')
    return res
  }

  const deleteDbBuyer = async (buyerId) => {
    const res = await deleteBuyer(buyerId)
    await refreshBackendData()
    showToast('Buyer berhasil dihapus!')
    return res
  }

  const searchDbOrders = async (search = '', status = '') => {
    const rows = await ambilSemua(fetchOrders, 'orders', { search, status })
    setBackendOrders(rows)
    return rows
  }

  const createDbOrder = async (payload) => {
    const res = await createOrder(payload)
    await Promise.all([refreshBackendData(), refreshKatalog()])
    showToast(`Pesanan ${res?.kode_pesanan || ''} berhasil dibuat!`)
    return res
  }

  const confirmOrderPayment = async (orderId, metodeId, statusPayment = 'PAID') => {
    const res = await payOrder({
      order_id: Number(orderId),
      metode_id: Number(metodeId),
      status_payment: statusPayment,
    })
    await refreshBackendData()
    showToast(`Pembayaran pesanan diperbarui (${statusPayment === 'PAID' ? 'lunas' : 'belum lunas'})`)
    return res
  }

  const updateDbOrder = async (orderId, payload) => {
    const res = await updateOrder(orderId, payload)
    await refreshBackendData()
    showToast('Pesanan berhasil diperbarui!')
    return res
  }

  const deleteDbOrder = async (orderId) => {
    const res = await deleteOrder(orderId)
    await Promise.all([refreshBackendData(), refreshKatalog()])
    showToast('Pesanan berhasil dihapus!')
    return res
  }

  // updatedFields: { status, stok (sisa stok), price, edition, gambarUrl }
  const updateCard = (id, updatedFields) => {
    const payload = {}
    if (updatedFields.status !== undefined) payload.jenis_stok = updatedFields.status === 'Pre-Order' ? 'PO' : 'READY'
    if (updatedFields.stok !== undefined) payload.sisa_stok = Math.max(0, Number(updatedFields.stok) || 0)
    if (updatedFields.price !== undefined) payload.harga = Number(updatedFields.price) || 0
    if (updatedFields.edition !== undefined) payload.edisi = updatedFields.edition
    if (updatedFields.gambarUrl !== undefined) payload.gambar_url = updatedFields.gambarUrl || null
    return jalankan(() => updateKatalogCard(id, payload), 'Data photocard berhasil diperbarui.')
  }

  // Urutan langsung berubah di layar, lalu disimpan ke database
  const reorderCards = async (newCards) => {
    const sebelum = catalogCards
    setCatalogCards(newCards)
    try {
      await saveKatalogUrutan(newCards.map((c) => c.id))
      showToast('Urutan posisi photocard berhasil disimpan!')
      return true
    } catch (err) {
      setCatalogCards(sebelum)
      showToast(err?.message || 'Gagal menyimpan urutan')
      return false
    }
  }

  // "Hapus" dari katalog = disembunyikan. Produk & riwayat penjualannya tetap ada di database.
  const deleteCard = async (id) => {
    const found = catalogCards.find((c) => c.id === id)
    const ok = await jalankan(
      () => updateKatalogCard(id, { tampil: false }),
      `Photocard ${found ? found.name : ''} disembunyikan dari katalog.`
    )
    if (ok) remove(id)
    return ok
  }

  // Dipakai halaman Kelola Produk: tampilkan / sembunyikan produk di katalog website
  const setProdukTampil = (productId, tampil) =>
    jalankan(
      async () => {
        await updateKatalogCard(productId, { tampil })
        await refreshBackendData()
      },
      tampil ? 'Produk sekarang tampil di katalog website.' : 'Produk disembunyikan dari katalog website.'
    )

  const count = cart.reduce((acc, item) => acc + (item.qty || 1), 0)
  const subtotal = cart.reduce((acc, item) => acc + (item.price || 0) * (item.qty || 1), 0)
  const total = subtotal

  return (
    <AppCtx.Provider
      value={{
        user,
        login,
        logout,
        register,
        isEmailRegistered,
        registeredUsers,
        theme,
        setTheme,
        toggleTheme,
        cart,
        items: cart,
        count,
        subtotal,
        total,
        toast,
        add,
        updateQty,
        remove,
        clear,
        getCardStok,
        // Katalog & grup (database)
        groups,
        catalogCards,
        katalogStatus,
        refreshKatalog,
        addGroup,
        deleteGroup,
        addCard,
        updateCard,
        reorderCards,
        deleteCard,
        setProdukTampil,
        ADMIN_CREDENTIALS,
        orders,
        userOrders,
        addOrder,
        // Backend API sync state & actions
        apiBaseUrl: API_BASE_URL,
        apiStatus,
        apiError,
        dbInfo,
        batches,
        activeBatch,
        backendProducts,
        backendOrders,
        backendBuyers,
        paymentMethods,
        batchStatuses,
        regions,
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
      }}
    >
      {children}
    </AppCtx.Provider>
  )
}

export const useApp = () => useContext(AppCtx)
