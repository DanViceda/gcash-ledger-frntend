//Balances.jsx
import { useCallback, useEffect, useRef, useState } from 'react'
import { RefreshCw, ArrowLeftRight, Banknote, FileText, Smartphone, Pencil, Scale, History, SlidersHorizontal, Plus } from 'lucide-react'
import { api, errorMessage, newIdempotencyKey } from '../services/api'
import { money, pesosToCentavos } from '../utils/format'
import { useToast } from '../context/ToastContext'
import EmptyState from '../components/ui/EmptyState'
import PageHeading from '../components/ui/PageHeading'
import Pagination from '../components/ui/Pagination'
import Skeleton from '../components/ui/Skeleton'
import Modal from '../components/ui/Modal'
import { MoneyInput, Variance } from '../components/ui/BalanceFields'
import './Balances.css'
const historyTabs = ['Adjustments', 'Additions', 'Transfers', 'Reconciliations']
const historyIcons = { Adjustments: SlidersHorizontal, Additions: Plus, Transfers: ArrowLeftRight, Reconciliations: Scale }

function HistoryDate({ value }) {
  if (!value) return '—'
  const date = new Date(value)
  return <span className="balance-date"><span>{new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium' }).format(date)}</span><small>{new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', timeStyle: 'short' }).format(date)}</small></span>
}

function AccountLabel({ account }) {
  const cash = account === 'CASH'
  const Icon = cash ? Banknote : Smartphone
  return <span className={`history-account ${cash ? 'cash' : 'gcash'}`}><Icon size={15} aria-hidden="true"/>{cash ? 'Cash' : 'GCash'}</span>
}

function BalanceSnapshot({ cash, gcash }) {
  return <span className="balance-snapshot"><span><small>Cash</small><b>{money(cash)}</b></span><span><small>GCash</small><b>{money(gcash)}</b></span></span>
}

function BalancesPage() {
  const [activeTab, setActiveTab] = useState('Adjustments')
  const [unavailable, setUnavailable] = useState({})
  const { notify } = useToast()
  const [balances, setBalances] = useState(null)
  const [fundings, setFundings] = useState([])
  const [adjustments, setAdjustments] = useState([])
  const [transfers, setTransfers] = useState([])
  const [reconciliations, setReconciliations] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [fundingOpen, setFundingOpen] = useState(false)
  const [fundingAccount, setFundingAccount] = useState('CASH')
  const [fundingAmount, setFundingAmount] = useState('')
  const [fundingNotes, setFundingNotes] = useState('')
  const [adjustmentType, setAdjustmentType] = useState('ADD')
  const [direction, setDirection] = useState('CASH_TO_GCASH')
  const [transferPage, setTransferPage] = useState(0)
  const [transferPages, setTransferPages] = useState(0)
  const [transferCount, setTransferCount] = useState(0)
  const [reconciliationPage, setReconciliationPage] = useState(0)
  const [reconciliationPages, setReconciliationPages] = useState(0)
  const [reconciliationCount, setReconciliationCount] = useState(0)
  const [transferAmount, setTransferAmount] = useState('')
  const [actualCash, setActualCash] = useState('')
  const [actualGcash, setActualGcash] = useState('')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const adjustmentKey = useRef(null)
  const transferKey = useRef(null)
  const reconciliationKey = useRef(null)
  const reversalKeys = useRef(new Map())

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const [balanceResult, fundingResult, adjustmentResult, transferResult, reconciliationResult] = await Promise.allSettled([
        api.get('/balances'),
        api.get('/balances/fundings', { params: { page: 0, size: 8 } }),
        api.get('/balances/adjustments', { params: { page: 0, size: 8 } }),
        api.get('/balances/transfers', { params: { page: transferPage, size: 8 } }),
        api.get('/balances/reconciliations', { params: { page: reconciliationPage, size: 5 } }),
      ])
      setUnavailable({
        balances: balanceResult.status === 'rejected',
        Adjustments: adjustmentResult.status === 'rejected',
        Additions: fundingResult.status === 'rejected',
        Transfers: transferResult.status === 'rejected',
        Reconciliations: reconciliationResult.status === 'rejected',
      })
      if (balanceResult.status === 'fulfilled') setBalances(balanceResult.value.data)
      if (fundingResult.status === 'fulfilled') setFundings(fundingResult.value.data.content || [])
      if (adjustmentResult.status === 'fulfilled') setAdjustments(adjustmentResult.value.data.content || [])
      if (transferResult.status === 'fulfilled') { setTransfers(transferResult.value.data.content || []); setTransferPages(transferResult.value.data.totalPages); setTransferCount(transferResult.value.data.totalElements) }
      if (reconciliationResult.status === 'fulfilled') { setReconciliations(reconciliationResult.value.data.content || []); setReconciliationPages(reconciliationResult.value.data.totalPages); setReconciliationCount(reconciliationResult.value.data.totalElements) }
      const failed = [balanceResult, fundingResult, adjustmentResult, transferResult, reconciliationResult].find((item) => item.status === 'rejected')
      if (failed) setError(errorMessage(failed.reason, 'Some balance information could not be loaded.'))
    } catch (err) { setError(errorMessage(err, 'Could not load balances.')) }
    finally { setLoading(false) }
  }, [transferPage, reconciliationPage])

  useEffect(() => { void Promise.resolve().then(load) }, [load])

  function openFunding(account) {
    setFundingAccount(account); setFundingAmount(''); setFundingNotes(''); setAdjustmentType('ADD'); adjustmentKey.current = null; setError(''); setFundingOpen(true)
  }

  async function addFunding(event) {
    event.preventDefault()
    const amountCentavos = pesosToCentavos(fundingAmount)
    if (!Number.isSafeInteger(amountCentavos) || amountCentavos <= 0) { setError('Enter an amount greater than zero.'); return }
    const reason = fundingNotes.trim()
    if (!reason) { setError('Enter a reason for this adjustment.'); return }
    setBusy(true); setError('')
    try {
      if (!adjustmentKey.current) adjustmentKey.current = { key: newIdempotencyKey(), account: fundingAccount, adjustmentType, amountCentavos, reason }
      const request = adjustmentKey.current
      await api.post('/balances/adjustments', { account: request.account, adjustmentType: request.adjustmentType, amountCentavos: request.amountCentavos, reason: request.reason }, { headers: { 'Idempotency-Key': request.key } })
      setFundingOpen(false); setFundingAmount(''); setFundingNotes('')
      adjustmentKey.current = null
      notify(`${fundingAccount === 'CASH' ? 'Cash' : 'GCash'} balance ${adjustmentType === 'ADD' ? 'increased' : 'deducted'}.`, 'success')
      await load()
    } catch (err) { setError(errorMessage(err, 'Could not save balance adjustment.')) }
    finally { setBusy(false) }
  }

  async function createTransfer(event) {
    event.preventDefault()
    if (!window.confirm(`Transfer ${money(pesosToCentavos(transferAmount))} ${direction === 'CASH_TO_GCASH' ? 'from cash to GCash' : 'from GCash to cash'}?`)) return
    setBusy(true); setError('')
    try { if (!transferKey.current) transferKey.current = newIdempotencyKey(); await api.post('/balances/transfers', { direction, amountCentavos: pesosToCentavos(transferAmount), notes: notes.trim() || null }, { headers: { 'Idempotency-Key': transferKey.current } }); transferKey.current = null; setTransferAmount(''); setNotes(''); notify('Balance transfer recorded.', 'success'); await load() }
    catch (err) { setError(errorMessage(err, 'Could not record transfer.')) }
    finally { setBusy(false) }
  }

  async function reverseTransfer(transfer) {
    const reason = window.prompt(`Enter a reason to reverse transfer #${transfer.id}:`)
    if (!reason?.trim()) return
    if (!window.confirm(`Reverse transfer #${transfer.id}?`)) return
    setBusy(true); setError('')
    try { const payload = { reason: reason.trim() }; const keyName = `${transfer.id}:${payload.reason}`; if (!reversalKeys.current.has(keyName)) reversalKeys.current.set(keyName, newIdempotencyKey()); await api.post(`/balances/transfers/${transfer.id}/reverse`, payload, { headers: { 'Idempotency-Key': reversalKeys.current.get(keyName) } }); notify(`Transfer #${transfer.id} reversed.`, 'success'); await load() }
    catch (err) { setError(errorMessage(err, 'Could not reverse transfer.')) }
    finally { setBusy(false) }
  }

  async function reconcile(event) {
    event.preventDefault(); setBusy(true); setError('')
    try { if (!reconciliationKey.current) reconciliationKey.current = newIdempotencyKey(); const { data } = await api.post('/balances/reconciliations', { actualCashCentavos: pesosToCentavos(actualCash), actualGcashCentavos: pesosToCentavos(actualGcash), notes: notes.trim() || null }, { headers: { 'Idempotency-Key': reconciliationKey.current } }); reconciliationKey.current = null; setActualCash(''); setActualGcash(''); setNotes(''); notify(`Reconciliation saved · cash ${data.cashVariance.toLowerCase()}, GCash ${data.gcashVariance.toLowerCase()}.`, 'success'); await load() }
    catch (err) { setError(errorMessage(err, 'Could not save reconciliation.')) }
    finally { setBusy(false) }
  }

  return <div className="balances-page">
    <header><PageHeading title="Balances" action={<button className="button button-secondary" onClick={load}><RefreshCw size={16}/> Refresh</button>} />
      <p>Manage cash, GCash funds, and balance records.</p></header>
    {error && <div className="alert alert-error" role="alert">{error}<button className="text-button" onClick={load}>Retry</button></div>}
    <section className="balance-grid" aria-label="Account balances">
      {['CASH', 'GCASH'].map(account => {
        const label = account === 'CASH' ? 'Cash' : 'GCash'
        const value = account === 'CASH' ? balances?.cashCentavos : balances?.gcashCentavos
        const AccountIcon = account === 'CASH' ? Banknote : Smartphone
        return <article className={`kpi balance-account ${account === 'CASH' ? 'cash-account' : 'gcash-account'}`} key={account}>
          <div className="balance-copy">
            <span className="kpi-label"><AccountIcon aria-hidden="true"/>{label} balance</span>
          {loading ? <div aria-label="Loading balance"><Skeleton className="sk-label"/><Skeleton className="sk-metric"/></div> :
            <strong>{value == null || unavailable.balances ? 'Unavailable' : money(value)}</strong>}
          </div>
          <button className={`button balance-adjust ${account === 'CASH' ? 'cash-adjust' : 'gcash-adjust'}`} disabled={loading || unavailable.balances || value == null} onClick={() => openFunding(account)}><Pencil size={14} aria-hidden="true"/>Adjust {label}</button>
        </article>
      })}
    </section>
    <div className="two-column-grid"><section className="panel balance-form-card transfer-panel"><div className="section-header"><div className="operation-heading"><span className="operation-icon"><ArrowLeftRight size={18}/></span><div><h2>Transfer between balances</h2><p className="muted">Transfers do not have a fee.</p></div></div></div><form className="form-stack" onSubmit={createTransfer}><label className="field"><span>Direction</span><select value={direction} onChange={(e) => setDirection(e.target.value)}><option value="CASH_TO_GCASH">Cash to GCash</option><option value="GCASH_TO_CASH">GCash to cash</option></select></label><label className="field"><span>Amount in pesos</span><MoneyInput value={transferAmount} onChange={setTransferAmount}/></label><label className="field"><span>Notes · optional</span><input maxLength="2000" value={notes} onChange={(e) => setNotes(e.target.value)} /></label><button className="button button-primary" disabled={busy || !transferAmount}><ArrowLeftRight size={15}/>Record transfer</button></form></section>
      <section className="panel balance-form-card reconcile-panel"><div className="section-header"><div className="operation-heading"><span className="operation-icon"><Scale size={18}/></span><div><h2>Reconciliation</h2><p className="reconcile-note">Reconciliation records a difference; it does not adjust expected balances.</p></div></div></div><form className="form-stack" onSubmit={reconcile}><label className="field"><span>Actual cash in pesos</span><MoneyInput value={actualCash} onChange={setActualCash}/></label><label className="field"><span>Actual GCash in pesos</span><MoneyInput value={actualGcash} onChange={setActualGcash}/></label><label className="field"><span>Notes · optional</span><input maxLength="4000" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Explain any difference" /></label><button className="button reconcile-submit" disabled={busy || actualCash === '' || actualGcash === ''}><FileText size={15}/>Save reconciliation</button></form></section></div>
    <section className="balance-history">
      <h2 className="history-title"><History size={18} aria-hidden="true"/>Balance history</h2>
      <div className="history-tabs" role="tablist" aria-label="Balance history">
        {historyTabs.map((tab, index) => { const TabIcon = historyIcons[tab]; return <button key={tab} id={'tab-' + tab} role="tab" aria-selected={activeTab === tab}
          aria-controls="balance-records" tabIndex={activeTab === tab ? 0 : -1} onClick={() => setActiveTab(tab)}
          onKeyDown={event => {
            const next = { ArrowLeft: (index + 3) % 4, ArrowRight: (index + 1) % 4, Home: 0, End: 3 }[event.key]
            if (next === undefined) return
            event.preventDefault()
            setActiveTab(historyTabs[next])
            event.currentTarget.parentElement.children[next].focus()
          }}><TabIcon size={15} aria-hidden="true"/>{tab}</button>})}
      </div>
      <div className="balance-records" role="tabpanel" id="balance-records" aria-labelledby={'tab-' + activeTab} tabIndex={0}>
        {loading ? <div className="skeleton-list" aria-label="Loading history"><Skeleton/><Skeleton/></div> :
          unavailable[activeTab] ? <p className="history-message">History unavailable. Use Retry to load these records.</p> : <>
          {activeTab === 'Additions' && (fundings.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Account</th><th className="amount-heading">Amount</th><th>Note</th><th>Added by</th><th>Date</th></tr></thead><tbody>{fundings.map((funding) => <tr key={funding.id}><td><AccountLabel account={funding.account}/></td><td className="money-cell">{money(funding.amountCentavos)}</td><td className="record-note">{funding.notes || '—'}</td><td>{funding.addedBy}</td><td><HistoryDate value={funding.createdAt}/></td></tr>)}</tbody></table></div> : <EmptyState icon={Banknote} title="No balance additions yet" />)}
          {activeTab === 'Adjustments' && (adjustments.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Account</th><th>Action</th><th className="amount-heading">Amount</th><th>Reason</th><th>Before</th><th>After</th><th>Recorded by</th><th>Date</th></tr></thead><tbody>{adjustments.map((item) => <tr key={item.id}><td><AccountLabel account={item.account}/></td><td><span className={`balance-action ${item.adjustmentType === 'ADD' ? 'added' : 'deducted'}`}>{item.adjustmentType === 'ADD' ? 'Added' : 'Deducted'}</span></td><td className="money-cell">{money(item.amountCentavos)}</td><td className="record-note">{item.reason}</td><td className="balance-pair"><BalanceSnapshot cash={item.previousCashCentavos} gcash={item.previousGcashCentavos}/></td><td className="balance-pair"><BalanceSnapshot cash={item.resultingCashCentavos} gcash={item.resultingGcashCentavos}/></td><td>{item.createdBy}</td><td><HistoryDate value={item.createdAt}/></td></tr>)}</tbody></table></div> : <EmptyState icon={Banknote} title="No balance adjustments yet" />)}
          {activeTab === 'Transfers' && (transfers.length ? <><div className="table-scroll"><table className="data-table"><thead><tr><th>Direction</th><th className="amount-heading">Amount</th><th>Balances before</th><th>Balances after</th><th>Date</th><th>Reversal</th></tr></thead><tbody>{transfers.map((transfer) => { const reversedBy = transfers.find((entry) => entry.reversalOfId === transfer.id); return <tr key={transfer.id}><td><span className="transfer-direction">{transfer.direction === 'CASH_TO_GCASH' ? 'Cash → GCash' : 'GCash → Cash'}</span><small className="table-subline">#{transfer.id}{transfer.reversalOfId ? ` · reverses #${transfer.reversalOfId}` : ''}</small></td><td className="money-cell">{money(transfer.amountCentavos)}</td><td className="balance-pair"><BalanceSnapshot cash={transfer.previousCashCentavos} gcash={transfer.previousGcashCentavos}/></td><td className="balance-pair"><BalanceSnapshot cash={transfer.resultingCashCentavos} gcash={transfer.resultingGcashCentavos}/></td><td><HistoryDate value={transfer.createdAt}/></td><td>{transfer.reversalOfId ? <span className="reversal-label">Reversal</span> : reversedBy ? <span className="reversal-label">Reversed #{reversedBy.id}</span> : <button className="button button-quiet button-small" disabled={busy} onClick={() => reverseTransfer(transfer)}>Reverse</button>}</td></tr>})}</tbody></table></div><Pagination page={transferPage} totalPages={transferPages} totalElements={transferCount} onChange={setTransferPage}/></> : <EmptyState icon={ArrowLeftRight} title="No transfers recorded" />)}
          {activeTab === 'Reconciliations' && (reconciliations.length ? <><div className="table-scroll"><table className="data-table"><thead><tr><th>Recorded</th><th>Cash variance</th><th>GCash variance</th><th>Notes</th></tr></thead><tbody>{reconciliations.map((record) => <tr key={record.id}><td><HistoryDate value={record.createdAt}/></td><td><Variance amount={record.cashDifferenceCentavos} status={record.cashVariance}/></td><td><Variance amount={record.gcashDifferenceCentavos} status={record.gcashVariance}/></td><td className="record-note">{record.notes || '—'}</td></tr>)}</tbody></table></div><Pagination page={reconciliationPage} totalPages={reconciliationPages} totalElements={reconciliationCount} onChange={setReconciliationPage}/></> : <EmptyState icon={FileText} title="No reconciliations yet" />)}
        </>}
      </div>
    </section>
    {fundingOpen && <Modal title={`Adjust ${fundingAccount === 'CASH' ? 'Cash' : 'GCash'} balance`} onClose={() => { if (!busy) setFundingOpen(false) }}><form className={`form-stack balance-adjustment-form ${fundingAccount === 'CASH' ? 'cash-adjustment' : 'gcash-adjustment'}`} onSubmit={addFunding}>
      <div className="adjustment-account-summary"><span className="balance-icon">{fundingAccount === 'CASH' ? <Banknote size={21}/> : <Smartphone size={21}/>}</span><span><small>Current balance</small><strong>{money(fundingAccount === 'CASH' ? balances?.cashCentavos : balances?.gcashCentavos)}</strong></span></div>
      <label className="field"><span>Account</span><select value={fundingAccount} onChange={(event) => { setFundingAccount(event.target.value); adjustmentKey.current = null }}><option value="CASH">Cash</option><option value="GCASH">GCash</option></select></label>
      <label className="field"><span>Adjustment</span><select value={adjustmentType} onChange={(event) => { setAdjustmentType(event.target.value); adjustmentKey.current = null }}><option value="ADD">Add funds</option><option value="DEDUCT">Deduct funds</option></select></label>
      <label className="field"><span>Amount in pesos</span><MoneyInput min="0.01" value={fundingAmount} onChange={(value) => { setFundingAmount(value); adjustmentKey.current = null }}/></label>
      <label className="field"><span>Reason · required</span><input required maxLength="2000" value={fundingNotes} onChange={(event) => { setFundingNotes(event.target.value); adjustmentKey.current = null }} placeholder="Explain why this change is needed" /></label>
      {balances && fundingAmount && Number.isSafeInteger(pesosToCentavos(fundingAmount)) && pesosToCentavos(fundingAmount) > 0 && <div className="adjustment-preview" data-direction={adjustmentType} aria-live="polite"><strong>Review adjustment</strong><span>Account <b>{fundingAccount === 'CASH' ? 'Cash' : 'GCash'}</b></span><span>Adjustment <b>{adjustmentType === 'ADD' ? 'Add funds' : 'Deduct funds'}</b></span><span>Amount <b>{money(pesosToCentavos(fundingAmount))}</b></span><span>Current balance <b>{money(fundingAccount === 'CASH' ? balances.cashCentavos : balances.gcashCentavos)}</b></span><span className="preview-result">Resulting balance <b>{money(BigInt(fundingAccount === 'CASH' ? balances.cashCentavos : balances.gcashCentavos) + BigInt(pesosToCentavos(fundingAmount)) * (adjustmentType === 'ADD' ? 1n : -1n))}</b></span>{fundingNotes.trim() && <span>Reason <b>{fundingNotes.trim()}</b></span>}</div>}
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      <div className="modal-actions"><button type="button" className="button button-secondary" disabled={busy} onClick={() => setFundingOpen(false)}>Cancel</button><button className="button button-primary" disabled={busy || !fundingAmount || !fundingNotes.trim()}>{busy ? <><span className="spinner spinner-light"/> Saving…</> : `Confirm ${adjustmentType === 'ADD' ? 'Add' : 'Deduct'} ${fundingAccount === 'CASH' ? 'Cash' : 'GCash'}`}</button></div>
    </form></Modal>}
  </div>
}

export default BalancesPage
