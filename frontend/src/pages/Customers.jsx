//Customers.jsx
import { useCallback, useEffect, useState } from 'react'
import { ChevronRight, Eye, Plus, Search, UsersRound } from 'lucide-react'
import { api, errorMessage } from '../services/api'
import { useToast } from '../context/ToastContext'
import { dateTime } from '../utils/format'
import { isValidPhilippineMobile } from '../utils/customerPhone'
import CustomerDetails from '../components/customers/CustomerDetails'
import EmptyState from '../components/ui/EmptyState'
import PageHeading from '../components/ui/PageHeading'
import Pagination from '../components/ui/Pagination'
import Skeleton from '../components/ui/Skeleton'
import Modal from '../components/ui/Modal'
import './Customers.css'

function CustomerSummary({ icon: Icon, label, value, tone }) {
  return <article className={`customer-summary-card ${tone}`}>
    <Icon size={21} aria-hidden="true" />
    <span>{label}</span>
    <strong>{value}</strong>
  </article>
}

function customerInitials(name) {
  return name?.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join('') || ''
}

function CustomersPage() {
  const { notify } = useToast()
  const [search, setSearch] = useState('')
  const [customers, setCustomers] = useState([])
  const [page, setPage] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [totalElements, setTotalElements] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)
  const [newName, setNewName] = useState('')
  const [newPhone, setNewPhone] = useState('')
  const [phoneTouched, setPhoneTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [reload, setReload] = useState(0)
  const [addOpen, setAddOpen] = useState(false)
  const phoneValid = isValidPhilippineMobile(newPhone)

  const load = useCallback(() => setReload((value) => value + 1), [])
  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(() => {
      setLoading(true); setError('')
      api.get('/customers', { params: { search: search.trim() || undefined, page, size: 20 }, signal: controller.signal })
        .then(({ data }) => { setCustomers(data.content || []); setTotalPages(data.totalPages); setTotalElements(data.totalElements) })
        .catch((err) => { if (!controller.signal.aborted) setError(errorMessage(err, 'Could not load customers.')) })
        .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    }, search ? 250 : 0)
    return () => { clearTimeout(timer); controller.abort() }
  }, [search, page, reload])

  async function createCustomer(event) {
    event.preventDefault(); setPhoneTouched(true)
    if (!phoneValid) return
    setBusy(true); setError('')
    try { const { data } = await api.post('/customers', { name: newName.trim() || null, phoneNumber: newPhone }); setNewName(''); setNewPhone(''); setPhoneTouched(false); setAddOpen(false); notify(`${data.name || data.phoneNumber} added.`, 'success'); setPage(0); load() }
    catch (err) { setError(errorMessage(err, 'Could not add customer.')) }
    finally { setBusy(false) }
  }

  return <div className="customers-page"><header className="customers-heading"><div><PageHeading title="Customers"/><p>Manage your customer records and contact information.</p></div><button className="button button-primary" onClick={() => setAddOpen(true)}><Plus size={18}/>Add Customer</button></header>
    <section className="panel table-panel">
    <div className="customer-toolbar">
    <section className="customer-summary" aria-label="Customer summary">{!loading && !error && <CustomerSummary icon={UsersRound} label="Total customers" value={totalElements} tone="blue"/>}</section>
    <section className="customer-tools">
      <label className="search-field"><Search size={18}/><input value={search} onChange={(e) => { setSearch(e.target.value); setPage(0) }} placeholder="Search customer name or mobile number..." aria-label="Search customers by name or mobile number" /></label>
      {search && <button className="button button-quiet" onClick={() => { setSearch(''); setPage(0) }}>Clear</button>}
    </section>
    </div>
    {error && <div className="alert alert-error">{error}<button className="text-button" onClick={load}>Retry</button></div>}
    {loading ? <div className="skeleton-list"><Skeleton/><Skeleton/><Skeleton/></div> : customers.length ? <><div className="table-scroll"><table className="data-table customers-table"><thead><tr><th>Customer</th><th>Mobile number</th><th>Customer ID</th><th>Date added</th><th>Action</th></tr></thead><tbody>{customers.map(customer => <tr key={customer.id}><td><div className="customer-name-cell"><span className="customer-avatar">{customerInitials(customer.name) || <UsersRound size={17}/>}</span><strong>{customer.name || 'Unnamed customer'}</strong></div></td><td>{customer.phoneNumber}</td><td className="customer-id">#{customer.id}</td><td>{dateTime(customer.createdAt)}</td><td><button type="button" className="customer-view-button" aria-label={`View ${customer.name || customer.phoneNumber}`} onClick={() => setSelected(customer)}><Eye size={14}/><span>View</span><ChevronRight size={13} aria-hidden="true"/></button></td></tr>)}</tbody></table></div><Pagination page={page} totalPages={totalPages} totalElements={totalElements} onChange={setPage} /></> : <EmptyState icon={UsersRound} title={search ? 'No customers match your search.' : 'No customers yet. Add your first customer to get started.'} />}</section>
    {selected && <CustomerDetails customer={selected} onClose={() => setSelected(null)} onUpdated={async (updated) => { setSelected(updated); load() }} />}
    {addOpen && <Modal title="Add Customer" onClose={() => { if (!busy) { setAddOpen(false); setError('') } }}>
      <p>Register a new customer to your directory.</p>
      <form className="customer-add-form" onSubmit={createCustomer}>
        <label className="field"><span>Customer name · optional</span><input maxLength="100" value={newName} onChange={event => setNewName(event.target.value)} placeholder="Customer name"/></label>
        <label className="field"><span>Mobile number</span><input required type="tel" inputMode="numeric" pattern="09[0-9]{9}" maxLength="11" value={newPhone} onChange={event => { setNewPhone(event.target.value); setPhoneTouched(true) }} placeholder="09XXXXXXXXX" aria-invalid={phoneTouched && !phoneValid} aria-describedby="customer-phone-help"/></label>
        <small id="customer-phone-help" className="form-note">Enter 11 digits starting with 09.{phoneTouched && !phoneValid ? ' This phone number is invalid.' : ''}</small>
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        <div className="modal-actions"><button type="button" className="button button-secondary" disabled={busy} onClick={() => setAddOpen(false)}>Cancel</button><button className="button button-primary" disabled={busy || !phoneValid}>{busy ? 'Adding…' : 'Add Customer'}</button></div>
      </form>
    </Modal>}
  </div>
}

export default CustomersPage
