import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, ChevronRight, Eye, Layers, TrendingUp, Smartphone, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api, errorMessage } from '../services/api'
import { money } from '../utils/format'
import { manilaDayRange, offsetBusinessDate } from '../utils/businessDate'
import { useBusinessDateRefresh } from '../hooks/useBusinessDateRefresh'
import Skeleton from '../components/ui/Skeleton'
import TransactionDetails from '../components/transactions/TransactionDetails'
import { EarningsChart, TypeChart } from './DashboardCharts'
import './Dashboard.css'

const services = {
  CASH_IN: { label: 'Cash In', Icon: ArrowDownLeft },
  CASH_OUT: { label: 'Cash Out', Icon: ArrowUpRight },
  LOAD: { label: 'Load', Icon: Smartphone },
}
const calendar = new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium' })
const clock = new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', timeStyle: 'short' })

function useDashboardRequest(path, query = '', refreshKey = 0) {
  const [version, refresh] = useState(0)
  const [result, setResult] = useState({})
  const requestSequence = useRef(0)
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    const sequence = ++requestSequence.current
    const params = new URLSearchParams(query)
    api.get(path, { params, signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted && requestSequence.current === sequence) setResult({ path, query, version, refreshKey, data })
    }).catch(err => {
      if (!controller.signal.aborted && requestSequence.current === sequence) setResult(previous => ({
        path, query, version, refreshKey,
        ...(previous.path === path && previous.query === query && previous.data ? { data: previous.data } : {}),
        error: errorMessage(err),
      }))
    })
    return () => controller.abort()
  }, [path, query, version, refreshKey])
  const sameRequest = result.path === path && result.query === query
  const retry = useCallback(() => refresh(n => n + 1), [])
  const currentError = sameRequest && result.version === version && result.refreshKey === refreshKey ? result.error : undefined
  return { ...(sameRequest ? result : {}), error: currentError, isRefreshing: sameRequest && (result.version !== version || result.refreshKey !== refreshKey), retry }
}

function State({ request, children }) {
  if (!request.data && request.error) return <div role="alert" className="dash-state">{request.error} <button className="text-button" onClick={request.retry}>Retry</button></div>
  if (!request.data) return <div aria-label="Loading" aria-busy="true"><Skeleton className="sk-metric" /></div>
  return <>{children(request.data)}{request.error && <p className="dash-refresh-note" role="status">Refresh failed. Showing the last loaded data.</p>}</>
}

function Metric({ icon: Icon, label, value, tone }) {
  return <div className={'dash-metric ' + tone}>
    <i><Icon size={18}/></i><span>{label}</span><strong>{value}</strong>
  </div>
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
          onClick={event => onSelect(item, event.currentTarget)}><Eye size={14}/><span>View</span><ChevronRight size={13} aria-hidden="true"/></button></td>
      </tr>
    })}</tbody>
  </table></div>
}

export default function DashboardPage() {
  const [drawer, setDrawer] = useState(null)
  const [refreshKey, triggerRefresh] = useState(0)
  const date = useBusinessDateRefresh(() => triggerRefresh(value => value + 1))
  const summary = useDashboardRequest('/reports/today', '', refreshKey)
  const summaryMatchesDate = summary.data?.businessDate === date
  const summaryView = summaryMatchesDate ? summary : { ...summary, data: null }
  const { from, to } = manilaDayRange(date)
  const range = new URLSearchParams({ from, to, size: 20 }).toString()
  const history = useDashboardRequest('/transactions', range, refreshKey)
  const week = useDashboardRequest('/reports/earnings', new URLSearchParams({ from: offsetBusinessDate(date, -6), to: date, groupBy: 'day' }).toString(), refreshKey)
  const refreshDashboard = useCallback(() => triggerRefresh(value => value + 1), [])
  function openDrawer(record, trigger) {
    setDrawer({ record, trigger })
  }
  return <div className="ledger-dashboard">
    <header className="dash-heading"><h1>Dashboard</h1>
      <nav className="dash-actions" aria-label="New transaction">{Object.entries(services).map(([type, { label, Icon }]) =>
        <Link key={type} className={'button ' + type} to={'/transactions/new?type=' + type}><Icon size={18}/>{type === 'LOAD' ? 'Sell Load' : label}</Link>)}</nav>
    </header>
    <div className="dash-columns">
      <div className="dash-upper">
        <section className="dash-card dash-earnings"><header><h2>Total Earnings (Last 7 Days)</h2>
          {week.data && <div className="dash-week"><small>Weekly Total</small><strong>{money(week.data.periods.reduce((sum, row) => sum + BigInt(row.earningsCentavos), 0n))}</strong></div>}
        </header><State request={week}>{data => <EarningsChart periods={data.periods}/>}</State></section>
        <section className="dash-summary" aria-label="Financial summary"><State request={summaryView}>{s => <>
          <Metric icon={Wallet} label="Total Balance" value={money(BigInt(s.cashCentavos) + BigInt(s.gcashCentavos))} tone="balance"/>
          <Metric icon={Layers} label="Total Transactions" value={s.transactionCountToday} tone="count"/>
          <Metric icon={TrendingUp} label="Today's Earnings" value={money(s.earningsTodayCentavos)} tone="earnings"/>
          <dl className="dash-split">
            <div><dt>Cash Balance</dt><dd>{money(s.cashCentavos)}</dd></div>
            <div><dt>GCash Balance</dt><dd>{money(s.gcashCentavos)}</dd></div>
          </dl>
        </>}</State></section>
      </div>
      <div className="dash-lower">
        <section className="dash-card"><header><h2>Today's Transaction History</h2><Link to="/transactions">View all transactions &rarr;</Link></header>
          <State request={history}>{data => <HistoryList items={data.content} onSelect={openDrawer}/>}</State></section>
        <section className="dash-card dash-types"><header><h2>Transactions by Type (Today)</h2></header>
          <State request={summaryView}>{s => <TypeChart rows={Object.entries(services).map(([type, { label }]) => ({
            type, name: label, count: s.earningsByType.find(row => row.type === type)?.transactionCount,
          }))}/>}</State></section>
      </div>
    </div>
    {!summaryMatchesDate && <div className="dash-rollover-notice" role={summary.error ? 'alert' : 'status'}>
      {summary.error ? `Could not load dashboard figures for ${date}. Previous-day figures are hidden.` : `Updating dashboard figures for ${date}…`}
      {summary.error && <button className="text-button" onClick={refreshDashboard}>Retry</button>}
    </div>}
    {drawer && <TransactionDetails item={drawer.record} readOnly variant="receipt" returnFocusTo={drawer.trigger} onClose={() => setDrawer(null)} />}
  </div>
}
