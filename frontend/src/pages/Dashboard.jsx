import { useEffect, useRef, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, ArrowLeft, Clock3, Smartphone, Wallet, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api, errorMessage } from '../services/api'
import { dateTime, money } from '../utils/format'
import PageHeading from '../components/ui/PageHeading'
import Skeleton from '../components/ui/Skeleton'
import { EarningsChart, TypeChart } from './DashboardCharts'
import './Dashboard.css'

const services = {
  CASH_IN: { label: 'Cash In', Icon: ArrowDownLeft },
  CASH_OUT: { label: 'Cash Out', Icon: ArrowUpRight },
  LOAD: { label: 'Load', Icon: Smartphone },
}
const clock = new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', timeStyle: 'short' })

function dayOffset(date, days) {
  const value = new Date(date + 'T00:00:00Z')
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

function useDashboardRequest(path, query = '') {
  const [version, refresh] = useState(0)
  const [result, setResult] = useState({})
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    const params = new URLSearchParams(query)
    api.get(path, { params, signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) setResult({ path, query, version, data })
    }).catch(err => {
      if (!controller.signal.aborted) setResult({ path, query, version, error: errorMessage(err) })
    })
    return () => controller.abort()
  }, [path, query, version])
  const current = result.path === path && result.query === query && result.version === version
  return { ...(current ? result : {}), retry: () => refresh(n => n + 1) }
}

function State({ request, children }) {
  if (request.error) return <div role="alert" className="dash-state">{request.error} <button className="text-button" onClick={request.retry}>Retry</button></div>
  if (!request.data) return <div aria-label="Loading" aria-busy="true"><Skeleton className="sk-metric" /></div>
  return children(request.data)
}

function Metric({ label, value }) {
  return <div className="dash-metric"><span>{label}</span><strong>{value}</strong></div>
}

function RecordDetails({ item }) {
  const amount = BigInt(item.amountCentavos)
  const fee = BigInt(item.feeCentavos)
  const fields = [
    ['Transaction ID', item.id], ['Customer', item.customerName],
    ['Mobile number', item.customerPhoneNumber], ['Amount', money(amount)],
    ['Service fee', money(fee)], ['Fee mode', item.feeMode === 'ON_TOP' ? 'On top' : 'Deducted'],
    ['Total amount', money(item.feeMode === 'ON_TOP' ? amount + fee : amount)],
    ['Earnings', money(item.status === 'COMPLETED' ? fee : 0n)],
    ['Date and time', dateTime(item.createdAt)], ['Processed by', item.createdBy],
    ['Notes', item.notes], ['Voided at', item.voidedAt && dateTime(item.voidedAt)], ['Void reason', item.voidReason],
  ]
  return <><div className="dash-record-summary"><strong>{money(amount)}</strong><p>{services[item.type].label} · {item.status === 'COMPLETED' ? 'Completed' : 'Voided'}</p></div>
    <dl className="dash-fields">{fields.filter(([, value]) => value != null && value !== '').map(([label, value]) =>
      <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></>
}

function HistoryList({ items, drawer, onSelect }) {
  if (!items.length) return <p className="dash-state">No transactions today.</p>
  if (drawer) return <ul className="dash-list">{items.map(item => {
    const { Icon, label } = services[item.type]
    return <li key={item.id}><button data-record={item.id} onClick={() => onSelect(item)}>
      <Icon size={17}/><span>{label}<small>{item.referenceCode}</small><small>{clock.format(new Date(item.createdAt))}</small></span>
      <span>{money(item.amountCentavos)}</span></button></li>
  })}</ul>
  return <div className="dash-scroll"><table><thead><tr>{['Reference', 'Type', 'Amount', 'Time'].map(title => <th key={title}>{title}</th>)}</tr></thead><tbody>{items.slice(0, 7).map(item =>
    <tr key={item.id} onClick={event => {
      if (!event.target.closest('button, a, input, select, textarea')) event.currentTarget.querySelector('button').click()
    }}>
      <td><button className="dash-row-action" aria-label={'View transaction ' + (item.referenceCode || item.id)} onClick={event => onSelect(item, event.currentTarget)}>{item.referenceCode || item.id}</button></td>
      <td>{services[item.type].label}{item.status === 'VOIDED' && <small>Voided</small>}</td>
      <td>{money(item.amountCentavos)}</td><td>{clock.format(new Date(item.createdAt))}</td>
    </tr>
  )}</tbody></table></div>
}

function Drawer({ onClose, range, first, summary, initialRecord }) {
  const [record, setRecord] = useState(initialRecord)
  const heading = useRef(null)
  const lastRecord = useRef(null)
  useEffect(() => {
    if (record) {
      heading.current?.focus()
      lastRecord.current = record.id
    } else if (lastRecord.current != null) {
      dialog.current?.querySelector('[data-record="' + lastRecord.current + '"]')?.focus()
    }
  }, [record])
  const dialog = useRef(null)
  const closeTimer = useRef(null)
  const [closing, setClosing] = useState(false)
  function dismiss() {
    if (closeTimer.current !== null) return
    setClosing(true)
    const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220
    closeTimer.current = window.setTimeout(onClose, duration)
  }
  const [page, setPage] = useState(0)
  const next = useDashboardRequest(page && range ? '/transactions' : null, range + '&page=' + page)
  const request = page ? next : first
  useEffect(() => {
    const element = dialog.current
    element.showModal()
    const scroll = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { clearTimeout(closeTimer.current); element.close(); document.body.style.overflow = scroll }
  }, [])
  return <dialog ref={dialog} className="dash-drawer" data-closing={closing} aria-labelledby="history-title" onCancel={e => { e.preventDefault(); dismiss() }} onClick={e => {
    if (e.target === dialog.current && e.clientX < dialog.current.getBoundingClientRect().left) dismiss()
  }}>
    <header>{record && !initialRecord && <button className="icon-button" aria-label="Back to history" onClick={() => setRecord(null)}><ArrowLeft size={18}/></button>}
      <div><h2 id="history-title" tabIndex={-1} ref={heading}>{record ? 'Transaction Details' : "Today's Transaction History"}</h2>
      <p>{record ? record.referenceCode : 'All transactions made today'}</p></div>
      <button className="icon-button" aria-label="Close drawer" onClick={dismiss}><X size={19}/></button></header>
    <div className="dash-drawer-body" key={record?.id ?? 'list'}>{record ? <RecordDetails item={record}/> :
      <State request={summary.error ? summary : request}>{data => <HistoryList items={data.content} drawer onSelect={setRecord}/>}</State>}</div>
    {!record && <footer>{(page > 0 || request.data?.totalPages > 1) && <nav aria-label="History pages"><button className="button button-secondary" disabled={!page} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page + 1}</span><button className="button button-secondary" disabled={!request.data || page + 1 >= request.data.totalPages} onClick={() => setPage(page + 1)}>Next</button></nav>}<Link className="button button-primary" to="/transactions">View All Transactions</Link></footer>}
  </dialog>
}

export default function DashboardPage() {
  const opener = useRef(null)
  const [drawer, setDrawer] = useState(null)
  function openDrawer(record, trigger) {
    opener.current = trigger
    setDrawer({ record })
  }
  const summary = useDashboardRequest('/reports/today')
  const date = summary.data?.businessDate
  const range = date ? new URLSearchParams({ from: date + 'T00:00:00+08:00', to: dayOffset(date, 1) + 'T00:00:00+08:00', size: 20 }).toString() : ''
  const history = useDashboardRequest(date ? '/transactions' : null, range)
  const week = useDashboardRequest(date ? '/reports/earnings' : null, date ? 'from=' + dayOffset(date, -6) + '&to=' + date : '')
  return <div className="ledger-dashboard">
    <PageHeading title="Dashboard" action={<button className="button dash-history-button" aria-haspopup="dialog" onClick={event => openDrawer(null, event.currentTarget)}><Clock3 size={17}/>History</button>}/>
    <section className="dash-summary" aria-label="Financial summary">
      <div className="dash-card dash-total"><span className="dash-icon"><Wallet size={22}/></span><span>Total Balance</span><State request={summary}>{s => <strong>{money(BigInt(s.cashCentavos) + BigInt(s.gcashCentavos))}</strong>}</State><small>Combined available balance</small></div>
      <div className="dash-card"><State request={summary}>{s => <><Metric label="Total Transactions" value={s.transactionCountToday}/><Metric label="Today's Earnings" value={money(s.earningsTodayCentavos)}/></>}</State></div>
      <div className="dash-card"><State request={summary}>{s => <><Metric label="Cash Balance" value={money(s.cashCentavos)}/><Metric label="GCash Balance" value={money(s.gcashCentavos)}/></>}</State></div>
    </section>
    <div className="dash-columns"><section className="dash-card"><header><div><h2>Total Earnings (Last 7 Days)</h2><p>Daily earnings from all transactions</p></div>{week.data && <b>{money(week.data.periods.reduce((sum, row) => sum + BigInt(row.earningsCentavos), 0n))}</b>}</header><State request={summary.error ? summary : week}>{data => <EarningsChart periods={data.periods}/>}</State></section>
    <section className="dash-card"><header><div><h2>Transactions by Type (Today)</h2><p>Number of transactions per type</p></div></header><State request={summary}>{s => <TypeChart rows={s.earningsByType.map(row => ({ name: services[row.type].label, count: row.transactionCount }))}/>}</State></section>
    <section className="dash-card"><header><div><h2>Today's Transaction History</h2><p>Transactions made today</p></div></header><State request={summary.error ? summary : history}>{data => <HistoryList items={data.content} onSelect={openDrawer}/>}</State></section></div>
    <nav className="dash-actions" aria-label="New transaction">{Object.entries(services).map(([type, { label, Icon }]) => <Link key={type} className="button button-secondary" to={'/transactions/new?type=' + type}><Icon size={16}/>{type === 'LOAD' ? 'Sell Load' : label}</Link>)}</nav>
    {drawer && <Drawer initialRecord={drawer.record} onClose={() => { setDrawer(null); requestAnimationFrame(() => opener.current?.focus()) }} range={range} first={history} summary={summary}/>}
  </div>
}
