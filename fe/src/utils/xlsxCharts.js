// ─────────────────────────────────────────────────────────────────────────────
// Menyisipkan CHART EXCEL ASLI (bukan gambar) ke file .xlsx buatan exceljs.
// exceljs belum mendukung chart, jadi file .xlsx (zip berisi XML) dibuka
// dengan JSZip lalu ditambahkan bagian drawing + chart sesuai standar OOXML.
// Chart merujuk langsung ke sel data di sheet, sehingga ikut berubah bila
// angka di sel tersebut diedit di Excel.
// ─────────────────────────────────────────────────────────────────────────────
import JSZip from 'jszip'

const NS_C = 'http://schemas.openxmlformats.org/drawingml/2006/chart'
const NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main'
const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const NS_XDR = 'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing'
const REL_DRAWING = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing'
const REL_CHART = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart'
const CT_DRAWING = 'application/vnd.openxmlformats-officedocument.drawing+xml'
const CT_CHART = 'application/vnd.openxmlformats-officedocument.drawingml.chart+xml'

const esc = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const attr = (tag, name) => {
  const m = tag.match(new RegExp(`\\b${name}="([^"]*)"`))
  return m ? m[1] : null
}

// Nama kolom Excel dari nomor (1 → A, 27 → AA)
export function colLetter(n) {
  let s = ''
  while (n > 0) {
    const m = (n - 1) % 26
    s = String.fromCharCode(65 + m) + s
    n = Math.floor((n - 1) / 26)
  }
  return s
}

// Referensi rentang absolut, mis. 'Penjualan Harian'!$A$2:$A$20
export function rangeRef(sheetName, col, rowFrom, rowTo = rowFrom) {
  const c = colLetter(col)
  const sheet = `'${sheetName.replace(/'/g, "''")}'`
  return rowFrom === rowTo ? `${sheet}!$${c}$${rowFrom}` : `${sheet}!$${c}$${rowFrom}:$${c}$${rowTo}`
}

function titleXml(text) {
  return `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1300" b="1"/></a:pPr><a:r><a:rPr lang="id-ID" sz="1300" b="1"/><a:t>${esc(
    text
  )}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/>`
}

function seriesXml(s, { color, pie }) {
  const n = s.categories.length
  const catPts = s.categories.map((v, i) => `<c:pt idx="${i}"><c:v>${esc(v)}</c:v></c:pt>`).join('')
  const valPts = s.values.map((v, i) => `<c:pt idx="${i}"><c:v>${Number(v) || 0}</c:v></c:pt>`).join('')
  const spPr = color ? `<c:spPr><a:solidFill><a:srgbClr val="${color}"/></a:solidFill></c:spPr>` : ''
  const dLbls = pie
    ? '<c:dLbls><c:numFmt formatCode="0%" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr><c:showLegendKey val="0"/><c:showVal val="0"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="1"/><c:showBubbleSize val="0"/><c:showLeaderLines val="1"/></c:dLbls>'
    : ''
  return (
    `<c:ser><c:idx val="0"/><c:order val="0"/>` +
    `<c:tx><c:strRef><c:f>${esc(s.nameRef)}</c:f><c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>${esc(
      s.name
    )}</c:v></c:pt></c:strCache></c:strRef></c:tx>` +
    spPr +
    (pie ? '' : '<c:invertIfNegative val="0"/>') +
    dLbls +
    `<c:cat><c:strRef><c:f>${esc(s.catRef)}</c:f><c:strCache><c:ptCount val="${n}"/>${catPts}</c:strCache></c:strRef></c:cat>` +
    `<c:val><c:numRef><c:f>${esc(s.valRef)}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${n}"/>${valPts}</c:numCache></c:numRef></c:val>` +
    `</c:ser>`
  )
}

function chartXml(chart) {
  let plot
  let legend = ''
  if (chart.type === 'pie') {
    plot = `<c:pieChart><c:varyColors val="1"/>${seriesXml(chart.series, { pie: true })}<c:firstSliceAng val="0"/></c:pieChart>`
    legend = '<c:legend><c:legendPos val="r"/><c:overlay val="0"/></c:legend>'
  } else {
    const numFmt = chart.valueFormat || 'General'
    plot =
      `<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>` +
      seriesXml(chart.series, { color: chart.color || '4D3DB8' }) +
      `<c:gapWidth val="60"/><c:axId val="500000001"/><c:axId val="500000002"/></c:barChart>` +
      `<c:catAx><c:axId val="500000001"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/>` +
      (chart.categoryTitle
        ? `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="900" b="0"/></a:pPr><a:r><a:rPr lang="id-ID" sz="900" b="0"/><a:t>${esc(
            chart.categoryTitle
          )}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>`
        : '') +
      `<c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/>` +
      `<c:txPr><a:bodyPr rot="-2700000"/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="800"/></a:pPr><a:endParaRPr lang="id-ID"/></a:p></c:txPr>` +
      `<c:crossAx val="500000002"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>` +
      `<c:valAx><c:axId val="500000002"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="l"/>` +
      `<c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="E5E7EB"/></a:solidFill></a:ln></c:spPr></c:majorGridlines>` +
      `<c:numFmt formatCode="${esc(numFmt)}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/>` +
      `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="800"/></a:pPr><a:endParaRPr lang="id-ID"/></a:p></c:txPr>` +
      `<c:crossAx val="500000001"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>`
  }
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<c:chartSpace xmlns:c="${NS_C}" xmlns:a="${NS_A}" xmlns:r="${NS_R}">` +
    `<c:roundedCorners val="0"/>` +
    `<c:chart>${titleXml(chart.title)}<c:plotArea><c:layout/>${plot}</c:plotArea>${legend}` +
    `<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>` +
    `<c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln w="9525"><a:solidFill><a:srgbClr val="D9D9D9"/></a:solidFill></a:ln></c:spPr>` +
    `</c:chartSpace>`
  )
}

function anchorXml(chart, index, relId) {
  // anchor memakai indeks kolom/baris berbasis 0
  const { fromCol, fromRow, toCol, toRow } = chart.anchor
  return (
    `<xdr:twoCellAnchor editAs="oneCell">` +
    `<xdr:from><xdr:col>${fromCol}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${fromRow}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>` +
    `<xdr:to><xdr:col>${toCol}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${toRow}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>` +
    `<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${index + 2}" name="Grafik ${index + 1}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>` +
    `<xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>` +
    `<a:graphic><a:graphicData uri="${NS_C}"><c:chart xmlns:c="${NS_C}" r:id="${relId}"/></a:graphicData></a:graphic>` +
    `</xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`
  )
}

// Elemen yang secara skema harus berada SETELAH <drawing> di worksheet XML
const AFTER_DRAWING = [
  'legacyDrawing',
  'legacyDrawingHF',
  'drawingHF',
  'picture',
  'oleObjects',
  'controls',
  'webPublishItems',
  'tableParts',
  'extLst',
]

function insertDrawingTag(sheetXml, relId) {
  if (/<drawing\b/.test(sheetXml)) throw new Error('Sheet sudah memiliki drawing')
  let xml = sheetXml
  if (!/xmlns:r=/.test(xml)) {
    xml = xml.replace(/<worksheet\b/, `<worksheet xmlns:r="${NS_R}"`)
  }
  const tag = `<drawing r:id="${relId}"/>`
  let pos = -1
  for (const name of AFTER_DRAWING) {
    const m = xml.match(new RegExp(`<${name}[\\s>/]`))
    if (m && (pos === -1 || m.index < pos)) pos = m.index
  }
  if (pos === -1) pos = xml.lastIndexOf('</worksheet>')
  return xml.slice(0, pos) + tag + xml.slice(pos)
}

function nextRelId(relsXml) {
  const ids = [...relsXml.matchAll(/Id="rId(\d+)"/g)].map((m) => Number(m[1]))
  return `rId${(ids.length ? Math.max(...ids) : 0) + 1}`
}

/**
 * @param {ArrayBuffer|Uint8Array} buffer  hasil wb.xlsx.writeBuffer()
 * @param {Array} charts  [{ sheetName, type: 'bar'|'pie', title, anchor, series: { name, nameRef, catRef, valRef, categories, values }, valueFormat?, color?, categoryTitle? }]
 * @returns {Promise<Blob>}
 */
export async function addNativeCharts(buffer, charts) {
  const zip = await JSZip.loadAsync(buffer)
  const read = (p) => zip.file(p)?.async('string')

  // Peta nama sheet → path file XML-nya
  const workbookXml = await read('xl/workbook.xml')
  const wbRels = await read('xl/_rels/workbook.xml.rels')
  const relTarget = {}
  for (const tag of wbRels.match(/<Relationship\b[^>]*>/g) || []) {
    relTarget[attr(tag, 'Id')] = attr(tag, 'Target')
  }
  const sheetPath = {}
  for (const tag of workbookXml.match(/<sheet\b[^>]*>/g) || []) {
    const target = relTarget[attr(tag, 'r:id')]
    if (!target) continue
    const name = attr(tag, 'name')
      .replace(/&amp;/g, '&')
      .replace(/&apos;/g, "'")
      .replace(/&quot;/g, '"')
    sheetPath[name] = target.startsWith('/') ? target.slice(1) : `xl/${target}`
  }

  let contentTypes = await read('[Content_Types].xml')
  const bySheet = new Map()
  charts.forEach((c) => {
    if (!bySheet.has(c.sheetName)) bySheet.set(c.sheetName, [])
    bySheet.get(c.sheetName).push(c)
  })

  let drawingNo = 0
  let chartNo = 0
  while (zip.file(`xl/drawings/drawing${drawingNo + 1}.xml`)) drawingNo++
  while (zip.file(`xl/charts/chart${chartNo + 1}.xml`)) chartNo++

  for (const [sheetName, sheetCharts] of bySheet) {
    const path = sheetPath[sheetName]
    if (!path) throw new Error(`Sheet "${sheetName}" tidak ditemukan`)
    drawingNo++
    const drawingName = `drawing${drawingNo}.xml`

    // drawing + relasinya ke chart
    const anchors = []
    const drawingRels = []
    sheetCharts.forEach((chart, i) => {
      chartNo++
      const chartName = `chart${chartNo}.xml`
      zip.file(`xl/charts/${chartName}`, chartXml(chart))
      contentTypes = contentTypes.replace(
        '</Types>',
        `<Override PartName="/xl/charts/${chartName}" ContentType="${CT_CHART}"/></Types>`
      )
      const relId = `rId${i + 1}`
      drawingRels.push(`<Relationship Id="${relId}" Type="${REL_CHART}" Target="../charts/${chartName}"/>`)
      anchors.push(anchorXml(chart, i, relId))
    })
    zip.file(
      `xl/drawings/${drawingName}`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<xdr:wsDr xmlns:xdr="${NS_XDR}" xmlns:a="${NS_A}" xmlns:r="${NS_R}">${anchors.join('')}</xdr:wsDr>`
    )
    zip.file(
      `xl/drawings/_rels/${drawingName}.rels`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${drawingRels.join('')}</Relationships>`
    )
    contentTypes = contentTypes.replace(
      '</Types>',
      `<Override PartName="/xl/drawings/${drawingName}" ContentType="${CT_DRAWING}"/></Types>`
    )

    // sheet → drawing
    const fileName = path.split('/').pop()
    const sheetRelsPath = path.replace(fileName, `_rels/${fileName}.rels`)
    let sheetRels =
      (await read(sheetRelsPath)) ||
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`
    const sheetRelId = nextRelId(sheetRels)
    sheetRels = sheetRels.replace(
      '</Relationships>',
      `<Relationship Id="${sheetRelId}" Type="${REL_DRAWING}" Target="../drawings/${drawingName}"/></Relationships>`
    )
    zip.file(sheetRelsPath, sheetRels)
    zip.file(path, insertDrawingTag(await read(path), sheetRelId))
  }

  zip.file('[Content_Types].xml', contentTypes)
  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    compression: 'DEFLATE',
  })
}
