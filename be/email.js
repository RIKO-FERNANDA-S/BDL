// Pengiriman email (link reset password) lewat SMTP, mis. Gmail dengan App Password.
// Pengaturan di .env: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, EMAIL_FROM.
import nodemailer from 'nodemailer'

let transporter = null

export function emailSiap() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS)
}

function ambilTransporter() {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT || 465)
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    })
  }
  return transporter
}

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

export async function kirimEmailReset({ ke, nama, link, menit }) {
  const pengirim = process.env.EMAIL_FROM || `GO Closerz <${process.env.SMTP_USER}>`
  await ambilTransporter().sendMail({
    from: pengirim,
    to: ke,
    subject: 'Reset password akun GO Closerz',
    text:
      `Halo ${nama},\n\n` +
      `Kami menerima permintaan untuk mengganti password akun GO Closerz Anda.\n` +
      `Buka link berikut untuk membuat password baru (berlaku ${menit} menit, sekali pakai):\n\n${link}\n\n` +
      `Kalau Anda tidak meminta reset password, abaikan email ini. Password Anda tidak berubah.\n\n— GO Closerz`,
    html:
      `<p>Halo ${escapeHtml(nama)},</p>` +
      `<p>Kami menerima permintaan untuk mengganti password akun GO Closerz Anda.</p>` +
      `<p><a href="${escapeHtml(link)}">Buat password baru</a> (berlaku ${menit} menit, sekali pakai).</p>` +
      `<p>Kalau Anda tidak meminta reset password, abaikan email ini. Password Anda tidak berubah.</p>` +
      `<p>— GO Closerz</p>`,
  })
}
