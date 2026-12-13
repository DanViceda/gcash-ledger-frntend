import { localDate } from './format.js'

const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000

export function offsetBusinessDate(date, offsetDays) {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + offsetDays)
  return value.toISOString().slice(0, 10)
}

export function manilaDayRange(date) {
  const nextDate = offsetBusinessDate(date, 1)
  return {
    from: new Date(`${date}T00:00:00+08:00`).toISOString(),
    to: new Date(`${nextDate}T00:00:00+08:00`).toISOString(),
  }
}

export function nextManilaMidnight(now = new Date()) {
  const [year, month, day] = localDate(now).split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + 1) - MANILA_OFFSET_MS)
}

export function millisecondsUntilManilaMidnight(now = new Date()) {
  return Math.max(0, nextManilaMidnight(now).getTime() - now.getTime()) + 1000
}

export function businessDateChanged(previous, current) {
  return Boolean(previous && current && previous !== current)
}
