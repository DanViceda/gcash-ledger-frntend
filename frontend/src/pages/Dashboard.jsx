import { useEffect, useRef, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, Eye, Layers, TrendingUp, Smartphone, Wallet, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api, errorMessage } from '../services/api'
import { dateTime, money } from '../utils/format'
import Skeleton from '../components/ui/Skeleton'
import { EarningsChart, TypeChart } from './DashboardCharts'
import './Dashboard.css'

const services = {
  CASH_IN: { label: 'Cash In', Icon: ArrowDownLeft },
  CASH_OUT: { label: 'Cash Out', Icon: ArrowUpRight },
  LOAD: { label: 'Load', Icon: Smartphone },
}
const calendar = new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium' })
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

function Metric({ icon: Icon, label, value, note, tone }) {
  return <div className={'dash-metric ' + tone}>
    <i><Icon size={21}/></i><span>{label}</span><strong>{value}</strong>{note && <small>{note}</small>}
  </div>
}

function RecordDetails({ item }) {
  const amount = BigInt(item.amountCentavos)
  const fee = BigInt(item.feeCentavos)
  const fields = [
    ['Transaction ID', item.id], ['Customer', item.customerName],
    ['Mobile number', item.customerPhoneNumber || 'Not recorded'], ['Amount', money(amount)],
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

function HistoryList({ items, onSelect }) {
  if (!items.length) return <p className="dash-state">No transactions today.</p>
  return <div className="dash-scroll"><table aria-label="Today's transaction history">
    <thead><tr>{['Reference No.', 'Date & Time', 'Amount', 'Type', 'Mobile number', 'Action'].map(label =>
      <th key={label} scope="col">{label}</th>)}</tr></thead>
    <tbody>{items.slice(0, 7).map(item => {
      const reference = item.referenceCode || ('Transaction ID: ' + item.id)
      const timestamp = new Date(item.createdAt)
      const { Icon, label } = services[item.type]
      return <tr key={item.id} onClick={event => {
        if (!event.target.closest('button')) onSelect(item, event.currentTarget.querySelector('button'))
      }}>
        <td className="dash-reference">{reference}</td>
        <td><time dateTime={item.createdAt}>{calendar.format(timestamp)}<small>{clock.format(timestamp)}</small></time></td>
        <td className="dash-amount">{money(item.amountCentavos)}</td>
        <td><span className={'dash-service ' + item.type}><Icon size={14}/>{label}</span>{item.status === 'VOIDED' && <small>Voided</small>}</td>
        <td>{item.customerPhoneNumber || 'Not recorded'}</td>
        <td><button className="dash-row-action" aria-label={'View ' + reference} aria-haspopup="dialog"
          onClick={event => onSelect(item, event.currentTarget)}><Eye size={14}/>View</button></td>
      </tr>
    })}</tbody>
  </table></div>
}

function Drawer({ onClose, record }) {
  const heading = useRef(null)
  const dialog = useRef(null)
  const closeTimer = useRef(null)
  const [closing, setClosing] = useState(false)
  function dismiss() {
    if (closeTimer.current !== null) return
    setClosing(true)
    const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220
    closeTimer.current = window.setTimeout(onClose, duration)
  }
  useEffect(() => {
    const element = dialog.current
    element.showModal()
    heading.current?.focus()
    const scroll = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { clearTimeout(closeTimer.current); element.close(); document.body.style.overflow = scroll }
  }, [])
  return <dialog ref={dialog} className="dash-drawer" data-closing={closing} aria-labelledby="history-title" onCancel={e => { e.preventDefault(); dismiss() }} onClick={e => {
    if (e.target === dialog.current && e.clientX < dialog.current.getBoundingClientRect().left) dismiss()
  }}>
    <header><div><h2 id="history-title" ref={heading} tabIndex={-1}>Transaction Details</h2><p>{record.referenceCode}</p></div>
      <button className="icon-button" aria-label="Close drawer" onClick={dismiss}><X size={19}/></button></header>
    <div className="dash-drawer-body"><RecordDetails item={record}/></div>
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
    <header className="dash-heading"><h1>Dashboard</h1>
      <nav className="dash-actions" aria-label="New transaction">{Object.entries(services).map(([type, { label, Icon }]) =>
        <Link key={type} className={'button ' + type} to={'/transactions/new?type=' + type}><Icon size={18}/>{type === 'LOAD' ? 'Sell Load' : label}</Link>)}</nav>
    </header>
    <div className="dash-columns">
      <section className="dash-card"><header><h2>Total Earnings (Last 7 Days)</h2>
        {week.data && <div className="dash-week"><small>Weekly Total</small><strong>{money(week.data.periods.reduce((sum, row) => sum + BigInt(row.earningsCentavos), 0n))}</strong></div>}
      </header><State request={summary.error ? summary : week}>{data => <EarningsChart periods={data.periods}/>}</State></section>
      <section className="dash-summary" aria-label="Financial summary"><State request={summary}>{s => <>
        <Metric icon={Wallet} label="Total Balance" value={money(BigInt(s.cashCentavos) + BigInt(s.gcashCentavos))} note="Combined available balance." tone="balance"/>
        <Metric icon={Layers} label="Total Transactions" value={s.transactionCountToday} tone="count"/>
        <Metric icon={TrendingUp} label="Today's Earnings" value={money(s.earningsTodayCentavos)} tone="earnings"/>
        <dl className="dash-split">
          <div><dt>Cash Balance</dt><dd>{money(s.cashCentavos)}</dd></div>
          <div><dt>GCash Balance</dt><dd>{money(s.gcashCentavos)}</dd></div>
        </dl>
      </>}</State></section>
      <section className="dash-card"><header><h2>Today's Transaction History</h2><Link to="/transactions">View all transactions &rarr;</Link></header>
        <State request={summary.error ? summary : history}>{data => <HistoryList items={data.content} onSelect={openDrawer}/>}</State></section>
      <section className="dash-card dash-types"><header><h2>Transactions by Type (Today)</h2></header>
        <State request={summary}>{s => <TypeChart rows={Object.entries(services).map(([type, { label }]) => ({
          type, name: label, count: s.earningsByType.find(row => row.type === type)?.transactionCount,
        }))}/>}</State></section>
    </div>
    {drawer && <Drawer record={drawer.record} onClose={() => { setDrawer(null); requestAnimationFrame(() => opener.current?.focus()) }}/>}
  </div>
}
