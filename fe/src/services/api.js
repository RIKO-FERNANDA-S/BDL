const RAW_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'
export const API_BASE_URL = RAW_BASE.replace(/\/+$/, '')

// Token login (akun pembeli/admin). Hanya token yang disimpan di browser;
// data akun dan password ada di database (lihat be/sql/akun.sql).
const TOKEN_KEY = 'closerz_auth_token'
let onSesiBerakhir = null

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || ''
  } catch {
    return ''
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch { }
}

// Dipanggil bila server menjawab 401 untuk permintaan yang membawa token (sesi kedaluwarsa)
export function aturSaatSesiBerakhir(fn) {
  onSesiBerakhir = fn
}

async function request(endpoint, options = {}) {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), options.timeoutMs ?? 8000)
  const token = getToken()

  try {
    const { headers, timeoutMs, ...rest } = options
    const res = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...rest,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(headers || {}),
      },
      signal: controller.signal,
    })

    const text = await res.text()
    let data = null
    try {
      data = text ? JSON.parse(text) : null
    } catch {
      throw new Error(`Respons server bukan JSON valid (HTTP ${res.status})`)
    }

    if (!res.ok) {
      if (res.status === 401 && token && !endpoint.startsWith('/api/auth/') && onSesiBerakhir) {
        onSesiBerakhir()
      }
      // status dibawa supaya pemanggil bisa membedakan "ditolak server" dari "server mati"
      throw Object.assign(new Error(data?.error || `HTTP ${res.status}`), { status: res.status })
    }

    return data
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error('Koneksi ke backend timeout')
    }
    throw err
  } finally {
    clearTimeout(timeoutId)
  }
}

// ── AKUN (login, daftar, lupa password, riwayat pesanan) ─────────────────────
const post = (endpoint, body, extra = {}) => request(endpoint, { method: 'POST', body: JSON.stringify(body), ...extra })

export const authDaftar = ({ email, password, nama, tanpaSesi = false }) =>
  post('/api/auth/daftar', { email, password, nama, tanpa_sesi: tanpaSesi })
export const authMasuk = ({ email, password }) => post('/api/auth/masuk', { email, password })
export const authCekEmail = (email) => post('/api/auth/cek-email', { email })
export const authSaya = () => request('/api/auth/saya', { method: 'GET' })
export const authKeluar = () => post('/api/auth/keluar', {})
export const authLupaPassword = (email) => post('/api/auth/lupa-password', { email }, { timeoutMs: 20000 })
export const authResetPassword = ({ token, password }) => post('/api/auth/reset-password', { token, password })
export const fetchPesananSaya = () => request('/api/akun/pesanan', { method: 'GET', timeoutMs: 15000 })
export const klaimPesananLama = (pesanan) => post('/api/akun/klaim-pesanan', { pesanan })

export async function checkHealth() {
  return request('/health', { method: 'GET' })
}

export async function fetchMeta() {
  return request('/api/meta', { method: 'GET' })
}

// ── PRODUK CRUD ────────────────────────────────────────────────────────────
export async function fetchProdukAndBatches() {
  return request('/api/produk-batch', { method: 'GET' })
}

export async function fetchProducts({ search = '', limit = 30, offset = 0 } = {}) {
  const qs = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
    ...(search ? { search } : {}),
  })
  return request(`/api/products?${qs.toString()}`, { method: 'GET' })
}

// band_id & member_id null → database menebak band/member dari nama produk
export async function createProduct({
  nama_barang,
  harga = 0,
  gambar_url = null,
  stok_awal = 0,
  band_id = null,
  member_id = null,
}) {
  return request('/api/products', {
    method: 'POST',
    body: JSON.stringify({ nama_barang, harga, gambar_url, stok_awal, band_id, member_id }),
  })
}

export async function updateProduct(productId, payload) {
  return request(`/api/products/${productId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export async function deleteProduct(productId) {
  return request(`/api/products/${productId}`, {
    method: 'DELETE',
  })
}

// ── BATCH CRUD ─────────────────────────────────────────────────────────────
export async function fetchBatches({ search = '', limit = 30, offset = 0 } = {}) {
  const qs = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
    ...(search ? { search } : {}),
  })
  return request(`/api/batches?${qs.toString()}`, { method: 'GET' })
}

export async function createBatch(payload) {
  return request('/api/batches', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function updateBatch({ batch_id, ...payload }) {
  return request(`/api/batches/${batch_id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export async function deleteBatch(batchId) {
  return request(`/api/batches/${batchId}`, {
    method: 'DELETE',
  })
}

// ── BUYER CRUD ─────────────────────────────────────────────────────────────
export async function fetchBuyers({ search = '', limit = 30, offset = 0 } = {}) {
  const qs = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
    ...(search ? { search } : {}),
  })
  return request(`/api/buyers?${qs.toString()}`, { method: 'GET' })
}

export async function createBuyer(payload) {
  return request('/api/buyers', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function updateBuyer(buyerId, payload) {
  return request(`/api/buyers/${buyerId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export async function deleteBuyer(buyerId) {
  return request(`/api/buyers/${buyerId}`, {
    method: 'DELETE',
  })
}

// ── ORDERS CRUD ────────────────────────────────────────────────────────────
export async function fetchOrders({ search = '', status = '', limit = 30, offset = 0 } = {}) {
  const qs = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
    ...(search ? { search } : {}),
    ...(status ? { status } : {}),
  })
  return request(`/api/orders?${qs.toString()}`, { method: 'GET' })
}

export async function createOrder(payload) {
  return request('/api/orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function payOrder({ order_id, metode_id, status_payment = 'PAID' }) {
  return request(`/api/orders/${order_id}`, {
    method: 'PATCH',
    body: JSON.stringify({ metode_id, status_payment }),
  })
}

export async function updateOrder(orderId, payload) {
  return request(`/api/orders/${orderId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

// ── LAPORAN PENJUALAN ──────────────────────────────────────────────────────
function laporanQuery({ dari, sampai, status = 'PAID', hari = [], band = null, member = null, batch = null, jenis = null }) {
  return new URLSearchParams({
    dari,
    sampai,
    status,
    ...(hari.length > 0 ? { hari: hari.join(',') } : {}),
    ...(band !== null && band !== '' ? { band: String(band) } : {}),
    ...(member !== null && member !== '' ? { member: String(member) } : {}),
    ...(batch !== null && batch !== '' ? { batch: String(batch) } : {}),
    ...(jenis ? { jenis } : {}),
  }).toString()
}

// ── LAPORAN ADMIN (stok, batch, piutang, buyer teratas) ────────────────────
export async function fetchReportStok() {
  return request('/api/reports/stok', { method: 'GET', timeoutMs: 20000 })
}

export async function fetchReportBatch() {
  return request('/api/reports/batch', { method: 'GET', timeoutMs: 20000 })
}

export async function fetchReportPiutang() {
  return request('/api/reports/piutang', { method: 'GET', timeoutMs: 20000 })
}

export async function fetchReportBuyer({ dari, sampai, limit = 10 }) {
  const qs = new URLSearchParams({ dari, sampai, limit: String(limit) })
  return request(`/api/reports/buyer?${qs.toString()}`, { method: 'GET', timeoutMs: 20000 })
}

export async function fetchLaporanOpsi() {
  return request('/api/laporan/opsi', { method: 'GET' })
}

export async function fetchLaporan(filter) {
  return request(`/api/laporan?${laporanQuery(filter)}`, { method: 'GET', timeoutMs: 20000 })
}

export async function fetchLaporanDetail(filter) {
  return request(`/api/laporan/detail?${laporanQuery(filter)}`, { method: 'GET', timeoutMs: 30000 })
}

export async function deleteOrder(orderId) {
  return request(`/api/orders/${orderId}`, {
    method: 'DELETE',
  })
}

// ── KATALOG WEBSITE & GRUP K-POP (disimpan di database) ────────────────────
export async function fetchKatalog() {
  return request('/api/katalog', { method: 'GET', timeoutMs: 15000 })
}

// payload: { band_id, nama_member, edisi, harga, jenis_stok, sisa_stok, gambar_url }
export async function createKatalogCard(payload) {
  return request('/api/katalog', { method: 'POST', body: JSON.stringify(payload) })
}

// payload (semua opsional): { harga, jenis_stok, sisa_stok, edisi, gambar_url, tampil }
export async function updateKatalogCard(productId, payload) {
  return request(`/api/katalog/${productId}`, { method: 'PATCH', body: JSON.stringify(payload) })
}

export async function saveKatalogUrutan(productIds) {
  return request('/api/katalog/urutan', {
    method: 'PUT',
    body: JSON.stringify({ product_ids: productIds }),
  })
}

export async function createBand({ nama_band, nama_lengkap }) {
  return request('/api/bands', { method: 'POST', body: JSON.stringify({ nama_band, nama_lengkap }) })
}

export async function deleteBand(bandId) {
  return request(`/api/bands/${bandId}`, { method: 'DELETE' })
}
