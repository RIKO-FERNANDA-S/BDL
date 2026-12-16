import { useState, useEffect, useRef } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import FigmaCardFan from './FigmaCardFan'
import ThemeToggle from './ThemeToggle'
import './FigmaLandingPage.css'

// Local Assets downloaded from Figma
import heroBgImg from '../assets/figma/hero-bg.png'
import userAvatarImg from '../assets/figma/user-avatar.png'

function formatBatchLabel(noBatch) {
  const raw = String(noBatch || '').trim()
  if (!raw) return 'Batch 04'
  return /^batch\b/i.test(raw) ? raw : `Batch ${raw}`
}

function getDeadlineTimestamp(deadlinePo) {
  if (!deadlinePo) return null
  const ms = new Date(deadlinePo).getTime()
  return Number.isNaN(ms) ? null : ms
}

function calculateTimeLeft(targetMs) {
  if (!targetMs) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0 }
  }
  const diff = Math.max(0, targetMs - Date.now())
  const totalSecs = Math.floor(diff / 1000)
  return {
    days: Math.floor(totalSecs / (3600 * 24)),
    hours: Math.floor((totalSecs % (3600 * 24)) / 3600),
    minutes: Math.floor((totalSecs % 3600) / 60),
    seconds: totalSecs % 60,
  }
}

function formatDeadlineCaption(targetMs) {
  if (!targetMs) return ''
  return new Date(targetMs).toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// FAQ Items matching Figma Node 1:144
const FIGMA_FAQ_ITEMS = [
  {
    q: 'Apakah photocard dijamin official?',
    a: 'Ya, semua kartu berasal dari album dan merchandise resmi Close Your Eyes (CYE). Kami tidak menjual fotokopi atau unofficial.',
  },
  {
    q: 'Bisa batal setelah bayar DP?',
    a: 'DP tidak dapat dikembalikan setelah PO ditutup, karena barang sudah dipesan langsung ke supplier di Korea.',
  },
  {
    q: 'Berapa ongkir lokal?',
    a: 'Flat Rp15.000 se-Indonesia menggunakan ekspedisi terpercaya, gratis untuk total belanja di atas Rp200.000.',
  },
  {
    q: 'Bagaimana jika kartu rusak saat tiba?',
    a: 'Kirim video unboxing utuh tanpa cut maksimal 2×24 jam sejak barang diterima. Tim kami akan bantu klaim garansi atau penggantian unit.',
  },
]

export default function FigmaLandingPage() {
  const navigate = useNavigate()
  const {
    cart,
    count,
    add,
    user,
    logout,
    groups,
    catalogCards,
    getCardSlot,
    userOrders = [],
    activeBatch = null,
  } = useApp()

  // Sticky Navbar & Mobile Menu state
  const [isScrolled, setIsScrolled] = useState(false)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)

  // Dropdown Menu Profil User Pribadi
  const [isProfileDropdownOpen, setIsProfileDropdownOpen] = useState(false)
  const profileMenuRef = useRef(null)

  // Tutup dropdown saat klik di luar area profil
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target)) {
        setIsProfileDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const targetDeadlineMs = getDeadlineTimestamp(activeBatch?.deadline_po)
  const activeBatchLabel = formatBatchLabel(activeBatch?.no_batch)
  const isDeadlineExpired = Boolean(targetDeadlineMs && targetDeadlineMs <= Date.now())

  // Countdown State (otomatis mengikuti deadline batch aktif dari Admin)
  const [timeLeft, setTimeLeft] = useState(() => calculateTimeLeft(targetDeadlineMs))

  // Catalog Filter & Quantities
  const [selectedFilter, setSelectedFilter] = useState('Semua')
  const [cardQtys, setCardQtys] = useState({})

  // FAQ Accordion State
  const [openFaqIndex, setOpenFaqIndex] = useState(0)

  // Status Akun Admin
  const isAdminUser =
    user?.role === 'admin' ||
    user?.email?.toLowerCase() === 'admin@closerz.com' ||
    sessionStorage.getItem('closerz_admin_logged_in') === 'true'

  // Scroll watcher
  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20)
    }
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  // Timer interval disinkronkan dengan batch aktif dari dashboard admin
  useEffect(() => {
    setTimeLeft(calculateTimeLeft(targetDeadlineMs))
    if (!targetDeadlineMs) return undefined
    const timer = setInterval(() => {
      setTimeLeft(calculateTimeLeft(targetDeadlineMs))
    }, 1000)
    return () => clearInterval(timer)
  }, [targetDeadlineMs])

  const handleQtyChange = (cardId, delta, maxAvailable) => {
    setCardQtys((prev) => {
      const current = prev[cardId] || 1
      const next = Math.max(1, Math.min(maxAvailable || 10, current + delta))
      return { ...prev, [cardId]: next }
    })
  }

  const handleAddToCart = (card) => {
    // Belum login → arahkan ke halaman login, lalu kembali ke katalog setelah berhasil
    if (!user) {
      navigate('/login', {
        state: {
          notice: `Masuk atau buat akun dulu untuk menambahkan ${card.name} ke keranjang.`,
          noticeType: 'error',
          redirectTo: '/landing',
          redirectScrollTo: 'figma-katalog',
        },
      })
      return
    }
    const qty = cardQtys[card.id] || 1
    add(
      {
        id: card.id,
        name: card.name,
        group: card.group,
        type: card.edition,
        edition: card.edition,
        status: card.status || 'Ready Stock',
        image: card.image,
        price: card.price,
        stock: card.slots,
      },
      qty
    )
  }

  // Kembali dari login (setelah diminta login saat menambah ke keranjang) → gulir ke katalog
  const location = useLocation()
  useEffect(() => {
    const target = location.state?.scrollTo
    if (!target) return undefined
    const t = setTimeout(() => {
      document.getElementById(target)?.scrollIntoView({ behavior: 'smooth' })
    }, 350)
    return () => clearTimeout(t)
  }, [location.state])

  const scrollToSection = (id) => {
    setIsMobileMenuOpen(false)
    const el = document.getElementById(id)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' })
    }
  }

  // Dynamic filter options based on Admin groups ("Semua", "CYE", + any added groups)
  const filterOptions = ['Semua', ...groups.map((g) => g.name)]

  // Filtered Cards matching current selection
  const displayedCards =
    selectedFilter === 'Semua'
      ? catalogCards
      : catalogCards.filter(
        (c) => (c.group || '').toUpperCase() === selectedFilter.toUpperCase()
      )

  return (
    <div className="figma-landing" data-node-id="1:20">
      {/* ─────────────────────────────────────────────────────────────
          1. TICKER BAR (Node 1:23)
          ───────────────────────────────────────────────────────────── */}
      <aside className="figma-ticker" aria-label="Pengumuman Ticker" data-node-id="1:23">
        <div className="figma-ticker-track">
          <span className="figma-ticker-item">✧ REALPICT</span>
          <span className="figma-ticker-item">★ 100% OFFICIAL</span>
          <span className="figma-ticker-item">✧ OPEN PO BATCH KR</span>
          <span className="figma-ticker-item">♡ INCLUDE GARANSI</span>
          <span className="figma-ticker-item">✧ REALPICT</span>
          <span className="figma-ticker-item">★ 100% OFFICIAL</span>
          <span className="figma-ticker-item">✧ OPEN PO BATCH CN</span>
          <span className="figma-ticker-item">♡ INCLUDE GARANSI</span>
          {/* Duplicate track for seamless loop */}
          <span className="figma-ticker-item">✧ REALPICT</span>
          <span className="figma-ticker-item">★ 100% OFFICIAL</span>
          <span className="figma-ticker-item">✧ OPEN PO BATCH KR</span>
          <span className="figma-ticker-item">♡ INCLUDE GARANSI</span>
          <span className="figma-ticker-item">✧ REALPICT</span>
          <span className="figma-ticker-item">★ 100% OFFICIAL</span>
          <span className="figma-ticker-item">✧ OPEN PO BATCH CN</span>
          <span className="figma-ticker-item">♡ INCLUDE GARANSI</span>
        </div>
      </aside>

      {/* ─────────────────────────────────────────────────────────────
          2. NAV (Node 1:32)
          ───────────────────────────────────────────────────────────── */}
      <header className={`figma-nav ${isScrolled ? 'is-scrolled' : ''}`} data-node-id="1:32">
        <div className="figma-nav-inner">
          {/* Logo */}
          <div
            className="figma-logo"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            data-node-id="1:33"
          >
            <span className="figma-logo-g" data-node-id="1:34">G</span>
            <span className="figma-logo-star" data-node-id="1:35">★</span>
            <span className="figma-logo-closerz" data-node-id="1:36">Closerz</span>
          </div>

          {/* Navigation Links */}
          <nav className="figma-nav-links" aria-label="Menu Utama">
            <button
              type="button"
              className="figma-nav-link"
              onClick={() => scrollToSection('figma-katalog')}
              data-node-id="1:37"
            >
              Katalog
            </button>
            <button
              type="button"
              className="figma-nav-link"
              onClick={() => scrollToSection('figma-cara-order')}
              data-node-id="1:38"
            >
              Cara order
            </button>
            <button
              type="button"
              className="figma-nav-link"
              onClick={() => scrollToSection('figma-faq')}
              data-node-id="1:39"
            >
              FAQ
            </button>
          </nav>

          {/* Action Badges */}
          <div className="figma-nav-actions">
            <div className="figma-badge" data-node-id="1:46">
              <span className="figma-badge-dot" data-node-id="1:47" />
              <span data-node-id="1:48">{activeBatchLabel}</span>
            </div>

            <ThemeToggle variant="landing" />

            <button
              type="button"
              className="figma-cart-btn"
              onClick={() => navigate('/keranjang-figma')}
              aria-label={`Buka Keranjang (${count || 0} item)`}
              data-node-id="1:40"
            >
              <svg className="figma-cart-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="9" cy="21" r="1" />
                <circle cx="20" cy="21" r="1" />
                <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
              </svg>
              <span className="figma-cart-label" data-node-id="1:41">Keranjang</span>
              <span className="figma-cart-count" data-node-id="1:42">{count || 0}</span>
            </button>

            {/* Profile Button & Riwayat Pembelian Dropdown */}
            <div className="figma-profile-wrapper" ref={profileMenuRef}>
              <button
                type="button"
                className={`figma-profile-btn ${isAdminUser ? 'is-admin-active' : ''} ${isProfileDropdownOpen ? 'is-menu-open' : ''}`}
                onClick={() => {
                  if (isAdminUser) {
                    navigate('/admin')
                    return
                  }
                  if (user) {
                    setIsProfileDropdownOpen((prev) => !prev)
                  } else {
                    navigate('/login-figma')
                  }
                }}
                style={{ background: 'none', border: 'none', cursor: 'pointer' }}
                title={
                  isAdminUser
                    ? 'Akun Admin aktif - Klik untuk kembali ke Panel Admin'
                    : (user ? `Menu Akun: ${user.name || user.email}` : 'Masuk ke Akun')
                }
                aria-expanded={isProfileDropdownOpen}
                aria-haspopup="true"
                data-node-id="1:43"
              >
                <img
                  src={userAvatarImg}
                  alt="Profile Avatar"
                  className="figma-profile-avatar"
                  style={isAdminUser ? { borderColor: '#7dc8ff', boxShadow: '0 0 10px rgba(125, 200, 255, 0.45)' } : {}}
                  data-node-id="1:45"
                />
                <span className="figma-profile-label" style={isAdminUser ? { color: '#7dc8ff', fontWeight: 700 } : {}} data-node-id="1:44">
                  {isAdminUser ? 'Admin' : (user ? (user.name || 'Akun') : 'Profile')}
                </span>
              </button>

              {/* Dropdown Menu untuk User Pribadi (Riwayat Pembelian & Log Out) */}
              {isProfileDropdownOpen && user && !isAdminUser && (
                <div className="figma-profile-dropdown" role="menu">
                  {/* 1. Header Akun */}
                  <div className="profile-dropdown-header">
                    <div className="profile-dropdown-user-info">
                      <span className="profile-user-name">{user.name || 'Member Closerz'}</span>
                      <span className="profile-user-email">{user.email}</span>
                    </div>
                    <span className="profile-badge-user">Akun Pribadi</span>
                  </div>

                  {/* 2. Daftar Riwayat Pembelian */}
                  <div className="profile-dropdown-section">
                    <div className="profile-section-title-row">
                      <span className="section-title">Riwayat Pembelian</span>
                      <span className="section-count">{userOrders.length} Pesanan</span>
                    </div>

                    <div className="profile-orders-list">
                      {userOrders.length === 0 ? (
                        <div className="profile-orders-empty">
                          <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <circle cx="9" cy="21" r="1" />
                            <circle cx="20" cy="21" r="1" />
                            <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
                          </svg>
                          <p className="empty-title">Belum Ada Riwayat Pesanan</p>
                          <p className="empty-desc">Pesanan yang Anda buat akan tercatat otomatis di sini.</p>
                        </div>
                      ) : (
                        userOrders.map((order) => (
                          <div key={order.id} className="profile-order-card">
                            <div className="order-card-header">
                              <span className="order-code">#{order.id}</span>
                              <span className={`order-status-pill ${order.checkoutTypeLabel?.toLowerCase().includes('po') ? 'is-po' : 'is-ready'}`}>
                                {order.checkoutTypeLabel || 'Pesanan'}
                              </span>
                            </div>
                            <div className="order-card-date">
                              {new Date(order.createdAt).toLocaleDateString('id-ID', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </div>
                            <div className="order-items-summary">
                              {order.items?.map((it, idx) => (
                                <div key={idx} className="order-item-line">
                                  <span className="item-title">• {it.name} ({it.group})</span>
                                  <span className="item-qty">{it.qty || 1} pcs</span>
                                </div>
                              ))}
                            </div>
                            <div className="order-card-footer">
                              <span className="order-pay-mode">
                                {order.paymentOption === 'dp50' ? 'DP 50%' : 'Lunas'}
                              </span>
                              <span className="order-pay-amount">
                                Rp{(order.toPayNow || order.grandTotal || 0).toLocaleString('id-ID')}
                              </span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* 3. Tombol Logout */}
                  <div className="profile-dropdown-footer">
                    <button
                      type="button"
                      className="profile-dropdown-logout-btn"
                      onClick={() => {
                        setIsProfileDropdownOpen(false)
                        logout()
                      }}
                    >
                      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                        <polyline points="16 17 21 12 16 7" />
                        <line x1="21" y1="12" x2="9" y2="12" />
                      </svg>
                      <span>Log Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Mobile Hamburger Button */}
            <button
              type="button"
              className="figma-mobile-menu-btn"
              onClick={() => setIsMobileMenuOpen((prev) => !prev)}
              aria-expanded={isMobileMenuOpen}
              aria-label={isMobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {isMobileMenuOpen ? (
                  <>
                    <path d="M18 6 6 18" />
                    <path d="m6 6 12 12" />
                  </>
                ) : (
                  <>
                    <line x1="4" y1="6" x2="20" y2="6" />
                    <line x1="4" y1="12" x2="20" y2="12" />
                    <line x1="4" y1="18" x2="20" y2="18" />
                  </>
                )}
              </svg>
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {isMobileMenuOpen && (
          <nav className="figma-mobile-drawer" aria-label="Menu Mobile">
            <div className="figma-mobile-batch-chip">
              <span className="figma-badge-dot" aria-hidden="true" />
              <span>
                {activeBatchLabel}
                {activeBatch?.kode_region ? ` (${activeBatch.kode_region})` : ''}
                {targetDeadlineMs
                  ? isDeadlineExpired
                    ? ' · PO Ditutup'
                    : ` · Tutup ${formatDeadlineCaption(targetDeadlineMs)}`
                  : ''}
              </span>
            </div>
            <div className="figma-mobile-drawer-links">
              <button type="button" className="figma-mobile-nav-link" onClick={() => scrollToSection('figma-katalog')}>
                Katalog PO
              </button>
              <button type="button" className="figma-mobile-nav-link" onClick={() => scrollToSection('figma-cara-order')}>
                Cara Order
              </button>
              <button type="button" className="figma-mobile-nav-link" onClick={() => scrollToSection('figma-faq')}>
                FAQ
              </button>
              <button
                type="button"
                className="figma-mobile-nav-link"
                onClick={() => {
                  setIsMobileMenuOpen(false)
                  navigate(isAdminUser ? '/admin' : '/login-figma')
                }}
              >
                {isAdminUser ? 'Panel Admin' : 'Login / Akun'}
              </button>
            </div>
          </nav>
        )}
      </header>

      {/* ─────────────────────────────────────────────────────────────
          3. HALAMAN AWAL (HERO) (Node 1:49)
          ───────────────────────────────────────────────────────────── */}
      <section className="figma-hero" id="figma-hero" data-node-id="1:49">
        {/* Background Image Texture */}
        <div className="figma-hero-bg-overlay" aria-hidden="true">
          <img src={heroBgImg} alt="" />
        </div>

        <div className="figma-hero-inner">
          {/* Left Text & Countdown */}
          <div className="figma-hero-content" data-node-id="1:50">
            <div className="figma-hero-title" data-node-id="1:51">
              <span className="figma-hero-title-top" data-node-id="1:52">GO Closerz</span>
              <span className="figma-hero-title-bottom" data-node-id="1:53">Photocard</span>
            </div>

            <p className="figma-hero-desc" data-node-id="1:54">
              Bringing you closerz to your bias! Your trusted K-Pop Group Order for 100% official photocards.
            </p>

            {/* Active Batch & Countdown Info */}
            <div className="figma-hero-batch-pill">
              <span className="figma-badge-dot" aria-hidden="true" />
              <span>
                <strong>{activeBatchLabel}</strong>
                {activeBatch?.kode_region ? ` (${activeBatch.kode_region})` : ''}
                {' · '}
                {!targetDeadlineMs
                  ? 'Jadwal tutup PO belum diatur'
                  : isDeadlineExpired
                  ? 'Waktu PO telah berakhir'
                  : `Tutup PO ${formatDeadlineCaption(targetDeadlineMs)}`}
              </span>
            </div>

            {/* Countdown Box (Node 1:55) */}
            <div className="figma-countdown" role="timer" aria-label={`Sisa Waktu PO ${activeBatchLabel}`} data-node-id="1:55">
              <div className="figma-cd-box" data-node-id="1:56">
                <span className="figma-cd-num" data-node-id="1:57">{String(timeLeft.days).padStart(2, '0')}</span>
                <span className="figma-cd-label" data-node-id="1:58">hari</span>
              </div>
              <div className="figma-cd-box" data-node-id="1:59">
                <span className="figma-cd-num" data-node-id="1:60">{String(timeLeft.hours).padStart(2, '0')}</span>
                <span className="figma-cd-label" data-node-id="1:61">jam</span>
              </div>
              <div className="figma-cd-box" data-node-id="1:62">
                <span className="figma-cd-num" data-node-id="1:63">{String(timeLeft.minutes).padStart(2, '0')}</span>
                <span className="figma-cd-label" data-node-id="1:64">menit</span>
              </div>
              <div className="figma-cd-box" data-node-id="1:65">
                <span className="figma-cd-num" data-node-id="1:66">{String(timeLeft.seconds).padStart(2, '0')}</span>
                <span className="figma-cd-label" data-node-id="1:67">detik</span>
              </div>
            </div>

            {/* CTA Buttons */}
            <div className="figma-hero-cta-row">
              <button
                type="button"
                className="figma-btn-primary"
                onClick={() => scrollToSection('figma-katalog')}
                data-node-id="1:70"
              >
                <span data-node-id="1:71">Pilih photocard</span>
              </button>
              <button
                type="button"
                className="figma-btn-secondary"
                onClick={() => scrollToSection('figma-cara-order')}
                data-node-id="1:68"
              >
                <span data-node-id="1:69">Cara order</span>
              </button>
            </div>
          </div>

          {/* Right Card Fan (Node 1:72) - Halftone Dot Matrix & 3D Interactive FlipCards */}
          <div className="figma-hero-fan-col" data-node-id="1:72">
            <FigmaCardFan />
          </div>
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────
          4. KATALOG PO (Node 1:92)
          Exact Figma Layout, Color Palette & Template Structure
          ───────────────────────────────────────────────────────────── */}
      <section className="figma-katalog" id="figma-katalog" data-node-id="1:92">
        <div className="figma-section-inner">
          <h2 className="figma-section-title" data-node-id="1:93">Katalog PO</h2>
          <p className="figma-section-subtitle" data-node-id="1:94">
            Semua kartu adalah pre-order resmi dengan jaminan keaslian 100%.
          </p>

          {/* Dynamic Filter Chips (Node 1:95) */}
          <div className="figma-filters" role="tablist" aria-label="Filter Grup" data-node-id="1:95">
            {filterOptions.map((filterName) => (
              <button
                key={filterName}
                type="button"
                role="tab"
                aria-selected={selectedFilter === filterName}
                className={`figma-chip ${selectedFilter === filterName ? 'is-active' : ''}`}
                onClick={() => setSelectedFilter(filterName)}
              >
                {filterName}
              </button>
            ))}
          </div>

          {/* Photocard Grid (Node 1:104) with Exact Figma Card Template */}
          <div className="figma-grid" data-node-id="1:104">
            {displayedCards.map((card, idx) => {
              const isPO = card.status === 'Pre-Order'
              const currentSlots = getCardSlot(card.id)
              const qty = cardQtys[card.id] || 1
              // Kartu Pre-Order selalu bisa dipesan tanpa dibatasi slot habis
              const isOutOfStock = !isPO && currentSlots <= 0

              return (
                <article
                  className="figma-card figma-card-dealing"
                  key={`${selectedFilter}-${card.id}`}
                  style={{ animationDelay: `${idx * 0.07}s` }}
                >
                  {/* Art Box (Node 3:68) */}
                  <div
                    className="figma-card-art"
                    style={{
                      background: card.gradient || 'linear-gradient(180deg, #7dc8ff 0%, #d7b8ff 100%)',
                    }}
                    data-name="art"
                  >
                    {/* Member Photo Asset */}
                    {card.image ? (
                      <img
                        src={card.image}
                        alt={card.name}
                        title={card.imageCredit || undefined}
                        className="figma-card-art-img"
                        style={card.imagePosition ? { objectPosition: card.imagePosition } : undefined}
                        loading="lazy"
                      />
                    ) : (
                      <>
                        <div className="figma-card-art-gradient" />
                        <p className="figma-card-art-star">✦</p>
                        <div className="figma-card-art-info">
                          <p className="figma-card-art-name">{card.name}</p>
                          <p className="figma-card-art-group">{card.group}</p>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Title (Node 3:72): Member · CYE */}
                  <p className="figma-card-title">
                    {card.name} · {card.group}
                  </p>

                  {/* Info: Version & Sisa Slot (Node 3:73) */}
                  <div className="figma-card-meta" data-name="info">
                    <p className="figma-card-version">{card.edition}</p>
                    {isPO ? (
                      /* Status Pre-Order: Hanya status Pre-Order, TIDAK ADA tulisan sisa slot */
                      <p className="figma-card-slot is-po" title="Status Pre-Order">
                        Pre-Order
                      </p>
                    ) : (
                      /* Status Ready Stock: Tampilkan sisa slot */
                      <p className={`figma-card-slot ${isOutOfStock ? 'is-empty' : ''}`}>
                        {isOutOfStock ? 'Stok habis' : `Sisa stok ${currentSlots}`}
                      </p>
                    )}
                  </div>

                  {/* Price & Quantity Stepper (Node 3:76) */}
                  <div className="figma-card-bottom-row" data-name="price-row">
                    <div>
                      <span className="figma-card-price-label">{isPO ? 'HARGA PO' : 'HARGA'}</span>
                      <p className="figma-card-price">
                        Rp{(card.price || 0).toLocaleString('id-ID')}
                      </p>
                    </div>

                    {(!isOutOfStock || isPO) && (
                      <div className="figma-qty-control" data-name="qty">
                        <button
                          type="button"
                          className="figma-qty-btn"
                          onClick={() => handleQtyChange(card.id, -1, isPO ? 99 : currentSlots)}
                          disabled={qty <= 1}
                          aria-label="Kurangi jumlah"
                        >
                          −
                        </button>
                        <p className="figma-qty-val">{qty}</p>
                        <button
                          type="button"
                          className="figma-qty-btn"
                          onClick={() => handleQtyChange(card.id, 1, isPO ? 99 : currentSlots)}
                          disabled={!isPO && qty >= currentSlots}
                          aria-label="Tambah jumlah"
                        >
                          +
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Action Button: Pre-Order selalu bisa dipesan */}
                  <button
                    type="button"
                    className={`figma-card-add-btn ${isOutOfStock ? 'is-empty' : ''}`}
                    onClick={() => handleAddToCart(card)}
                    disabled={isOutOfStock}
                    data-name="button"
                    title={!user && !isOutOfStock ? 'Login atau buat akun dulu untuk memesan' : undefined}
                  >
                    {isOutOfStock ? 'Stok habis' : user ? 'Tambah ke keranjang' : 'Login untuk memesan'}
                  </button>
                </article>
              )
            })}
          </div>
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────
          5. CARA ORDER (Node 1:120)
          ───────────────────────────────────────────────────────────── */}
      <section className="figma-cara-order" id="figma-cara-order" data-node-id="1:120">
        <div className="figma-section-inner">
          <h2 className="figma-section-title" data-node-id="1:121">
            Cara order
          </h2>
          <p className="figma-section-subtitle" data-node-id="1:122">
            Empat langkah dari memilih kartu sampai paket tiba.
          </p>

          <div className="figma-steps-row" data-node-id="1:123">
            {/* Step 1 */}
            <div className="figma-step-card" data-node-id="1:124">
              <div className="figma-step-num" data-node-id="1:125">1</div>
              <h3 className="figma-step-title" data-node-id="1:127">Pilih kartu</h3>
              <p className="figma-step-desc" data-node-id="1:128">
                Tambahkan photocard ke keranjang sebelum stok habis.
              </p>
            </div>

            {/* Step 2 */}
            <div className="figma-step-card" data-node-id="1:129">
              <div className="figma-step-num" data-node-id="1:130">2</div>
              <h3 className="figma-step-title" data-node-id="1:132">Isi data</h3>
              <p className="figma-step-desc" data-node-id="1:133">
                Masukkan nama, nomor WhatsApp, dan alamat pengiriman.
              </p>
            </div>

            {/* Step 3 */}
            <div className="figma-step-card" data-node-id="1:134">
              <div className="figma-step-num" data-node-id="1:135">3</div>
              <h3 className="figma-step-title" data-node-id="1:137">Bayar DP 50%</h3>
              <p className="figma-step-desc" data-node-id="1:138">
                Transfer sesuai kode order, lalu kirim bukti ke WhatsApp admin.
              </p>
            </div>

            {/* Step 4 */}
            <div className="figma-step-card" data-node-id="1:139">
              <div className="figma-step-num" data-node-id="1:140">4</div>
              <h3 className="figma-step-title" data-node-id="1:142">Tunggu & lunasi</h3>
              <p className="figma-step-desc" data-node-id="1:143">
                Pelunasan saat barang tiba. Estimasi 3–4 minggu setelah PO ditutup.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────
          6. FAQ (Node 1:144)
          ───────────────────────────────────────────────────────────── */}
      <section className="figma-faq" id="figma-faq" data-node-id="1:144">
        <div className="figma-section-inner">
          <h2 className="figma-section-title" data-node-id="1:145">
            FAQ
          </h2>
          <p className="figma-section-subtitle" data-node-id="1:146">
            Pertanyaan yang paling sering masuk.
          </p>

          <div className="figma-faq-list" data-node-id="1:147">
            {FIGMA_FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIndex === idx

              return (
                <div
                  key={idx}
                  className="figma-faq-item"
                  onClick={() => setOpenFaqIndex(isOpen ? -1 : idx)}
                >
                  <div className="figma-faq-question-wrap">
                    <h3 className="figma-faq-question">{item.q}</h3>
                    <span className={`figma-faq-chevron ${isOpen ? 'is-open' : ''}`}>▼</span>
                  </div>
                  {isOpen && (
                    <p className="figma-faq-answer">{item.a}</p>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────
          7. FOOTER (Node 1:160)
          ───────────────────────────────────────────────────────────── */}
      <footer className="figma-footer" data-node-id="1:160">
        <div className="figma-footer-inner">
          <div className="figma-footer-brand" data-node-id="1:161">
            <div className="figma-logo" data-node-id="1:162">
              <span className="figma-logo-g" data-node-id="1:163">G</span>
              <span className="figma-logo-star" data-node-id="1:164">★</span>
              <span className="figma-logo-closerz" data-node-id="1:165">Closerz</span>
            </div>
            <p className="figma-footer-desc" data-node-id="1:166">
              Platform Group Order photocard K-Pop resmi, terpercaya, dan amanah.
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="figma-footer-admin-btn"
              onClick={() => navigate(isAdminUser ? '/admin' : '/login-figma')}
            >
              {isAdminUser ? 'Panel Admin' : 'Login Admin'}
            </button>
            <p className="figma-footer-copy" data-node-id="1:167">
              © 2026 GO Closerz · All Rights Reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}
