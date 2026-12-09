import { useApp } from '../context/AppContext'

export default function ThemeToggle({ variant = 'landing', compact = false }) {
  const { theme, toggleTheme } = useApp()
  const isLight = theme === 'light'
  const nextLabel = isLight ? 'Mode Gelap' : 'Mode Terang'
  const shortLabel = isLight ? 'Gelap' : 'Terang'

  const variantClass =
    variant === 'admin'
      ? 'figma-theme-toggle--admin'
      : variant === 'auth'
      ? 'figma-theme-toggle--auth'
      : 'figma-theme-toggle--landing'

  return (
    <button
      type="button"
      className={`figma-theme-toggle ${variantClass} ${compact ? 'is-compact' : ''}`}
      onClick={toggleTheme}
      aria-label={`Ganti ke ${nextLabel}`}
      aria-pressed={isLight}
      title={`Aktif: ${isLight ? 'Light Mode' : 'Dark Mode'}. Klik untuk ganti ke ${nextLabel}`}
    >
      {isLight ? (
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2" />
          <path d="M12 20v2" />
          <path d="m4.93 4.93 1.41 1.41" />
          <path d="m17.66 17.66 1.41 1.41" />
          <path d="M2 12h2" />
          <path d="M20 12h2" />
          <path d="m6.34 17.66-1.41 1.41" />
          <path d="m19.07 4.93-1.41 1.41" />
        </svg>
      )}
      <span className="theme-toggle-text-full">{nextLabel}</span>
      <span className="theme-toggle-text-short">{shortLabel}</span>
    </button>
  )
}
