import { useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import ThemeToggle from './ThemeToggle'
import FigmaAuthDecorCards from './FigmaAuthDecorCards'
import './FigmaAuth.css'

const PASSWORD_MIN = 8

// Dua halaman dalam satu komponen:
//   /lupa-password             → isi email, server mengirim link reset ke email itu
//   /reset-password?token=...  → buka dari link di email, buat password baru
export default function FigmaLupaPassword() {
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const { lupaPassword, resetPassword } = useApp()

  const token = params.get('token') || ''
  const modeReset = location.pathname.startsWith('/reset-password')

  const [email, setEmail] = useState(location.state?.email || '')
  const [password, setPassword] = useState('')
  const [ulang, setUlang] = useState('')
  const [message, setMessage] = useState(null)
  const [isLoading, setIsLoading] = useState(false)
  const [terkirim, setTerkirim] = useState(false)

  const kirimLink = async (e) => {
    e.preventDefault()
    const cleanEmail = email.trim().toLowerCase()
    if (!cleanEmail) {
      setMessage({ type: 'error', text: 'Silakan masukkan email akun Anda.' })
      return
    }
    setIsLoading(true)
    const hasil = await lupaPassword(cleanEmail)
    setIsLoading(false)
    setMessage({ type: hasil.ok ? 'success' : 'error', text: hasil.message })
    if (hasil.ok) setTerkirim(true)
  }

  const simpanPassword = async (e) => {
    e.preventDefault()
    if (password.length < PASSWORD_MIN) {
      setMessage({ type: 'error', text: `Password minimal ${PASSWORD_MIN} karakter.` })
      return
    }
    if (password !== ulang) {
      setMessage({ type: 'error', text: 'Kedua password tidak sama.' })
      return
    }
    setIsLoading(true)
    const hasil = await resetPassword({ token, password })
    setIsLoading(false)
    if (!hasil.ok) {
      setMessage({ type: 'error', text: hasil.message })
      return
    }
    navigate('/login-figma', {
      replace: true,
      state: { registeredEmail: hasil.email, notice: hasil.message },
    })
  }

  const linkRusak = modeReset && !token

  return (
    <div className="figma-auth-page" data-name="lupa password">
      <header className="figma-auth-header">
        <div className="figma-auth-header-left">
          <button type="button" className="figma-btn-back" onClick={() => navigate('/login-figma')} aria-label="Kembali ke halaman login">
            Back
          </button>
          <Link to="/landing" className="figma-auth-logo">
            <span className="logo-g">G</span>
            <span className="logo-star">★</span>
            <span className="logo-closerz">Closerz</span>
          </Link>
        </div>
        <ThemeToggle variant="auth" />
      </header>

      <main className="figma-auth-body">
        <FigmaAuthDecorCards nodeId="lupa-password" />

        <section className="figma-auth-modal">
          <div className="figma-modal-logo">
            <span className="logo-g">G</span>
            <span className="logo-star">★</span>
            <span className="logo-closerz">Closerz</span>
          </div>

          <h1 className="figma-modal-title">{modeReset ? 'Password Baru' : 'Lupa Password'}</h1>

          {linkRusak ? (
            <div className="figma-auth-form">
              <div className="figma-auth-message is-error" role="status">
                Link reset tidak lengkap. Silakan minta link baru.
              </div>
              <Link to="/lupa-password" className="figma-forgot-pwd">MINTA LINK BARU</Link>
            </div>
          ) : modeReset ? (
            <form className="figma-auth-form" onSubmit={simpanPassword}>
              <div className="figma-input-group">
                <div className="figma-input-badge">Password baru</div>
                <input
                  type="password"
                  className="figma-pill-input"
                  placeholder="Minimal 8 karakter"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  minLength={PASSWORD_MIN}
                  required
                  autoFocus
                  aria-label="Password baru"
                />
              </div>
              <div className="figma-input-group">
                <input
                  type="password"
                  className="figma-pill-input"
                  placeholder="Ulangi password baru"
                  value={ulang}
                  onChange={(e) => setUlang(e.target.value)}
                  autoComplete="new-password"
                  required
                  aria-label="Ulangi password baru"
                />
              </div>
              <div className="figma-auth-actions-row">
                <button type="submit" className="figma-btn-submit" disabled={isLoading}>
                  <span>{isLoading ? 'Menyimpan...' : 'Simpan Password'}</span>
                </button>
              </div>
              {message && (
                <div className={`figma-auth-message ${message.type === 'error' ? 'is-error' : 'is-success'}`} role="status">
                  {message.text}
                </div>
              )}
              {message?.type === 'error' && (
                <Link to="/lupa-password" className="figma-forgot-pwd">MINTA LINK BARU</Link>
              )}
            </form>
          ) : (
            <form className="figma-auth-form" onSubmit={kirimLink}>
              <div className="figma-input-group">
                <div className="figma-input-badge">Email akun Anda</div>
                <input
                  type="email"
                  className="figma-pill-input"
                  placeholder="you@yourmail.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  required
                  autoFocus
                  aria-label="Email akun"
                />
              </div>
              <div className="figma-auth-actions-row">
                <button type="submit" className="figma-btn-submit" disabled={isLoading || terkirim}>
                  <span>{isLoading ? 'Mengirim...' : terkirim ? 'Link Terkirim' : 'Kirim Link Reset'}</span>
                </button>
              </div>
              {message && (
                <div className={`figma-auth-message ${message.type === 'error' ? 'is-error' : 'is-success'}`} role="status">
                  {message.text}
                </div>
              )}
            </form>
          )}
        </section>
      </main>
    </div>
  )
}
