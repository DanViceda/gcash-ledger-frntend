import { useEffect, useRef, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, Check, Copy, Smartphone, X } from 'lucide-react'
import { api, errorMessage } from '../../services/api'
import { useToast } from '../../context/ToastContext'
import { dateTime, money } from '../../utils/format'
import Detail from '../ui/Detail'
import Skeleton from '../ui/Skeleton'
import './TransactionDetails.css'

const transactionServices = {
  CASH_IN: { label: 'Cash In', Icon: ArrowDownLeft },
  CASH_OUT: { label: 'Cash Out', Icon: ArrowUpRight },
  LOAD: { label: 'Sell Load', Icon: Smartphone },
}

function ReceiptDetails({ details }) {
  const service = transactionServices[details.type] || { label: details.type || 'Transaction', Icon: Smartphone }
  const statusLabel = details.status === 'COMPLETED' ? 'Completed' : details.status === 'VOIDED' ? 'Voided' : details.status
  const amount = BigInt(details.amountCentavos ?? 0)
  const fee = BigInt(details.feeCentavos ?? 0)
  const total = details.feeMode === 'ON_TOP' ? amount + fee : amount
  const earnings = details.status === 'COMPLETED' ? fee : 0n
  const fields = [
    ['Transaction ID', details.id],
    ['Mobile number', details.customerPhoneNumber || 'Not recorded'],
    ['Customer', details.customerName || (details.customerId ? 'Unnamed customer' : 'Walk-in')],
    ['Processed by', details.createdBy || '—'],
  ]
  if (details.notes) fields.push(['Notes', details.notes])
  if (details.voidedAt) fields.push(['Voided at', dateTime(details.voidedAt)])
  if (details.voidReason) fields.push(['Void reason', details.voidReason])

  return <div className="tx-receipt">
    <section className="tx-overview" aria-label="Transaction overview">
      <div className="tx-overview-heading">
        <span className={`tx-receipt-type tx-type-${details.type?.toLowerCase()}`}><service.Icon size={17}/>{service.label}</span>
        <span className={`transaction-status status-${details.status?.toLowerCase()}`}>{statusLabel}</span>
      </div>
      <span className="tx-overview-label">Transaction Amount</span>
      <strong className="tx-overview-amount">{money(details.amountCentavos)}</strong>
      <time className="tx-overview-date" dateTime={details.createdAt}>{dateTime(details.createdAt)}</time>
    </section>

    <section className="tx-breakdown" aria-labelledby="tx-breakdown-title">
      <h3 id="tx-breakdown-title">Payment Breakdown</h3>
      <dl>
        <div><dt>Transaction amount</dt><dd>{money(amount)}</dd></div>
        <div><dt>Service fee</dt><dd>{money(fee)}</dd></div>
        <div><dt>Fee mode</dt><dd>{details.feeMode === 'ON_TOP' ? 'On top' : details.feeMode === 'DEDUCTED' ? 'Deducted' : '—'}</dd></div>
        <div className="tx-breakdown-total"><dt>Total amount</dt><dd>{money(total)}</dd></div>
        <div className="tx-breakdown-earnings"><dt>Earnings</dt><dd>{money(earnings)}</dd></div>
      </dl>
    </section>

    <section className="tx-information" aria-labelledby="tx-information-title">
      <h3 id="tx-information-title">Transaction Information</h3>
      <dl>{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    </section>
  </div>
}

function TransactionDetails({ item, onClose, onChanged, readOnly = false, onBack, variant = 'default', returnFocusTo = null }) {
  const { notify } = useToast()
  const [details, setDetails] = useState(item)
  const [loading, setLoading] = useState(true)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [closing, setClosing] = useState(false)
  const closeTimer = useRef(null)
  const returnFocus = useRef(null)

  useEffect(() => {
    const controller = new AbortController()
    api.get(`/transactions/${item.id}`, { signal: controller.signal })
      .then(({ data }) => setDetails(data))
      .catch((err) => { if (!controller.signal.aborted) setError(errorMessage(err, 'Could not load transaction details.')) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [item.id])

  const drawer = useRef(null)
  function dismiss() {
    if (variant !== 'receipt') { onClose(); return }
    if (closeTimer.current !== null) return
    setClosing(true)
    const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220
    closeTimer.current = window.setTimeout(onClose, duration)
  }

  async function copyReference() {
    if (!details.referenceCode) return
    try {
      await navigator.clipboard.writeText(details.referenceCode)
      setCopied(true)
      notify('Reference copied to clipboard.', 'success')
    } catch {
      notify('Could not copy the reference number.', 'error')
    }
  }

  useEffect(() => {
    const element = drawer.current
    const overflow = document.body.style.overflow
    returnFocus.current = returnFocusTo?.isConnected ? returnFocusTo : document.activeElement
    element.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      clearTimeout(closeTimer.current)
      element.close()
      document.body.style.overflow = overflow
      if (variant === 'receipt' && returnFocus.current?.isConnected) returnFocus.current.focus()
    }
  }, [variant, returnFocusTo])

  async function voidTransaction() {
    if (!reason.trim()) { setError('Enter a reason before voiding.'); return }
    if (!window.confirm('Void this transaction? This changes the ledger history and may be blocked if later activity depends on it.')) return
    setBusy(true); setError('')
    try { await api.post(`/transactions/${item.id}/void`, { reason: reason.trim() }); notify('Transaction voided.', 'success'); onChanged(); dismiss() }
    catch (err) { setError(errorMessage(err, 'Could not void transaction.')) }
    finally { setBusy(false) }
  }

  const receipt = variant === 'receipt'
  const closeDrawer = receipt ? dismiss : onClose
  return <dialog className={`tx-details-dialog${receipt ? ' tx-details-receipt' : ''}`} data-closing={closing || undefined} ref={drawer} aria-labelledby="tx-details-title"
    onCancel={event => { event.preventDefault(); closeDrawer() }}
    onClick={event => {
      if (event.target === drawer.current && event.clientX < drawer.current.getBoundingClientRect().left) closeDrawer()
    }}>
    {receipt ? <header className="modal-header tx-receipt-header">
      <div className="tx-receipt-header-copy"><h2 id="tx-details-title">Transaction Details</h2><p>{details.referenceCode || 'Reference not recorded'}</p></div>
      <div className="tx-receipt-header-actions">
        <button type="button" className="tx-copy-reference" disabled={!details.referenceCode} aria-label={copied ? 'Reference copied' : 'Copy reference number'} title={copied ? 'Copied' : 'Copy reference number'} onClick={copyReference}>{copied ? <Check size={17}/> : <Copy size={17}/>}</button>
        <button type="button" className="icon-button" aria-label="Close transaction details" onClick={dismiss}><X size={18}/></button>
      </div>
    </header> : <header className="modal-header">{onBack && <button className="text-button" onClick={onBack}>Back</button>}<h2 id="tx-details-title">Transaction #{item.id}</h2>
      <button className="icon-button" aria-label="Close transaction details" onClick={onClose}><X size={18}/></button>
    </header>}
    <div className={`modal-body${receipt ? ' tx-receipt-body' : ''}`}>
    {loading ? <div className="skeleton-list"><Skeleton/><Skeleton/></div> : receipt ? <ReceiptDetails details={details}/> : <div className="detail-grid"><Detail label="Service" value={details.type?.replace('_', ' ')} /><Detail label="Status" value={details.status} /><Detail label="Customer" value={details.customerName || (details.customerId ? 'Unnamed customer' : 'Walk-in')} /><Detail label="Phone" value={details.customerPhoneNumber || 'Not recorded'} /><Detail label="Date" value={dateTime(details.createdAt)} /><Detail label="Amount" value={money(details.amountCentavos)} /><Detail label="Fee" value={money(details.feeCentavos)} /><Detail label="Fee mode" value={details.feeMode?.replace('_', ' ')} /><Detail label="Reference" value={details.referenceCode || '—'} /><Detail label="Recorded by" value={details.createdBy || '—'} /><Detail label="Notes" value={details.notes || '—'} /></div>}
    {error && <div className="alert alert-error">{error}</div>}
    {!readOnly && !loading && details.status === 'COMPLETED' && <div className="void-box"><div><strong>Void transaction</strong></div><label className="field"><span>Reason</span><textarea value={reason} onChange={(e) => setReason(e.target.value)} rows="2" maxLength="2000" /></label><button className="button button-danger" disabled={busy} onClick={voidTransaction}>{busy ? 'Voiding…' : 'Void transaction'}</button></div>}
    {!receipt && <div className="modal-actions"><button className="button button-secondary" onClick={onClose}>Close</button></div>}
    </div>
  </dialog>
}

export default TransactionDetails
