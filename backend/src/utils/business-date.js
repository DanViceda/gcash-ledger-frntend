const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000

function parseDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) throw new TypeError('Business date must use YYYY-MM-DD format.')
  const [year, month, day] = date.split('-').map(Number)
  const check = new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10)
  if (check !== date) throw new TypeError('Business date must be a valid calendar date.')
  return { year, month, day }
}

export function manilaBusinessDayBounds(date) {
  const { year, month, day } = parseDate(date)
  const start = new Date(Date.UTC(year, month - 1, day) - MANILA_OFFSET_MS)
  return { start, end: new Date(start.getTime() + 24 * 60 * 60 * 1000) }
}
