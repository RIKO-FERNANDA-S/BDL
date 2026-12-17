import { Link } from 'react-router-dom'
import { KREDIT_FOTO, KREDIT_FONT, KREDIT_LIBRARY } from '../data/kredit'
import ThemeToggle from './ThemeToggle'
import './FigmaKredit.css'

// Halaman /kredit: atribusi foto (wajib menurut lisensi Creative Commons),
// font (SIL OFL), dan library open source yang dipakai GO Closerz.
export default function FigmaKredit() {
  return (
    <div className="kredit-page">
      <header className="kredit-header">
        <Link to="/" className="kredit-back">← Kembali ke beranda</Link>
        <ThemeToggle variant="landing" />
      </header>

      <main className="kredit-main">
        <h1>Kredit Foto &amp; Lisensi</h1>
        <p className="kredit-lead">
          Desain, tampilan, dan kode program GO Closerz dibuat oleh tim GO Closerz. Foto artis, font,
          dan library di bawah ini milik pembuatnya masing-masing dan dipakai sesuai lisensinya.
          Nama dan foto artis hanya contoh isi katalog.
        </p>

        <section>
          <h2>Foto member</h2>
          <p className="kredit-note">Semua foto diambil dari Wikimedia Commons.</p>
          <div className="kredit-table-wrap">
            <table className="kredit-table">
              <thead>
                <tr><th>Foto</th><th>Pembuat</th><th>Lisensi</th><th>Perubahan</th></tr>
              </thead>
              <tbody>
                {KREDIT_FOTO.map((f) => (
                  <tr key={f.judul}>
                    <td>
                      <strong>{f.isi}</strong>
                      <a href={f.sumber} target="_blank" rel="noopener noreferrer">{f.judul}</a>
                    </td>
                    <td>{f.pembuat}</td>
                    <td><a href={f.lisensiUrl} target="_blank" rel="noopener noreferrer">{f.lisensi}</a></td>
                    <td>{f.perubahan}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <h2>Font</h2>
          <ul className="kredit-list">
            {KREDIT_FONT.map((f) => (
              <li key={f.nama}>
                <a href={f.sumber} target="_blank" rel="noopener noreferrer"><strong>{f.nama}</strong></a>
                {' '}oleh {f.pembuat} ·{' '}
                <a href={f.lisensiUrl} target="_blank" rel="noopener noreferrer">{f.lisensi}</a>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2>Library open source</h2>
          <ul className="kredit-list">
            {KREDIT_LIBRARY.map(([nama, lisensi]) => (
              <li key={nama}><strong>{nama}</strong> · {lisensi}</li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  )
}
