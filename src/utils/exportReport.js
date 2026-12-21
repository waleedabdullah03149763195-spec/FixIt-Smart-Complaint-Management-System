// Client-side report export: CSV + a dependency-free PDF generator.
//
// The PDF writer hand-builds PDF 1.4 syntax (Catalog / Pages / Page /
// content streams, Helvetica + Helvetica-Bold, a correct xref table), so
// reports download as real multi-page .pdf files with no extra packages.
// buildCsv / buildPdfBytes are pure (no DOM), which keeps them testable
// in Node; only the download* helpers touch document/URL.

/** `fixit-report-2026-12-21.csv` style dated filename. */
export function datedFilename(base, extension, date = new Date()) {
  const stamp = date.toISOString().split('T')[0]
  const safeBase = String(base || 'fixit-report')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${safeBase || 'fixit-report'}-${stamp}.${extension}`
}

function csvCell(value) {
  const text = value === null || value === undefined ? '' : String(value)
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** Rows = array of arrays. Returns CSV text (CRLF, Excel-friendly). */
export function buildCsv(rows) {
  return (rows || []).map((row) => (row || []).map(csvCell).join(',')).join('\r\n')
}

function triggerDownload(filename, blob) {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    throw new Error('Downloads are only available in the browser.')
  }
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Revoke after the click has been handled so the download is not cut off.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Download rows (array of arrays) as a .csv file. Returns the filename. */
export function downloadCsv(filename, rows) {
  const name = filename || datedFilename('fixit-report', 'csv')
  // BOM so Excel opens UTF-8 names/titles correctly.
  const blob = new Blob([`\uFEFF${buildCsv(rows)}`], {
    type: 'text/csv;charset=utf-8',
  })
  triggerDownload(name, blob)
  return name
}

// ---------------------------------------------------------------------------
// PDF generation
// ---------------------------------------------------------------------------

// Helvetica here uses WinAnsiEncoding; normalise common punctuation and
// drop anything outside Latin-1 so byte offsets stay exact (ASCII output).
function pdfSafeText(value) {
  return String(value ?? '')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/•/g, '-')
    .replace(/…/g, '...')
    .replace(/\t/g, ' ')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '?')
}

function escapePdfText(value) {
  return pdfSafeText(value)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
}

// Rough Helvetica advance width (average glyph ~0.52em) for wrapping.
function textWidth(text, fontSize) {
  return pdfSafeText(text).length * fontSize * 0.52
}

function wrapText(value, maxWidth, fontSize, maxLines = Infinity) {
  const words = pdfSafeText(value).split(/\s+/).filter(Boolean)
  if (words.length === 0) return ['']
  const lines = []
  let line = ''
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word
    if (textWidth(candidate, fontSize) <= maxWidth || !line) {
      line = candidate
    } else {
      lines.push(line)
      line = word
    }
  }
  if (line) lines.push(line)
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines)
    kept[maxLines - 1] = `${kept[maxLines - 1].replace(/\s+\S*$/, '')}...`
    return kept
  }
  return lines
}

const PAGE = { width: 842, height: 595, margin: 40 } // A4 landscape
const NAVY = '0.031 0.090 0.200' // #081733
const BLUE = '0.145 0.388 0.922' // #2563eb
const SKY = '0.220 0.741 0.973' // #38bdf8
const SLATE = '0.357 0.420 0.510' // #5b6b82
const DARK = '0.141 0.212 0.369' // #24365e
const ROW_ALT = '0.937 0.965 1.000' // #eff6ff
const BORDER = '0.859 0.906 0.961' // #dbe7f5

function columnWidths(headers, rows, available) {
  const weights = headers.map((header, i) => {
    let longest = String(header ?? '').length
    for (const row of rows.slice(0, 60)) {
      longest = Math.max(longest, Math.min(String(row?.[i] ?? '').length, 42))
    }
    return Math.max(7, Math.min(longest, 42))
  })
  const total = weights.reduce((sum, w) => sum + w, 0) || 1
  const widths = weights.map((w) => Math.max(52, (w / total) * available))
  const scale = available / widths.reduce((sum, w) => sum + w, 0)
  return widths.map((w) => w * scale)
}

/**
 * Build a valid multi-page PDF report.
 * Accepts { title, subtitle, summary | summaryLines, headers | tableHeaders,
 *           rows | tableRows } and returns a Uint8Array.
 */
export function buildPdfBytes(options = {}) {
  const title = options.title || 'FixIt Report'
  const subtitle = options.subtitle || ''
  const summary = options.summary || options.summaryLines || []
  const headers = options.headers || options.tableHeaders || []
  const rows = options.rows || options.tableRows || []
  const generated = options.generatedAt || new Date()

  const { width, height, margin } = PAGE
  const contentWidth = width - margin * 2
  const widths = headers.length ? columnWidths(headers, rows, contentWidth) : []
  const pages = [] // array of content-stream strings
  let ops = []
  let y = 0

  const text = (value, x, yy, size, font = 'F1', color = DARK) => {
    ops.push(
      `BT /${font} ${size} Tf ${color} rg ${x.toFixed(1)} ${yy.toFixed(1)} Td (${escapePdfText(value)}) Tj ET`
    )
  }
  const rect = (x, yy, w, h, color) => {
    ops.push(`${color} rg ${x.toFixed(1)} ${yy.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re f`)
  }
  const line = (x1, y1, x2, y2, color = BORDER, weight = 0.7) => {
    ops.push(
      `${color} RG ${weight} w ${x1.toFixed(1)} ${y1.toFixed(1)} m ${x2.toFixed(1)} ${y2.toFixed(1)} l S`
    )
  }

  const startPage = (first) => {
    ops = []
    // Navy header band with a sky accent strip.
    rect(0, height - 74, width, 74, NAVY)
    rect(0, height - 79, width, 5, SKY)
    text('FixIt', margin, height - 42, 20, 'F2', '1 1 1')
    text(title, margin + 78, height - 42, 15, 'F2', '1 1 1')
    const meta = subtitle
      ? `${subtitle}  |  Generated ${generated.toLocaleString('en-GB')}`
      : `Generated ${generated.toLocaleString('en-GB')}`
    text(meta, margin, height - 62, 9.5, 'F1', '0.576 0.773 0.992')
    y = height - 108
    if (first && summary.length) {
      text('Summary', margin, y, 12, 'F2', BLUE)
      y -= 18
      for (const entry of summary) {
        for (const wrapped of wrapText(entry, contentWidth, 10)) {
          text(wrapped, margin + 10, y, 10)
          y -= 14
        }
      }
      y -= 8
    }
  }

  const drawTableHeader = () => {
    const headerHeight = 22
    rect(margin, y - headerHeight + 6, contentWidth, headerHeight, BLUE)
    let x = margin
    headers.forEach((header, i) => {
      const label = wrapText(header, widths[i] - 10, 9, 1)[0]
      text(label, x + 5, y - 8, 9, 'F2', '1 1 1')
      x += widths[i]
    })
    y -= headerHeight + 2
  }

  startPage(true)
  if (headers.length) {
    drawTableHeader()
    rows.forEach((row, rowIndex) => {
      const cells = headers.map((_, i) => wrapText(row?.[i] ?? '', widths[i] - 10, 9, 3))
      const rowHeight = Math.max(...cells.map((c) => c.length), 1) * 12 + 8
      if (y - rowHeight < margin + 26) {
        pages.push(ops)
        startPage(false)
        drawTableHeader()
      }
      if (rowIndex % 2 === 1) rect(margin, y - rowHeight + 6, contentWidth, rowHeight, ROW_ALT)
      let x = margin
      cells.forEach((cellLines, i) => {
        cellLines.forEach((cellLine, li) => {
          text(cellLine, x + 5, y - 8 - li * 12, 9)
        })
        x += widths[i]
      })
      line(margin, y - rowHeight + 6, margin + contentWidth, y - rowHeight + 6)
      y -= rowHeight
    })
    if (rows.length === 0) {
      text('No records to show.', margin + 5, y - 10, 10, 'F1', SLATE)
    }
  } else if (summary.length === 0) {
    text('No data available for this report.', margin, y, 11, 'F1', SLATE)
  }
  pages.push(ops)

  // Footers need the final page count, so append them now.
  pages.forEach((pageOps, i) => {
    pageOps.push(
      `${BORDER} RG 0.7 w ${margin} ${margin - 8} m ${width - margin} ${margin - 8} l S`
    )
    pageOps.push(
      `BT /F1 8.5 Tf ${SLATE} rg ${margin} ${margin - 22} Td (FixIt - Campus Complaint Management System) Tj ET`
    )
    const label = `Page ${i + 1} of ${pages.length}`
    pageOps.push(
      `BT /F1 8.5 Tf ${SLATE} rg ${(width - margin - textWidth(label, 8.5)).toFixed(1)} ${margin - 22} Td (${label}) Tj ET`
    )
  })

  // Assemble objects: 1 Catalog, 2 Pages, 3/4 fonts, then Page+stream pairs.
  const objects = []
  const pageObjectIds = pages.map((_, i) => 5 + i * 2)
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>'
  objects[2] =
    `<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(' ')}] ` +
    `/Count ${pages.length} >>`
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
  objects[4] =
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'
  pages.forEach((pageOps, i) => {
    const stream = pageOps.join('\n')
    objects[pageObjectIds[i]] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> ` +
      `/Contents ${pageObjectIds[i] + 1} 0 R >>`
    objects[pageObjectIds[i] + 1] =
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
  })

  let pdf = '%PDF-1.4\n'
  const offsets = []
  for (let id = 1; id < objects.length; id += 1) {
    offsets[id] = pdf.length
    pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`
  }
  const xrefStart = pdf.length
  pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`
  for (let id = 1; id < objects.length; id += 1) {
    pdf += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`
  }
  pdf +=
    `trailer\n<< /Size ${objects.length} /Root 1 0 R ` +
    `/Info << /Title (${escapePdfText(title)}) /Producer (FixIt) >> >>\n` +
    `startxref\n${xrefStart}\n%%EOF\n`

  // All content is Latin-1 safe after pdfSafeText, so char codes = bytes.
  const bytes = new Uint8Array(pdf.length)
  for (let i = 0; i < pdf.length; i += 1) bytes[i] = pdf.charCodeAt(i) & 0xff
  return bytes
}

/**
 * Download a PDF report. Accepts the buildPdfBytes options plus an
 * optional filename; returns the filename used.
 */
export function downloadPdfReport(options = {}) {
  const filename = options.filename || datedFilename('fixit-report', 'pdf')
  const bytes = buildPdfBytes(options)
  triggerDownload(filename, new Blob([bytes], { type: 'application/pdf' }))
  return filename
}
