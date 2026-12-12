import { ArrowDownLeft, ArrowUpRight, ChevronRight, Eye, Smartphone } from 'lucide-react'
import { dateTime, money } from '../../utils/format'
import './TransactionTable.css'

const listingDate = new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium' })
const listingTime = new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', timeStyle: 'short' })

const services = {
  CASH_IN: { label: 'Cash In', Icon: ArrowDownLeft },
  CASH_OUT: { label: 'Cash Out', Icon: ArrowUpRight },
  LOAD: { label: 'Load', Icon: Smartphone },
}

function TransactionTable({ items, compact = false, listing = false, splitDateTime = false, onSelect, className = '' }) {
  return <div className={`table-scroll ${className}`.trim()}><table className={`data-table ${compact ? 'compact-table' : ''} ${listing ? 'transaction-listing-table' : ''}`}>
    <thead><tr>{listing ? <>
      <th>Reference No.</th><th>Date &amp; Time</th><th>Customer</th><th>Type</th><th className="amount-heading">Amount</th><th className="amount-heading">Fee</th><th className="amount-heading">Total</th><th>Status</th><th>Action</th>
    </> : <>
      <th>Service</th><th>Customer</th><th>Mobile number</th><th>Amount</th><th>Fee</th><th>Status</th><th>Date &amp; time</th>{onSelect && <th />}
    </>}</tr></thead>
    <tbody>{items.map(item => {
      const service = services[item.type]
      const amount = BigInt(item.amountCentavos)
      const fee = BigInt(item.feeCentavos)
      const total = item.feeMode === 'ON_TOP' ? amount + fee : amount
      return <tr key={item.id} onClick={() => onSelect?.(item)} className={onSelect ? 'clickable-row' : ''}>
        {listing ? <>
          <td className="transaction-reference">{item.referenceCode || '—'}</td>
          <td><time className="transaction-date" dateTime={item.createdAt}>{splitDateTime ? <><span>{listingDate.format(new Date(item.createdAt))}</span><small>{listingTime.format(new Date(item.createdAt))}</small></> : dateTime(item.createdAt)}</time></td>
          <td>{item.customerName || (item.customerId ? 'Unnamed customer' : 'Walk-in')}{item.customerPhoneNumber && <small className="table-subline">{item.customerPhoneNumber}</small>}</td>
          <td><span className={`transaction-type type-${item.type?.toLowerCase()}`}>{service && <service.Icon size={14} />}{service?.label || item.type}</span></td>
          <td className="money-cell">{money(item.amountCentavos)}</td><td className="money-cell">{money(item.feeCentavos)}</td><td className="money-cell">{money(total)}</td>
          <td><span className={`transaction-status status-${item.status?.toLowerCase()}`}>{item.status === 'COMPLETED' ? 'Completed' : 'Voided'}</span></td>
          <td><button type="button" className="transaction-view-button" aria-label={`View transaction ${item.referenceCode || item.id}`} onClick={event => { event.stopPropagation(); onSelect?.(item) }}><Eye size={14}/><span>View</span><ChevronRight size={13} aria-hidden="true"/></button></td>
        </> : <>
          <td><span className={`type-pill type-${item.type?.toLowerCase()}`}>{service?.label || item.type?.replace('_', ' ')}</span>{item.referenceCode && <small className="tx-reference">{item.referenceCode}</small>}</td>
          <td>{item.customerName || (item.customerId ? 'Unnamed customer' : 'Walk-in')}</td><td>{item.customerPhoneNumber || 'Not recorded'}</td>
          <td className="money-cell">{money(item.amountCentavos)}</td><td className="money-cell">{money(item.feeCentavos)}</td>
          <td><span className={`status-pill status-${item.status?.toLowerCase()}`}>{item.status}</span></td><td>{dateTime(item.createdAt)}</td>
          {onSelect && <td><button type="button" className="icon-button" aria-label={`View transaction ${item.referenceCode || item.id}`} onClick={event => { event.stopPropagation(); onSelect(item) }}><ChevronRight size={16}/></button></td>}
        </>}
      </tr>
    })}</tbody>
  </table></div>
}

export default TransactionTable
