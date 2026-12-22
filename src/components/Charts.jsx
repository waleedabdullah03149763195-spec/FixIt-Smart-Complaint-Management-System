import './Charts.css'

// Reusable dependency-free SVG charts in the FixIt blue/white palette.
// Every chart is responsive (viewBox), has an accessible title, native
// hover tooltips (<title>), a legend where series exist, and an empty
// state instead of a blank box when there is no data yet.

const PALETTE = ['#2563eb', '#38bdf8', '#1d4ed8', '#0ea5e9', '#93c5fd', '#081733']

function colorAt(index, explicit) {
  return explicit || PALETTE[index % PALETTE.length]
}

function cleanData(data) {
  return (Array.isArray(data) ? data : []).map((item, i) => ({
    label: String(item?.label ?? item?.name ?? `Item ${i + 1}`),
    value: Math.max(0, Number(item?.value ?? item?.count) || 0),
    values: Array.isArray(item?.values)
      ? item.values.map((v) => Math.max(0, Number(v) || 0))
      : null,
    color: item?.color,
    detail: item?.detail,
  }))
}

function EmptyChart({ title, emptyText }) {
  return (
    <div className="fx-chart fx-chart--empty" role="img" aria-label={title}>
      <p>{emptyText || 'No data to chart yet.'}</p>
    </div>
  )
}

function Legend({ items }) {
  if (!items?.length) return null
  return (
    <ul className="fx-chart-legend" aria-hidden="true">
      {items.map((item) => (
        <li key={item.label}>
          <span className="fx-chart-legend__dot" style={{ background: item.color }} />
          {item.label}
          {item.value !== undefined && (
            <strong>
              {item.value}
              {item.percent !== undefined ? ` (${item.percent}%)` : ''}
            </strong>
          )}
        </li>
      ))}
    </ul>
  )
}

// Nice round axis maximum (1/2/5 x 10^n) so gridline labels stay clean.
function niceMax(value) {
  if (value <= 4) return Math.max(1, Math.ceil(value))
  const power = 10 ** Math.floor(Math.log10(value))
  const scaled = value / power
  const nice = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 5 ? 5 : 10
  return nice * power
}

function Gridlines({ max, plot, ticks = 4 }) {
  return (
    <g className="fx-chart-grid">
      {Array.from({ length: ticks + 1 }, (_, i) => {
        const value = (max / ticks) * i
        const y = plot.y + plot.height - (value / max) * plot.height
        return (
          <g key={i}>
            <line x1={plot.x} x2={plot.x + plot.width} y1={y} y2={y} />
            <text x={plot.x - 8} y={y + 4} textAnchor="end" className="fx-chart-axis">
              {Number.isInteger(value) ? value : value.toFixed(1)}
            </text>
          </g>
        )
      })}
    </g>
  )
}

/**
 * DonutChart — data: [{ label, value, color? }]
 * Shows the total (or centerValue) in the middle with a legend.
 */
export function DonutChart({
  data,
  title = 'Donut chart',
  centerLabel = 'Total',
  centerValue,
  emptyText,
}) {
  const segments = cleanData(data).filter((d) => d.value > 0)
  const total = segments.reduce((sum, d) => sum + d.value, 0)
  if (total === 0) return <EmptyChart title={title} emptyText={emptyText} />

  const radius = 78
  const circumference = 2 * Math.PI * radius
  const arcs = segments.map((segment, i) => {
    const fraction = segment.value / total
    const before = segments.slice(0, i).reduce((sum, seg) => sum + seg.value, 0) / total
    return {
      ...segment,
      color: colorAt(i, segment.color),
      dash: Math.max(fraction * circumference - 2, 0.5),
      offset: -before * circumference,
      percent: Math.round(fraction * 100),
    }
  })

  return (
    <div className="fx-chart fx-chart--donut">
      <svg viewBox="0 0 220 220" role="img" aria-label={title} className="fx-chart-svg">
        <title>{title}</title>
        <circle cx="110" cy="110" r={radius} className="fx-donut-track" />
        {arcs.map((arc) => (
          <circle
            key={arc.label}
            cx="110"
            cy="110"
            r={radius}
            fill="none"
            stroke={arc.color}
            strokeWidth="30"
            strokeDasharray={`${arc.dash} ${circumference - arc.dash}`}
            strokeDashoffset={arc.offset}
            transform="rotate(-90 110 110)"
            className="fx-donut-segment"
          >
            <title>{`${arc.label}: ${arc.value} (${arc.percent}%)`}</title>
          </circle>
        ))}
        <text x="110" y="106" textAnchor="middle" className="fx-donut-center-value">
          {centerValue ?? total}
        </text>
        <text x="110" y="128" textAnchor="middle" className="fx-donut-center-label">
          {centerLabel}
        </text>
      </svg>
      <Legend items={arcs} />
    </div>
  )
}

/**
 * BarChart — grouped or single series.
 * data: [{ label, value, color? }] for one series, or
 *       [{ label, values: [n, n] }] with series: [{ label, color }]
 */
export function BarChart({ data, series, title = 'Bar chart', emptyText, valueSuffix = '' }) {
  const rows = cleanData(data)
  const seriesList =
    series?.length > 0
      ? series.map((s, i) => ({ label: s.label, color: colorAt(i, s.color) }))
      : [{ label: title, color: PALETTE[0] }]
  const valuesOf = (row) => row.values || [row.value]
  const max = niceMax(Math.max(0, ...rows.flatMap(valuesOf)))
  if (rows.length === 0 || rows.every((r) => valuesOf(r).every((v) => v === 0))) {
    return <EmptyChart title={title} emptyText={emptyText} />
  }

  const plot = { x: 44, y: 18, width: 576, height: 210 }
  const groupWidth = plot.width / rows.length
  const barWidth = Math.min(34, (groupWidth * 0.68) / seriesList.length)

  return (
    <div className="fx-chart">
      <svg viewBox="0 0 640 280" role="img" aria-label={title} className="fx-chart-svg">
        <title>{title}</title>
        <Gridlines max={max} plot={plot} />
        {rows.map((row, i) => {
          const groupX = plot.x + i * groupWidth
          const barsWidth = barWidth * seriesList.length + (seriesList.length - 1) * 4
          return (
            <g key={`${row.label}-${i}`}>
              {valuesOf(row).map((value, j) => {
                const height = Math.max((value / max) * plot.height, value > 0 ? 3 : 0)
                const x = groupX + (groupWidth - barsWidth) / 2 + j * (barWidth + 4)
                const y = plot.y + plot.height - height
                const color =
                  seriesList.length === 1
                    ? colorAt(i, row.color)
                    : seriesList[j].color
                return (
                  <g key={j}>
                    <rect
                      x={x}
                      y={y}
                      width={barWidth}
                      height={height}
                      rx="5"
                      fill={color}
                      className="fx-bar"
                    >
                      <title>
                        {seriesList.length > 1
                          ? `${row.label} - ${seriesList[j].label}: ${value}${valueSuffix}`
                          : `${row.label}: ${value}${valueSuffix}`}
                      </title>
                    </rect>
                    {value > 0 && (
                      <text
                        x={x + barWidth / 2}
                        y={y - 5}
                        textAnchor="middle"
                        className="fx-chart-value"
                      >
                        {value}
                        {valueSuffix}
                      </text>
                    )}
                  </g>
                )
              })}
              <text
                x={groupX + groupWidth / 2}
                y={plot.y + plot.height + 22}
                textAnchor="middle"
                className="fx-chart-axis"
              >
                {row.label.length > 14 ? `${row.label.slice(0, 13)}…` : row.label}
                <title>{row.label}</title>
              </text>
            </g>
          )
        })}
      </svg>
      {seriesList.length > 1 && <Legend items={seriesList} />}
    </div>
  )
}

/**
 * TrendChart — line/area trend over ordered points (e.g. months).
 * data: [{ label, values: [n, n] }], series: [{ label, color }]
 * The first series gets a soft area fill.
 */
export function TrendChart({ data, series, title = 'Trend chart', emptyText }) {
  const rows = cleanData(data)
  const seriesList =
    series?.length > 0
      ? series.map((s, i) => ({ label: s.label, color: colorAt(i, s.color) }))
      : [{ label: title, color: PALETTE[0] }]
  const valuesOf = (row) => row.values || [row.value]
  const max = niceMax(Math.max(0, ...rows.flatMap(valuesOf)))
  if (rows.length === 0) return <EmptyChart title={title} emptyText={emptyText} />

  const plot = { x: 44, y: 18, width: 576, height: 210 }
  const stepX = rows.length > 1 ? plot.width / (rows.length - 1) : 0
  const point = (i, value) => [
    plot.x + i * stepX,
    plot.y + plot.height - (value / max) * plot.height,
  ]

  return (
    <div className="fx-chart">
      <svg viewBox="0 0 640 280" role="img" aria-label={title} className="fx-chart-svg">
        <title>{title}</title>
        <defs>
          <linearGradient id="fx-trend-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={seriesList[0].color} stopOpacity="0.32" />
            <stop offset="100%" stopColor={seriesList[0].color} stopOpacity="0.03" />
          </linearGradient>
        </defs>
        <Gridlines max={max} plot={plot} />
        {seriesList.map((s, j) => {
          const points = rows.map((row, i) => point(i, valuesOf(row)[j] || 0))
          const linePoints = points.map(([x, y]) => `${x},${y}`).join(' ')
          return (
            <g key={s.label}>
              {j === 0 && rows.length > 1 && (
                <polygon
                  points={`${plot.x},${plot.y + plot.height} ${linePoints} ${plot.x + plot.width},${plot.y + plot.height}`}
                  fill="url(#fx-trend-fill)"
                />
              )}
              <polyline
                points={linePoints}
                fill="none"
                stroke={s.color}
                strokeWidth="3"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {points.map(([x, y], i) => (
                <circle key={i} cx={x} cy={y} r="4.5" fill="#ffffff" stroke={s.color} strokeWidth="2.5" className="fx-trend-point">
                  <title>{`${rows[i].label} - ${s.label}: ${valuesOf(rows[i])[j] || 0}`}</title>
                </circle>
              ))}
            </g>
          )
        })}
        {rows.map((row, i) => {
          // Show at most ~7 x-axis labels so daily views (e.g. Last 30
          // Days) never overlap; every data point/dot stays plotted.
          const labelStep = Math.max(1, Math.ceil(rows.length / 7))
          const showLabel =
            i % labelStep === 0 ||
            (i === rows.length - 1 && i % labelStep >= Math.ceil(labelStep / 2))
          if (!showLabel) return null
          return (
            <text
              key={`${row.label}-${i}`}
              x={plot.x + i * stepX}
              y={plot.y + plot.height + 22}
              textAnchor={i === 0 ? 'start' : i === rows.length - 1 ? 'end' : 'middle'}
              className="fx-chart-axis"
            >
              {row.label}
            </text>
          )
        })}
      </svg>
      <Legend items={seriesList} />
    </div>
  )
}

/**
 * HorizontalBars — ranked bars for categories / performance.
 * data: [{ label, value, color?, detail? }]; max defaults to the largest
 * value (pass max=100 for percentages).
 */
export function HorizontalBars({
  data,
  title = 'Horizontal bar chart',
  emptyText,
  max: maxProp,
  valueSuffix = '',
}) {
  const rows = cleanData(data)
  const max = maxProp || Math.max(1, ...rows.map((r) => r.value))
  if (rows.length === 0 || rows.every((r) => r.value === 0)) {
    return <EmptyChart title={title} emptyText={emptyText} />
  }
  const rowHeight = 46
  const height = rows.length * rowHeight + 8

  return (
    <div className="fx-chart">
      <svg
        viewBox={`0 0 640 ${height}`}
        role="img"
        aria-label={title}
        className="fx-chart-svg"
      >
        <title>{title}</title>
        {rows.map((row, i) => {
          const y = i * rowHeight + 6
          const barWidth = Math.max((row.value / max) * 640, row.value > 0 ? 8 : 0)
          const color = colorAt(i, row.color)
          return (
            <g key={`${row.label}-${i}`}>
              <text x="0" y={y + 13} className="fx-hbar-label">
                {row.label.length > 44 ? `${row.label.slice(0, 43)}…` : row.label}
                <title>{row.label}</title>
              </text>
              <text x="640" y={y + 13} textAnchor="end" className="fx-hbar-value">
                {row.value}
                {valueSuffix}
                {row.detail ? `  ${row.detail}` : ''}
              </text>
              <rect x="0" y={y + 20} width="640" height="13" rx="6.5" className="fx-hbar-track" />
              <rect
                x="0"
                y={y + 20}
                width={barWidth}
                height="13"
                rx="6.5"
                fill={color}
                className="fx-bar"
              >
                <title>{`${row.label}: ${row.value}${valueSuffix}${row.detail ? ` (${row.detail})` : ''}`}</title>
              </rect>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
