import { useCallback, useMemo, useState } from 'react'
import { Printer } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { localDate, money } from '../utils/format'
import EmptyState from '../components/ui/EmptyState'
import PageHeading from '../components/ui/PageHeading'
import Pagination from '../components/ui/Pagination'
import Skeleton from '../components/ui/Skeleton'
import TransactionTable from '../components/transactions/TransactionTable'
import TransactionDetails from '../components/transactions/TransactionDetails'
import PrintPreview, { DailyTable, ReportDialog } from '../components/reports/PrintPreview'
import { dayLabel, mismatch, offsetDay, services, summarize, transactionsQuery, types, useReport } from '../components/reports/reportData'
import './Reports.css'

function EarningsChart({ today }) {
  const [from, setFrom] = useState(today.slice(0, 7) + '-01')
  const [to, setTo] = useState(today)
  const [groupBy, setGroupBy] = useState('day')
  const [attempt, retry] = useState(0)
  const valid = from && to && from <= to
  const { data, error } = useReport(valid ? '/reports/earnings' : null, new URLSearchParams({ from, to, groupBy }).toString(), attempt)
  const rows = data?.periods.map(row => {
    const fullDate = row.periodStart + ({ day: '', month: '-01', year: '-01-01' }[groupBy])
    const options = { day: { month: 'short', day: 'numeric' }, month: { month: 'short', year: 'numeric' }, year: { year: 'numeric' } }
    return { ...row, pesos: Number(row.earningsCentavos) / 100, label: new Intl.DateTimeFormat('en-PH', { ...options[groupBy], timeZone: 'UTC' }).format(new Date(fullDate)) }
  })
  return <section className="report-card"><h2>Fee earnings</h2><p>Voided transactions are excluded.</p>
    <div className="report-filters"><label>Group by<select value={groupBy} onChange={e => setGroupBy(e.target.value)}>{['day','month','year'].map(g => <option key={g} value={g}>{g[0].toUpperCase()+g.slice(1)}</option>)}</select></label>
    <label>From<input type="date" value={from} max={to} onChange={e => setFrom(e.target.value)}/></label><label>To<input type="date" value={to} min={from} onChange={e => setTo(e.target.value)}/></label></div>
    {!valid ? <p role="alert">Select a valid date range.</p> : error ? <p role="alert">{error} <button className="text-button" onClick={() => retry(n => n+1)}>Retry</button></p> :
    !rows ? <Skeleton className="report-plot"/> : !rows.length ? <EmptyState title="No earnings in this period"/> :
    <div className="report-plot"><ResponsiveContainer width="100%" height="100%"><AreaChart data={rows} margin={{ top: 12, right: 16, bottom: 0, left: 0 }}>
      <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4"/><XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12}/>
      <YAxis tickFormatter={n => '₱'+n.toLocaleString('en-PH')} tickLine={false} axisLine={false} width={68} fontSize={12}/>
      <Tooltip formatter={(_, __, item) => [money(item.payload.earningsCentavos), 'Fee earnings']}/>
      <Area type="monotone" dataKey="pesos" stroke="var(--accent)" strokeWidth={2} fill="var(--accent)" fillOpacity={0.07} isAnimationActive={false}/>
    </AreaChart></ResponsiveContainer></div>}</section>
}

export default function ReportsPage() {
  const today = localDate()
  const [attempt, retry] = useState(0)
  const summary = useReport('/reports/today', '', attempt)
  const end = summary.data?.businessDate || today
  const start = offsetDay(end, -6)
  const weekly = useReport('/reports/earnings', new URLSearchParams({ from: start, to: end, groupBy: 'day' }).toString(), attempt)
  const { week, error: invalid } = useMemo(() => {
    if (!weekly.data) return {}
    try { return { week: summarize(weekly.data.periods, end) } } catch (err) { return { error: err.message } }
  }, [weekly.data, end])
  const [selected, select] = useState(null)
  const [page, setPage] = useState(0)
  const [item, setItem] = useState(null)
  const [printing, setPrinting] = useState(false)
  const [issues, setIssues] = useState({})
  const noteMismatch = useCallback(date => setIssues(prev => ({ ...prev, [date]: true })), [])
  const day = week?.days.find(row => row.date === selected)
  const daily = useReport(day ? '/transactions' : null, day ? transactionsQuery(day.date, page, 20) : '', attempt)
  const current = summary.data
  const conflicts = { ...issues }
  if (week && current && (week.days[0].count !== current.transactionCountToday || week.days[0].fees !== BigInt(current.earningsTodayCentavos))) conflicts[end] = true
  const batch = daily.data
  const badBatch = day && batch && (batch.totalElements !== day.count || batch.content.some(row => row.status !== 'COMPLETED' || localDate(new Date(row.createdAt)) !== day.date))
  if (badBatch) conflicts[selected] = true
  const conflict = Object.values(conflicts).some(Boolean)
  function refresh() { setIssues({}); retry(n => n + 1) }
  function closeDay() {
    if (badBatch) setIssues(previous => ({ ...previous, [selected]: true }))
    select(null); setItem(null)
  }
  const error = summary.error || weekly.error || invalid || (conflict && mismatch)
  return <div className="reports-page"><header><PageHeading title="Reports"/><p>Analyze your transaction performance and service earnings.</p></header>
    {error && <p role="alert">{error} <button className="text-button" onClick={refresh}>Retry</button></p>}
    <div className="report-cards">{[['Today’s earnings', current && money(current.earningsTodayCentavos), current && dayLabel(current.businessDate)],
      ['Completed transactions', current?.transactionCountToday, current && money(current.transactionVolumeTodayCentavos)+' total amount']].map(([label,value,detail]) =>
      <section className="report-card report-metric" key={label}><span>{label}</span>{current ? <><strong>{value}</strong><small>{detail}</small></> : summary.error ? <p>Unavailable</p> : <Skeleton className="sk-metric"/>}</section>)}</div>
    <div className="report-middle"><EarningsChart today={today}/><section className="report-card"><h2>Weekly summary</h2><p>{dayLabel(start)} – {dayLabel(end)}</p>
      {week ? <dl className="report-stats"><dt>Completed transactions</dt><dd>{week.total.count}</dd><dt>Total fee earnings</dt><dd>{money(week.total.fees)}</dd></dl> : weekly.error || invalid ? <p>Unavailable</p> : <Skeleton className="sk-metric"/>}</section></div>
    <section className="report-card"><header><h2>Daily transactions summary</h2><button className="button button-secondary" disabled={!week} onClick={() => setPrinting(true)}><Printer size={16}/>Print report</button></header>
      {week ? <div className="report-scroll"><DailyTable week={week} onSelect={d => { setPage(0); select(d.date) }}/></div> : weekly.error || invalid ? <p>Unavailable</p> : <Skeleton className="sk-metric"/>}</section>
    {printing && week ? <PrintPreview week={week} initialDate={selected} conflict={conflicts} todaySummary={current} onMismatch={noteMismatch} onClose={() => setPrinting(false)}/> :
      item ? <TransactionDetails item={item} readOnly onBack={() => setItem(null)} onClose={closeDay}/> :
      day && <ReportDialog drawer title={'Transactions · '+dayLabel(day.date)} onClose={closeDay}><div className="report-drawer-body">
        <p>{day.count} completed transactions · {money(day.fees)} fee earnings</p>
        <p>{types.map(type => services[type]+' '+day.counts[type]).join(' · ')}</p>
        {current && day.date === end && <p>Total amount {money(current.transactionVolumeTodayCentavos)}</p>}
        <button className="button button-secondary" onClick={() => setPrinting(true)}><Printer size={16}/>Print daily report</button>
        {(conflicts[selected] || daily.error) && <p role="alert">{daily.error || mismatch} <button className="text-button" onClick={refresh}>Retry</button></p>}
        {batch ? <>{batch.content.length ? <TransactionTable listing items={batch.content} onSelect={setItem}/> : <EmptyState title="No completed transactions"/>}
          <Pagination page={page} totalPages={batch.totalPages} totalElements={batch.totalElements} onChange={setPage}/></> : !daily.error && <Skeleton className="sk-metric"/>}
      </div></ReportDialog>}
  </div>
}
