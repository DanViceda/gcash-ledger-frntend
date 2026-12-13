//Transactions.jsx
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, Layers, Search, Smartphone, TrendingUp, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api, errorMessage } from '../services/api'
import { money } from '../utils/format'
import { useBusinessDateRefresh } from '../hooks/useBusinessDateRefresh'
import EmptyState from '../components/ui/EmptyState'
import PageHeading from '../components/ui/PageHeading'
import Pagination from '../components/ui/Pagination'
import Skeleton from '../components/ui/Skeleton'
import TransactionDetails from '../components/transactions/TransactionDetails'
import TransactionTable from '../components/transactions/TransactionTable'
import './Transactions.css'

const quickActions = [
  ['CASH_IN', 'Cash In', ArrowDownLeft],
  ['CASH_OUT', 'Cash Out', ArrowUpRight],
  ['LOAD', 'Sell Load', Smartphone],
]

function SummaryCard({ icon: Icon, label, value, tone = '' }) {
  return <article className={`transactions-summary-card ${tone}`}>
    <span className="transactions-summary-icon"><Icon size={19} aria-hidden="true" /></span>
    <span>{label}</span>
    <strong>{value}</strong>
  </article>
}

function TransactionPagination({ page, totalPages, totalElements, onChange }) {
  const start = totalElements ? page * 20 + 1 : 0
  const end = Math.min((page + 1) * 20, totalElements)
  return <div className="transactions-pagination">
    <span>Showing {start}–{end} of {totalElements} transactions</span>
    <Pagination page={page} totalPages={totalPages} totalElements={totalElements} onChange={onChange} />
  </div>
}

function useQueryState(initial = {}) {
  const [state, setState] = useState(initial)
  return [state, (key, value) => setState((current) => ({ ...current, [key]: value }))]
}

function TransactionsPage() {
  const [filters, setFilter] = useQueryState({ search: '', type: '', status: '', from: '', to: '', page: 0 })
  const [result, setResult] = useState({ content: [], totalPages: 0, totalElements: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)
  const [summary, setSummary] = useState(null)
  const [summaryError, setSummaryError] = useState('')
  const [summaryAttempt, setSummaryAttempt] = useState(0)
  const summarySequence = useRef(0)
  const businessDate = useBusinessDateRefresh(() => {
    setSummaryError('')
    setSummaryAttempt(value => value + 1)
  })

  const load = useCallback(async () => {
    setLoading(true); setError('')
    const params = { page: filters.page, size: 20 }
    if (filters.search.trim()) params.search = filters.search.trim()
    if (filters.type) params.type = filters.type
    if (filters.status) params.status = filters.status
    if (filters.from) params.from = new Date(`${filters.from}T00:00:00+08:00`).toISOString()
    if (filters.to) params.to = new Date(new Date(`${filters.to}T00:00:00+08:00`).getTime() + 86400000).toISOString()
    try { const { data } = await api.get('/transactions', { params }); setResult(data) }
    catch (err) { setError(errorMessage(err, 'Could not load transactions.')) }
    finally { setLoading(false) }
  }, [filters])
  useEffect(() => { void Promise.resolve().then(load) }, [load])
  useEffect(() => {
    const controller = new AbortController()
    const sequence = ++summarySequence.current
    api.get('/reports/today', { signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted && summarySequence.current === sequence) { setSummary(data); setSummaryError('') } })
      .catch(err => {
        if (!controller.signal.aborted && summarySequence.current === sequence) setSummaryError(errorMessage(err, 'Could not load today’s summary.'))
      })
    return () => controller.abort()
  }, [summaryAttempt])
  const summaryMatchesDate = summary?.businessDate === businessDate

  return <div className="transactions-page">
    <header className="transactions-heading"><div><PageHeading title="Transactions" /><p>View, search, and manage all transactions.</p></div>
      <nav className="transactions-actions" aria-label="New transaction">
        {quickActions.map(([type, label, Icon]) => <Link key={type} className={`button ${type}`} to={`/transactions/new?type=${type}`}><Icon size={18}/>{label}</Link>)}
      </nav>
    </header>
    <section className="transactions-summary" aria-label="Today's summary">
      {!summaryMatchesDate ? summaryError ? <div className="transactions-summary-error" role="alert">Today's summary is unavailable for {businessDate}. Previous-day totals are hidden. {summaryError}<button className="text-button" onClick={() => setSummaryAttempt(value => value + 1)}>Retry</button></div> : <div className="transactions-summary-loading" aria-busy="true">Updating today’s summary…</div> : <>
        <SummaryCard icon={Layers} label="Completed transactions" value={summary.transactionCountToday} tone="count" />
        <SummaryCard icon={TrendingUp} label="Today's Earnings" value={money(summary.earningsTodayCentavos)} tone="earnings" />
        <SummaryCard icon={Wallet} label="Transaction volume" value={money(summary.transactionVolumeTodayCentavos)} tone="balance" />
        {summaryError && <div className="transactions-summary-error" role="status">Refresh failed. Showing the last loaded totals. {summaryError}<button className="text-button" onClick={() => setSummaryAttempt(value => value + 1)}>Retry</button></div>}
      </>}
    </section>
    <div className="filters-bar"><label className="field compact-field transaction-search"><span>Search</span><div className="tx-search-input"><Search size={16}/><input value={filters.search} onChange={(e) => { setFilter('search', e.target.value); setFilter('page', 0) }} placeholder="Search reference, customer or phone..." /></div></label><label className="field compact-field"><span>Type</span><select aria-label="Type" value={filters.type} onChange={(e) => { setFilter('type', e.target.value); setFilter('page', 0) }}><option value="">All Types</option><option value="CASH_IN">Cash In</option><option value="CASH_OUT">Cash Out</option><option value="LOAD">Load</option></select></label><label className="field compact-field"><span>Status</span><select aria-label="Status" value={filters.status} onChange={(e) => { setFilter('status', e.target.value); setFilter('page', 0) }}><option value="">All Statuses</option><option value="COMPLETED">Completed</option><option value="VOIDED">Voided</option></select></label><label className="field compact-field"><span>From</span><input type="date" value={filters.from} onChange={(e) => { setFilter('from', e.target.value); setFilter('page', 0) }} /></label><label className="field compact-field"><span>To</span><input type="date" value={filters.to} onChange={(e) => { setFilter('to', e.target.value); setFilter('page', 0) }} /></label><button className="button button-quiet filter-clear" onClick={() => { setFilter('search', ''); setFilter('type', ''); setFilter('status', ''); setFilter('from', ''); setFilter('to', ''); setFilter('page', 0) }}>Clear filters</button></div>
    {error && <div className="alert alert-error">{error}<button className="text-button" onClick={load}>Retry</button></div>}
    <section className="panel table-panel">{loading ? <div className="skeleton-list"><Skeleton/><Skeleton/><Skeleton/><Skeleton/></div> : result.content.length ? <><TransactionTable items={result.content} listing splitDateTime className="transactions-table" onSelect={setSelected} /><TransactionPagination page={filters.page} totalPages={result.totalPages} totalElements={result.totalElements} onChange={(page) => setFilter('page', page)} /></> : <EmptyState icon={Search} title="No matching transactions" body="Try a different filter, or create your first transaction." action={<Link className="button button-primary" to="/transactions/new">New transaction</Link>} />}</section>
    {selected && <TransactionDetails item={selected} variant="receipt" onClose={() => setSelected(null)} onChanged={load} />}
  </div>
}

export default TransactionsPage
