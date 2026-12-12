import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Printer, X, Eye } from 'lucide-react'
import { dateTime, money } from '../../utils/format'
import { dayLabel, mismatch, prepareDay, services, types } from './reportData'
import { errorMessage } from '../../services/api'

export function DailyTable({ week, onSelect }) {
  function cells(row) {
    return <>{types.map(type => <td key={type}>{row.counts[type]}</td>)}<td>{row.count}</td><td>{money(row.fees)}</td></>
  }
  return <table className="report-table"><thead><tr><th>Date</th>{types.map(type => <th key={type}>{services[type]}</th>)}<th>Total transactions</th><th>Total earnings</th>{onSelect && <th>Details</th>}</tr></thead>
    <tbody>{week.days.map(day => <tr key={day.date} onClick={onSelect ? event => { if (!event.target.closest('button')) onSelect(day) } : undefined}>
      <td>{dayLabel(day.date)}</td>{cells(day)}{onSelect && <td><button className="report-details-button" onClick={() => onSelect(day)}><Eye size={14}/>Details</button></td>}</tr>)}</tbody>
    <tfoot><tr><th>Weekly total</th>{cells(week.total)}{onSelect && <td/>}</tr></tfoot></table>
}

export function ReportDialog({ title, drawer, onClose, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return createPortal(<dialog ref={ref} aria-label={title} className={'report-dialog ' + (drawer ? 'report-drawer' : 'report-preview')}
    onCancel={e => { e.preventDefault(); onClose() }} onClick={e => {
      const rect = ref.current.getBoundingClientRect()
      if (e.target === ref.current && (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)) onClose()
    }}>
    <header><h2>{title}</h2><button aria-label="Close" className="icon-button" onClick={onClose}><X size={18}/></button></header>{children}
  </dialog>, document.body)
}

export default function PrintPreview({ week, initialDate, onClose, conflict, todaySummary, onMismatch }) {
  const [mode, setMode] = useState(initialDate ? 'daily' : 'weekly')
  const [date, setDate] = useState(initialDate || week.days[0].date)
  const [attempt, retry] = useState(0)
  const [result, setResult] = useState({})
  const [generated] = useState(() => new Date().toISOString())
  const day = week.days.find(row => row.date === date)
  const blocked = mode === 'weekly' ? Object.values(conflict).some(Boolean) : conflict[date]
  useEffect(() => {
    if (mode !== 'daily' || blocked) return
    const controller = new AbortController()
    prepareDay(day, controller.signal).then(data => {
      if (controller.signal.aborted) return
      if (todaySummary?.businessDate === day.date && data.totalVolume !== BigInt(todaySummary.transactionVolumeTodayCentavos)) throw new Error(mismatch)
      setResult({ day, attempt, data })
    }).catch(err => {
      if (controller.signal.aborted) return
      if (err.message === mismatch) onMismatch(day.date)
      setResult({ day, attempt, error: err.config ? errorMessage(err) : err.message })
    })
    return () => controller.abort()
  }, [day, mode, attempt, blocked, todaySummary, onMismatch])
  const current = result.day === day && result.attempt === attempt ? result : {}
  const ready = !blocked && (mode === 'weekly' || current.data)
  const summary = mode === 'daily' ? day : week.total
  const paper = ready && (
    <article className="report-paper">
      <header><img src="/gcashledger-logo.svg" alt=""/><span>GCash Ledger</span></header>
      <h2>{mode === 'daily' ? 'Daily' : 'Weekly'} Transaction Report</h2>
      <p>{mode === 'weekly' && dayLabel(week.days[6].date) + ' – '}{dayLabel(mode === 'daily' ? date : week.days[0].date)}</p><p>Generated {dateTime(generated)}</p>
      <dl><dt>Completed transactions</dt><dd>{summary.count}</dd>{mode === 'daily' && <><dt>Total transaction amount</dt><dd>{money(current.data.totalVolume)}</dd></>}<dt>Total fee earnings</dt><dd>{money(summary.fees)}</dd></dl>
      {mode === 'weekly' ? <DailyTable week={week}/> : <>
      <h3>Service breakdown</h3><table className="report-table"><thead><tr>{['Service', 'Count', 'Amount', 'Fee earnings'].map(x => <th key={x}>{x}</th>)}</tr></thead>
      <tbody>{types.map(type => <tr key={type}><td>{services[type]}</td><td>{day.counts[type]}</td><td>{money(current.data.volume[type])}</td><td>{money(day.feesByType[type])}</td></tr>)}</tbody>
      <tfoot><tr><th>Daily total</th><td>{day.count}</td><td>{money(current.data.totalVolume)}</td><td>{money(day.fees)}</td></tr></tfoot></table>
      <h3>Individual transaction records</h3>{current.data.records.length ? <table className="report-table"><thead><tr>{['Reference', 'Time', 'Service', 'Amount', 'Fee', 'Status'].map(x => <th key={x}>{x}</th>)}</tr></thead>
      <tbody>{current.data.records.map(row => <tr key={row.id}><td>{row.referenceCode || '—'}</td><td>{new Date(row.createdAt).toLocaleTimeString('en-PH', { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit' })}</td><td>{services[row.type]}</td><td>{money(row.amountCentavos)}</td><td>{money(row.feeCentavos)}</td><td>Completed</td></tr>)}</tbody></table> : <p>No completed transactions.</p>}</>}
      <p>Voided transactions are excluded from this report.</p>
    </article>
  )
  return <><ReportDialog title="Print preview" onClose={onClose}>
    <div className="report-print-controls"><label>Report <select value={mode} onChange={e => setMode(e.target.value)}><option value="weekly">Print weekly report</option><option value="daily">Print daily report</option></select></label>
    {mode === 'daily' && <label>Date <select value={date} onChange={e => setDate(e.target.value)}>{week.days.map(row => <option key={row.date} value={row.date}>{dayLabel(row.date)}</option>)}</select></label>}
    <button className="button button-primary" disabled={!ready} onClick={() => window.print()}><Printer size={16}/>Print</button></div>
    {!ready ? <p role="status">{blocked ? 'Conflicting totals. Close the preview and refresh reports.' : current.error || 'Preparing complete transaction records…'} {current.error && <button onClick={() => retry(n => n + 1)}>Retry</button>}</p> :
    paper}
  </ReportDialog>{ready && createPortal(<div className="report-print-copy">{paper}</div>, document.body)}</>
}
