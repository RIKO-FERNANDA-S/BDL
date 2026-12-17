// Helper unduh laporan: PDF (lewat dialog cetak browser) & Excel sederhana (satu sheet).
// Dipakai oleh Laporan Penjualan dan Laporan Toko supaya tombolnya sama.

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

export const namaFileAman = (s) =>
  String(s || 'laporan')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()

// PDF: buka dialog cetak (pilih "Simpan sebagai PDF"). Judul dokumen sementara
// diganti supaya nama file PDF yang disarankan browser sudah sesuai laporan.
export function unduhPdf(namaFile) {
  const judulLama = document.title
  document.title = namaFile
  const kembalikan = () => {
    document.title = judulLama
    window.removeEventListener('afterprint', kembalikan)
  }
  window.addEventListener('afterprint', kembalikan)
  window.print()
}

export function unduhBlob(blob, namaFile) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = namaFile
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * Excel satu sheet: judul, keterangan, tabel, dan baris total (opsional).
 * kolom: [{ header, key, width?, tipe?: 'teks' | 'angka' | 'rupiah' | 'persen' }]
 * rows : array objek; nilai diambil dari row[key] (atau kolom.nilai(row) bila ada)
 * total: objek { [key]: nilai } untuk baris TOTAL di bawah tabel
 */
export async function unduhExcelTabel({ namaFile, judul, keterangan = [], kolom, rows, total }) {
  const { default: ExcelJS } = await import('exceljs')
  const wb = new ExcelJS.Workbook()
  wb.creator = 'GO Closerz'
  const ws = wb.addWorksheet('Laporan', { views: [{ state: 'frozen', ySplit: 3 + keterangan.length }] })

  const lastCol = kolom.length
  ws.mergeCells(1, 1, 1, lastCol)
  ws.getCell(1, 1).value = judul
  ws.getCell(1, 1).font = { bold: true, size: 14 }
  keterangan.forEach((teks, i) => {
    ws.mergeCells(2 + i, 1, 2 + i, lastCol)
    ws.getCell(2 + i, 1).value = teks
    ws.getCell(2 + i, 1).font = { color: { argb: 'FF555555' } }
  })

  const headRow = 3 + keterangan.length
  const head = ws.getRow(headRow)
  kolom.forEach((k, i) => {
    const c = head.getCell(i + 1)
    c.value = k.header
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2B1E79' } }
    c.alignment = { vertical: 'middle', horizontal: k.tipe && k.tipe !== 'teks' ? 'right' : 'left' }
    ws.getColumn(i + 1).width = k.width || Math.max(12, k.header.length + 4)
  })

  const format = { angka: '#,##0', rupiah: '"Rp"#,##0', persen: '0.0"%"' }
  const tulis = (rowNum, ambil) => {
    const row = ws.getRow(rowNum)
    kolom.forEach((k, i) => {
      const c = row.getCell(i + 1)
      const v = ambil(k)
      c.value = v == null || v === '' ? null : k.tipe && k.tipe !== 'teks' ? Number(v) : v
      if (format[k.tipe]) c.numFmt = format[k.tipe]
      c.border = { bottom: { style: 'thin', color: { argb: 'FFDDDDDD' } } }
    })
    return row
  }

  rows.forEach((r, i) => tulis(headRow + 1 + i, (k) => (k.nilai ? k.nilai(r) : r[k.key])))

  if (total) {
    const row = tulis(headRow + 1 + rows.length, (k) => total[k.key])
    if (row.getCell(1).value == null) row.getCell(1).value = 'TOTAL'
    row.font = { bold: true }
    row.eachCell({ includeEmpty: true }, (c) => {
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF1FB' } }
    })
  }

  if (rows.length > 0) {
    ws.autoFilter = { from: { row: headRow, column: 1 }, to: { row: headRow, column: lastCol } }
  }

  const buffer = await wb.xlsx.writeBuffer()
  unduhBlob(new Blob([buffer], { type: XLSX_MIME }), namaFile.endsWith('.xlsx') ? namaFile : `${namaFile}.xlsx`)
}
