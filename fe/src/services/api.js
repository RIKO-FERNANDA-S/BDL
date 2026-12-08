const RAW_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'
export const API_BASE_URL = RAW_BASE.replace(/\/+$/, '')

async function request(endpoint, options = {}) {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), options.timeoutMs ?? 8000)

  try {
    const res = await fetch(`${API_BASE_URL}${endpoint}`, {
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      ...options,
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
      throw new Error(data?.error || `HTTP ${res.status}`)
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

export async function checkHealth() {
  return request('/health', { method: 'GET' })
}

export async function fetchMeta() {
  return request('/api/meta', { method: 'GET' })
}

// ── PRODUK CRUD ────────────────────────────────────────────────────────────
export async function fetchProdukAndBatches() {
  return request('/produk.php', { method: 'GET' })
}

export async function fetchProducts({ search = '', limit = 30, offset = 0 } = {}) {
  const qs = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
    ...(search ? { search } : {}),
  })
  return request(`/api/products?${qs.toString()}`, { method: 'GET' })
}

export async function createProduct({ nama_barang, harga = 0, gambar_url = null }) {
  return request('/api/products', {
    method: 'POST',
    body: JSON.stringify({ nama_barang, harga, gambar_url }),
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

export async function deleteOrder(orderId) {
  return request(`/api/orders/${orderId}`, {
    method: 'DELETE',
  })
}
