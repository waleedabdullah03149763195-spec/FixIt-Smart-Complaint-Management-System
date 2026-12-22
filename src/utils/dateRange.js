// Date-range filtering for admin analytics. A complaint belongs to a range
// when its created date (c.date) falls inside it. Ranges:
//   Today             -> today (local calendar day)
//   This Week         -> last 7 days including today
//   This Month        -> current calendar month
//   Last 30 Days      -> last 30 days including today
//   All Academic Year -> everything
// AdminReports uses 30d / 90d / 6m / year with the same idea.
export function rangeStart(range, now = new Date()) {
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  switch (range) {
    case 'Today':
      return start
    case 'This Week':
      start.setDate(start.getDate() - 6)
      return start
    case 'This Month':
      return new Date(now.getFullYear(), now.getMonth(), 1)
    case 'Last 30 Days':
    case '30d':
      start.setDate(start.getDate() - 29)
      return start
    case '90d':
      start.setDate(start.getDate() - 89)
      return start
    case '6m':
      return new Date(now.getFullYear(), now.getMonth() - 5, 1)
    case 'year':
      return new Date(now.getFullYear(), 0, 1)
    default:
      return null // All Academic Year / unknown = no lower bound
  }
}

export function inRange(complaint, range, now = new Date()) {
  const start = rangeStart(range, now)
  if (!start) return true
  const created = complaint?.date ? new Date(complaint.date) : null
  if (!created || Number.isNaN(created.getTime())) return false
  return created >= start && created <= now
}

export function filterByRange(complaints, range, now = new Date()) {
  return (complaints || []).filter((c) => inRange(c, range, now))
}

// Trend buckets for the dashboard chart. logged = created in bucket,
// resolved = status Resolved and updated in bucket.
export function trendBuckets(complaints, range, now = new Date()) {
  const buckets = []
  const day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
  if (range === 'Today') {
    for (let h = 0; h < 24; h += 2) {
      const from = new Date(day(now)); from.setHours(h)
      const to = new Date(day(now)); to.setHours(h + 2)
      buckets.push({ label: `${h}:00`, from, to, logged: 0, resolved: 0 })
    }
  } else if (range === 'All Academic Year') {
    for (let i = 11; i >= 0; i -= 1) {
      const from = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const to = new Date(now.getFullYear(), now.getMonth() - i + 1, 1)
      buckets.push({ label: from.toLocaleDateString('en-US', { month: 'short' }), from, to, logged: 0, resolved: 0 })
    }
  } else {
    const start = rangeStart(range, now)
    for (let d = new Date(start); d <= day(now); d.setDate(d.getDate() + 1)) {
      const from = new Date(d)
      const to = new Date(d); to.setDate(to.getDate() + 1)
      buckets.push({
        label: from.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        from, to, logged: 0, resolved: 0,
      })
    }
  }
  for (const c of complaints || []) {
    const created = c.date ? new Date(c.date) : null
    if (created && !Number.isNaN(created.getTime())) {
      const b = buckets.find((x) => created >= x.from && created < x.to)
      if (b) b.logged += 1
    }
    if (c.status === 'Resolved') {
      const updated = c.updatedAt ? new Date(c.updatedAt) : null
      if (updated && !Number.isNaN(updated.getTime())) {
        const b = buckets.find((x) => updated >= x.from && updated < x.to)
        if (b) b.resolved += 1
      }
    }
  }
  return buckets
}
