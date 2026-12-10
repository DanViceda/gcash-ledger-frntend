import { useEffect, useRef, useState } from 'react'
import { api, errorMessage } from '../../services/api'
import { useToast } from '../../context/ToastContext'
import { dateTime, money } from '../../utils/format'
import Detail from '../ui/Detail'
import { X } from 'lucide-react'
import Skeleton from '../ui/Skeleton'
import './TransactionDetails.css'
function TransactionDetails({ item, onClose, onChanged, readOnly = false, onBack }) {
  const { notify } = useToast()
  const [details, setDetails] = useState(item)
  const [loading, setLoading] = useState(true)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    api.get(`/transactions/${item.id}`, { signal: controller.signal })
      .then(({ data }) => setDetails(data))
      .catch((err) => { if (!controller.signal.aborted) setError(errorMessage(err, 'Could not load transaction details.')) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [item.id])

  const drawer = useRef(null)
  useEffect(() => {
    const element = drawer.current
    const overflow = document.body.style.overflow
    element.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      element.close()
      document.body.style.overflow = overflow
    }
  }, [])

  async function voidTransaction() {
    if (!reason.trim()) { setError('Enter a reason before voiding.'); return }
    if (!window.confirm('Void this transaction? This changes the ledger history and may be blocked if later activity depends on it.')) return
    setBusy(true); setError('')
    try { await api.post(`/transactions/${item.id}/void`, { reason: reason.trim() }); notify('Transaction voided.', 'success'); onChanged(); onClose() }
    catch (err) { setError(errorMessage(err, 'Could not void transaction.')) }
    finally { setBusy(false) }
  }

  return <dialog className="tx-details-dialog" ref={drawer} aria-labelledby="tx-details-title"
    onCancel={event => { event.preventDefault(); onClose() }}
    onClick={event => {
      if (event.target === drawer.current && event.clientX < drawer.current.getBoundingClientRect().left) onClose()
    }}>
    <header className="modal-header">{onBack && <button className="text-button" onClick={onBack}>Back</button>}<h2 id="tx-details-title">Transaction #{item.id}</h2>
      <button className="icon-button" aria-label="Close transaction details" onClick={onClose}><X size={18}/></button>
    </header>
    <div className="modal-body">{loading ? <div className="skeleton-list"><Skeleton/><Skeleton/></div> : <div className="detail-grid"><Detail label="Service" value={details.type?.replace('_', ' ')} /><Detail label="Status" value={details.status} /><Detail label="Customer" value={details.customerName || (details.customerId ? 'Unnamed customer' : 'Walk-in')} /><Detail label="Phone" value={details.customerPhoneNumber || 'Not recorded'} /><Detail label="Date" value={dateTime(details.createdAt)} /><Detail label="Amount" value={money(details.amountCentavos)} /><Detail label="Fee" value={money(details.feeCentavos)} /><Detail label="Fee mode" value={details.feeMode?.replace('_', ' ')} /><Detail label="Reference" value={details.referenceCode || '—'} /><Detail label="Recorded by" value={details.createdBy || '—'} /><Detail label="Notes" value={details.notes || '—'} /></div>}
    {error && <div className="alert alert-error">{error}</div>}
    {!readOnly && !loading && details.status === 'COMPLETED' && <div className="void-box"><div><strong>Void transaction</strong></div><label className="field"><span>Reason</span><textarea value={reason} onChange={(e) => setReason(e.target.value)} rows="2" maxLength="2000" /></label><button className="button button-danger" disabled={busy} onClick={voidTransaction}>{busy ? 'Voiding…' : 'Void transaction'}</button></div>}
    <div className="modal-actions"><button className="button button-secondary" onClick={onClose}>Close</button></div>
    </div>
  </dialog>
}

export default TransactionDetails
