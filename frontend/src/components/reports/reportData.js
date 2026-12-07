import { useEffect, useState } from 'react'
import { api, errorMessage } from '../../services/api'
import { localDate } from '../../utils/format'

export const services = { CASH_IN: 'Cash In', CASH_OUT: 'Cash Out', LOAD: 'Load' }
export const types = Object.keys(services)
export const mismatch = 'The records and report totals disagree. Refresh reports before printing.'

export function offsetDay(day, offset) {
  const date = new Date(day + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

export function dayLabel(day) {
  return new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(day))
}

export function transactionsQuery(day, page, size) {
  return new URLSearchParams({ from: day + 'T00:00:00+08:00', to: offsetDay(day, 1) + 'T00:00:00+08:00', page, size, status: 'COMPLETED' }).toString()
}

export function useReport(path, query = '', attempt = 0) {
  const [result, setResult] = useState({})
  const key = JSON.stringify([path, query, attempt])
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    api.get(path, { params: new URLSearchParams(query), signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) setResult({ key, data })
    }).catch(err => {
      if (!controller.signal.aborted) setResult({ key, error: errorMessage(err) })
    })
    return () => controller.abort()
  }, [path, query, key])
  return result.key === key ? result : {}
}

export function summarize(periods, end) {
  const days = []
  const total = { counts: { CASH_IN: 0, CASH_OUT: 0, LOAD: 0 }, count: 0, fees: 0n }
  for (let i = 0; i < 7; i++) {
    const date = offsetDay(end, -i)
    const period = periods.find(row => row.periodStart === date)
    if (!period) throw new Error('The weekly report is incomplete.')
    const counts = {}, feesByType = {}
    for (const type of types) {
      const row = period.byType.find(entry => entry.type === type)
      if (!row || !Number.isSafeInteger(row.transactionCount) || row.earningsCentavos == null) throw new Error('Missing service totals.')
      counts[type] = row.transactionCount
      feesByType[type] = BigInt(row.earningsCentavos)
      total.counts[type] += counts[type]
    }
    const count = types.reduce((sum, type) => sum + counts[type], 0)
    const fees = BigInt(period.earningsCentavos)
    if (count !== period.transactionCount || fees !== types.reduce((sum, type) => sum + feesByType[type], 0n)) throw new Error(mismatch)
    total.count += count
    total.fees += fees
    days.push({ date, counts, feesByType, count, fees })
  }
  return { days, total }
}

export async function prepareDay(day, signal) {
  const records = [], ids = new Set()
  const volume = { CASH_IN: 0n, CASH_OUT: 0n, LOAD: 0n }
  const fees = { CASH_IN: 0n, CASH_OUT: 0n, LOAD: 0n }
  const counts = { CASH_IN: 0, CASH_OUT: 0, LOAD: 0 }
  const pages = Math.ceil(day.count / 100)
  for (let page = 0; page < Math.max(1, pages); page++) {
    const { data } = await api.get('/transactions', { params: new URLSearchParams(transactionsQuery(day.date, page, 100)), signal })
    if (data.totalElements !== day.count || data.totalPages !== pages) throw new Error(mismatch)
    for (const row of data.content) {
      if (row.id == null || ids.has(row.id) || row.status !== 'COMPLETED' || localDate(new Date(row.createdAt)) !== day.date ||
          !types.includes(row.type) || row.amountCentavos == null || row.feeCentavos == null) throw new Error(mismatch)
      ids.add(row.id)
      records.push(row)
      counts[row.type]++
      volume[row.type] += BigInt(row.amountCentavos)
      fees[row.type] += BigInt(row.feeCentavos)
    }
  }
  if (types.some(type => counts[type] !== day.counts[type] || fees[type] !== day.feesByType[type])) throw new Error(mismatch)
  return { records, volume, totalVolume: types.reduce((sum, type) => sum + volume[type], 0n) }
}
